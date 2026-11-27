import './guard.js';
import test,{after} from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {getPool} from '../src/lib/db.js';
import {translateSupportMessage} from '../src/services/supportTranslation.js';
const origin='http://127.0.0.1:4000',base=origin+'/api';
after(async()=>getPool().end());
// Provider variants use the same two guest identities. Recreating them for each
// variant would consume the shared IP's real guest-session creation allowance.
let guestPair;
async function api(path,{body,token,staff,cookie,status=200,headers={}}={}){
 const r=await fetch(base+path,{method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{}),...(cookie?{Cookie:cookie}:{}),...(staff?{Cookie:staff.cookie,'X-Support-CSRF':staff.csrf}:{}),...headers},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000)});
 const data=await r.json();assert.equal(r.status,status,path+': '+JSON.stringify(data));return{data,cookie:r.headers.get('set-cookie')?.split(';')[0]};
}
for(const provider of ['openai','gemini'])test(`${provider}: private chat translations preserve originals and cache member/guest results with ownership, CSRF and role checks`,{timeout:30000},async()=>{
 const db=getPool(),stamp=String(Date.now()).slice(-8),conversations=[];let providerCalls=0;
 const app={mysql:db,supportTranslationConfig:()=>({enabled:true,provider,key:'disposable-fixture',model:provider==='gemini'?'gemini-3.5-flash-lite':'gpt-4.1-mini'}),supportTranslationFetch:async(_url,{body})=>{
  providerCalls++;const request=JSON.parse(body),gemini=provider==='gemini',instruction=gemini?request.systemInstruction.parts[0].text:request.messages[0].content,text=JSON.parse(gemini?request.contents[0].parts[0].text:request.messages[1].content).message,tokens=text.match(/⟦KEEP_[^⟧]+⟧/g)||[];
  const content=JSON.stringify({text:(instruction.includes('Simplified Chinese')?'请核对 ':'စစ်ဆေးပေးပါ ')+tokens.join(' ')});
  return new Response(JSON.stringify(gemini?{candidates:[{finishReason:'STOP',content:{parts:[{text:content}]}}]}:{choices:[{finish_reason:'stop',message:{content}}]}));
 }};
 try{
  const login=await api('/support-staff/login',{body:{username:process.env.TEST_SUPPORT_STAFF_USERNAME,password:process.env.TEST_SUPPORT_STAFF_PASSWORD}}),staff={cookie:login.cookie,csrf:login.data.csrf};
  const member=(await api('/auth/register',{body:{username:'tr'+stamp,phone:'097'+stamp,password:'TranslationFixture#2026',language:'ch'}})).data;
  const foreign=(await api('/auth/register',{body:{username:'tf'+stamp,phone:'096'+stamp,password:'TranslationFixture#2026',language:'ch'}})).data;
  const [guest,guest2]=guestPair||(guestPair=await Promise.all([api('/support/guest/session',{body:{language:'ch'}}),api('/support/guest/session',{body:{language:'ch'}})]));
  for(const actor of [{token:member.token,prefix:'/support',owner:String(member.user_id)},{cookie:guest.cookie,prefix:'/support/guest',owner:guest.data.guest.owner_id}]){
   const original='请核对 10,000 和 +959123456，编号 AG001',sent=(await api(actor.prefix+'/chat/messages',{...actor,body:{text:original,client_id:randomUUID(),owner_id:actor.owner}})).data;conversations.push(sent.conversation_id);
   const staffPath=`/support-staff/conversations/${sent.conversation_id}/messages/${sent.message.id}/translation`;
   await api(staffPath,{body:{language:'my'},status:401});await api(staffPath,{token:member.token,body:{language:'my'},status:401});await api(staffPath,{staff,body:{language:'my'},headers:{'X-Support-CSRF':'wrong'},status:403});
   const translated=await translateSupportMessage(app,{conversationId:sent.conversation_id,messageId:sent.message.id,target:'my',reader:'staff'});assert.equal(translated.text,'စစ်ဆေးပေးပါ 10,000 +959123456 AG001');assert.deepEqual(await translateSupportMessage(app,{conversationId:sent.conversation_id,messageId:sent.message.id,target:'my',reader:'staff'}),translated);await api(staffPath,{staff,body:{language:'my'},status:503});
   await api(staffPath,{staff,body:{language:'en'},status:400});
   const reply=(await api(`/support-staff/conversations/${sent.conversation_id}/messages`,{staff,body:{text:'ငွေ 10,000 ကျပ်ကို စစ်ဆေးပေးပါ။',client_id:randomUUID()}})).data;
   const userPath=actor.prefix+`/chat/messages/${reply.message.id}/translation`;await translateSupportMessage(app,{conversationId:sent.conversation_id,messageId:reply.message.id,target:'ch',reader:'user'});
   const answer=await translateSupportMessage(app,{conversationId:sent.conversation_id,messageId:reply.message.id,target:'ch',reader:'user'});assert.equal(answer.text,'请核对 10,000');await api(userPath,{...actor,body:{language:'ch'},status:503});
   await api(userPath,{...(actor.token?{token:foreign.token}:{cookie:guest2.cookie}),body:{language:'ch'},status:404});
   await api(actor.prefix+`/chat/messages/${sent.message.id}/translation`,{...actor,body:{language:'ch'},status:404});
   const history=(await api(actor.prefix+'/chat',actor)).data;assert.equal(history.translation_enabled,false);assert.equal(history.messages.find(m=>m.id===sent.message.id).body,original);assert.equal(history.messages.find(m=>m.id===reply.message.id).body,reply.message.body);
   const unavailable=(await api(actor.prefix+'/chat/messages',{...actor,body:{text:'新的消息 500',client_id:randomUUID(),owner_id:actor.owner}})).data;
   await api(`/support-staff/conversations/${sent.conversation_id}/messages/${unavailable.message.id}/translation`,{staff,body:{language:'my'},status:503});
  }
  assert.equal(providerCalls,4);
 }finally{
  for(const id of conversations){await db.query('DELETE FROM support_messages WHERE conversation_id=?',[id]);const[[r]]=await db.query('SELECT COUNT(*) n FROM support_message_translations t LEFT JOIN support_messages m ON m.id=t.message_id WHERE m.id IS NULL');assert.equal(Number(r.n),0);await db.query('DELETE FROM support_chat_audit WHERE conversation_id=?',[id]);await db.query('DELETE FROM support_conversations WHERE id=?',[id])}
 }
});
