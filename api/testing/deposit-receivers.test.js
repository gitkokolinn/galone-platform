import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import {getPool} from '../src/lib/db.js';
import {receiverScheduleMatches as matches,receiverSchedulesOverlap as overlaps,resolveDepositReceiver,verifyRecipient} from '../src/services/depositReceivers.js';

const at=value=>new Date(value+'+06:30');
test('receiver schedules use Myanmar time, half-open boundaries and overnight ranges',()=>{
 const a={kind:'daily',start_time:'23:00',end_time:'01:00'};
 assert.ok(matches(a,at('2026-11-16T23:00')));assert.ok(matches(a,at('2026-11-17T00:59')));assert.equal(matches(a,at('2026-11-17T01:00')),false);
 assert.equal(overlaps(a,{kind:'daily',start_time:'01:00',end_time:'23:00'}),false);
 assert.ok(overlaps(a,{kind:'daily',start_time:'00:30',end_time:'02:00'}));
 const b={kind:'dated',starts_at:at('2026-11-16T22:00'),ends_at:at('2026-11-17T00:30')};assert.ok(overlaps(a,b));assert.ok(matches(b,b.starts_at));assert.equal(matches(b,b.ends_at),false);
 assert.equal(overlaps(a,{kind:'dated',starts_at:at('2026-11-16T10:00'),ends_at:at('2026-11-16T12:00')}),false);
});

test('owner config rotates receiver numbers, rejects conflicts, preserves an issued recipient and enforces roles',async()=>{
 const db=getPool(),base='http://127.0.0.1:4000/api',stamp=Date.now().toString(),ids=[],scheduleIds=[];
 const [[oldOverride]]=await db.query('SELECT payment_override,payment_override_until,payment_override_by FROM settings WHERE id=1');
 const [oldAccounts]=await db.query("SELECT id,is_default,is_active FROM deposit_receiver_accounts WHERE method='wave'");
 const [oldSchedules]=await db.query("SELECT s.id,s.is_active FROM deposit_receiver_schedules s JOIN deposit_receiver_accounts a ON a.id=s.account_id WHERE a.method='wave'");
 let ownerId,token;
 const call=async(path,{method='GET',body,auth=token,status=200}={})=>{const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(auth?{Authorization:'Bearer '+auth}:{})},...(body?{body:JSON.stringify(body)}:{})});const d=await r.json();assert.equal(r.status,status,path+': '+JSON.stringify(d));return d};
 try{
  const email='receiver'+stamp+'@example.test',password='Owner#'+stamp,[r]=await db.query("INSERT INTO admin_users(name,email,password,role) VALUES(?,?,?,'super_admin')",['Receiver fixture',email,await bcrypt.hash(password,10)]);ownerId=r.insertId;
  token=(await call('/admin/auth/login',{method:'POST',body:{email,password},auth:null})).token;assert.ok(token);
  await call('/admin/deposit-receivers',{auth:null,status:401});
  await db.query("UPDATE settings SET payment_override='open',payment_override_until=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 10 MINUTE) WHERE id=1");
  await db.query("UPDATE deposit_receiver_accounts SET is_active=0,is_default=0 WHERE method='wave'");await db.query("UPDATE deposit_receiver_schedules s JOIN deposit_receiver_accounts a ON a.id=s.account_id SET s.is_active=0 WHERE a.method='wave'");
  const a=await call('/admin/deposit-receivers/accounts',{method:'POST',body:{method:'wave',phone:'099'+stamp.slice(-8),name:'လက်ခံသူ တစ်',is_default:true}});ids.push(a.id);
  const b=await call('/admin/deposit-receivers/accounts',{method:'POST',body:{method:'wave',phone:'098'+stamp.slice(-8),name:'လက်ခံသူ နှစ်'}});ids.push(b.id);
  const daily=await call('/admin/deposit-receivers/schedules',{method:'POST',body:{account_id:b.id,kind:'daily',start_time:'23:00',end_time:'01:00'}});scheduleIds.push(daily.id);
  assert.equal((await resolveDepositReceiver(db,'wave',{now:at('2027-02-03T23:30')})).id,b.id);
  assert.equal((await resolveDepositReceiver(db,'wave',{now:at('2027-02-04T01:00')})).id,a.id);
  await call('/admin/deposit-receivers/schedules',{method:'POST',body:{account_id:a.id,kind:'daily',start_time:'00:30',end_time:'02:00'},status:409});
  const dated=await call('/admin/deposit-receivers/schedules',{method:'POST',body:{account_id:b.id,kind:'dated',starts_at:'2027-02-03T06:00:00Z',ends_at:'2027-02-03T07:00:00Z'}});scheduleIds.push(dated.id);
  assert.equal((await resolveDepositReceiver(db,'wave',{now:new Date('2027-02-03T06:30:00Z')})).id,b.id);
  for(const id of scheduleIds)await call('/admin/deposit-receivers/schedules/'+id,{method:'PATCH',body:{is_active:false}});
  const user=await call('/auth/register',{method:'POST',auth:null,body:{username:'လက်ခံ'+String(stamp).slice(-6),phone:'097'+stamp.slice(-8),password:'123456',language:'my'}});
  await call('/admin/deposit-receivers',{auth:user.token,status:401});
  const recipient=await call('/recharge/recipient?method=wave',{auth:user.token});assert.equal(recipient.id,a.id);
  await call('/admin/deposit-receivers/accounts/'+b.id,{method:'PATCH',body:{is_default:true}});assert.equal((await resolveDepositReceiver(db,'wave')).id,b.id);
  assert.throws(()=>verifyRecipient(recipient.token,'wrong','wave'));assert.throws(()=>verifyRecipient(recipient.token,user.user_id,'kpay'));assert.throws(()=>verifyRecipient(recipient.token+'x',user.user_id,'wave'));
  await db.query("UPDATE settings SET payment_override='open',payment_override_until=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 10 MINUTE) WHERE id=1");
  const deposit=await call('/recharge',{method:'POST',auth:user.token,body:{user_id:user.user_id,amount:5000,method:'wave',acc_name:'ကစားသူ',acc_number:'097'+stamp.slice(-8),transaction_number:'recipient-'+stamp,recipient_token:recipient.token}});
  const [[saved]]=await db.query('SELECT recipient_id,recipient_phone,recipient_name FROM recharge_requests WHERE id=?',[deposit.recharge_id]);assert.equal(saved.recipient_id,a.id);assert.equal(saved.recipient_phone,recipient.phone);assert.equal(saved.recipient_name,recipient.name);
  const history=await call('/recharge/history/'+user.user_id,{auth:user.token});assert.ok(JSON.stringify(history).includes(recipient.phone));
  const [[balance]]=await db.query('SELECT balance FROM users WHERE user_id=?',[user.user_id]);assert.equal(Number(balance.balance),0,'a submitted request cannot credit funds');
 }finally{
  if(scheduleIds.length)await db.query('DELETE FROM deposit_receiver_schedules WHERE id IN (?)',[scheduleIds]);if(ids.length)await db.query('DELETE FROM deposit_receiver_accounts WHERE id IN (?)',[ids]);
  for(const a of oldAccounts)await db.query('UPDATE deposit_receiver_accounts SET is_active=?,is_default=? WHERE id=?',[a.is_active,a.is_default,a.id]);
  for(const s of oldSchedules)await db.query('UPDATE deposit_receiver_schedules SET is_active=? WHERE id=?',[s.is_active,s.id]);
  if(ownerId){await db.query('DELETE FROM admin_audit_log WHERE admin_id=?',[ownerId]);await db.query('DELETE FROM admin_users WHERE id=?',[ownerId])}
  await db.query('UPDATE settings SET payment_override=?,payment_override_until=?,payment_override_by=? WHERE id=1',[oldOverride.payment_override,oldOverride.payment_override_until,oldOverride.payment_override_by]);await db.end();
 }
});
