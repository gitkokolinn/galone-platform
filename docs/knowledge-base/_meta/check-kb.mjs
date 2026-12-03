#!/usr/bin/env node
// Content check for the AI knowledge base. Run from the repo root:
//   node docs/knowledge-base/_meta/check-kb.mjs
import {readFile,readdir} from 'node:fs/promises'
import {resolve,relative} from 'node:path'
const root=resolve('docs/knowledge-base')
const languages=['my','ch']
const files=[]
for(const language of languages){
 const walk=async directory=>{
  for(const entry of await readdir(directory,{withFileTypes:true})){
   const path=resolve(directory,entry.name)
   if(entry.isDirectory())await walk(path)
   else if(entry.name.endsWith('.md'))files.push({path,language})
  }
 }
 await walk(resolve(root,language))
}
const byId=new Map(),errors=[],warnings=[]
for(const {path,language} of files){
 const text=await readFile(path,'utf8'),lines=text.split(/\r?\n/).length
 const front=/^---\r?\n([\s\S]*?)\r?\n---/.exec(text)
 if(!front){errors.push(`${relative(root,path)}: missing front matter`);continue}
 const id=/^id:\s*(.+)$/m.exec(front[1])?.[1]?.trim()
 const status=/^status:\s*(.+)$/m.exec(front[1])?.[1]?.trim()
 const version=/^version:\s*(.+)$/m.exec(front[1])?.[1]?.trim()
 const declaredLanguage=/^language:\s*(.+)$/m.exec(front[1])?.[1]?.trim()
 if(!id)errors.push(`${relative(root,path)}: missing id`)
 if(status!=='published')errors.push(`${relative(root,path)}: status is ${status}`)
 if(Number(version)<2)warnings.push(`${relative(root,path)}: version ${version}`)
 if(declaredLanguage!==language)errors.push(`${relative(root,path)}: language ${declaredLanguage} in ${language}`)
 if(lines<300)errors.push(`${relative(root,path)}: ${lines} lines (need 300)`)
 const questions=(text.match(/^###\s+(?:Q|မေး)/gmu)||[]).length
 if(questions&&questions<40)warnings.push(`${relative(root,path)}: only ${questions} Q&A headings`)
 if(id){if(!byId.has(id))byId.set(id,new Set());byId.get(id).add(language)}
 console.log(`${String(lines).padStart(3)}  ${relative(root,path)}  ${questions?`(${questions} Q&A)`:''}`)
}
for(const [id,languages] of byId)if(languages.size!==2)errors.push(`id ${id}: only ${[...languages].join(',')}`)
if(warnings.length)console.warn('\nWarnings:\n'+warnings.join('\n'))
if(errors.length){console.error('\nErrors:\n'+errors.join('\n'));process.exit(1)}
console.log(`\nOK: ${files.length} files, ${byId.size} IDs, every file >= 300 lines.`)
