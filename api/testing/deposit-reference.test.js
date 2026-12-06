import './guard.js';
import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import jwt from 'jsonwebtoken';
import {getPool} from '../src/lib/db.js';
import {financeWalletAction,mintReview} from '../src/services/financeControl.js';
import {rejectionFor} from '../src/services/financeRejections.js';
import {cancelDeposit} from '../src/services/money.js';
import {ensureNotificationReads} from '../src/services/notificationReads.js';
import {DEPOSIT_REFERENCE_REASON,depositCorrection} from '../../shared/depositCorrection.js';

const db=getPool(),created=[],base='http://127.0.0.1:4000/api',secret='local-deposit-review-only',events=[];
const app={mysql:db,log:{error(){},warn(){}},broadcastToUser(){},broadcastToAdmins(){},sendPrivateNotification:async(...args)=>events.push(args),emitAdminTx:async()=>{}};
async function fixture(language,method){
 const key=randomUUID().slice(0,8),[u]=await db.query("INSERT INTO users(username,phone,password,language,balance) VALUES(?,?,'not-a-login',?,23000)",['tx'+key,'09'+key,language]);
 const uid=Number(u.insertId);const[r]=await db.query("INSERT INTO recharge_requests(user_id,amount,original_amount,method,acc_name,acc_number,transaction_number,status) VALUES(?,5000,5000,?,'LOCAL CORRECTION','09000000000','99999','pending')",[uid,method]);
 const id=Number(r.insertId);created.push({uid,id});
 await db.query('INSERT INTO push_subscriptions(user_id,endpoint,subscription_keys) VALUES(?,?,?)',[uid,'https://push.invalid/'+randomUUID(),JSON.stringify({p256dh:'fixture',auth:'fixture'})]);
 return{uid,id,language,method,token:jwt.sign({user_id:String(uid),auth_version:0,language},process.env.JWT_SECRET)};
}
test.after(async()=>{try{for(const{uid,id}of created){
 for(const table of ['push_delivery','push_subscriptions','notifications','owner_activity_daily','player_security_events','player_request_devices','player_devices'])await db.query(`DELETE FROM ${table} WHERE user_id=?`,[uid]);
 await db.query("DELETE FROM request_audit WHERE request_type='deposit' AND request_id=?",[id]);await db.query("DELETE FROM finance_audit WHERE target_type='deposit' AND target_id=?",[id]);await db.query("DELETE FROM admin_audit_log WHERE target_type='deposit' AND target_id=?",[String(id)]);
 await db.query('DELETE FROM recharge_requests WHERE id=?',[id]);await db.query('DELETE FROM users WHERE user_id=?',[uid]);
}}finally{await db.end()}});

test('finance and owner cancellation stores one localized correction inbox/push with the right bank and scoped request',async()=>{
 const f=await fixture('my','kpay'),g=await fixture('ch','wave');
 const[[finance]]=await db.query("SELECT id FROM staff_accounts WHERE role='finance_staff' AND is_active=1 LIMIT 1"),[[owner]]=await db.query("SELECT id FROM admin_users WHERE role='super_admin' AND is_active=1 LIMIT 1");
 for(const[recipient,other,staff]of [[f,g,{id:finance.id,csrf:'local-correction',kind:'finance'}],[g,f,{id:owner.id,csrf:'local-owner-correction',kind:'owner'}]]){
  const[[row]]=await db.query('SELECT * FROM recharge_requests WHERE id=?',[recipient.id]),body={operation_id:randomUUID(),reason_key:DEPOSIT_REFERENCE_REASON,review_token:mintReview(secret,staff,'deposit',row)};
  const result=await financeWalletAction(app,staff,secret,'deposit',recipient.id,'cancel',body);assert.equal(result.result,'cancelled');assert(result.notification_id>0);
  const[[state]]=await db.query('SELECT r.status,r.cancel_reason,u.balance FROM recharge_requests r JOIN users u ON u.user_id=r.user_id WHERE r.id=?',[recipient.id]);assert.equal(state.status,'cancelled');assert.equal(Number(state.balance),23000);assert.equal(state.cancel_reason,rejectionFor('deposit',DEPOSIT_REFERENCE_REASON)[recipient.language]);
  const[[notice]]=await db.query('SELECT * FROM notifications WHERE user_id=?',[recipient.uid]);assert.match(notice.myanmar_notification,/နောက်ဆုံး 5 လုံး/);assert.match(notice.notification,/末5位/);assert(notice.myanmar_notification.includes('#'+recipient.id));assert(notice.notification.includes(recipient.method==='wave'?'WavePay':'KBZPay'));
  const context=typeof notice.notification_data==='string'?JSON.parse(notice.notification_data):notice.notification_data;assert.equal(depositCorrection(context).method,recipient.method);assert.equal(context.request_id,recipient.id);
  const[[queue]]=await db.query('SELECT payload FROM push_delivery WHERE user_id=?',[recipient.uid]);const push=typeof queue.payload==='string'?JSON.parse(queue.payload):queue.payload;assert.deepEqual(push.data.reason_code,DEPOSIT_REFERENCE_REASON);assert.equal(push.data.method,recipient.method);assert.equal(push.data.request_id,recipient.id);assert.match(push.data.url,new RegExp('notification='+notice.id));assert(push.body.includes(recipient.language==='ch'?'末5位':'နောက်ဆုံး 5 လုံး'));
  const own=await fetch(base+'/notifications/item/private/'+notice.id,{headers:{Authorization:'Bearer '+recipient.token}});assert.equal(own.status,200);assert.deepEqual((await own.json()).notification.context,context);
  const inbox=await fetch(base+'/notifications/private/'+recipient.uid,{headers:{Authorization:'Bearer '+recipient.token}});assert.equal(inbox.status,200);assert.deepEqual((await inbox.json()).notifications.find(n=>n.id===notice.id).context,context);
  assert.equal((await fetch(base+'/notifications/item/private/'+notice.id,{headers:{Authorization:'Bearer '+other.token}})).status,404);
  assert.equal(events.filter(e=>Number(e[0])===recipient.uid).length,1);assert.deepEqual(events.find(e=>Number(e[0])===recipient.uid)[2].context,context);
  assert.equal((await financeWalletAction(app,staff,secret,'deposit',recipient.id,'cancel',body)).result,'already_processed');
  assert.equal(Number((await db.query('SELECT COUNT(*) n FROM notifications WHERE user_id=?',[recipient.uid]))[0][0].n),1);assert.equal(Number((await db.query('SELECT COUNT(*) n FROM push_delivery WHERE user_id=?',[recipient.uid]))[0][0].n),1);
  await assert.rejects(financeWalletAction(app,staff,secret,'withdraw',recipient.id,'cancel',body),{statusCode:400});
 }
});

test('a failed correction inbox insert rolls back the deposit cancellation and emits no notice',async()=>{
 const f=await fixture('my','wave'),conn=await db.getConnection(),count=events.length;
 const wrapped={query:(sql,...args)=>{if(/^INSERT INTO notifications\b/.test(sql))throw Error('Controlled correction inbox failure');return conn.query(sql,...args)},beginTransaction:()=>conn.beginTransaction(),commit:()=>conn.commit(),rollback:()=>conn.rollback(),release:()=>conn.release()};
 await assert.rejects(cancelDeposit({...app,mysql:{getConnection:async()=>wrapped}},{id:f.id,actor:'fixture',reason:rejectionFor('deposit',DEPOSIT_REFERENCE_REASON).my,reasonKey:DEPOSIT_REFERENCE_REASON}),/Controlled correction inbox failure/);
 const[[row]]=await db.query('SELECT status,cancel_reason FROM recharge_requests WHERE id=?',[f.id]);assert.equal(row.status,'pending');assert.equal(row.cancel_reason,null);assert.equal(events.length,count);
 assert.equal(Number((await db.query('SELECT COUNT(*) n FROM notifications WHERE user_id=?',[f.uid]))[0][0].n),0);assert.equal(Number((await db.query('SELECT COUNT(*) n FROM push_delivery WHERE user_id=?',[f.uid]))[0][0].n),0);
});

test('adding notification context preserves legacy inbox rows and is safe to repeat',async()=>{
 const table='tx_notice_'+randomUUID().replaceAll('-',''),reads=table+'_reads';
 try{
  await db.query(`CREATE TABLE ${table} LIKE notifications`);await db.query(`ALTER TABLE ${table} DROP COLUMN notification_data`);await db.query(`INSERT INTO ${table}(user_id,type,notification,myanmar_notification) VALUES(1,'system','legacy Chinese','legacy Myanmar')`);
  const wrapped={query:(sql,args)=>db.query(sql.replace(/\bnotifications\b/g,table).replace(/\bsystem_notification_reads\b/g,reads),args)};
  await ensureNotificationReads(wrapped);await ensureNotificationReads(wrapped);
  const[[row]]=await db.query(`SELECT notification,myanmar_notification,notification_data FROM ${table}`);assert.equal(row.notification,'legacy Chinese');assert.equal(row.myanmar_notification,'legacy Myanmar');assert.equal(row.notification_data,null);
 }finally{await db.query(`DROP TABLE IF EXISTS ${reads}`);await db.query(`DROP TABLE IF EXISTS ${table}`)}
});
