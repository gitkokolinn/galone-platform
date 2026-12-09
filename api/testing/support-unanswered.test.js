import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {getPool} from '../src/lib/db.js';

test('unanswered support queue tracks first wait, read/reply distinction, guest parity and oldest first',{timeout:30000},async()=>{
 const db=getPool(),ids=[];let guestId;
 const call=async(path,{method='GET',body,token,cookie,csrf,status=200}={})=>{
  const r=await fetch('http://127.0.0.1:4000/api'+path,{method,signal:AbortSignal.timeout(10000),headers:{Origin:'http://127.0.0.1:5173',...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{}),...(cookie?{Cookie:cookie}:{}),...(csrf?{'X-Support-CSRF':csrf}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const data=await r.json();assert.equal(r.status,status,JSON.stringify(data));return{data,cookie:r.headers.get('set-cookie')?.split(';')[0]};
 };
 try{
  await call('/support-staff/conversations?filter=unanswered',{status:401});
  const login=await call('/support-staff/login',{method:'POST',body:{username:process.env.TEST_SUPPORT_STAFF_USERNAME,password:process.env.TEST_SUPPORT_STAFF_PASSWORD}}),staff={cookie:login.cookie,csrf:login.data.csrf};
  const stamp=String(Date.now()).slice(-9),user=(await call('/auth/register',{method:'POST',body:{username:'wait'+stamp.slice(-6),phone:'09'+stamp,password:'LocalWait#2026',language:'my'}})).data;
  const guest=await call('/support/guest/session',{method:'POST',body:{language:'ch'}});guestId=guest.data.guest.id;
  const a=(await call('/support/chat/messages',{method:'POST',token:user.token,body:{text:'Member question',client_id:randomUUID()}})).data;ids.push(a.conversation_id);
  const guestBody={text:'Guest question',client_id:randomUUID(),owner_id:guest.data.guest.owner_id};
  const b=(await call('/support/guest/chat/messages',{method:'POST',cookie:guest.cookie,body:guestBody})).data;ids.push(b.conversation_id);
  await db.query('UPDATE support_conversations SET awaiting_reply_since=UTC_TIMESTAMP(3)-INTERVAL 12 MINUTE WHERE id=?',[a.conversation_id]);
  await db.query('UPDATE support_conversations SET awaiting_reply_since=UTC_TIMESTAMP(3)-INTERVAL 20 MINUTE WHERE id=?',[b.conversation_id]);
  const queue=async()=>{let result;const rows=[];for(let page=1;page<=100;page++){const value=(await call('/support-staff/conversations?filter=unanswered&limit=100&page='+page,staff)).data;result??=value;rows.push(...value.data);if(ids.every(id=>rows.some(r=>r.id===id))||page>=value.total_pages)break}return{...result,data:rows}};
  const initial=await queue(),own=initial.data.filter(c=>ids.includes(c.id));assert.deepEqual(own.map(c=>c.id),[b.conversation_id,a.conversation_id]);assert(own[0].is_guest);assert(own[0].waiting_seconds>=1200);assert(initial.counts.unanswered_count>=2);
  const waitStart=own[1].awaiting_reply_since;
  await call(`/support-staff/conversations/${a.conversation_id}/read`,{...staff,method:'POST',body:{last_id:a.message.id}});
  await call(`/support-staff/conversations/${a.conversation_id}/claim`,{...staff,method:'POST',body:{}});
  await call('/support/chat/messages',{method:'POST',token:user.token,body:{text:'Another question',client_id:randomUUID()}});
  assert.equal((await queue()).data.find(c=>c.id===a.conversation_id).awaiting_reply_since,waitStart,'reading, claiming and more questions preserve the first wait');
  const reply={text:'Staff answer',client_id:randomUUID()};
  await call(`/support-staff/conversations/${a.conversation_id}/messages`,{...staff,method:'POST',body:reply});
  assert(!(await queue()).data.some(c=>c.id===a.conversation_id));
  await call(`/support-staff/conversations/${b.conversation_id}/messages`,{...staff,method:'POST',body:{text:'Guest answer',client_id:randomUUID()}});
  const duplicate=(await call('/support/guest/chat/messages',{method:'POST',cookie:guest.cookie,body:guestBody})).data;assert(duplicate.duplicate);assert(!(await queue()).data.some(c=>c.id===b.conversation_id),'late duplicate must not create an unanswered wait');
  await call('/support/chat/messages',{method:'POST',token:user.token,body:{text:'New question',client_id:randomUUID()}});
  const newWait=(await queue()).data.find(c=>c.id===a.conversation_id);assert(newWait.waiting_seconds<5);
  await call(`/support-staff/conversations/${a.conversation_id}/messages`,{...staff,method:'POST',body:reply});
  assert((await queue()).data.some(c=>c.id===a.conversation_id),'duplicate old staff receipt must not clear a newer question');
  await call(`/support-staff/conversations/${a.conversation_id}/resolve`,{...staff,method:'POST',body:{}});assert(!(await queue()).data.some(c=>c.id===a.conversation_id));
  await call('/support/chat/messages',{method:'POST',token:user.token,body:{text:'Reopened question',client_id:randomUUID()}});assert((await queue()).data.some(c=>c.id===a.conversation_id));
 }finally{
  for(const id of ids){await db.query('DELETE FROM support_messages WHERE conversation_id=?',[id]);await db.query('DELETE FROM support_chat_audit WHERE conversation_id=?',[id]);await db.query('DELETE FROM support_conversations WHERE id=?',[id])}
  if(guestId)await db.query('DELETE FROM support_guests WHERE id=?',[guestId]);await db.end();
 }
});
