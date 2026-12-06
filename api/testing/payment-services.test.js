import {seedPayoutPath} from './payout-fixture.js';
import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import WebSocket from 'ws';
import {getPool} from '../src/lib/db.js';
import {ensurePaymentServiceSchema} from '../src/plugins/payment-service.js';
import {snapshotPaymentOverrides,restorePaymentOverrides} from './payment-state-fixture.js';

const base='http://127.0.0.1:4000/api';
async function request(path,{method='GET',body,token,cookie,csrf,status=200}={}){
 if(body?.transfer_reference&&status===200)await seedPayoutPath((await import('../src/lib/db.js')).getPool(),path);
 const response=await fetch(base+path,{method,headers:{...(body!==undefined?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{}),...(cookie?{Cookie:cookie}:{}),...(csrf?{'X-Finance-CSRF':csrf}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000)});
 const data=await response.json();assert.equal(response.status,status,path+': '+JSON.stringify(data));return{data,response};
}
const unchanged=state=>({open:state.open,mode:state.mode,override:state.override,override_until:state.override_until,override_by:state.override_by,reason:state.reason,next_open_at:state.next_open_at,closes_at:state.closes_at});
async function waitFor(events,predicate,{after=0,timeout=3000}={}){
 const end=Date.now()+timeout;while(Date.now()<end){const event=events.slice(after).find(predicate);if(event)return event;await new Promise(resolve=>setTimeout(resolve,15))}assert.fail('Expected local payment event was not received');
}
const payload=event=>event.data||event;

test('deposit and withdrawal controls isolate new submissions, preserve queued work and broadcast both service states',{timeout:75000},async()=>{
 const db=getPool(),stamp=String(Date.now()),sockets=[];let prior,ownerId,receiverId,oldReceiverDefaults=[];
 const connect=async path=>{const socket=new WebSocket('ws://127.0.0.1:4000/ws/'+path),events=[];sockets.push(socket);socket.on('message',raw=>{try{events.push(JSON.parse(raw.toString()))}catch{}});socket.on('error',()=>{});await new Promise((resolve,reject)=>{socket.once('open',resolve);socket.once('error',reject)});return{socket,events}};
 try{
  prior=await snapshotPaymentOverrides(db);
  // A startup migration inherits only previously uninitialized services and
  // never overwrites a service an operator already configured independently.
  await db.query("UPDATE settings SET payment_override='closed',payment_override_until=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 10 MINUTE),payment_override_by='migration legacy',payment_override_at=UTC_TIMESTAMP(),payment_deposit_override=NULL,payment_deposit_override_until=NULL,payment_deposit_override_by=NULL,payment_deposit_override_at=NULL,payment_withdraw_override='open',payment_withdraw_override_until=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 20 MINUTE),payment_withdraw_override_by='preserve independent',payment_withdraw_override_at=UTC_TIMESTAMP() WHERE id=1");
  const migrationBefore=await snapshotPaymentOverrides(db);await ensurePaymentServiceSchema(db);const migrated=await snapshotPaymentOverrides(db);
  for(const suffix of ['override','override_until','override_by','override_at']){assert.deepEqual(migrated['payment_deposit_'+suffix],migrationBefore['payment_'+suffix]);assert.deepEqual(migrated['payment_withdraw_'+suffix],migrationBefore['payment_withdraw_'+suffix])}
  await ensurePaymentServiceSchema(db);assert.deepEqual(await snapshotPaymentOverrides(db),migrated,'restarting migration preserves all independent settings');await restorePaymentOverrides(db,prior);
  const[owner]=await db.query("INSERT INTO admin_users(name,email,password,role) VALUES(?,?,?,'super_admin')",['Payment service fixture','payment-services-'+stamp+'@example.test',await bcrypt.hash('LocalPaymentsOnly2026',4)]);ownerId=owner.insertId;
  const admin=jwt.sign({admin_id:ownerId,version:1},process.env.ADMIN_JWT_SECRET,{expiresIn:'10m'});
  const login=await request('/finance-staff/login',{method:'POST',body:{username:process.env.TEST_FINANCE_STAFF_USERNAME,password:process.env.TEST_FINANCE_STAFF_PASSWORD}}),finance={cookie:login.response.headers.get('set-cookie').split(';')[0],csrf:login.data.csrf};
  const support=await request('/support-staff/login',{method:'POST',body:{username:process.env.TEST_SUPPORT_STAFF_USERNAME,password:process.env.TEST_SUPPORT_STAFF_PASSWORD}}),supportCookie=support.response.headers.get('set-cookie').split(';')[0];
  const global=async mode=>(await request('/admin/payment',{method:'POST',token:admin,body:{mode}})).data;
  const set=async(service,mode,asFinance=false)=>{const expected_revision=asFinance?(await request('/finance-staff/payment',finance)).data.revision:undefined;return(await request(asFinance?'/finance-staff/payment':'/admin/payment',{method:'POST',...(asFinance?finance:{token:admin}),body:{service,mode,expected_revision}})).data};
  const view=async path=>(await request(path)).data;
  await request('/finance-staff/payment',{status:401});await request('/admin/payment',{status:401});
  await request('/finance-staff/payment',{cookie:supportCookie,status:401});
  await request('/finance-staff/payment',{method:'POST',cookie:supportCookie,body:{service:'deposit',mode:'closed'},status:401});
  await request('/finance-staff/payment',{method:'POST',cookie:finance.cookie,body:{service:'deposit',mode:'closed'},status:403});
  await request('/finance-staff/payment',{method:'POST',cookie:finance.cookie,csrf:'incorrect',body:{service:'deposit',mode:'closed'},status:403});
  for(const body of [{mode:'closed'},{service:'both',mode:'closed'},{service:'deposit',mode:'invalid'}])await request('/finance-staff/payment',{method:'POST',...finance,body,status:400});
  await request('/admin/payment',{method:'POST',token:admin,body:{service:'other',mode:'closed'},status:400});
  await request('/admin/payment',{method:'POST',token:admin,body:{service:'deposit',mode:'invalid'},status:400});
  let state=await global('open');assert(state.open&&state.services.deposit.open&&state.services.withdraw.open);
  const user=(await request('/auth/register',{method:'POST',body:{username:'pay'+stamp.slice(-8),phone:'099'+stamp,password:'PaymentServices2026',language:'my'}})).data,token=user.token,uid=user.user_id;
  await request('/finance-staff/payment',{token,status:401});
  await db.query('UPDATE users SET balance=100000,commisionBalance=10000,turnover_required=0,turnover_done=0 WHERE user_id=?',[uid]);
  await db.query("INSERT INTO recharge_requests(user_id,amount,method,acc_name,acc_number,transaction_number,status) VALUES(?,10000,'test','local','local',?,'completed')",[uid,'qualification-'+stamp]);
  [oldReceiverDefaults]=await db.query("SELECT id,is_default FROM deposit_receiver_accounts WHERE method='kpay'");await db.query("UPDATE deposit_receiver_accounts SET is_default=0 WHERE method='kpay'");
  const[receiver]=await db.query("INSERT INTO deposit_receiver_accounts(method,phone,name,is_active,is_default) VALUES('kpay',?,?,1,1)",['099'+stamp.slice(-8),'LOCAL PAYMENT FIXTURE']);receiverId=receiver.insertId;
  const userWs=await connect(uid+'?token='+encodeURIComponent(token));
  const initial=await waitFor(userWs.events,event=>event.type==='payment_status');assert(initial.services.deposit.open&&initial.services.withdraw.open,'player reconnect snapshot includes both services');
  const adminWs=await connect('admin?token='+encodeURIComponent(admin));
  const ping=setInterval(()=>{if(adminWs.socket.readyState===1)adminWs.socket.send(JSON.stringify({type:'ping'}))},20);try{await waitFor(adminWs.events,event=>event.type==='pong')}finally{clearInterval(ping)}
  state=await set('deposit','closed');assert.equal(state.open,false,'legacy availability means both services open');assert.equal(state.services.deposit.open,false);assert.equal(state.services.withdraw.open,true);
  const contract=(await view('/payment/status'));assert.equal(contract.services.deposit.open,false);assert.equal(contract.services.withdraw.open,true);assert.equal(contract.open,false);
  assert.deepEqual(unchanged((await request('/finance-staff/payment',finance)).data.services.withdraw),unchanged(state.services.withdraw));
  const adminEvent=await waitFor(adminWs.events,event=>event.type==='payment_status'&&payload(event).services?.deposit.open===false);assert.equal(payload(adminEvent).services.withdraw.open,true);
  const blockedDeposit={user_id:uid,amount:10000,method:'kpay',acc_name:'LOCAL ONLY',acc_number:'09123456789',transaction_number:'payment-service-'+stamp};
  assert.equal((await request('/recharge',{method:'POST',token,body:blockedDeposit,status:403})).data.code,'payment_closed');await request('/recharge/recipient?method=kpay',{token,status:403});
  const eligibility=(await request('/withdraw/eligibility/'+uid,{token})).data;assert.equal(eligibility.paymentOpen,true);assert.equal(eligibility.canWithdraw,true);
  const account={user_id:uid,method:'kpay',acc_name:'LOCAL ONLY',acc_number:'09123456789'};
  const withdraw=(await request('/withdraw',{method:'POST',token,body:{...account,amount:5000}})).data.withdraw_id;
  const commission=(await request('/withdraw/commission',{method:'POST',token,body:{...account,amount:5000}})).data.withdraw_id;
  const depositBefore=unchanged(state.services.deposit);
  state=await set('withdraw','closed',true);assert.deepEqual(unchanged(state.services.deposit),depositBefore,'finance changing withdraw cannot reopen or rewrite deposit');
  state=await set('deposit','open',true);assert(state.services.deposit.open&&!state.services.withdraw.open);
  const recipient=(await request('/recharge/recipient?method=kpay',{token})).data;
  const recharge=(await request('/recharge',{method:'POST',token,body:{...blockedDeposit,recipient_token:recipient.token}})).data.recharge_id;
  const closedEligibility=(await request('/withdraw/eligibility/'+uid,{token})).data;assert.equal(closedEligibility.paymentOpen,false);
  await request('/withdraw',{method:'POST',token,body:{...account,amount:5000},status:403});
  await request('/withdraw/commission',{method:'POST',token,body:{...account,amount:5000},status:403});
  state=await set('deposit','closed');assert(!state.services.deposit.open&&!state.services.withdraw.open);
  const financeAction=async(type,id,action,body={})=>{
   const detail=(await request(`/finance-staff/requests/${type}/${id}`,finance)).data;
   return(await request(`/finance-staff/requests/${type}/${id}/${action}`,{method:'POST',...finance,body:{operation_id:randomUUID(),review_token:detail.review_token,risk_checked:true,...body}})).data;
  };
  await financeAction('withdraw',withdraw,'claim');await financeAction('withdraw',withdraw,'verify',{amount:5000});await financeAction('withdraw',withdraw,'complete',{bank_checked:true,transfer_reference:'03127'});
  await financeAction('deposit',recharge,'hold',{reason:'Local service-control review'});await financeAction('deposit',recharge,'release-hold',{reason:'Local review complete'});await financeAction('deposit',recharge,'approve',{amount:10000,bank_checked:true});
  await request(`/admin/withdraw/commission/${commission}/approve`,{method:'POST',token:admin,body:{transfer_reference:'03127'}});
  await request(`/admin/withdraw/commission/${commission}/approve`,{method:'POST',token:admin,body:{transfer_reference:'03127'},status:400});
  const[[wallet]]=await db.query('SELECT commisionBalance,withdraw_hold FROM users WHERE user_id=?',[uid]);assert.equal(Number(wallet.commisionBalance),5000);assert.equal(Number(wallet.withdraw_hold),0);
  const pending=(await request('/withdraw/pending/'+uid,{token})).data;assert.equal(pending.pending_withdrawals.length,0);
  const history=(await request('/withdraw/history/'+uid,{token})).data;assert(history.history.some(row=>Number(row.id)===Number(withdraw)&&row.status==='completed'));
  const depositHistory=(await request('/recharge/history/'+uid,{token})).data;assert(depositHistory.history.some(row=>Number(row.id)===Number(recharge)&&row.status==='completed'));
  const staleRevision=(await request('/finance-staff/payment',finance)).data.revision;await set('deposit','closed');await request('/finance-staff/payment',{method:'POST',...finance,body:{service:'deposit',mode:'open',expected_revision:staleRevision},status:409});assert.equal((await request('/finance-staff/payment',finance)).data.services.deposit.open,false);
  const revisionBefore=Number((await request('/admin/payment',{token:admin})).data.revision);
  await Promise.all([set('deposit','open'),set('withdraw','closed')]);state=(await request('/admin/payment',{token:admin})).data;
  assert.equal(state.services.deposit.open,true);assert.equal(state.services.withdraw.open,false);assert.equal(Number(state.revision),revisionBefore+2,'concurrent independent updates retain both values under a row lock');
  state=await set('deposit','closed');
  const depositStillClosed=unchanged(state.services.deposit),eventStart=userWs.events.length;
  state=await set('withdraw','auto',true);assert.equal(state.services.withdraw.mode,'AUTO');assert.deepEqual(unchanged(state.services.deposit),depositStillClosed);
  await waitFor(userWs.events,event=>event.type==='payment_status'&&event.services?.withdraw.mode==='AUTO',{after:eventStart});
  // Even with aggregate open=false, expiry of one manual override must publish
  // its AUTO mode/next-opening change and leave the other service untouched.
  state=await set('withdraw','closed',true);const expiredStart=userWs.events.length;
  await db.query('UPDATE settings SET payment_withdraw_override_until=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 SECOND),payment_service_revision=payment_service_revision+1 WHERE id=1');
  await waitFor(userWs.events,event=>event.type==='payment_status'&&event.services?.withdraw.mode==='AUTO'&&event.services?.deposit.mode==='MANUAL',{after:expiredStart,timeout:23000});
  state=(await request('/admin/payment',{token:admin})).data;assert.equal(state.services.withdraw.mode,'AUTO');assert.equal(state.services.deposit.open,false);
  for(const mode of ['open','closed','auto']){state=await global(mode);assert.equal(state.services.deposit.mode,mode==='auto'?'AUTO':'MANUAL');assert.equal(state.services.withdraw.mode,mode==='auto'?'AUTO':'MANUAL');if(mode!=='auto'){assert.equal(state.services.deposit.open,mode==='open');assert.equal(state.services.withdraw.open,mode==='open')}}
  const[audit]=await db.query("SELECT service,actor FROM payment_events WHERE actor IN (?,?)",['admin#'+ownerId,'finance#'+login.data.staff.id]);assert(audit.some(row=>row.service==='deposit'));assert(audit.some(row=>row.service==='withdraw'));assert(audit.some(row=>row.service==='both'));
  const[financeAudit]=await db.query("SELECT detail FROM finance_audit WHERE staff_id=? AND JSON_UNQUOTE(JSON_EXTRACT(detail,'$.service'))='withdraw'",[login.data.staff.id]);assert(financeAudit.length>0,'finance service updates retain staff identity and service in audit');
 }finally{
  for(const socket of sockets)socket.terminate();await restorePaymentOverrides(db,prior);
  if(receiverId)await db.query('DELETE FROM deposit_receiver_accounts WHERE id=?',[receiverId]);
  for(const row of oldReceiverDefaults)await db.query('UPDATE deposit_receiver_accounts SET is_default=? WHERE id=?',[row.is_default,row.id]);
  if(ownerId){await db.query('DELETE FROM admin_audit_log WHERE admin_id=?',[ownerId]);await db.query('DELETE FROM admin_users WHERE id=?',[ownerId])}
  await db.end();
 }
});
