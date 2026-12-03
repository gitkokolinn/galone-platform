import test from 'node:test'
import assert from 'node:assert/strict'
import {aiProviderConfig,aiProviderStatus,chatCompletion,parseJsonContent} from '../src/services/ai/providers.js'

const messages=[{role:'system',content:'Return json only'},{role:'user',content:'hello'}]
const openAIFetch=body=>({
  ok:true,status:200,
  json:async()=>({choices:[{finish_reason:'stop',message:{content:JSON.stringify(body)}}],usage:{prompt_tokens:10,completion_tokens:5}})
})

test('provider configuration defaults to DeepSeek and exposes readiness', () => {
  const deepseek=aiProviderConfig({AI_PROVIDER:'deepseek',DEEPSEEK_API_KEY:'test-key'})
  assert.equal(deepseek.provider,'deepseek')
  assert.equal(deepseek.model,'deepseek-chat')
  assert.equal(deepseek.configured,true)
  const status=aiProviderStatus({AI_PROVIDER:'deepseek',DEEPSEEK_API_KEY:'test-key'})
  assert.equal(status.provider,'deepseek')
  assert.equal(status.configured,true)
  assert.deepEqual(status.providers.map(item=>item.id).sort(),['deepseek','gemini','openai'])
})

test('DeepSeek is called through the OpenAI-compatible endpoint and returns JSON', async () => {
  let call
  const result=await chatCompletion({
    messages,json:true,
    config:{provider:'deepseek',model:'deepseek-chat',key:'test-key',configured:true,timeoutMs:1000},
    fetcher:async (url,init)=>{call={url,body:JSON.parse(init.body)};return openAIFetch({reply:'ok',handoff:false,confidence:0.9})}
  })
  assert.match(call.url,/^https:\/\/api\.deepseek\.com\/chat\/completions$/)
  assert.equal(call.body.model,'deepseek-chat')
  assert.equal(call.body.messages.length,2)
  assert.equal(call.body.response_format.type,'json_object')
  assert.equal(result.json.reply,'ok')
  assert.equal(result.provider,'deepseek')
})

test('OpenAI uses its own endpoint when selected', async () => {
  let url
  const result=await chatCompletion({
    messages,json:false,
    config:{provider:'openai',model:'gpt-4.1-mini',key:'test-key',configured:true,timeoutMs:1000},
    fetcher:async value=>{url=value;return openAIFetch({reply:'ok'})}
  })
  assert.match(url,/^https:\/\/api\.openai\.com\/v1\/chat\/completions$/)
  assert.equal(result.text,'{"reply":"ok"}')
})

test('Gemini uses generateContent and extracts candidate text', async () => {
  let call
  const result=await chatCompletion({
    messages,json:true,
    config:{provider:'gemini',model:'gemini-2.0-flash',key:'test-key',configured:true,timeoutMs:1000},
    fetcher:async (url,init)=>{call={url,body:JSON.parse(init.body)};return{ok:true,status:200,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[{text:'{"reply":"ok","handoff":false,"confidence":0.8}'}]}}]})}}
  })
  assert.match(call.url,/generativelanguage\.googleapis\.com/)
  assert.equal(call.body.generationConfig.responseMimeType,'application/json')
  assert.equal(result.json.reply,'ok')
})

test('unconfigured providers fail closed and invalid JSON is rejected', async () => {
  await assert.rejects(()=>chatCompletion({messages,config:{provider:'deepseek',model:'deepseek-chat',key:'',configured:false,timeoutMs:1000}}),error=>error.code==='ai_provider_unconfigured')
  assert.throws(()=>parseJsonContent('not json'),error=>error.code==='ai_provider_unavailable')
  assert.deepEqual(parseJsonContent('```json\n{"a":1}\n```'),{a:1})
})
