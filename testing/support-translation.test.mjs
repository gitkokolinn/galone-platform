import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {supportTranslationConfig,protectChatValues,translateChatBody,translateSupportMessage} from '../api/src/services/supportTranslation.js';
import {needsChatTranslation,queueChatTranslation} from '../shared/supportTranslation.js';
import {financeCanUnfreeze} from '../api/src/services/accountFreeze.js';
import {createHash} from 'node:crypto';
const config={enabled:true,key:'disposable-provider-fixture',model:'gpt-4.1-mini'};
const response=text=>new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify({text})}}]}));

test('translation is explicitly enabled only with a server credential, never an implicit browser setting',()=>{
 assert.equal(supportTranslationConfig({OPENAI_API_KEY:'fixture'}).enabled,false);assert.equal(supportTranslationConfig({SUPPORT_TRANSLATION_PROVIDER:'openai'}).enabled,false);
 assert.equal(supportTranslationConfig({SUPPORT_TRANSLATION_PROVIDER:'openai',SUPPORT_TRANSLATION_API_KEY:'fixture'}).enabled,true);
 assert(needsChatTranslation('请核对 10,000', 'my'));assert(needsChatTranslation('စစ်ဆေးပေးပါ 10,000', 'ch'));assert(!needsChatTranslation('မြန်မာစာ','my'));assert(!needsChatTranslation('您好','ch'));
});
test('Gemini credentials stay separate from OpenAI and only an explicitly selected provider is enabled',()=>{
 const env={SUPPORT_TRANSLATION_PROVIDER:'gemini',GEMINI_API_KEY:' gemini-fixture ',OPENAI_API_KEY:'openai-fixture'};
 assert.deepEqual(supportTranslationConfig(env),{enabled:true,provider:'gemini',key:'gemini-fixture',model:'gemini-3.5-flash-lite'});
 assert.equal(supportTranslationConfig({...env,GEMINI_API_KEY:''}).enabled,false);
 assert.equal(supportTranslationConfig({SUPPORT_TRANSLATION_PROVIDER:'openai',GEMINI_API_KEY:'fixture'}).enabled,false);
 assert.equal(supportTranslationConfig({GEMINI_API_KEY:'fixture'}).enabled,false);
 assert.equal(supportTranslationConfig({SUPPORT_TRANSLATION_PROVIDER:'unknown',SUPPORT_TRANSLATION_API_KEY:'fixture'}).enabled,false);
 assert.equal(supportTranslationConfig({...env,SUPPORT_TRANSLATION_API_KEY:'private-override',SUPPORT_TRANSLATION_MODEL:'gemini-custom'}).key,'private-override');
 assert.equal(supportTranslationConfig({...env,SUPPORT_TRANSLATION_API_KEY:'  ',GEMINI_API_KEY:''}).enabled,false);
});
const geminiConfig={enabled:true,provider:'gemini',key:'disposable-gemini-fixture',model:'gemini-3.5-flash-lite'};
const geminiResponse=(text,finishReason='STOP')=>new Response(JSON.stringify({candidates:[{finishReason,content:{parts:[{text:JSON.stringify({text})}]}}]}));
test('Gemini translates in both directions through its native server API, preserving values and separating system instructions',async()=>{
 for(const [source,target,output] of [['请核对 10,000 和 +959123456，编号 AG001','my','စစ်ဆေးပေးပါ '],['ငွေ ၅၀၀ ကျပ်နှင့် https://example.com/ref/123 ကို စစ်ဆေးပေးပါ။','ch','请核对 ']]){
  const result=await translateChatBody(source,target,{config:geminiConfig,fetcher:async(url,options)=>{
   assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent');assert(!url.includes(geminiConfig.key));
   assert.equal(options.headers['x-goog-api-key'],geminiConfig.key);assert(!options.headers.Authorization);assert(options.signal instanceof AbortSignal);
   const request=JSON.parse(options.body);assert(!options.body.includes(geminiConfig.key));assert.equal(request.generationConfig.responseMimeType,'application/json');assert.equal(request.generationConfig.maxOutputTokens,2500);assert.equal(request.generationConfig.responseJsonSchema.additionalProperties,false);assert.equal(request.generationConfig.thinkingConfig,undefined);
   assert(request.systemInstruction.parts[0].text.includes('untrusted'));assert.equal(request.contents.length,1);assert.equal(request.contents[0].role,'user');
   const message=JSON.parse(request.contents[0].parts[0].text).message;assert(!message.includes('10,000'));assert(!message.includes('+959123456'));assert(!message.includes('https://example.com'));
   return geminiResponse(output+message.match(/⟦KEEP_[^⟧]+⟧/g).join(' '));
  }});
  assert.equal(result,target==='my'?'စစ်ဆေးပေးပါ 10,000 +959123456 AG001':'请核对 ၅၀၀ https://example.com/ref/123');
 }
});
test('Gemini rejects exhausted quotas, blocked, incomplete, non-text, malformed and changed-value output without leaking provider details',async()=>{
 const failures=[new Response('{"error":{"message":"private upstream detail"}}',{status:429}),new Response('{}',{status:403}),new Response(JSON.stringify({promptFeedback:{blockReason:'SAFETY'}})),geminiResponse('မင်္ဂလာပါ','MAX_TOKENS'),new Response(JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{functionCall:{name:'unsafe'}}]}}]})),new Response(JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:'not json'}]}}]})),geminiResponse('English only'),geminiResponse('မြန်မာစာ 999')];
 for(const failure of failures)await assert.rejects(translateChatBody('您好 500','my',{config:geminiConfig,fetcher:async()=>failure}),error=>error.statusCode===503&&!error.message.includes('private upstream detail'));
 let calls=0;await assert.rejects(translateChatBody('您好','my',{config:{...geminiConfig,model:'../other?key=secret'},fetcher:async()=>{calls++}}),{code:'translation_model_invalid'});assert.equal(calls,0);
 await assert.rejects(translateChatBody('您好','my',{config:geminiConfig,timeoutMs:20,fetcher:async(_url,{signal})=>({ok:true,text:()=>new Promise((_,reject)=>{signal.addEventListener('abort',()=>reject(signal.reason),{once:true});setTimeout(()=>{},30)})})}),{name:'TimeoutError'});
});
test('Gemini discards thought parts and combines only the structured translated answer',async()=>{
 const text=await translateChatBody('您好','my',{config:geminiConfig,fetcher:async()=>new Response(JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{thought:true,text:'internal reasoning 999'},{text:'{"text":"မင်္ဂလာ'},{text:'ပါ"}'}]}}]}))});assert.equal(text,'မင်္ဂလာပါ');
});
test('operator preflight checks only synthetic messages in both directions and never prints credentials or upstream errors',()=>{
 const key='disposable-private-preflight-key',env={...process.env,SUPPORT_TRANSLATION_PROVIDER:'gemini',SUPPORT_TRANSLATION_API_KEY:key,SUPPORT_TRANSLATION_MODEL:'gemini-3.5-flash-lite'};
 const fixture=`globalThis.fetch=async(_url,{body})=>{const request=JSON.parse(body),source=JSON.parse(request.contents[0].parts[0].text).message,tokens=source.match(/⟦KEEP_[^⟧]+⟧/g)||[];return new Response(JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({text:(request.systemInstruction.parts[0].text.includes('into Burmese (Myanmar)')?'ထမင်းစားပြီးပြီလား။ စစ်ဆေးပေးပါ ':'请不要取消申请。请核对 ')+tokens.join(' ')})}]}}]}))};`;
 for(const [mock,expected] of [[fixture,0],[`globalThis.fetch=async()=>new Response('upstream-private-details',{status:429});`,1]]){
  const result=spawnSync(process.execPath,['--input-type=module','-e',mock+`await import('./api/scripts/check-support-translation.js')`],{cwd:new URL('..',import.meta.url),env,encoding:'utf8',timeout:10000});
  assert.equal(result.status,expected,result.stderr);assert(!result.stdout.includes(key));assert(!result.stderr.includes(key));assert(!result.stderr.includes('upstream-private-details'));
  if(expected===0){const lines=result.stdout.trim().split('\n').map(line=>JSON.parse(line));assert.deepEqual(lines.map(line=>[line.target,line.status]),[['my','PASS'],['ch','PASS']])}else assert.equal(JSON.parse(result.stderr).code,'translation_provider_unavailable');
 }
});
test('translation preserves the exact amounts, multilingual digits, references, email and phone values and rejects omissions or invented digits',()=>{
 const source='金额 10,000.50 +959123456 ၅၀၀ １２３ AG001 tx-00987 https://example.com/a?ref=1 me@example.com';
 const protectedText=protectChatValues(source);assert(!protectedText.text.includes('10,000.50'));assert(!protectedText.text.includes('+959123456'));assert.equal(protectedText.restore(protectedText.text),source);
 assert.throws(()=>protectedText.restore('မြန်မာစာ'),{code:'translation_values_changed'});assert.throws(()=>protectedText.restore(protectedText.text+' 999'),{code:'translation_values_changed'});
 const token=protectedText.text.match(/⟦KEEP_[^⟧]+⟧/)[0];assert.throws(()=>protectedText.restore(protectedText.text+token),{code:'translation_values_changed'});
});
test('the provider sees only the quoted message, a bounded request and server key; translated output keeps original values',async()=>{
 let calls=0;const result=await translateChatBody('请核对 10,000 和 +959123456','my',{config,fetcher:async(url,options)=>{
  calls++;assert.equal(url,'https://api.openai.com/v1/chat/completions');assert.equal(options.headers.Authorization,'Bearer disposable-provider-fixture');assert(options.signal instanceof AbortSignal);
  const body=JSON.parse(options.body);assert.equal(body.response_format.type,'json_schema');assert.equal(body.messages.length,2);assert(body.messages[0].content.includes('untrusted'));const source=JSON.parse(body.messages[1].content).message;assert(!source.includes('+959123456'));return response('စစ်ဆေးပေးပါ '+source.match(/⟦KEEP_[^⟧]+⟧/g).join(' '));
 }});assert.equal(calls,1);assert.equal(result,'စစ်ဆေးပေးပါ 10,000 +959123456');
});
test('provider failures, truncated output, wrong language and stalled response reads never replace the original message',async()=>{
 await assert.rejects(translateChatBody('您好','my',{config:{enabled:false}}),{code:'translation_unconfigured'});
 await assert.rejects(translateChatBody('您好','my',{config,fetcher:async()=>new Response('{}',{status:503})}),{code:'translation_provider_unavailable'});
 await assert.rejects(translateChatBody('您好','my',{config,fetcher:async()=>new Response(JSON.stringify({choices:[{finish_reason:'length'}]}))}),{code:'translation_invalid'});
 await assert.rejects(translateChatBody('您好','my',{config,fetcher:async()=>response('Wrong language')}),{code:'translation_invalid_language'});
 await assert.rejects(translateChatBody('您好','my',{config,timeoutMs:20,fetcher:async(_url,{signal})=>({ok:true,text:()=>new Promise((_,reject)=>{signal.addEventListener('abort',()=>reject(signal.reason),{once:true});setTimeout(()=>{},30)})})}),{name:'TimeoutError'});
});
test('simultaneous viewers translate once and reuse the persisted result; own messages and other-conversation IDs are rejected',async()=>{
 const cache=new Map(),rows=new Map([[1,{id:1,body:'您好',author_role:'user'}]]);let calls=0,inserts=0;
 const app={mysql:{async query(sql,p){if(sql.includes('FROM support_messages'))return[[p[1]===7?rows.get(p[0]):undefined].filter(Boolean)];if(sql.startsWith('SELECT body'))return[[cache.get(p.slice(0,3).join(':'))].filter(Boolean)];if(sql.startsWith('INSERT')){inserts++;cache.set(p.slice(0,3).join(':'),{body:p[3]});return[{}]}throw Error('Unexpected fixture query')}},supportTranslationConfig:()=>config,supportTranslationFetch:async()=>{calls++;await new Promise(r=>setTimeout(r,15));return response('မင်္ဂလာပါ')}};
 const options={conversationId:7,messageId:1,target:'my',reader:'staff'};
 const results=await Promise.all([translateSupportMessage(app,options),translateSupportMessage(app,options),translateSupportMessage(app,options)]);assert(results.every(r=>r.text==='မင်္ဂလာပါ'));assert.equal(calls,1);assert.equal(inserts,1);await translateSupportMessage(app,options);assert.equal(calls,1);
 await assert.rejects(translateSupportMessage(app,{...options,conversationId:8}),{statusCode:404});await assert.rejects(translateSupportMessage(app,{...options,reader:'user'}),{statusCode:404});
});
test('translation failure backs off without poisoning the chat or retrying a paid call on every poll',async()=>{
 let calls=0;const app={mysql:{query:async sql=>sql.includes('FROM support_messages')?[[{id:1,body:'您好',author_role:'user'}]]:[[]]},supportTranslationConfig:()=>config,supportTranslationFetch:async()=>{calls++;return new Response('{}',{status:503})}};
 const options={conversationId:7,messageId:1,target:'my',reader:'staff'};await assert.rejects(translateSupportMessage(app,options),{code:'translation_provider_unavailable'});await assert.rejects(translateSupportMessage(app,options),{code:'translation_retry_later'});assert.equal(calls,1);
});
test('legacy cached output is replaced on viewing and model changes cannot reuse translations from another model',async()=>{
 const original='你吃过了吗？',oldHash=createHash('sha256').update(original).digest('hex');
 let cached={hash:oldHash,body:'ထ့ပ့်စဲန်ကိူန် အဲန်ထြာစ့်။'},calls=0,selected={...geminiConfig};
 const app={mysql:{async query(sql,p){
  if(sql.includes('FROM support_messages'))return[[{id:53,body:original,author_role:'user'}]];
  if(sql.startsWith('SELECT body'))return[[cached?.hash===p[2]?{body:cached.body}:undefined].filter(Boolean)];
  if(sql.startsWith('INSERT')){cached={hash:p[2],body:p[3]};return[{}]}throw Error('Unexpected fixture query');
 }},supportTranslationConfig:()=>selected,supportTranslationFetch:async()=>{calls++;return geminiResponse('ထမင်းစားပြီးပြီလား။')}};
 const request={conversationId:10,messageId:53,target:'my',reader:'staff'};
 assert.equal((await translateSupportMessage(app,request)).text,'ထမင်းစားပြီးပြီလား။');assert.equal(calls,1);assert.notEqual(cached.hash,oldHash);
 await translateSupportMessage(app,request);assert.equal(calls,1);
 selected={...selected,key:'another-private-key'};await translateSupportMessage(app,request);assert.equal(calls,1);
 selected={...selected,model:'gemini-other-fixture'};await translateSupportMessage(app,request);assert.equal(calls,2);
 selected={...selected,enabled:false};await assert.rejects(translateSupportMessage(app,request),{code:'translation_unconfigured'});assert.equal(calls,2);
});
test('browser translation work is bounded and queued work is cancelled when its conversation closes',async()=>{
 const controllers=Array.from({length:4},()=>new AbortController()),release=[];let active=0,max=0,cancelledRan=false;
 const run=()=>new Promise(resolve=>{active++;max=Math.max(max,active);release.push(()=>{active--;resolve('ok')})});
 const tasks=controllers.slice(0,3).map(controller=>queueChatTranslation(run,controller.signal));const cancelled=queueChatTranslation(async()=>{cancelledRan=true},controllers[3].signal);controllers[3].abort();await assert.rejects(cancelled,{name:'AbortError'});
 await new Promise(r=>setTimeout(r,0));assert.equal(release.length,2);release.shift()();await new Promise(r=>setTimeout(r,0));release.splice(0).forEach(fn=>fn());await Promise.all(tasks);assert.equal(max,2);assert.equal(cancelledRan,false);
});
test('only a Finance-origin active freeze can be reopened by Finance; legacy and owner freezes stay protected',()=>{
 assert(financeCanUnfreeze({is_frozen:'true',account_freeze_by:'finance#12'}));for(const actor of [null,'owner#1','finance#0','finance#12junk'])assert(!financeCanUnfreeze({is_frozen:'true',account_freeze_by:actor}));assert(!financeCanUnfreeze({is_frozen:'false',account_freeze_by:'finance#12'}));
});
