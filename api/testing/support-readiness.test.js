import './guard.js';
import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {getPool} from '../src/lib/db.js';
import {sendChat} from '../src/services/supportChat.js';
const db=getPool(),base='http://127.0.0.1:4000/api';
after(()=>db.end());
async function api(path,{body,method=body?'POST':'GET',token,staff,cookie,status=200}={}){
 const response=await fetch(base+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{}),...(cookie?{Cookie:cookie}:{}),...(staff?{Cookie:staff.cookie,'X-Support-CSRF':staff.csrf}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000)});
 const data=await response.json();assert.equal(response.status,status,path+': '+JSON.stringify(data));return{data,response};
}
async function staffLogin(){const{data,response}=await api('/support-staff/login',{body:{username:process.env.TEST_SUPPORT_STAFF_USERNAME,password:process.env.TEST_SUPPORT_STAFF_PASSWORD}});return{...data,cookie:response.headers.get('set-cookie').split(';')[0]}}
let serial=0;
async function player(){const suffix=(String(Date.now()).slice(-7)+String(++serial)).slice(-8);return(await api('/auth/register',{body:{username:'cs'+suffix,phone:'098'+suffix,password:'DisposableSupport#2026',language:'my'}})).data}
async function removeConversation(id){await db.query('DELETE FROM support_messages WHERE conversation_id=?',[id]);await db.query('DELETE FROM support_chat_audit WHERE conversation_id=?',[id]);await db.query('DELETE FROM support_conversations WHERE id=?',[id])}

test('support readiness: chat history survives deletion attempts and legacy missing identities remain readable',{timeout:30000},async()=>{
 const owner=(await api('/admin/auth/login',{body:{email:'owner@example.test',password:process.env.TEST_OWNER_PASSWORD}})).data,staff=await staffLogin(),u=await player();let conversation,legacy;
 try{
  const sent=(await api('/support/chat/messages',{token:u.token,body:{text:'Keep this support history',client_id:randomUUID()}})).data;conversation=sent.conversation_id;
  const denied=await api('/admin/users/'+u.user_id,{method:'DELETE',token:owner.token,status:409});assert.equal(denied.data.code,'support_history_exists');
  assert.equal((await api(`/support-staff/conversations/${conversation}/messages`,{staff})).data.messages[0].body,'Keep this support history');
  const nonexistent=900000000000+Date.now()%1000000;const[result]=await db.query('INSERT INTO support_conversations(user_id) VALUES(?)',[nonexistent]);legacy=result.insertId;
  const list=(await api('/support-staff/conversations?filter=all&q='+nonexistent,{staff})).data.data;assert.equal(list.find(c=>c.id===legacy).username,'ကစားသူ #'+nonexistent);
  assert.equal((await api(`/support-staff/conversations/${legacy}/messages`,{staff})).data.conversation.username,'ကစားသူ #'+nonexistent);
  await assert.rejects(sendChat({mysql:db},{userId:nonexistent,body:{text:'Stale authenticated caller',client_id:randomUUID()}}),{statusCode:401});
 }finally{if(conversation)await removeConversation(conversation);if(legacy)await removeConversation(legacy)}
});
test('support readiness: concurrent deletion and first message never leave an orphaned conversation',{timeout:30000},async()=>{
 const owner=(await api('/admin/auth/login',{body:{email:'owner@example.test',password:process.env.TEST_OWNER_PASSWORD}})).data;
 for(let n=0;n<3;n++){
  const u=await player();const request=(path,method,token,body)=>fetch(base+path,{method,headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const [deletion,message]=await Promise.all([request('/admin/users/'+u.user_id,'DELETE',owner.token),request('/support/chat/messages','POST',u.token,{text:'Concurrent first message',client_id:randomUUID()})]);
  assert([200,409].includes(deletion.status));assert([200,401].includes(message.status));
  const[[row]]=await db.query('SELECT c.id,u.user_id FROM support_conversations c LEFT JOIN users u ON u.user_id=c.user_id WHERE c.user_id=?',[u.user_id]);
  if(row){assert(row.user_id);assert.equal(deletion.status,409);await removeConversation(row.id)}else assert.equal(deletion.status,200);
 }
});
test('support readiness: member and guest receipts recover only their own accepted outgoing messages',{timeout:30000},async()=>{
 const staff=await staffLogin(),a=await player(),b=await player(),ids=[];
 const guest=async()=>{const token=randomBytes(32).toString('hex'),[row]=await db.query("INSERT INTO support_guests(session_hash,language,expires_at) VALUES(?,'my',DATE_ADD(UTC_TIMESTAMP(),INTERVAL 1 DAY))",[createHash('sha256').update(token).digest('hex')]);return{cookie:'galone_support_guest='+token,guestId:row.insertId}};
 const g=await guest(),h=await guest();
 try{
  for(const [actor,other,prefix] of [[{token:a.token},{token:b.token},'/support/chat'],[g,h,'/support/guest/chat']]){
   const id=randomUUID(),sent=(await api(prefix+'/messages',{...actor,body:{text:'Original accepted message',client_id:id}})).data;ids.push(sent.conversation_id);
   await api(prefix+'/receipts/'+id,{status:401});await api(prefix+'/receipts/bad',{...actor,status:400});
   const receipt=(await api(prefix+'/receipts/'+id,actor)).data;assert.equal(receipt.found,true);assert.equal(receipt.message.id,sent.message.id);assert.equal(receipt.message.client_id,id);
   assert.equal((await api(prefix+'/receipts/'+id,other)).data.found,false);
   const replyId=randomUUID();await api(`/support-staff/conversations/${sent.conversation_id}/messages`,{staff,body:{text:'Staff response',client_id:replyId}});
   assert.equal((await api(prefix+'/receipts/'+replyId,actor)).data.found,false);
  }
 }finally{for(const id of ids)await removeConversation(id);await db.query('DELETE FROM support_guests WHERE id IN (?,?)',[g.guestId,h.guestId])}
});
test('support readiness: conversation search finds original text and filenames without changing read state',{timeout:30000},async()=>{
 const staff=await staffLogin(),a=await player(),b=await player(),ids=[];
 try{
  const first=(await api('/support/chat/messages',{token:a.token,body:{text:'မြန်မာစာ 100% = _ စစ်ဆေးရန်',client_id:randomUUID()}})).data;ids.push(first.conversation_id);
  const second=(await api('/support/chat/messages',{token:b.token,body:{text:'Other account secret',client_id:randomUUID()}})).data;ids.push(second.conversation_id);
  for(let n=0;n<23;n++)await db.query("INSERT INTO support_messages(conversation_id,author_role,author_id,client_id,body) VALUES(?,'user',?,?,?)",[first.conversation_id,a.user_id,randomUUID(),'搜索 中文 '+n]);
  const[m]=await db.query("INSERT INTO support_messages(conversation_id,author_role,author_id,client_id,body) VALUES(?,'staff',?,?,'')",[first.conversation_id,staff.staff.id,randomUUID()]);
  await db.query("INSERT INTO support_attachments(message_id,conversation_id,storage_key,original_name,mime_type,size_bytes,sha256) VALUES(?,?,?,?, 'text/plain',4,?)",[m.insertId,first.conversation_id,randomUUID(),'ငွေလွှဲ.txt','0'.repeat(64)]);
  const path=`/support-staff/conversations/${first.conversation_id}/search?q=`;
  await api(path+'secret',{status:401});await api(path,{staff,status:400});await api(path+'x'.repeat(101),{staff,status:400});
  assert.equal((await api(path+encodeURIComponent('100% = _'),{staff})).data.messages[0].id,first.message.id);
  const page=(await api(path+encodeURIComponent('中文'),{staff})).data;assert.equal(page.messages.length,20);assert.equal(page.total,23);assert(page.has_more);
  const older=(await api(path+encodeURIComponent('中文')+'&before='+page.next_before,{staff})).data;assert.equal(older.messages.length,3);assert(!older.has_more);assert(!page.messages.some(m=>older.messages.some(o=>o.id===m.id)));
  assert.equal((await api(path+encodeURIComponent('ငွေလွှဲ'),{staff})).data.messages[0].attachment.name,'ငွေလွှဲ.txt');assert.equal((await api(path+'secret',{staff})).data.total,0);
  assert.equal((await api(`/support-staff/conversations/${first.conversation_id}/messages`,{staff})).data.conversation.staff_read_id,0);
 }finally{for(const id of ids){await db.query('DELETE FROM support_attachments WHERE conversation_id=?',[id]);await removeConversation(id)}}
});
