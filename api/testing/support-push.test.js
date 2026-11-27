import './guard.js';
import test,{after} from 'node:test';import assert from 'node:assert/strict';import {createECDH,randomBytes,randomUUID} from 'node:crypto';
import {getPool} from '../src/lib/db.js';import {sendChat} from '../src/services/supportChat.js';
import {subscribeSupportPush,enqueueSupportPush,deliverSupportPush} from '../src/services/supportPush.js';
const db=getPool();after(()=>db.end());
test('staff push is private, transactional, deduplicated and revoked with sessions or read state',{timeout:30000},async()=>{
 const base='http://127.0.0.1:4000/api',login=await fetch(base+'/support-staff/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:process.env.TEST_SUPPORT_STAFF_USERNAME,password:process.env.TEST_SUPPORT_STAFF_PASSWORD})});assert.equal(login.status,200);const session=await login.json(),cookie=login.headers.get('set-cookie').split(';')[0],csrf=session.csrf;
 const[[staff]]=await db.query('SELECT * FROM staff_accounts WHERE id=?',[session.staff.id]);staff.expires=Date.now()+3600000;
 const ecdh=createECDH('prime256v1');ecdh.generateKeys();const subscription={endpoint:'https://fcm.googleapis.com/fcm/send/support-test-'+randomUUID(),subscription_keys:{p256dh:ecdh.getPublicKey().toString('base64url'),auth:randomBytes(16).toString('base64url')}};
 const request=async(path,body,headers={Cookie:cookie,'X-Support-CSRF':csrf})=>fetch(base+'/support-staff'+path,{method:body?'POST':'GET',headers:{...headers,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 assert.equal((await request('/notifications',null,{})).status,401);assert.equal((await request('/notifications/subscribe',subscription,{Cookie:cookie})).status,403);assert.equal((await request('/notifications/subscribe',{...subscription,endpoint:'https://127.0.0.1/private'})).status,400);
 assert.equal((await request('/notifications/subscribe',subscription)).status,200);
 const[[stored]]=await db.query('SELECT * FROM support_push_subscriptions WHERE endpoint=?',[subscription.endpoint]);assert.equal(Number(stored.staff_id),Number(staff.id));await assert.rejects(subscribeSupportPush(db,{...staff,session_version:Number(staff.session_version)+1},subscription),{statusCode:401});
 const conversations=[],sent=[];const app={mysql:db,supportChanged:async()=>{},log:{error(){}}};let other;
 try{
  const[result]=await db.query("INSERT INTO staff_accounts(name,username,password_hash,role) VALUES('Push fixture',?,'unused','support_staff')",['push-'+randomUUID()]);other=result.insertId;
  const create=async assigned=>{const[r]=await db.query('INSERT INTO support_conversations(guest_id,assigned_to) VALUES(?,?)',[900000000000+Math.floor(Math.random()*100000000),assigned]);conversations.push(r.insertId);const[[row]]=await db.query('SELECT * FROM support_conversations WHERE id=?',[r.insertId]);return row};
  const c=await create(staff.id),client_id=randomUUID(),message=await sendChat(app,{guestId:c.guest_id,body:{client_id,text:'Private customer text'}}),insert={insertId:message.message.id};assert.equal((await sendChat(app,{guestId:c.guest_id,body:{client_id,text:'Private customer text'}})).duplicate,true);await enqueueSupportPush(db,c,insert.insertId);
  const[[count]]=await db.query('SELECT COUNT(*) n FROM support_push_delivery WHERE message_id=?',[insert.insertId]);assert.equal(Number(count.n),1);
  const transport=async(sub,payload)=>{assert.equal(sub.endpoint,subscription.endpoint);assert(!payload.includes('Private customer text'));sent.push(JSON.parse(payload))};
  assert.equal((await deliverSupportPush(app,{send:transport})).sent,1);assert.equal((await deliverSupportPush(app,{send:transport})).sent,0);assert.equal(sent[0].data.conversation_id,c.id);
  for(const mode of ['read','reassigned','session','unsubscribed']){
   await subscribeSupportPush(db,staff,subscription);const m=await create(staff.id),[r]=await db.query("INSERT INTO support_messages(conversation_id,author_role,author_id,client_id,body) VALUES(?,'user',1,?,'Private')",[m.id,randomUUID()]);await enqueueSupportPush(db,m,r.insertId);
   if(mode==='read')await db.query('UPDATE support_conversations SET staff_read_id=? WHERE id=?',[r.insertId,m.id]);
   if(mode==='reassigned')await db.query('UPDATE support_conversations SET assigned_to=? WHERE id=?',[other,m.id]);
   if(mode==='session')await db.query('UPDATE support_push_subscriptions SET session_version=session_version+1 WHERE endpoint=?',[subscription.endpoint]);
   if(mode==='unsubscribed')assert.equal((await request('/notifications/unsubscribe',{endpoint:subscription.endpoint})).status,200);
   assert.equal((await deliverSupportPush(app,{send:transport})).sent,0,mode);
   const[[row]]=await db.query('SELECT state FROM support_push_delivery WHERE message_id=?',[r.insertId]);assert.equal(row.state,'cancelled',mode);
  }
  await subscribeSupportPush(db,staff,subscription);const c2=await create(null),[r]=await db.query("INSERT INTO support_messages(conversation_id,author_role,author_id,client_id,body) VALUES(?,'user',1,?,'retry')",[c2.id,randomUUID()]);await enqueueSupportPush(db,c2,r.insertId);let attempts=0;const time=new Date();await deliverSupportPush(app,{now:time,send:async()=>{attempts++;throw Object.assign(Error('Unavailable'),{statusCode:503})}});assert.equal(attempts,1);const[[retry]]=await db.query('SELECT state FROM support_push_delivery WHERE message_id=?',[r.insertId]);assert.equal(retry.state,'pending');assert.equal((await deliverSupportPush(app,{now:new Date(time.getTime()+16000),send:transport})).sent,1);
 }finally{
  await db.query('DELETE FROM support_push_subscriptions WHERE endpoint=?',[subscription.endpoint]);if(conversations.length){await db.query('DELETE FROM support_push_delivery WHERE conversation_id IN (?)',[conversations]);await db.query('DELETE FROM support_messages WHERE conversation_id IN (?)',[conversations]);await db.query('DELETE FROM support_conversations WHERE id IN (?)',[conversations])}if(other)await db.query('DELETE FROM staff_accounts WHERE id=?',[other]);
 }
});
