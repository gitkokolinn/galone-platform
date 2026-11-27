import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,stat,writeFile,rename} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID,createCipheriv,createDecipheriv,hkdfSync,randomBytes} from 'node:crypto';
import {createRequire} from 'node:module';
import {spawnSync} from 'node:child_process';
import {createSupportTranslationSettings} from '../api/src/services/supportTranslationSettings.js';
import {chatHistory} from '../api/src/services/supportChat.js';
import {translationSettingsRequest,translationSettingsSnapshot} from '../admin/src/lib/translationSettings.js';
import {MAX_TRANSLATION_KEY_LENGTH,normalizeTranslationKey,validTranslationKey,googleTranslationKey} from '../shared/supportTranslationKey.js';
import {LEGACY_GEMINI_TRANSLATION_MODEL,GEMINI_TRANSLATION_MODEL} from '../shared/supportTranslationPolicy.js';

const secret='isolated-translation-settings-secret-at-least-32',apiKey='disposable_gemini_key_fixture_20261127';
const intent=(revision=0,api_key=apiKey)=>({request_id:randomUUID(),revision,api_key});
function providerFixture(){
 const calls=[];
 const fetcher=async(url,options)=>{
  const request=JSON.parse(options.body),source=JSON.parse(request.contents[0].parts[0].text).message;
  calls.push({url,request,headers:options.headers});
  assert(source.includes('AG001')===false);assert(source.includes('10,000')===false);
  const text=(request.systemInstruction.parts[0].text.includes('into Burmese (Myanmar)')?'ထမင်းစားပြီးပြီလား။ စစ်ဆေးပေးပါ ':'请不要取消申请。请核对 ')+(source.match(/⟦KEEP_[^⟧]+⟧/g)||[]).join(' ');
  return new Response(JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({text})}]}}]}));
 };
 return {calls,fetcher};
}
async function temporary(run){const directory=await mkdtemp(join(tmpdir(),'galone-translation-settings-'));try{return await run(directory)}finally{await rm(directory,{recursive:true,force:true})}}
const create=(directory,options={})=>createSupportTranslationSettings({directory,secret,env:{},...options});

test('shared credential validation accepts opaque AQ authorization keys, padding, long values and copied wrappers without changing their bytes',()=>{
 const old='AIza'+'a'.repeat(35),auth='AQ.'+'Ab_9-'.repeat(180)+'.signed+/=';
 for(const key of [old,auth]){assert(validTranslationKey(key));assert.equal(googleTranslationKey(key),key);assert.equal(normalizeTranslationKey('  "'+key+'"  '),key);assert.equal(normalizeTranslationKey("  '"+key+"'  "),key)}
 assert(auth.length>512);assert(validTranslationKey('AQ.'+'x'.repeat(MAX_TRANSLATION_KEY_LENGTH-3)));
 for(const key of ['',auth+'\r\nInjected: value','AQ. key with spaces inside',auth+'\u200b','မြန်မာစာ'.repeat(20),'x'.repeat(MAX_TRANSLATION_KEY_LENGTH+1)])assert(!validTranslationKey(key));
 assert.equal(googleTranslationKey('sk-other-provider-private-key'),'');
});

test('a long AQ key reaches native Google headers byte-for-byte and survives encrypted reload',async()=>temporary(async directory=>{
 const auth='AQ.'+'Ab_9-'.repeat(180)+'.signed+/=',fixture=providerFixture(),controller=await create(directory,fixture);
 const status=await controller.connect(intent(0,'  "'+auth+'"  '),7);assert.equal(status.enabled,true);assert.equal(controller.config().key,auth);assert.equal(fixture.calls.length,2);
 for(const call of fixture.calls){assert.equal(call.headers['x-goog-api-key'],auth);assert.equal(call.headers.Authorization,undefined);assert(!call.url.includes(auth));assert(!JSON.stringify(call.request).includes(auth))}
 assert(!JSON.stringify(status).includes(auth));assert(!(await readFile(join(directory,'settings.enc.json'),'utf8')).includes(auth));
 assert.equal((await create(directory)).config().key,auth);
}));

test('an edited runtime root cannot initialize an empty database while the managed persistent runtime exists',async()=>temporary(async directory=>{
 const source=await readFile(new URL('../preview/start.sh',import.meta.url),'utf8');
 // Execute the actual startup prefix, substituting an isolated managed mount.
 // Stop before its first mkdir/database action. No database is initialized.
 const prefix=source.slice(0,source.indexOf('mkdir -p "$runtime_root"')).replaceAll('/data',directory);
 await writeFile(join(directory,'.preview-runtime.env'),'isolated marker');
 for(const [selected,expected] of [[directory,0],[directory+'SUPPORT_TRANSLATION_PROVIDER=private-fixture',1],['/app',1]]){
  const result=spawnSync('bash',['-c',prefix],{env:{...process.env,TEST_DATA_ROOT:selected},encoding:'utf8'});assert.equal(result.status,expected);assert(!result.stderr.includes('private-fixture'));
 }
 await rm(join(directory,'.preview-runtime.env'));assert.equal(spawnSync('bash',['-c',prefix],{env:{...process.env,TEST_DATA_ROOT:directory},encoding:'utf8'}).status,0);
}));

test('settings status never exposes secrets, including a malformed environment provider that contains a pasted credential',async()=>temporary(async directory=>{
 const controller=await create(directory,{env:{SUPPORT_TRANSLATION_PROVIDER:'geminiSUPPORT_TRANSLATION_API_KEY='+apiKey,SUPPORT_TRANSLATION_API_KEY:apiKey}});
 const status=controller.status();assert.equal(status.provider,'off');assert.equal(status.enabled,false);assert(!JSON.stringify(status).includes(apiKey));assert.equal(status.key_present,true);
 assert.equal(translationSettingsSnapshot({...status,api_key:apiKey}).api_key,undefined);
}));
test('connect checks both synthetic directions, preserves values, encrypts private storage and restores the same setting after restart',async()=>temporary(async directory=>{
 const fixture=providerFixture(),controller=await create(directory,fixture),input=intent();
 assert.equal(controller.status().enabled,false);const result=await controller.connect(input,7);
 assert.equal(result.enabled,true);assert.equal(result.checking,false);assert.equal(result.revision,1);assert.equal(result.last_operation_id,input.request_id);assert.equal(fixture.calls.length,2);assert(!JSON.stringify(result).includes(apiKey));
 assert(fixture.calls.every(call=>call.headers['x-goog-api-key']===apiKey));assert(fixture.calls.every(call=>call.url==='https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent'));
 const file=join(directory,'settings.enc.json'),raw=await readFile(file,'utf8');assert(!raw.includes(apiKey));assert(!raw.includes('AG001'));assert.equal((await stat(file)).mode&0o777,0o600);assert.equal((await stat(directory)).mode&0o777,0o700);
 const restored=await create(directory,fixture);assert.equal(restored.config().key,apiKey);assert.equal(restored.status().enabled,true);
 assert.equal((await chatHistory({supportTranslationConfig:()=>restored.config(),supportSockets:new Set()},null)).translation_enabled,true);
}));
test('owner can test a unique existing Google key or a joined setting line without revealing or re-entering the credential',async()=>{
 for(const googleKey of ['AIza'+'a'.repeat(35),'AQ.'+'Ab_9-'.repeat(150)+'.signed+/=']){
 for(const env of [{SUPPORT_TRANSLATION_API_KEY:googleKey},{GEMINI_API_KEY:googleKey},{SUPPORT_TRANSLATION_PROVIDER:'geminiSUPPORT_TRANSLATION_API_KEY='+googleKey+'SUPPORT_TRANSLATION_MODEL=gemini-3.8-flash'}])await temporary(async directory=>{
  const fixture=providerFixture(),controller=await create(directory,{...fixture,env});assert.equal(controller.status().can_reuse_key,true);assert(!JSON.stringify(controller.status()).includes(googleKey));
  await controller.connect({revision:0,request_id:randomUUID(),use_existing_key:true},7);assert.equal(controller.config().key,googleKey);assert.equal(fixture.calls.length,2);
 });
 }
});
test('existing-key reuse does not select OpenAI credentials, unrelated secrets or ambiguous Google keys',async()=>{
 const googleKey='AIza'+'a'.repeat(35),other='AIza'+'b'.repeat(35);
 for(const env of [{SUPPORT_TRANSLATION_PROVIDER:'openai',SUPPORT_TRANSLATION_API_KEY:apiKey},{OPENAI_API_KEY:googleKey},{SUPPORT_TRANSLATION_API_KEY:googleKey,GEMINI_API_KEY:other},{SUPPORT_TRANSLATION_API_KEY:googleKey,GEMINI_API_KEY:'AQ.'+'b'.repeat(800)}])await temporary(async directory=>{
  const fixture=providerFixture(),controller=await create(directory,{...fixture,env});assert.equal(controller.status().can_reuse_key,false);await assert.rejects(controller.connect({revision:0,request_id:randomUUID(),use_existing_key:true},7),{code:'translation_key_invalid'});assert.equal(fixture.calls.length,0);
 });
});
test('durable operation receipts, in-flight deduplication and revision checks prevent repeated provider probes and stale changes',async()=>temporary(async directory=>{
 const fixture=providerFixture();let release;const gate=new Promise(resolve=>{release=resolve});
 const controller=await create(directory,{fetcher:async(...args)=>{await gate;return fixture.fetcher(...args)}}),input=intent();
 const first=controller.connect(input,7),second=controller.connect(input,7);assert.equal(controller.status().checking,true);
 await assert.rejects(controller.connect(intent(),7),{code:'translation_settings_busy'});release();await Promise.all([first,second]);assert.equal(fixture.calls.length,2);
 await controller.connect(input,7);assert.equal(fixture.calls.length,2);
 const restored=await create(directory,fixture);await restored.connect(input,7);assert.equal(fixture.calls.length,2);
 await assert.rejects(restored.connect({...input,api_key:apiKey+'_different'},7),{code:'translation_settings_conflict'});
 await assert.rejects(restored.disable(intent(0),7),{code:'translation_settings_conflict'});assert.equal(restored.status().enabled,true);
}));
test('quota, denied access, malformed output and timeout failures leave the last working key and settings untouched',async()=>temporary(async directory=>{
 const fixture=providerFixture(),working=await create(directory,fixture);await working.connect(intent(),7);
 const before=await readFile(join(directory,'settings.enc.json'),'utf8');
 for(const [fetcher,code] of [[async()=>new Response('{}',{status:429}),'translation_quota_exceeded'],[async()=>new Response('{}',{status:403}),'translation_access_denied'],[async()=>new Response(JSON.stringify({error:{message:'User location is not supported for the API use.'}}),{status:400}),'translation_region_unavailable'],[async()=>new Response('{"candidates":[]}'),'translation_invalid'],[async(_url,{signal})=>new Promise((_,reject)=>{signal.addEventListener('abort',()=>reject(signal.reason),{once:true});setTimeout(()=>{},30)}),'translation_timeout']]){
  const controller=await create(directory,{fetcher,probeTimeoutMs:20});await assert.rejects(controller.connect(intent(1,apiKey+'_new'),7),{code});assert.equal(controller.config().key,apiKey);assert.equal(controller.status().checking,false);assert.equal(await readFile(join(directory,'settings.enc.json'),'utf8'),before);
 }
}));
test('Myanmar-looking gibberish and a Chinese instruction with its negation removed cannot pass the connection smoke check',async()=>temporary(async directory=>{
 const working=await create(directory,providerFixture());await working.connect(intent(),7);const before=await readFile(join(directory,'settings.enc.json'),'utf8');
 for(const badTarget of ['my','ch']){
  const fixture=providerFixture(),fetcher=async(url,options)=>{
   const body=JSON.parse(options.body),isMyanmar=body.systemInstruction.parts[0].text.includes('into Burmese (Myanmar)');
   if(isMyanmar!==(badTarget==='my'))return fixture.fetcher(url,options);
   const tokens=JSON.parse(body.contents[0].parts[0].text).message.match(/⟦KEEP_[^⟧]+⟧/g)||[];
   const text=(isMyanmar?'ထ့ပ့်စဲန်ကိူန် အဲန်ထြာစ့်။ ':'请核对并取消申请 ')+tokens.join(' ');
   return new Response(JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({text})}]}}]}));
  };
  const controller=await create(directory,{fetcher});await assert.rejects(controller.connect(intent(1,apiKey+'_new'),7),{code:'translation_quality_failed'});
  assert.equal(await readFile(join(directory,'settings.enc.json'),'utf8'),before);assert.equal(controller.config().key,apiKey);
 }
}));
test('a saved legacy model remains readable and is upgraded only after the new model passes both probes',async()=>temporary(async directory=>{
 const fixture=providerFixture(),controller=await create(directory,fixture);await controller.connect(intent(),7);
 const file=join(directory,'settings.enc.json'),domain='galone-support-translation-settings-v1',v=JSON.parse(await readFile(file,'utf8'));
 const decipher=createDecipheriv('aes-256-gcm',hkdfSync('sha256',secret,Buffer.from(v.salt,'base64'),domain,32),Buffer.from(v.iv,'base64'));
 decipher.setAAD(Buffer.from(domain));decipher.setAuthTag(Buffer.from(v.tag,'base64'));
 const legacy=JSON.parse(Buffer.concat([decipher.update(Buffer.from(v.body,'base64')),decipher.final()]));legacy.config.model=LEGACY_GEMINI_TRANSLATION_MODEL;
 const salt=randomBytes(32),iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',hkdfSync('sha256',secret,salt,domain,32),iv);cipher.setAAD(Buffer.from(domain));
 const body=Buffer.concat([cipher.update(JSON.stringify(legacy)),cipher.final()]);
 await writeFile(file,JSON.stringify({version:1,salt:salt.toString('base64'),iv:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64'),body:body.toString('base64')}));
 const restored=await create(directory,fixture);assert.equal(restored.status().read_error,false);assert.equal(restored.status().model,LEGACY_GEMINI_TRANSLATION_MODEL);assert.equal(restored.config().key,apiKey);
 const failed=await create(directory,{fetcher:async()=>new Response('{}',{status:429})});await assert.rejects(failed.connect({request_id:randomUUID(),revision:1,use_existing_key:true},7),{code:'translation_quota_exceeded'});assert.equal(failed.config().model,LEGACY_GEMINI_TRANSLATION_MODEL);
 await restored.connect({request_id:randomUUID(),revision:1,use_existing_key:true},7);assert.equal(restored.config().model,GEMINI_TRANSLATION_MODEL);assert.equal(restored.status().revision,2);assert.equal((await create(directory)).config().model,GEMINI_TRANSLATION_MODEL);
}));
test('disabling persists immediately without provider calls and overrides an environment fallback until the owner reconnects',async()=>temporary(async directory=>{
 const fixture=providerFixture(),controller=await create(directory,fixture);await controller.connect(intent(),7);const calls=fixture.calls.length;
 const off=await controller.disable(intent(1),7);assert.equal(off.enabled,false);assert.equal(off.key_present,false);assert.equal(fixture.calls.length,calls);
 const restored=await create(directory,{env:{SUPPORT_TRANSLATION_PROVIDER:'openai',OPENAI_API_KEY:'environment-private-key'}});assert.equal(restored.status().enabled,false);assert.equal(restored.config().key,'');
 assert.equal((await chatHistory({supportTranslationConfig:()=>restored.config(),supportSockets:new Set()},null)).translation_enabled,false);
}));
test('storage failure cannot replace the active key, and unreadable encrypted settings fail closed instead of silently falling back',async()=>temporary(async directory=>{
 const fixture=providerFixture(),controller=await create(directory,fixture);await controller.connect(intent(),7);
 const moved=directory+'-saved';await rename(directory,moved);await writeFile(directory,'not a directory');
 try{await assert.rejects(controller.connect(intent(1,apiKey+'_new'),7),{code:'translation_storage_unavailable'});assert.equal(controller.config().key,apiKey)}finally{await rm(directory);await rename(moved,directory)}
 await writeFile(join(directory,'settings.enc.json'),'corrupted');
 const restored=await create(directory,{...fixture,env:{SUPPORT_TRANSLATION_PROVIDER:'openai',OPENAI_API_KEY:'environment-private-key'}});assert.equal(restored.status().read_error,true);assert.equal(restored.config().enabled,false);await restored.connect(intent(),7);assert.equal(restored.status().read_error,false);
}));
test('validation rejects malformed credentials and excessive probes without transmitting or persisting them',async()=>temporary(async directory=>{
 let calls=0;const controller=await create(directory,{fetcher:async()=>{calls++;return new Response('{}',{status:429})}});
 for(const key of ['',apiKey+'\nextra','PASTE YOUR KEY'])await assert.rejects(controller.connect(intent(0,key),7),{code:'translation_key_invalid'});assert.equal(calls,0);
 for(let n=0;n<6;n++)await assert.rejects(controller.connect(intent(),7),{code:'translation_quota_exceeded'});assert.equal(calls,12);
 await assert.rejects(controller.connect(intent(),7),{code:'translation_retry_later'});assert.equal(calls,12);
}));
test('client request helper excludes credentials from normalized status, errors, Redux-style action payloads and retry notices',async()=>{
 const fixture={enabled:true,provider:'gemini',model:'ignored-private-'+apiKey,key_present:true,can_reuse_key:true,revision:1,source:'dashboard',editable:true,read_error:false,checking:false,tested_at:new Date().toISOString(),last_operation_id:randomUUID(),api_key:apiKey};
 const result=await translationSettingsRequest({request:async()=>({data:fixture})});assert(!JSON.stringify(result).includes(apiKey));
 for(const error of [{message:apiKey,config:{data:{api_key:apiKey}}},{response:{status:429,data:{code:'translation_quota_exceeded',detail:apiKey}},config:{data:apiKey}}]){
  await assert.rejects(translationSettingsRequest({request:async()=>{throw error}},{action:'connect',body:{api_key:apiKey}}),safe=>!safe.message.includes(apiKey)&&!JSON.stringify(safe).includes(apiKey)&&!safe.config&&!safe.response);
 }
 await assert.rejects(translationSettingsRequest({request:async()=>{throw Error(apiKey)}}),{code:'translation_status_invalid',uncertain:false});
 await assert.rejects(translationSettingsRequest({request:async()=>({data:{api_key:apiKey}})},{action:'connect',body:{api_key:apiKey}}),{code:'translation_status_invalid',uncertain:true});
});

test('real admin JWT guards restrict key configuration to the owner; cookies alone cannot authorize a write',async()=>temporary(async directory=>{
 process.env.ADMIN_JWT_SECRET=secret;
 const require=createRequire(new URL('../api/package.json',import.meta.url)),Fastify=require('fastify'),cookie=require('@fastify/cookie'),jwt=require('jsonwebtoken');
 const [{default:auth},{default:routes}]=await Promise.all([import('../api/src/routes/api/admin/admin-auth.js'),import('../api/src/routes/api/admin/support-translation.js')]);
 const fixture=providerFixture(),controller=await create(directory,fixture),app=Fastify();
 app.decorate('mysql',{query:async(_sql,[id])=>[[{id,name:'Isolated admin',email:'fixture@example.invalid',role:id===1?'super_admin':'admin',is_active:1,session_version:1}]]});app.decorate('supportTranslationSettings',controller);
 await app.register(cookie);await app.register(auth);await app.register(routes,{prefix:'/api'});
 const token=id=>jwt.sign({admin_id:id,version:1,role:id===1?'super_admin':'admin'},secret,{algorithm:'HS256'}),url='/api/admin/support-translation';
 try{
  for(const method of ['GET','POST'])for(const [headers,expected] of [[{},401],[{authorization:'Bearer '+token(2)},403]]){
   const response=await app.inject({method,url:url+(method==='POST'?'/connect':''),headers,...(method==='POST'?{payload:intent()}:{})});assert.equal(response.statusCode,expected);
  }
  assert.equal(fixture.calls.length,0);
  const read=await app.inject({url,headers:{authorization:'Bearer '+token(1)}});assert.equal(read.statusCode,200);assert.equal(read.headers['cache-control'],'no-store');assert(!read.body.includes(apiKey));
  const cookieOnly=await app.inject({method:'POST',url:url+'/connect',headers:{cookie:'admin_token='+token(1)},payload:intent()});assert.equal(cookieOnly.statusCode,403);assert.equal(fixture.calls.length,0);
  const input=intent(),headers={authorization:'Bearer '+token(1)};
  const saved=await app.inject({method:'POST',url:url+'/connect',headers,payload:input});assert.equal(saved.statusCode,200,saved.body);assert.equal(saved.json().enabled,true);assert(!saved.body.includes(apiKey));
  const repeat=await app.inject({method:'POST',url:url+'/connect',headers,payload:input});assert.equal(repeat.statusCode,200);assert.equal(fixture.calls.length,2);
  const off=await app.inject({method:'POST',url:url+'/disable',headers,payload:intent(1)});assert.equal(off.statusCode,200);assert.equal(off.json().enabled,false);
  const authKey='AQ.'+'Ab9_-'.repeat(600)+'.signed+/=';
  const authSaved=await app.inject({method:'POST',url:url+'/connect',headers,payload:intent(2,authKey)});assert.equal(authSaved.statusCode,200,authSaved.body);assert.equal(authSaved.json().enabled,true);assert.equal(controller.config().key,authKey);assert(!authSaved.body.includes(authKey));
 }finally{await app.close()}
}));
