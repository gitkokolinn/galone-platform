import './guard.js';
import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import WebSocket from 'ws';
import {getPool} from '../src/lib/db.js';
const base='http://127.0.0.1:4000/api';
test('anonymous support preserves a private guest conversation, staff replies and files without creating a player account',{timeout:30000},async()=>{
 const sockets=[];
 const db=getPool(),stamp=String(Date.now()).slice(-8),origin='http://127.0.0.1:5173';
 async function request(path,{method='GET',cookie,token,csrf,json,form,status=200,from=origin}={}){
  const headers={Origin:from,...(cookie?{Cookie:cookie}:{}),...(token?{Authorization:'Bearer '+token}:{}),...(csrf?{'X-Support-CSRF':csrf}:{})};if(json!==undefined)headers['Content-Type']='application/json';
  const r=await fetch(base+path,{method,headers,...(json!==undefined?{body:JSON.stringify(json)}:form?{body:form}:{})});
  const data=r.headers.get('content-type')?.includes('application/json')?await r.json():await r.text();assert.equal(r.status,status,typeof data==='string'?data:JSON.stringify(data));return{data,cookie:r.headers.get('set-cookie')?.split(';')[0],headers:r.headers};
 }
 const bootstrap=async(language='my',cookie)=>{const r=await request('/support/guest/session',{method:'POST',cookie,json:{language}});assert(r.headers.get('set-cookie').includes('HttpOnly'));assert(r.headers.get('set-cookie').includes('SameSite=Strict'));return{...r.data.guest,cookie:r.cookie}};
 const connect=async cookie=>{const messages=[];const socket=new WebSocket('ws://127.0.0.1:4000/api/support/guest/events',{headers:{Cookie:cookie,Origin:origin}});sockets.push(socket);socket.on('message',raw=>messages.push(JSON.parse(raw.toString())));await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('guest socket did not become ready')),2000);socket.once('error',error=>{clearTimeout(timer);reject(error)});socket.on('message',raw=>{if(JSON.parse(raw.toString()).type==='ready'){clearTimeout(timer);resolve()}})});return messages};
 const message=(text,owner)=>({text,owner_id:owner,client_id:randomUUID()});
 const file=(owner,id=randomUUID(),name='support.txt')=>{const body=new FormData();body.append('text','');body.append('client_id',id);if(owner)body.append('owner_id',owner);body.append('file',new Blob(['မင်္ဂလာပါ 你好'],{type:'text/plain'}),name);return body};
 try{
  const[[before]]=await db.query('SELECT COUNT(*) n FROM users');
  await request('/support/guest/chat',{status:401});await request('/support/guest/chat',{cookie:'galone_support_guest='+'0'.repeat(64),status:401});
  await request('/support/guest/session',{method:'POST',json:{language:'my'},from:'https://untrusted.example',status:403});
  const a=await bootstrap(),b=await bootstrap('ch');const aEvents=await connect(a.cookie),bEvents=await connect(b.cookie);assert.notEqual(a.cookie,b.cookie);assert.notEqual(a.id,b.id);assert.equal((await bootstrap('my',a.cookie)).id,a.id);
  const[[after]]=await db.query('SELECT COUNT(*) n FROM users');assert.equal(after.n,before.n,'guest chat never creates a financial/player account');
  const payload=message('ဧည့်သည် မေးခွန်း',a.owner_id),posts=await Promise.all([1,2].map(()=>request('/support/guest/chat/messages',{method:'POST',cookie:a.cookie,json:payload})));const conversation=posts[0].data.conversation_id;assert.equal(posts[1].data.message.id,posts[0].data.message.id);
  assert.equal((await request('/support/guest/chat',{cookie:a.cookie})).data.messages.length,1);assert.equal((await request('/support/guest/chat?conversation_id='+conversation,{cookie:b.cookie})).data.messages.length,0);
  const other=await request('/support/guest/chat/messages',{method:'POST',cookie:b.cookie,json:message('你好',b.owner_id)});assert.notEqual(other.data.conversation_id,conversation);
  await request('/support/guest/chat/messages',{method:'POST',cookie:a.cookie,json:message('wrong owner',b.owner_id),status:403});
  for(const path of ['/auth/me','/support/chat','/support-staff/session'])await request(path,{cookie:a.cookie,status:401});
  await request('/bet/one',{method:'POST',cookie:a.cookie,json:{user_id:a.id,play_id:1,animal:'ကျား',amount:500},status:401});
  const login=await request('/support-staff/login',{method:'POST',json:{username:process.env.TEST_SUPPORT_STAFF_USERNAME,password:process.env.TEST_SUPPORT_STAFF_PASSWORD}});const staff={cookie:login.cookie,csrf:login.data.csrf};
  const listed=await request('/support-staff/conversations?filter=all&q='+encodeURIComponent('ဧည့်သည် #'+a.id),staff);const row=listed.data.data.find(r=>r.id===conversation);assert(row);assert.equal(row.user_id,null);assert.equal(row.is_guest,true);assert.equal(row.guest_id,a.id);
  const thread=await request('/support-staff/conversations/'+conversation+'/messages',staff);assert.equal(thread.data.conversation.is_guest,true);
  const aBefore=aEvents.length,bBefore=bEvents.length;
  const reply=await request('/support-staff/conversations/'+conversation+'/messages',{...staff,method:'POST',json:message('မင်္ဂလာပါ။ ကူညီပေးပါမယ်။')});
  for(let n=0;n<50&&aEvents.length===aBefore;n++)await new Promise(resolve=>setTimeout(resolve,10));assert(aEvents.slice(aBefore).some(event=>event.type==='chat_changed'&&event.conversation_id===conversation));assert.equal(bEvents.length,bBefore,'live reply events reach only the owning guest');
  assert.equal((await request('/support/guest/chat/unread',{cookie:a.cookie})).data.unread_count,1);
  const history=await request('/support/guest/chat',{cookie:a.cookie});assert(history.data.messages.some(m=>m.id===reply.data.message.id));
  await request('/support/guest/chat/read',{method:'POST',cookie:a.cookie,json:{last_id:reply.data.message.id}});assert.equal((await request('/support/guest/chat/unread',{cookie:a.cookie})).data.unread_count,0);
  await request('/support/guest/chat/read',{method:'POST',cookie:b.cookie,json:{last_id:reply.data.message.id},status:400});
  const clientId=randomUUID(),uploaded=await request('/support/guest/chat/attachments',{method:'POST',cookie:a.cookie,form:file(a.owner_id,clientId)});const attachment=uploaded.data.message.attachment;assert(attachment);
  const duplicate=await request('/support/guest/chat/attachments',{method:'POST',cookie:a.cookie,form:file(a.owner_id,clientId)});assert(duplicate.data.duplicate);assert.equal(duplicate.data.message.attachment.id,attachment.id);
  const[[quota]]=await db.query('SELECT upload_bytes FROM support_guests WHERE id=?',[a.id]);assert.equal(Number(quota.upload_bytes),Buffer.byteLength('မင်္ဂလာပါ 你好'));
  await request('/support/guest/chat/attachments/'+attachment.id,{cookie:a.cookie});await request('/support/guest/chat/attachments/'+attachment.id,{cookie:b.cookie,status:404});await request('/support/guest/chat/attachments/'+attachment.id,{status:401});
  await request('/support/guest/chat/attachments',{method:'POST',cookie:a.cookie,form:file(b.owner_id),status:403});await request('/support/guest/chat/attachments',{method:'POST',cookie:a.cookie,form:file(a.owner_id,randomUUID(),'blocked.exe'),status:415});
  const staffFile=await request('/support-staff/conversations/'+conversation+'/attachments',{...staff,method:'POST',form:file()});await request('/support/guest/chat/attachments/'+staffFile.data.message.attachment.id,{cookie:a.cookie});
  const member=await request('/auth/register',{method:'POST',json:{username:'g'+stamp,phone:'096'+stamp,password:'GuestBoundary#2026',language:'my'}});
  await request('/support/chat/attachments/'+attachment.id,{token:member.data.token,status:404});
  const own=await request('/support/chat/attachments',{method:'POST',token:member.data.token,form:file(String(member.data.user_id))});await request('/support/guest/chat/attachments/'+own.data.message.attachment.id,{cookie:a.cookie,status:404});
  await db.query('UPDATE support_guests SET upload_day=UTC_DATE(),upload_bytes=? WHERE id=?',[50*1024*1024,a.id]);await request('/support/guest/chat/attachments',{method:'POST',cookie:a.cookie,form:file(a.owner_id),status:429});
  await request('/support-staff/conversations/'+conversation+'/resolve',{...staff,method:'POST',json:{}});await request('/support/guest/chat/messages',{method:'POST',cookie:a.cookie,json:message('နောက်ထပ်မေးမည်',a.owner_id)});assert.equal((await request('/support/guest/chat',{cookie:a.cookie})).data.conversation.status,'open');
  await db.query('UPDATE support_guests SET expires_at=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 DAY) WHERE id=?',[a.id]);await request('/support/guest/chat',{cookie:a.cookie,status:401});assert.notEqual((await bootstrap('my',a.cookie)).id,a.id);
 }finally{for(const socket of sockets)socket.terminate();await db.end()}
});
