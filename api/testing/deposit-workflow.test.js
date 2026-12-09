import './guard.js';
import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID,createHmac} from 'node:crypto';import jwt from 'jsonwebtoken';
import {getPool} from '../src/lib/db.js';import {snapshotPaymentOverrides,restorePaymentOverrides,setAllPaymentOverrides} from './payment-state-fixture.js';
const db=getPool(),base='http://127.0.0.1:4000/api';let staff,prior;
async function call(path,auth,body,status=200){const r=await fetch(base+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(auth?.token?{Authorization:'Bearer '+auth.token}:{}),...(auth?.cookie?{Cookie:auth.cookie,'X-Finance-CSRF':auth.csrf}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});const d=await r.json();assert.equal(r.status,status,path+JSON.stringify(d));return d}
async function user(){const key=randomUUID().slice(0,8),[u]=await db.query("INSERT INTO users(username,phone,password,language,balance) VALUES(?,?,'local-only','my',10000)",['dw'+key,'09dw'+key]);return {uid:u.insertId,token:jwt.sign({user_id:String(u.insertId),auth_version:0},process.env.JWT_SECRET)}}
function body(u,method='kpay',receiver='09111111111'){return {user_id:String(u.uid),amount:5000,method,acc_name:'LOCAL TEST',acc_number:'09222222222',transaction_number:'00123',client_request_id:randomUUID(),recipient_token:jwt.sign({id:null,method,phone:receiver,name:'LOCAL RECEIVER',user_id:String(u.uid)},createHmac('sha256',process.env.JWT_SECRET).update('galone:deposit-recipient:v1').digest('hex'),{algorithm:'HS256',audience:'deposit-recipient',issuer:'galone',expiresIn:'30m'})}}
test.before(async()=>{prior=await snapshotPaymentOverrides(db);await setAllPaymentOverrides(db);const r=await fetch(base+'/finance-staff/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:process.env.TEST_FINANCE_STAFF_USERNAME,password:process.env.TEST_FINANCE_STAFF_PASSWORD})});assert.equal(r.status,200);staff={...await r.json(),cookie:r.headers.get('set-cookie').split(';')[0]}});
test.after(async()=>{await restorePaymentOverrides(db,prior);await db.end()});
test('equal five-digit suffixes remain pending, match only bank/receiver context, and a submission retry creates one row',async()=>{
 const accounts=await Promise.all(Array.from({length:4},user)),requests=[];
 for(let i=0;i<4;i++){const b=body(accounts[i],i===2?'wave':'kpay',i===3?'09333333333':undefined),r=await call('/recharge',accounts[i],b);requests.push(r.recharge_id);assert.equal(r.request_status,'pending');const replay=await call('/recharge',accounts[i],b);assert.equal(replay.recharge_id,r.recharge_id);const[[u]]=await db.query('SELECT balance FROM users WHERE user_id=?',[accounts[i].uid]);assert.equal(Number(u.balance),10000)}
 const detail=await call('/finance-staff/requests/deposit/'+requests[0],staff);assert.equal(detail.reference_matches.suffix,'00123');const own=detail.reference_matches.data.filter(r=>requests.includes(r.id));assert.deepEqual(own.map(r=>r.id),[requests[1]]);
 assert.equal(detail.request.status,'pending');assert.equal(detail.request.transaction_number,'00123');
});
test('approval receipts survive lost replies and session renewal, same-account phones credit once, changed operations conflict',async()=>{
 const u=await user(),r=await call('/recharge',u,body(u)),path='/finance-staff/requests/deposit/'+r.recharge_id,detail=await call(path,staff),b={operation_id:randomUUID(),amount:5000,bank_checked:true,risk_checked:true,review_token:detail.review_token};
 const responses=await Promise.all([call(path+'/approve',staff,b),call(path+'/approve',staff,{...b,operation_id:randomUUID()})]);assert.equal(responses.filter(x=>x.result==='completed').length,1);assert.equal(responses.filter(x=>x.result==='already_processed').length,1);
 const replay=await call(path+'/approve',staff,{...b,review_token:'expired-token'});assert.equal(replay.duplicate,true);assert.equal(replay.result,responses[0].result);
 await call(path+'/approve',staff,{...b,amount:6000},409);
 const op=await call('/finance-staff/operations/'+b.operation_id,staff);assert.equal(op.found,true);assert.equal(op.action,'approve');assert.equal(Number(op.target_id),r.recharge_id);
 const[[count]]=await db.query("SELECT COUNT(*) n FROM transactions WHERE type='recharge' AND ref_type='deposit' AND ref_id=?",[r.recharge_id]);assert.equal(Number(count.n),1);
 const[[state]]=await db.query('SELECT u.balance,r.bonus_amount FROM users u JOIN recharge_requests r ON r.user_id=u.user_id WHERE r.id=?',[r.recharge_id]);assert.equal(Number(state.balance),15000+Number(state.bonus_amount||0));
 const second=await call('/recharge',u,body(u)),choices=await call('/finance-staff/requests/deposit/'+second.recharge_id+'/related',staff);assert(choices.data.some(x=>x.id===r.recharge_id));assert(!choices.data.some(x=>x.id===second.recharge_id));
 const stranger=await user(),foreign=await call('/recharge',stranger,body(stranger));const otherChoices=await call('/finance-staff/requests/deposit/'+foreign.recharge_id+'/related',staff);assert(!otherChoices.data.some(x=>x.id===r.recharge_id));
});

test('a changed receiving account invalidates an old bank review without crediting money',async()=>{
 const u=await user(),r=await call('/recharge',u,body(u)),path='/finance-staff/requests/deposit/'+r.recharge_id,detail=await call(path,staff);
 await db.query('UPDATE recharge_requests SET recipient_phone=? WHERE id=?',['09999999999',r.recharge_id]);
 await call(path+'/approve',staff,{operation_id:randomUUID(),amount:5000,bank_checked:true,risk_checked:true,review_token:detail.review_token},409);
 const[[row]]=await db.query('SELECT balance FROM users WHERE user_id=?',[u.uid]);assert.equal(Number(row.balance),10000);
});

test('new risk evidence invalidates a pending approval check but cannot invalidate a committed receipt',async()=>{
 const u=await user(),r=await call('/recharge',u,body(u)),path='/finance-staff/requests/deposit/'+r.recharge_id,old=await call(path,staff);
 await db.query("INSERT INTO fraud_alerts(user_id,event_type,flag,event_key,risk_type,reason,review_status) VALUES(?,'other','LOCAL TEST',?,'shared_ip','LOCAL new evidence','open')",[u.uid,randomUUID()]);
 const b={operation_id:randomUUID(),amount:5000,bank_checked:true,risk_checked:true,review_token:old.review_token,risk_review_key:old.risk_review_key};
 await call(path+'/approve',staff,b,409);const[[wallet]]=await db.query('SELECT balance FROM users WHERE user_id=?',[u.uid]);assert.equal(Number(wallet.balance),10000);
 const current=await call(path,staff);assert.notEqual(current.risk_review_key,old.risk_review_key);const fresh={...b,operation_id:randomUUID(),review_token:current.review_token,risk_review_key:current.risk_review_key};await call(path+'/approve',staff,{...fresh,risk_checked:false},400);
 assert.equal((await call(path+'/approve',staff,fresh)).result,'completed');
 await db.query("UPDATE fraud_alerts SET evidence='LOCAL changed after commit' WHERE user_id=?",[u.uid]);assert.equal((await call(path+'/approve',staff,{...fresh,review_token:'expired'})).duplicate,true);
});
