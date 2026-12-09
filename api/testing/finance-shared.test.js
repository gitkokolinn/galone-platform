import {seedPayoutPath,seedPayoutReceipt} from './payout-fixture.js';
import './guard.js';
import jwt from 'jsonwebtoken';
import {snapshotPaymentOverrides,restorePaymentOverrides,setAllPaymentOverrides} from './payment-state-fixture.js';
import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import bcrypt from 'bcrypt';import {getPool} from '../src/lib/db.js';
const base='http://127.0.0.1:4000/api';
async function api(path,{method='GET',body,token,staff,status=200,headers={}}={}){if(body?.transfer_reference&&status===200)await seedPayoutPath(getPool(),path);const r=await fetch(base+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{}),...(staff?{Cookie:staff.cookie,'X-Finance-CSRF':staff.csrf}:{}),...headers},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000)});const d=await r.json();assert.equal(r.status,status,`${path}: ${JSON.stringify(d)}`);return{data:d,response:r}}
async function login(username=process.env.TEST_FINANCE_STAFF_USERNAME,password=process.env.TEST_FINANCE_STAFF_PASSWORD){const{data,response}=await api('/finance-staff/login',{method:'POST',body:{username,password}});return{...data,cookie:response.headers.get('set-cookie').split(';')[0]}}
const get=(path,staff)=>api('/finance-staff'+path,{staff}).then(r=>r.data);
const act=async(staff,type,id,action,body={},status=200)=>{const d=await get(`/requests/${type}/${id}`,staff);return api(`/finance-staff/requests/${type}/${id}/${action}`,{method:'POST',staff,body:{operation_id:randomUUID(),review_token:d.review_token,risk_checked:true,...body},status}).then(r=>r.data)};
test('original User API and Finance Staff share a local-only test ledger',{timeout:60000},async()=>{
const db=getPool(),savedPayment=await snapshotPaymentOverrides(db),staff=await login(),suffix=Date.now().toString().slice(-9),password='TestFinanceShared#2026';let uid,staff2id;
try{
await setAllPaymentOverrides(db);
assert.equal((await get('/config',staff)).real_money,false);assert.equal((await get('/summary',staff)).environment,'testing');await api('/finance-staff/summary',{status:401});
const u=(await api('/auth/register',{method:'POST',body:{username:'f'+randomUUID().replaceAll('-','').slice(0,11),phone:'09'+suffix,password,language:'my'}})).data;uid=u.user_id;const token=u.token;
const balance=async()=>Number((await db.query('SELECT balance FROM users WHERE user_id=?',[uid]))[0][0].balance);
const account={user_id:uid,method:'kpay',acc_name:'TEST ONLY NO CASH',acc_number:'09000000000'};
const deposit=(await api('/recharge',{method:'POST',token,body:{...account,amount:10000,transaction_number:'TEST-FINANCE-'+suffix}})).data.recharge_id;
assert((await get('/requests/deposit?status=pending&q='+encodeURIComponent(u.username),staff)).data.some(r=>r.id===deposit));assert.equal(await balance(),0);
const d=await get('/requests/deposit/'+deposit,staff);assert.equal(d.request.transaction_number,'TEST-FINANCE-'+suffix);assert(!('tg_chat_id' in d.request));
await api(`/finance-staff/requests/deposit/${deposit}/approve`,{method:'POST',staff,headers:{'X-Finance-CSRF':'wrong'},body:{review_token:d.review_token,amount:10000,bank_checked:true},status:403});
await act(staff,'deposit',deposit,'approve',{amount:5000,bank_checked:true},409);await act(staff,'deposit',deposit,'hold',{reason:'Local test review hold'});await act(staff,'deposit',deposit,'approve',{amount:10000,bank_checked:true},409);await act(staff,'deposit',deposit,'release-hold',{reason:'Local test review complete'});
const review=await get('/requests/deposit/'+deposit,staff),payload={amount:10000,bank_checked:true,risk_checked:true,review_token:review.review_token};await Promise.all([api(`/finance-staff/requests/deposit/${deposit}/approve`,{method:'POST',staff,body:payload}),api(`/finance-staff/requests/deposit/${deposit}/approve`,{method:'POST',staff,body:payload})]);const credited=await balance();assert(credited>=10000);const [[ledger]]=await db.query("SELECT COUNT(*) AS n FROM transactions WHERE user_id=? AND ref_type='deposit' AND ref_id=? AND type='recharge'",[uid,deposit]);assert.equal(Number(ledger.n),1);const [[req]]=await db.query('SELECT bonus_amount FROM recharge_requests WHERE id=?',[deposit]);assert.equal(credited,10000+Number(req.bonus_amount||0));
await db.query('UPDATE users SET turnover_done=turnover_required WHERE user_id=?',[uid]);
const withdraw=(await api('/withdraw',{method:'POST',token,body:{...account,amount:5000}})).data.withdraw_id;
const [second]=await db.query("INSERT INTO staff_accounts(name,username,password_hash,role) VALUES(?,?,?,'finance_staff')",['Test staff 2','finance_second_'+suffix,await bcrypt.hash(password,4)]);staff2id=second.insertId;const other=await login('finance_second_'+suffix,password);
await act(staff,'withdraw',withdraw,'claim');await act(other,'withdraw',withdraw,'claim',{},409);await act(staff,'withdraw',withdraw,'complete',{bank_checked:true,transfer_reference:'03127'},409);
await act(other,'withdraw',withdraw,'release',{},409);
await act(staff,'withdraw',withdraw,'verify',{amount:5000});
const releaseReview=await get('/requests/withdraw/'+withdraw,staff),releaseBody={operation_id:randomUUID(),review_token:releaseReview.review_token,bank_checked:true};
const released=await api(`/finance-staff/requests/withdraw/${withdraw}/release`,{method:'POST',staff,body:releaseBody});assert.equal(released.data.result,'released');
assert.equal((await api(`/finance-staff/requests/withdraw/${withdraw}/release`,{method:'POST',staff,body:releaseBody})).data.duplicate,true);
const afterRelease=await get('/requests/withdraw/'+withdraw,staff);assert.equal(afterRelease.request.claimed_by,null);assert.equal(afterRelease.verification,null);assert.equal(await balance(),credited-5000);
await act(other,'withdraw',withdraw,'claim');await act(staff,'withdraw',withdraw,'claim',{},409);await act(other,'withdraw',withdraw,'release',{bank_checked:true});await act(staff,'withdraw',withdraw,'claim');
await act(staff,'withdraw',withdraw,'verify',{amount:5000});await act(staff,'withdraw',withdraw,'hold',{reason:'Review again'});await act(staff,'withdraw',withdraw,'release-hold',{reason:'Checked again'});await act(staff,'withdraw',withdraw,'complete',{bank_checked:true,transfer_reference:'03127'},409);await act(staff,'withdraw',withdraw,'verify',{amount:5000});await act(staff,'withdraw',withdraw,'complete',{bank_checked:true,transfer_reference:'03127'});assert.equal(await balance(),credited-5000);
const cancelId=(await api('/withdraw',{method:'POST',token,body:{...account,amount:5000}})).data.withdraw_id;await act(staff,'withdraw',cancelId,'hold',{reason:'Local cancellation hold'});await act(staff,'withdraw',cancelId,'cancel',{reason_key:'player_request',bank_checked:true});assert.equal((await get('/requests/withdraw/'+cancelId,staff)).request.on_hold,false);const[[closedHold]]=await db.query("SELECT on_hold FROM finance_request_holds WHERE request_type='withdraw' AND request_id=?",[cancelId]);assert.equal(closedHold.on_hold,0);assert.equal(await balance(),credited-5000);
for(const action of ['password','bonus','balance'])await api(`/finance-staff/users/${uid}/${action}`,{method:'POST',staff,body:{operation_id:randomUUID()},status:403});
const body={operation_id:randomUUID(),template:'review'};await api(`/finance-staff/users/${uid}/notify`,{method:'POST',staff,body});await api(`/finance-staff/users/${uid}/notify`,{method:'POST',staff,body});const profile=await get('/users/'+uid,staff);assert.equal(profile.notifications.length,1);assert(!('password' in profile.user));assert(!('auth_version' in profile.user));
await api(`/finance-staff/users/${uid}/freeze`,{method:'POST',staff,body:{operation_id:randomUUID(),reason:'Local fixture freeze'}});await api('/auth/me',{token,status:401});
const frozenProfile=(await get('/users/'+uid,staff)).user;assert.equal(frozenProfile.can_unfreeze,true);const version=frozenProfile.account_freeze_version;assert(version>0);
const reopen={operation_id:randomUUID(),reason:'Local fixture checked and corrected',expected_version:version};
await api(`/finance-staff/users/${uid}/unfreeze`,{method:'POST',staff,body:{...reopen,operation_id:randomUUID(),expected_version:version-1},status:409});
await api(`/finance-staff/users/${uid}/unfreeze`,{method:'POST',staff,body:reopen,headers:{'X-Finance-CSRF':'wrong'},status:403});
const reopened=await api(`/finance-staff/users/${uid}/unfreeze`,{method:'POST',staff,body:reopen});assert.equal(reopened.data.account_freeze.active,false);
assert.equal((await api(`/finance-staff/users/${uid}/unfreeze`,{method:'POST',staff,body:reopen})).data.duplicate,true);assert.equal((await get('/users/'+uid,staff)).user.account_freeze_version,version+1);
await api('/auth/me',{token,status:401});const fresh=(await api('/auth/login',{method:'POST',body:{phone:'09'+suffix,password}})).data;await api('/auth/me',{token:fresh.token});
const[[audit]]=await db.query("SELECT COUNT(*) n FROM finance_audit WHERE target_type='user' AND target_id=? AND action='unfreeze'",[uid]);assert.equal(Number(audit.n),1);const log=await get('/users/'+uid+'/history?category=staff',staff);const reopenEvents=log.data.filter(e=>e.action==='staff_unfreeze');assert.equal(reopenEvents.length,1);assert.equal(reopenEvents[0].title,'အကောင့်ဝင်ခွင့် ပြန်ဖွင့်ခဲ့သည်');assert.equal(reopenEvents[0].detail.reason,reopen.reason);
const[[owner]]=await db.query("SELECT id,session_version FROM admin_users WHERE role IN ('super_admin','admin') ORDER BY id LIMIT 1");const ownerToken=jwt.sign({admin_id:owner.id,version:owner.session_version},process.env.ADMIN_JWT_SECRET);
await api(`/finance-staff/users/${uid}/freeze`,{method:'POST',staff:other,body:{operation_id:randomUUID(),reason:'Second Finance-origin freeze'}});
const secondFreeze=(await get('/users/'+uid,staff)).user;assert.equal(secondFreeze.can_unfreeze,true);
await api(`/admin/users/${uid}/freeze`,{method:'POST',token:ownerToken,body:{reason:'Owner takes responsibility for this freeze'}});const owned=(await get('/users/'+uid,staff)).user;assert.equal(owned.can_unfreeze,false);assert(owned.account_freeze_version>secondFreeze.account_freeze_version);
await api(`/finance-staff/users/${uid}/unfreeze`,{method:'POST',staff,body:{operation_id:randomUUID(),reason:'Cannot release owner freeze',expected_version:owned.account_freeze_version},status:403});
assert.equal((await api(`/finance-staff/users/${uid}/unfreeze`,{method:'POST',staff,body:reopen})).data.duplicate,true);assert.equal((await get('/users/'+uid,staff)).user.is_frozen,true);
await api(`/admin/users/${uid}/unfreeze`,{method:'POST',token:ownerToken,body:{}});assert.equal((await get('/users/'+uid,staff)).user.is_frozen,false);
await db.query("UPDATE users SET is_frozen='true',account_freeze_by=NULL,account_freeze_version=account_freeze_version+1 WHERE user_id=?",[uid]);const legacy=(await get('/users/'+uid,staff)).user;assert.equal(legacy.can_unfreeze,false);await api(`/finance-staff/users/${uid}/unfreeze`,{method:'POST',staff,body:{operation_id:randomUUID(),reason:'Unknown origin remains owner-only',expected_version:legacy.account_freeze_version},status:403});
console.log('Verified original-user requests reach Finance Staff; duplicate protection, holds, claim ownership, verification, refunds, permissions and notifications.');
}finally{await restorePaymentOverrides(db,savedPayment);if(uid){for(const table of ['finance_user_notes','notifications','fraud_alerts'])await db.query(`DELETE FROM ${table} WHERE user_id=?`,[uid]);}if(staff2id)await db.query('DELETE FROM staff_accounts WHERE id=?',[staff2id]);await db.end()}
});
