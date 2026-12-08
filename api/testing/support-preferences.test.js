import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {getPool} from '../src/lib/db.js';
const base='http://127.0.0.1:4000/api';
async function api(path,{staff,token,body,status=200}={}){const r=await fetch(base+path,{method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{}),...(staff?{Cookie:staff.cookie,'X-Support-CSRF':staff.csrf}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000)}),data=await r.json();assert.equal(r.status,status,path+': '+JSON.stringify(data));return{data,response:r}}
async function login(){const{data,response}=await api('/support-staff/login',{body:{username:process.env.TEST_SUPPORT_STAFF_USERNAME,password:process.env.TEST_SUPPORT_STAFF_PASSWORD}});return{csrf:data.csrf,cookie:response.headers.get('set-cookie').split(';')[0]}}
test('personal mute/pin/follow-up synchronize across phones; simple Block preserves finance and appeal access',{timeout:30000},async()=>{
 const db=getPool(),staff=await login(),secondPhone=await login(),suffix=String(Date.now()).slice(-7);let id,user;
 try{
  user=(await api('/auth/register',{body:{username:'Pref'+suffix,phone:'096'+suffix,password:'ChatPrefsTest#2026',language:'my'}})).data;id=(await api('/support/chat/messages',{token:user.token,body:{text:'Preference fixture',client_id:randomUUID()}})).data.conversation_id;
  const typingId=randomUUID(),[[messageCount]]=await db.query('SELECT COUNT(*) n FROM support_messages WHERE conversation_id=?',[id]);await api('/support/chat/typing',{token:user.token,body:{active:true,typing_id:typingId}});assert((await api(`/support-staff/conversations/${id}/messages`,{staff})).data.typing);await api('/support/chat/typing',{token:user.token,body:{active:false,typing_id:typingId}});assert.equal((await api(`/support-staff/conversations/${id}/messages`,{staff})).data.typing,null);const[[afterTyping]]=await db.query('SELECT COUNT(*) n FROM support_messages WHERE conversation_id=?',[id]);assert.equal(Number(afterTyping.n),Number(messageCount.n));
  const before=(await api('/support-staff/conversations?filter=all',{staff})).data.counts;const preference={muted:true,pinned:true,follow_up:true,expected_version:0,operation_id:randomUUID()};
  const a=(await api(`/support-staff/conversations/${id}/preferences`,{staff,body:preference})).data;assert.equal(a.preference.version,1);assert.equal((await api(`/support-staff/conversations/${id}/preferences`,{staff:secondPhone,body:preference})).data.preference.version,1);
  const restored=(await api(`/support-staff/conversations/${id}/preferences`,{staff:secondPhone})).data;assert.equal(restored.muted,true);assert.equal(restored.pinned,true);assert.equal(restored.note,'');
  await api(`/support-staff/conversations/${id}/preferences`,{staff:secondPhone,body:{muted:false,expected_version:0,operation_id:randomUUID()},status:409});
  await api('/support/chat/messages',{token:user.token,body:{text:'Muted incoming stays readable',client_id:randomUUID()}});
  const muted=(await api('/support-staff/conversations?filter=muted',{staff})).data;assert(muted.data.some(c=>c.id===id));assert(muted.counts.unread_count>before.unread_count);assert(muted.counts.latest_user_message_id>muted.counts.latest_audible_message_id);
  const pin=(await api('/support-staff/conversations?filter=pinned',{staff})).data;assert(pin.data.some(c=>c.id===id));assert((await api('/support-staff/conversations?filter=follow_up',{staff})).data.data.some(c=>c.id===id));
  const [[wallet]]=await db.query('SELECT balance,account_restricted,access_ban,auth_version FROM users WHERE user_id=?',[user.user_id]);
  const block={action:'block',quick_block:true,confirm_permanent:true,expected_version:0,operation_id:randomUUID()};await api(`/support-staff/conversations/${id}/moderation`,{staff,body:block});await api(`/support-staff/conversations/${id}/moderation`,{staff:secondPhone,body:block});
  const policy=(await api(`/support-staff/conversations/${id}/moderation`,{staff})).data;assert(policy.active);assert.equal(policy.private_note,'');assert.equal(policy.reason_key,'general');assert.equal(policy.expires_at,null);
  assert((await api('/support-staff/conversations?filter=blocked',{staff})).data.data.some(c=>c.id===id));await api('/support/chat/messages',{token:user.token,body:{text:'Blocked attempt',client_id:randomUUID()},status:403});await api('/support/chat/appeal',{token:user.token,body:{reason_key:'withdraw'}});
  const [[after]]=await db.query('SELECT balance,account_restricted,access_ban,auth_version FROM users WHERE user_id=?',[user.user_id]);assert.deepEqual(after,wallet);
  await api(`/support-staff/conversations/${id}/moderation`,{staff,body:{action:'release',expected_version:policy.version,operation_id:randomUUID()}});assert.equal((await api(`/support-staff/conversations/${id}/moderation`,{staff})).data.active,false);await api('/support/chat/messages',{token:user.token,body:{text:'Unblocked reply',client_id:randomUUID()}});
 }finally{if(id){for(const table of ['support_push_delivery','support_chat_preferences','support_chat_appeals','support_moderation_audit','support_chat_browser_blocks','support_chat_moderation','support_message_changes','support_messages','support_chat_audit'])await db.query('DELETE FROM '+table+' WHERE conversation_id=?',[id]);await db.query('DELETE FROM support_conversations WHERE id=?',[id])}await db.end()}
});
