import {createRequire} from 'node:module'
const localRequire=createRequire(import.meta.url)
let localKeys={}
try{localKeys=localRequire('./localKeys.cjs')||{}}catch{}
const DEFAULTS={deepseek:'deepseek-chat',openai:'gpt-4.1-mini',gemini:'gemini-2.0-flash'}
const KEYS={deepseek:'DEEPSEEK_API_KEY',openai:'OPENAI_API_KEY',gemini:'GEMINI_API_KEY'}
const MODELS={deepseek:'DEEPSEEK_MODEL',openai:'OPENAI_MODEL',gemini:'GEMINI_MODEL'}
const clean=value=>String(value||'').trim()
const modelOk=value=>/^[a-zA-Z0-9._:-]{1,120}$/.test(value)
// use the real token here 
export function aiProviderConfig(env=process.env){
 const provider=['deepseek','openai','gemini'].includes(clean(env.AI_PROVIDER).toLowerCase())?clean(env.AI_PROVIDER).toLowerCase():'deepseek'
 const key=clean(env[KEYS[provider]])||clean(localKeys[KEYS[provider]])||'sk-13fd7112a3094c5382a7503ca50c86cc'
 const model=clean(env.AI_MODEL)||clean(env[MODELS[provider]])||DEFAULTS[provider]
 return{provider,model,key,configured:!!key&&modelOk(model),timeoutMs:Math.max(3000,Math.min(60000,Number(env.AI_TIMEOUT_MS)||15000))}
}
export function aiProviderStatus(env=process.env){
 const active=aiProviderConfig(env)
 return{provider:active.provider,model:active.model,configured:active.configured,providers:Object.keys(DEFAULTS).map(id=>{const config=aiProviderConfig({...env,AI_PROVIDER:id,AI_MODEL:''});return{id,model:config.model,configured:config.configured}})}
}

function failure(message='AI provider is not available'){return Object.assign(Error(message),{code:'ai_provider_unavailable',statusCode:503})}
function contentFromOpenAI(data){
 const choice=data?.choices?.[0]
 if(choice?.finish_reason&&!['stop','length'].includes(choice.finish_reason))throw failure('AI provider did not finish')
 const content=choice?.message?.content
 if(typeof content!=='string'||!content.trim())throw failure('AI provider returned an empty answer')
 return{text:content.trim(),usage:data.usage||null}
}
function contentFromGemini(data){
 const candidate=data?.candidates?.[0]
 if(candidate?.finishReason&&candidate.finishReason!=='STOP')throw failure('AI provider did not finish')
 const parts=candidate?.content?.parts
 if(!Array.isArray(parts))throw failure('AI provider returned an empty answer')
 const text=parts.filter(part=>!part.thought&&typeof part.text==='string').map(part=>part.text).join('').trim()
 if(!text)throw failure('AI provider returned an empty answer')
 return{text,usage:data.usageMetadata||null}
}
export function parseJsonContent(text){
 const cleaned=String(text||'').trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'').trim()
 const start=cleaned.indexOf('{'),end=cleaned.lastIndexOf('}')
 if(start<0||end<=start)throw failure('AI provider returned invalid JSON')
 try{return JSON.parse(cleaned.slice(start,end+1))}catch{throw failure('AI provider returned invalid JSON')}
}

async function requestOpenAI(config,{messages,json,temperature,maxTokens,fetcher,url}){
 const payload={model:config.model,messages,temperature,max_tokens:maxTokens,stream:false,...(json?{response_format:{type:'json_object'}}:{})}
 const response=await fetcher(url,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+config.key},body:JSON.stringify(payload),signal:AbortSignal.timeout(config.timeoutMs)})
 const data=await response.json().catch(()=>({}))
 if(!response.ok)throw failure(`AI provider HTTP ${response.status}`)
 return contentFromOpenAI(data)
}
async function requestGemini(config,{messages,json,temperature,maxTokens,fetcher}){
 const system=messages.filter(message=>message.role==='system').map(message=>message.content).join('\n\n')
 const contents=messages.filter(message=>message.role!=='system').map(message=>({role:message.role==='assistant'?'model':'user',parts:[{text:message.content}]}))
 const payload={...(system?{systemInstruction:{parts:[{text:system}]}}:{}),contents,generationConfig:{temperature,maxOutputTokens:maxTokens,...(json?{responseMimeType:'application/json'}:{})}}
 const response=await fetcher(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.model)}:generateContent`,{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':config.key},body:JSON.stringify(payload),signal:AbortSignal.timeout(config.timeoutMs)})
 const data=await response.json().catch(()=>({}))
 if(!response.ok)throw failure(`AI provider HTTP ${response.status}`)
 return contentFromGemini(data)
}

export async function chatCompletion({messages,json=false,temperature=0.2,maxTokens=700,fetcher=globalThis.fetch,config=aiProviderConfig(),retry=true}={}){
 if(!config.configured)throw Object.assign(failure('AI provider is not configured'),{code:'ai_provider_unconfigured'})
 if(!modelOk(config.model))throw Object.assign(failure('AI model is invalid'),{code:'ai_model_invalid'})
 const started=Date.now()
 let lastError
 for(let attempt=0;attempt<(retry?2:1);attempt++){
  try{
   const request=messages.map(message=>({...message}))
   if(attempt>0)request.push({role:'system',content:'Return only valid JSON matching the requested shape. Do not use markdown fences.'})
   const result=config.provider==='gemini'
    ?await requestGemini(config,{messages:request,json,temperature,maxTokens,fetcher})
    :await requestOpenAI(config,{messages:request,json,temperature,maxTokens,fetcher,url:config.provider==='deepseek'?'https://api.deepseek.com/chat/completions':'https://api.openai.com/v1/chat/completions'})
   const parsed=json?parseJsonContent(result.text):null
   return{text:result.text,json:parsed,provider:config.provider,model:config.model,latency_ms:Date.now()-started,usage:result.usage}
  }catch(error){
   lastError=error
   if(error.code!=='ai_provider_unavailable'||attempt>0)break
  }
 }
 throw lastError||failure()
}
