import {seedPayoutPath,seedPayoutReceipt} from './payout-fixture.js';
import './guard.js';
import test from 'node:test';import assert from 'node:assert/strict';import jwt from 'jsonwebtoken';import {randomUUID} from 'node:crypto';import WebSocket from 'ws';
import {getPool} from '../src/lib/db.js';import {snapshotPaymentOverrides,restorePaymentOverrides,setAllPaymentOverrides} from './payment-state-fixture.js';import {settleRound} from '../src/services/roundLifecycle.js';
const base='http://127.0.0.1:4000/api';
async function api(path,{token,staff,body,status=200}={}){if(body?.transfer_reference&&status===200)await seedPayoutPath(getPool(),path);const r=await fetch(base+path,{method:body?'POST':'GET',headers:{...(token?{Authorization:'Bearer '+token}:{}),...(staff?{Cookie:staff.cookie,'X-Finance-CSRF':staff.csrf}:{}),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(12000)});const data=await r.json();assert.equal(r.status,status,path+': '+JSON.stringify(data));return{data,r}}

test('financial review preserves sessions/support while restricting all new stakes and payouts until an audited release with owner-origin reviews protected',{timeout:60000},async()=>{
 const db=getPool(),prior=await snapshotPaymentOverrides(db),stamp=String(Date.now()).slice(-8),[[owner]]=await db.query("SELECT id,role,session_version FROM admin_users WHERE role IN ('super_admin','admin') ORDER BY id LIMIT 1"),ownerToken=jwt.sign({admin_id:owner.id,version:owner.session_version},process.env.ADMIN_JWT_SECRET);let uid,round,socket;
 const quiet=()=>{},app={mysql:db,wsConnections:new Map(),log:{info:quiet,error:quiet,warn:quiet},broadcastToUser:quiet,broadcastToAll:quiet,broadcastToAdmins:quiet,broadcastPublicNotification:quiet,emitAdminTx:async()=>{},sendPrivateNotification:async()=>{}};
 try{
  await setAllPaymentOverrides(db);const u=(await api('/auth/register',{body:{username:'review'+stamp.slice(-5),phone:'098'+stamp,password:'AccountReview#2026',language:'my'}})).data;uid=u.user_id;const token=u.token;
  await db.query('UPDATE users SET balance=40000,verified_recharge_amount=5000,commisionBalance=5000 WHERE user_id=?',[uid]);
  const login=await api('/finance-staff/login',{body:{username:process.env.TEST_FINANCE_STAFF_USERNAME,password:process.env.TEST_FINANCE_STAFF_PASSWORD}}),staff={cookie:login.r.headers.get('set-cookie').split(';')[0],csrf:login.data.csrf};
  const account={user_id:uid,method:'kpay',acc_name:'LOCAL REVIEW TEST',acc_number:'09000000000'};
  const commission=(await api('/withdraw/commission',{token,body:{...account,amount:5000}})).data.withdraw_id;
  const wid=(await api('/withdraw',{token,body:{...account,amount:5000}})).data.withdraw_id;
  async function act(action,body={},status=200){const d=(await api('/finance-staff/requests/withdraw/'+wid,{staff})).data;return(await api('/finance-staff/requests/withdraw/'+wid+'/'+action,{staff,body:{operation_id:randomUUID(),review_token:d.review_token,risk_checked:true,...body},status})).data}
  await act('claim');await act('verify',{amount:5000});
  const events=[];socket=new WebSocket('ws://127.0.0.1:4000/ws/'+uid+'?token='+encodeURIComponent(token));socket.on('message',x=>events.push(JSON.parse(String(x))));await new Promise((resolve,reject)=>{socket.once('open',resolve);socket.once('error',reject)});
  for(let n=0;n<100&&!events.some(e=>e.type==='online_count');n++)await new Promise(r=>setTimeout(r,10));assert.equal(socket.readyState,WebSocket.OPEN);
  const operation_id=randomUUID(),restriction={operation_id,reason:'Local test incorrect credit review'};
  const first=(await api('/finance-staff/users/'+uid+'/restrict',{staff,body:restriction})).data;assert.equal(first.account_review.active,true);
  assert.equal((await api('/finance-staff/users/'+uid+'/restrict',{staff,body:restriction})).data.duplicate,true);
  await new Promise(r=>setTimeout(r,100));assert(events.some(e=>e.type==='account_review'&&e.data.account_restricted));assert(!events.some(e=>e.type==='force_logout'));assert.equal(socket.readyState,WebSocket.OPEN);
  assert.equal((await api('/init/'+uid,{token})).data.user.account_restricted,true);await api('/auth/me',{token});
  const chat=(await api('/support/chat/messages',{token,body:{owner_id:uid,text:'Local review test: support stays available',client_id:randomUUID()}})).data;
  const csLogin=await api('/support-staff/login',{body:{username:process.env.TEST_SUPPORT_STAFF_USERNAME,password:process.env.TEST_SUPPORT_STAFF_PASSWORD}}),cs={cookie:csLogin.r.headers.get('set-cookie').split(';')[0],csrf:csLogin.data.csrf};assert.equal(Number((await api('/support-staff/conversations/'+chat.conversation_id+'/messages',{staff:cs})).data.conversation.account_restricted),1);

  for(const kind of ['one','two','three'])await api('/bet/'+kind,{token,body:{user_id:uid,play_id:1,amount:500,...(kind==='one'?{animal:'ကျား'}:kind==='two'?{animal1:'ကျား',animal2:'ဆင်'}:{animal1:'ကျား',animal2:'ဆင်',animal3:'ငါး'}),client_request_id:randomUUID()},status:403});
  assert((await api('/withdraw/eligibility/'+uid,{token})).data.reasons.includes('account_review'));
  await api('/withdraw',{token,body:{...account,amount:5000},status:403});await api('/withdraw/commission',{token,body:{...account,amount:5000},status:403});await act('complete',{bank_checked:true,transfer_reference:'03127'},409);
  await api('/finance-staff/users/'+uid+'/unrestrict',{staff,body:{operation_id:randomUUID(),reason:'Missing current version'} ,status:409});
  await api('/admin/withdraw/commission/'+commission+'/approve',{token:ownerToken,body:{},status:403});await api('/admin/withdraw/'+wid+'/approve',{token:ownerToken,body:{},status:409});
  let detail=(await api('/admin/users/'+uid,{token:ownerToken})).data;assert(detail.accountReview.active);const observed=detail.accountReview.version;const refreshed=(await api('/finance-staff/users/'+uid+'/restrict',{staff,body:{operation_id:randomUUID(),reason:'Additional local review before owner release'}})).data;assert(refreshed.account_review.version>observed);await api('/admin/users/'+uid+'/account-review',{token:ownerToken,body:{restricted:false,reason:'Stale owner decision',expected_version:observed,client_request_id:randomUUID()},status:409});detail=(await api('/admin/users/'+uid,{token:ownerToken})).data;
  const ownerReview=(await api('/admin/users/'+uid+'/account-review',{token:ownerToken,body:{restricted:true,reason:'Owner review must stay owner-controlled',expected_version:detail.accountReview.version,client_request_id:randomUUID()}})).data.account_review;
  await api('/finance-staff/users/'+uid+'/unrestrict',{staff,body:{operation_id:randomUUID(),reason:'Cannot release owner review',expected_version:ownerReview.version},status:403});
  await api('/finance-staff/users/'+uid+'/restrict',{staff,body:{operation_id:randomUUID(),reason:'Cannot relabel owner review'},status:403});
  const locked=(await api('/finance-staff/users/'+uid,{staff})).data.user;assert.equal(locked.can_release_account_review,false);assert.equal(Number(locked.account_review_version),ownerReview.version);
  detail=(await api('/admin/users/'+uid,{token:ownerToken})).data;
  const adjust={amount:-5000,reason:'Local test credit correction',client_request_id:randomUUID()};await api('/admin/users/'+uid+'/adjust-balance',{token:ownerToken,body:adjust});await api('/admin/users/'+uid+'/adjust-balance',{token:ownerToken,body:adjust});
  let [[row]]=await db.query('SELECT balance,auth_version,account_restricted FROM users WHERE user_id=?',[uid]);assert.equal(Number(row.balance),30000);assert.equal(Number(row.account_restricted),1);
  const release={restricted:false,reason:'Local test reconciliation completed',expected_version:detail.accountReview.version,client_request_id:randomUUID()};
  await api('/admin/users/'+uid+'/account-review',{token:ownerToken,body:{...release,expected_version:0},status:409});
  const released=(await api('/admin/users/'+uid+'/account-review',{token:ownerToken,body:release})).data;assert.equal(released.account_review.active,false);await api('/admin/users/'+uid+'/account-review',{token:ownerToken,body:release});
  assert.equal(Number((await api('/support-staff/conversations/'+chat.conversation_id+'/messages',{staff:cs})).data.conversation.account_restricted),0);assert.equal((await api('/init/'+uid,{token})).data.user.account_restricted,false);await api('/auth/me',{token});
  await act('complete',{bank_checked:true,transfer_reference:'03127'});
  const[d]=await db.query("INSERT INTO drawing(status,operation,resultOne,resultTwo,resultThree,betting_deadline_at) VALUES('active','continue','none','none','none',DATE_ADD(UTC_TIMESTAMP(),INTERVAL 5 MINUTE))");round=d.insertId;
  await api('/bet/one',{token,body:{user_id:uid,play_id:round,amount:500,animal:'ကျား',client_request_id:randomUUID()}});
  const[[audit]]=await db.query("SELECT COUNT(*) n FROM admin_audit_log WHERE target_type='user' AND target_id=? AND action='release_account_review'",[uid]);assert.equal(Number(audit.n),1);
  const financeReview=(await api('/finance-staff/users/'+uid+'/restrict',{staff,body:{operation_id:randomUUID(),reason:'Local finance reconciliation'}})).data.account_review;
  assert.equal((await api('/finance-staff/users/'+uid,{staff})).data.user.can_release_account_review,true);
  await api('/finance-staff/users/'+uid+'/unrestrict',{staff,body:{operation_id:randomUUID(),reason:'Stale finance release',expected_version:financeReview.version-1},status:409});
  const [[beforeRelease]]=await db.query('SELECT balance,auth_version FROM users WHERE user_id=?',[uid]);
  const financeRelease={operation_id:randomUUID(),reason:'Finance reconciliation checked',expected_version:financeReview.version};
  const outcomes=await Promise.all([api('/finance-staff/users/'+uid+'/unrestrict',{staff,body:financeRelease}),api('/finance-staff/users/'+uid+'/unrestrict',{staff,body:financeRelease})]);
  assert.deepEqual(outcomes.map(r=>r.data.duplicate).sort(),[false,true]);assert(outcomes.every(r=>r.data.account_review.active===false));
  assert.equal(outcomes[0].data.previous_account_review.actor,financeReview.actor);
  await api('/finance-staff/users/'+uid+'/unrestrict',{staff,body:{...financeRelease,reason:'Changed payload cannot reuse ID'},status:409});
  await api('/finance-staff/users/'+uid+'/unrestrict',{staff,body:{...financeRelease,operation_id:randomUUID()},status:409});
  const [[afterRelease]]=await db.query('SELECT balance,auth_version,account_restricted FROM users WHERE user_id=?',[uid]);assert.equal(Number(afterRelease.account_restricted),0);assert.equal(Number(afterRelease.balance),Number(beforeRelease.balance));assert.equal(afterRelease.auth_version,beforeRelease.auth_version);
  assert.equal((await api('/finance-staff/users/'+uid,{staff})).data.user.can_release_account_review,false);
  const [[financeAudit]]=await db.query("SELECT COUNT(*) n FROM finance_audit WHERE target_type='user' AND target_id=? AND action='unrestrict'",[uid]);assert.equal(Number(financeAudit.n),1);
  const [[releaseNote]]=await db.query("SELECT COUNT(*) n FROM finance_user_notes WHERE user_id=? AND note=?",[uid,'ငွေစာရင်း ကန့်သတ်ချက်ဖြေလွှတ်: '+financeRelease.reason]);assert.equal(Number(releaseNote.n),1);
  const history=(await api('/finance-staff/users/'+uid+'/history?category=staff&limit=50',{staff})).data.data;const releaseEvents=history.filter(r=>r.action==='staff_unrestrict');assert.equal(releaseEvents.length,1);assert.equal(releaseEvents[0].detail.reason,financeRelease.reason);assert.equal(releaseEvents[0].title,'ငွေစာရင်းကန့်သတ်ချက် ဖြေလွှတ်ခဲ့သည်');
  await api('/auth/me',{token});assert.equal(socket.readyState,WebSocket.OPEN);assert(!events.some(e=>e.type==='force_logout'));
  console.log('Restricted account keeps its socket, token and support; all stake shapes and withdrawal channels blocked, correction once, stale owner release blocked, explicit release restores play.');
 }finally{socket?.close();if(round)await settleRound(app,round,{reason:'manual'}).catch(()=>{});await restorePaymentOverrides(db,prior);await db.end()}
});
