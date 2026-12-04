import {readFile,readdir,access} from 'node:fs/promises'
import {resolve,relative} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parse as parseYaml} from 'yaml'

// Markdown knowledge base + in-memory lexical index. No vector database and no
// MySQL tables are used for the KB: the files are the source of truth and the
// index is rebuilt when the API starts.
const MODULE_ROOT=fileURLToPath(new URL('../../../../docs/knowledge-base/',import.meta.url))
const MAX_CHUNK=1400
const segmenters=new Map()

const normalize=value=>String(value||'').normalize('NFKC').replace(/[\u200B-\u200D\uFEFF]/g,'').replace(/\s+/g,' ').trim().toLowerCase()
const exists=async path=>{try{await access(path);return true}catch{return false}}
const graphemes=(text,language)=>{
 const key=language==='ch'?'zh':'my'
 if(!segmenters.has(key))segmenters.set(key,new Intl.Segmenter(key,{granularity:'grapheme'}))
 return [...segmenters.get(key).segment(text)].map(part=>part.segment)
}
function tokensFor(text,language){
 const normalized=normalize(text)
 const tokens=new Set()
 if(language==='en'){
  for(const match of normalized.matchAll(/[a-z0-9]{3,}/g))tokens.add(match[0])
  return [...tokens]
 }
 // Burmese/Chinese: compare overlapping 3-grapheme sequences. This avoids
 // relying on MySQL FULLTEXT tokenization, which is weak for Burmese.
 const letters=normalized.replace(/[^\p{L}\p{N}]/gu,'')
 const parts=graphemes(letters,language)
 for(let i=0;i+3<=parts.length;i++)tokens.add(parts.slice(i,i+3).join(''))
 // Keep useful Latin tokens (KPay, VIP, KYC) as words too.
 for(const match of normalized.matchAll(/[a-z][a-z0-9]{2,}/g))if(!/^[a-z]{3,}$/.test(match[0])||!tokens.has(match[0]))tokens.add(match[0])
 return [...tokens]
}
const overlap=(left,right)=>{const set=new Set(right);let n=0;for(const token of left)if(set.has(token))n++;return n}

async function walk(directory){
 const out=[]
 for(const entry of await readdir(directory,{withFileTypes:true})){
  const path=resolve(directory,entry.name)
  if(entry.isDirectory())out.push(...await walk(path))
  else if(entry.name.endsWith('.md'))out.push(path)
 }
 return out
}

function splitChunks(body,title){
 const sections=body.split(/\n(?=##\s)/).map(section=>section.trim()).filter(Boolean)
 const chunks=[]
 for(const section of sections){
  const heading=section.match(/^##\s+(.+)$/m)?.[1]?.trim()||title
  let content=section
  if(content.length>MAX_CHUNK){
   const paragraphs=content.split(/\n{2,}/)
   let current=''
   for(const paragraph of paragraphs){
    if((current+'\n\n'+paragraph).length>MAX_CHUNK&&current){chunks.push({heading,content:current});current=paragraph}
    else current=current?current+'\n\n'+paragraph:paragraph
   }
   if(current)chunks.push({heading,content:current})
  }else chunks.push({heading,content})
 }
 return chunks.length?chunks:[{heading:title,content:body}]
}

function parseFrontMatter(text){
 const match=/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(text)
 if(!match)throw Error('Missing front matter')
 return {meta:parseYaml(match[1])||{},body:match[2]}
}

async function resolveRoot(root){
 const candidates=[root,process.env.AI_KB_DIR,resolve(process.cwd(),'docs','knowledge-base'),resolve(process.cwd(),'..','docs','knowledge-base'),MODULE_ROOT].filter(Boolean)
 for(const candidate of candidates)if(await exists(candidate))return resolve(candidate)
 throw Error('Knowledge base directory not found')
}

async function loadSynonyms(root){
 try{
  const text=await readFile(resolve(root,'_meta','synonyms.yml'),'utf8')
  const data=parseYaml(text)||{}
  const groups=[]
  for(const language of ['my','ch'])for(const list of Object.values(data[language]||{})){
   if(Array.isArray(list)&&list.length>1)groups.push(list.map(normalize).filter(Boolean))
  }
  return groups
 }catch{return []}
}

export async function loadKnowledgeBase({root=null}={}){
 const directory=await resolveRoot(root)
 const files=[...(await walk(resolve(directory,'my'))),...(await walk(resolve(directory,'ch')))]
 const documents=[],chunks=[],questions=[],warnings=[]
 for(const file of files){
  let parsed
  try{parsed=parseFrontMatter(await readFile(file,'utf8'))}
  catch(error){warnings.push(`${relative(directory,file)}: ${error.message}`);continue}
  const {meta,body}=parsed
  if(meta.status!=='published')continue
  if(!meta.id||!meta.language||!meta.category){warnings.push(`${relative(directory,file)}: missing id/language/category`);continue}
  const language=meta.language==='ch'?'ch':'my'
  const doc={id:String(meta.id),title:String(meta.title||meta.id),category:String(meta.category),language,source:relative(directory,file),version:Number(meta.version)||1,effective_from:meta.effective_from||null,dynamic_facts:Array.isArray(meta.dynamic_facts)?meta.dynamic_facts:[],questions:Array.isArray(meta.questions)?meta.questions.map(String):[]}
  documents.push(doc)
  const docChunks=splitChunks(body,doc.title).map((chunk,index)=>({key:`${doc.id}#${index}`,docId:doc.id,title:doc.title,heading:chunk.heading,content:chunk.content,category:doc.category,language,source:doc.source,index,normalized:normalize(`${doc.title} ${chunk.heading} ${chunk.content}`),tokens:tokensFor(`${doc.title} ${doc.title} ${chunk.heading} ${chunk.content}`,language)}))
  chunks.push(...docChunks)
  for(const question of doc.questions){
   const questionTokens=tokensFor(question,language)
   let best=docChunks[0]
   for(const chunk of docChunks.slice(1))if(overlap(questionTokens,chunk.tokens)>overlap(questionTokens,best.tokens))best=chunk
   questions.push({key:`${doc.id}#q${questions.length}`,chunkKey:best.key,docId:doc.id,title:doc.title,text:question,category:doc.category,language,source:doc.source,normalized:normalize(question),tokens:questionTokens,weight:2.2})
  }
  // The Q&A banks in the article body are also retrieval entries. This makes
  // exact user phrasings score much higher than a generic heading match.
  const qaPattern=/^###\s+(?:Q\d+\.|မေး\s*[\d\u1040-\u1049]+[:：]?|[\d\u1040-\u1049]+[.။])\s*(.+)$/gm
  const matches=[...body.matchAll(qaPattern)]
  const seen=new Set(doc.questions.map(question=>normalize(question)))
  for(let i=0;i<matches.length;i++){
   const match=matches[i],text=match[1].trim(),key=normalize(text)
   if(!text||seen.has(key))continue
   seen.add(key)
   const start=(match.index||0)+match[0].length,end=i+1<matches.length?matches[i+1].index:body.length
   const answer=body.slice(start,end).replace(/^[-*]\s*/,'').trim().slice(0,500)
   const searchable=`${text} ${answer}`.slice(0,900)
   const tokens=tokensFor(searchable,language)
   let best=docChunks[0]
   for(const chunk of docChunks.slice(1))if(overlap(tokens,chunk.tokens)>overlap(tokens,best.tokens))best=chunk
   questions.push({key:`${doc.id}#bq${questions.length}`,chunkKey:best.key,docId:doc.id,title:doc.title,text,category:doc.category,language,source:doc.source,normalized:normalize(text),tokens,weight:2.2})
  }
 }
 const items=[...chunks.map(chunk=>({...chunk,chunkKey:chunk.key,type:'chunk',weight:1})),...questions.map(question=>({...question,type:'question'}))]
 const postings=new Map()
 items.forEach((item,index)=>{
  for(const token of new Set(item.tokens)){
   if(!postings.has(token))postings.set(token,new Map())
   postings.get(token).set(index,(postings.get(token).get(index)||0)+item.weight)
  }
 })
 const byKey=new Map(chunks.map(chunk=>[chunk.key,chunk]))
 return {root:directory,documents,chunks,questions,items,postings,byKey,synonyms:await loadSynonyms(directory),warnings,loaded_at:new Date().toISOString()}
}

let current=null,loading=null
export async function ensureKnowledgeBase(options={}){
 if(current)return current
 if(loading)return loading
 loading=loadKnowledgeBase(options).then(result=>{current=result;if(result.warnings.length)console.warn('Knowledge base warnings:',result.warnings.slice(0,10));console.log(`Knowledge base loaded: ${result.documents.length} documents, ${result.chunks.length} chunks, ${result.questions.length} questions`);return result}).catch(error=>{console.error('Knowledge base failed to load:',error.message);current={root:null,documents:[],chunks:[],questions:[],items:[],postings:new Map(),byKey:new Map(),synonyms:[],warnings:[error.message],loaded_at:new Date().toISOString()};return current}).finally(()=>{loading=null})
 return loading
}
export async function reloadKnowledgeBase(options){current=null;return ensureKnowledgeBase(options)}
export function knowledgeBaseStatus(){
 return{ok:!!current&&current.documents.length>0,root:current?.root||null,documents:current?.documents.length||0,chunks:current?.chunks.length||0,questions:current?.questions.length||0,warnings:current?.warnings||[],loaded_at:current?.loaded_at||null}
}
function expandQuery(query,synonyms){
 let text=query
 for(const group of synonyms)if(group.some(term=>text.includes(term)))text+=' '+group.join(' ')
 return text
}
export function searchKnowledge(query,{language='my',category=null,limit=6}={}){
 if(!current||!current.documents.length)return []
 const normalized=normalize(query)
 if(!normalized)return []
 const expanded=expandQuery(normalized,current.synonyms)
 const queryTokens=tokensFor(expanded,language)
 if(!queryTokens.length)return []
 const scores=new Map(),matchedQuestion=new Map()
 for(const token of queryTokens){
  const posting=current.postings.get(token);if(!posting)continue
  const idf=Math.log(1+current.items.length/posting.size)
  for(const [index,weight] of posting){
   const item=current.items[index]
   if(item.language!==language)continue
   if(category&&item.category!==category)continue
   scores.set(item.chunkKey,(scores.get(item.chunkKey)||0)+idf*weight)
   if(item.type==='question'&&normalized.length>=3){
    if(item.normalized===normalized){scores.set(item.chunkKey,(scores.get(item.chunkKey)||0)+30);matchedQuestion.set(item.chunkKey,item.text)}
    else if(item.normalized.includes(normalized)){scores.set(item.chunkKey,(scores.get(item.chunkKey)||0)+12);matchedQuestion.set(item.chunkKey,item.text)}
   }
  }
 }
 for(const [key,score] of scores){
  const chunk=current.byKey.get(key);if(!chunk)continue
  if(normalized.length>=4&&chunk.normalized.includes(normalized))scores.set(key,score+20)
  if(normalized.length>=4&&normalize(chunk.heading).includes(normalized))scores.set(key,scores.get(key)+15)
 }
 return [...scores.entries()].map(([key,score])=>{const chunk=current.byKey.get(key);return{...chunk,score,confidence:Math.min(0.95,0.2+Math.log1p(score)/10),matched_question:matchedQuestion.get(key)||null}}).filter(item=>item.score>0).sort((a,b)=>b.score-a.score).slice(0,Math.max(1,Math.min(20,limit)))
}
