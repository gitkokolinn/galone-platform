import {createCipheriv,createDecipheriv,createHmac,hkdfSync,randomBytes,randomUUID} from 'node:crypto';
import {mkdir,lstat,readFile,open,rename,unlink,chmod} from 'node:fs/promises';
import {resolve} from 'node:path';
import {supportTranslationConfig,translateChatBody} from './supportTranslation.js';
import {normalizeTranslationKey,validTranslationKey,googleTranslationKey} from '../../../shared/supportTranslationKey.js';
import {GEMINI_TRANSLATION_MODEL,LEGACY_GEMINI_TRANSLATION_MODEL,TRANSLATION_PROBES,translationProbeMeaning} from '../../../shared/supportTranslationPolicy.js';

const MODEL=GEMINI_TRANSLATION_MODEL,DOMAIN='galone-support-translation-settings-v1';
const fail=(code,statusCode=503)=>{throw Object.assign(Error('ဘာသာပြန်ချိတ်ဆက်မှုကို မပြောင်းနိုင်သေးပါ။ ပြန်စမ်းပေးပါ။'),{code,statusCode})};
const validKey=validTranslationKey;
const disabled=()=>({enabled:false,provider:'off',key:'',model:MODEL});
function seal(value,secret){
 const salt=randomBytes(32),iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',hkdfSync('sha256',secret,salt,DOMAIN,32),iv);
 cipher.setAAD(Buffer.from(DOMAIN));
 const body=Buffer.concat([cipher.update(JSON.stringify(value)),cipher.final()]);
 return JSON.stringify({version:1,salt:salt.toString('base64'),iv:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64'),body:body.toString('base64')});
}
function unseal(raw,secret){
 if(raw.length>65536)throw Error('Invalid settings');
 const v=JSON.parse(raw);if(v.version!==1)throw Error('Invalid settings');
 const cipher=createDecipheriv('aes-256-gcm',hkdfSync('sha256',secret,Buffer.from(v.salt,'base64'),DOMAIN,32),Buffer.from(v.iv,'base64'));
 cipher.setAAD(Buffer.from(DOMAIN));cipher.setAuthTag(Buffer.from(v.tag,'base64'));
 const value=JSON.parse(Buffer.concat([cipher.update(Buffer.from(v.body,'base64')),cipher.final()]));
 if(!Number.isSafeInteger(value.revision)||value.revision<1||!['gemini','off'].includes(value.config?.provider)||typeof value.config.enabled!=='boolean'||value.config.enabled!==(value.config.provider==='gemini')||![MODEL,LEGACY_GEMINI_TRANSLATION_MODEL].includes(value.config.model)||value.config.enabled&&!validKey(value.config.key)||!value.config.enabled&&value.config.key!=='')throw Error('Invalid settings');
 return value;
}

// One controller per API process. The mounted private directory survives normal
// deployments. Neither status responses nor ordinary settings expose credentials.
export async function createSupportTranslationSettings({env=process.env,directory=resolve(env.TEST_DATA_ROOT||'/tmp/galone-local-chat','.support-translation'),secret=env.ADMIN_JWT_SECRET,fetcher=globalThis.fetch,probeTimeoutMs=8000}={}){
 const file=resolve(directory,'settings.enc.json'),available=typeof secret==='string'&&secret.length>=32;
 let saved=null,readError=false,pending=null;const attempts=[];
 try{
  const dir=await lstat(directory);if(!dir.isDirectory()||dir.isSymbolicLink())throw Error('Invalid directory');
  const info=await lstat(file);if(!info.isFile()||info.isSymbolicLink()||!available)throw Error('Invalid settings');
  saved=unseal(await readFile(file,'utf8'),secret);
 }catch(error){if(error.code!=='ENOENT')readError=true}
 const config=()=>readError?disabled():saved?.config||supportTranslationConfig(env);
 function reusableKey(){
  if(saved?.config?.provider==='gemini'&&validKey(saved.config.key))return saved.config.key;
  // Only this integration's own fields are examined. Recover a unique Google
  // key across a pasted line boundary; never reuse another provider's secret.
  const keys=new Set();
  for(const value of [env.SUPPORT_TRANSLATION_API_KEY,env.GEMINI_API_KEY]){
   if(typeof value!=='string')continue;
   const key=googleTranslationKey(value.split(/SUPPORT_TRANSLATION_(?:MODEL|PROVIDER|API_KEY)=/)[0]);if(key)keys.add(key);
  }
  for(const value of [env.SUPPORT_TRANSLATION_API_KEY,env.SUPPORT_TRANSLATION_PROVIDER,env.SUPPORT_TRANSLATION_MODEL]){
   if(typeof value!=='string')continue;
   for(const part of value.split('SUPPORT_TRANSLATION_API_KEY=').slice(1)){
    const key=googleTranslationKey(part.split(/SUPPORT_TRANSLATION_(?:MODEL|PROVIDER|API_KEY)=/)[0]);if(key)keys.add(key);
   }
  }
  return keys.size===1?[...keys][0]:'';
 }
 const status=()=>{
  const c=config(),provider=['gemini','openai'].includes(c.provider)?c.provider:'off';
  return {enabled:!!c.enabled,provider,model:provider==='gemini'&&[MODEL,LEGACY_GEMINI_TRANSLATION_MODEL].includes(c.model)?c.model:provider==='openai'?'OpenAI':'',key_present:!!(c.key||reusableKey()),can_reuse_key:!!reusableKey(),revision:saved?.revision||0,source:saved?'dashboard':'environment',editable:available,read_error:readError,checking:!!pending,tested_at:saved?.tested_at||null,last_operation_id:saved?.last_operation?.id||null};
 };
 async function persist(value){
  let temporary,handle;
  try{
   await mkdir(directory,{recursive:true,mode:0o700});const dir=await lstat(directory);if(!dir.isDirectory()||dir.isSymbolicLink())throw Error('Invalid directory');await chmod(directory,0o700);
   temporary=resolve(directory,'.settings-'+randomUUID()+'.part');handle=await open(temporary,'wx',0o600);await handle.writeFile(seal(value,secret));await handle.sync();await handle.close();handle=null;
   await rename(temporary,file);temporary=null;
  }catch{fail('translation_storage_unavailable')}
  finally{if(handle)await handle.close().catch(()=>{});if(temporary)await unlink(temporary).catch(()=>{})}
 }
 async function probe(candidate){
  const results=await Promise.allSettled(TRANSLATION_PROBES.map(async({target,body})=>{
   let providerStatus,providerCode;
   try{
    const text=await translateChatBody(body,target,{config:candidate,timeoutMs:probeTimeoutMs,fetcher:async(...args)=>{
     const response=await fetcher(...args);providerStatus=response.status;
     if(!response.ok){const raw=await response.text();if(raw.length<20000&&/location[^.]*not supported|not available[^.]*(?:region|country)|unsupported[^.]*(?:region|country)/i.test(raw))providerCode='translation_region_unavailable'}
     return response;
    }});
    if(!text.includes('AG001')||!text.includes('10,000'))fail('translation_values_changed');
    if(!translationProbeMeaning(text,target))fail('translation_quality_failed');
   }catch(error){
    const code=providerCode|| (providerStatus===429?'translation_quota_exceeded':[401,403].includes(providerStatus)?'translation_access_denied':providerStatus===404?'translation_model_unavailable':error.name==='TimeoutError'?'translation_timeout':/^translation_[a-z_]+$/.test(error.code||'')?error.code:'translation_provider_unavailable');
    fail(code);
   }
  }));
  const failed=results.find(r=>r.status==='rejected');if(failed)throw failed.reason;
 }
 async function change(type,input,actorId){
  if(!available)fail('translation_storage_unavailable');
  if(!input||!/^[-\w]{12,80}$/.test(input.request_id||'')||!Number.isSafeInteger(input.revision)||input.revision<0||!Number.isSafeInteger(actorId)||actorId<1)fail('translation_settings_invalid',400);
  const key=type==='connect'?(input.use_existing_key===true&&input.api_key===undefined?reusableKey():normalizeTranslationKey(input.api_key)):'';
  if(type==='connect'&&!validKey(key))fail('translation_key_invalid',400);
  const digest=createHmac('sha256',secret).update(type+'|'+input.revision+'|'+key).digest('hex');
  if(saved?.last_operation?.id===input.request_id){if(saved.last_operation.digest!==digest)fail('translation_settings_conflict',409);return status()}
  if(pending){if(pending.id!==input.request_id||pending.digest!==digest)fail('translation_settings_busy',409);await pending.promise;return status()}
  if(input.revision!==(saved?.revision||0))fail('translation_settings_conflict',409);
  while(attempts.length&&attempts[0]<Date.now()-60000)attempts.shift();
  if(type==='connect'&&attempts.length>=6)fail('translation_retry_later',429);
  if(type==='connect')attempts.push(Date.now());
  const candidate=type==='connect'?{enabled:true,provider:'gemini',key,model:MODEL}:disabled();
  const promise=(async()=>{
   try{
    if(type==='connect')await probe(candidate);
    const value={revision:(saved?.revision||0)+1,config:candidate,tested_at:type==='connect'?new Date().toISOString():null,updated_at:new Date().toISOString(),updated_by:actorId,last_operation:{id:input.request_id,type,digest}};
    await persist(value);saved=value;readError=false;
   }finally{pending=null}
  })();
  pending={id:input.request_id,digest,promise};await promise;return status();
 }
 return {config,status,connect:(input,actorId)=>change('connect',input,actorId),disable:(input,actorId)=>change('disable',input,actorId)};
}
