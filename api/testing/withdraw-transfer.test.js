import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import jwt from 'jsonwebtoken';
import {getPool} from '../src/lib/db.js';
import {completeWithdraw} from '../src/services/money.js';
import {completeCommission} from '../src/services/commissionPayout.js';

// These receipts and wallets exist only in the guarded disposable MySQL suite.
const db=getPool(),base='http://127.0.0.1:4000/api',users=[],requests=[];
let staff,owner;
async function call(path,{body,auth=staff,status=200}={}){
 const r=await fetch(base+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(auth?.cookie?{Cookie:auth.cookie,'X-Finance-CSRF':auth.csrf}:{}),...(auth?.token?{Authorization:'Bearer '+auth.token}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(12000)});
 const data=await r.json();assert.equal(r.status,status,path+': '+JSON.stringify(data));return data;
}
const table=type=>type==='withdraw'?'withdraw_requests':'commission_withdraw_requests';
async function fixture(type,language='my'){
 const name='tr'+randomUUID().replaceAll('-','').slice(0,8);
 const[u]=await db.query("INSERT INTO users(username,phone,password,balance,withdraw_hold,commisionBalance,language) VALUES(?,?,'fixture-not-a-password',45000,?,50000,?)",[name,'09'+Date.now()+users.length,type==='withdraw'?5000:0,language]);
 const uid=u.insertId;users.push(uid);
 const[r]=await db.query(`INSERT INTO ${table(type)}(user_id,amount,method,acc_name,acc_number,status${type==='withdraw'?',hold_state':''}) VALUES(?,5000,'kpay','TRANSFER TEST ONLY','09123456789','pending'${type==='withdraw'?",'held'":''})`,[uid]);
 const f={type,id:r.insertId,uid,token:jwt.sign({user_id:String(uid),auth_version:0},process.env.JWT_SECRET)};requests.push(f);return f;
}
async function act(f,action,body={},status=200){
 const d=await call(`/finance-staff/requests/${f.type}/${f.id}`);
 return call(`/finance-staff/requests/${f.type}/${f.id}/${action}`,{body:{operation_id:randomUUID(),review_token:d.review_token,risk_checked:true,...body},status});
}
const state=async f=>(await db.query(`SELECT r.status,r.transfer_reference_last5,u.balance,u.withdraw_hold,u.commisionBalance FROM ${table(f.type)} r JOIN users u ON u.user_id=r.user_id WHERE r.id=?`,[f.id]))[0][0];
test.before(async()=>{
 const r=await fetch(base+'/finance-staff/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:process.env.TEST_FINANCE_STAFF_USERNAME,password:process.env.TEST_FINANCE_STAFF_PASSWORD})});
 assert.equal(r.status,200);staff={...await r.json(),cookie:r.headers.get('set-cookie').split(';')[0]};
 const[a]=await db.query("INSERT INTO admin_users(name,email,password,role) VALUES('Transfer fixture',?,'not-a-password','super_admin')",[randomUUID()+'@example.test']);
 owner={id:a.insertId,token:jwt.sign({admin_id:a.insertId,version:1},process.env.ADMIN_JWT_SECRET)};
});
test.after(async()=>{
 try{
  for(const f of requests){
   for(const name of ['finance_withdraw_checks','finance_transfer_receipts','finance_request_holds'])await db.query(`DELETE FROM ${name} WHERE request_type=? AND request_id=?`,[f.type,f.id]);
   await db.query('DELETE FROM request_audit WHERE request_type=? AND request_id=?',[f.type,f.id]);
   await db.query(`DELETE FROM ${table(f.type)} WHERE id=?`,[f.id]);
  }
  for(const uid of users){
   for(const name of ['notifications','push_delivery','push_subscriptions','transactions'])await db.query(`DELETE FROM ${name} WHERE user_id=?`,[uid]);
   await db.query('UPDATE users SET balance=0,withdraw_hold=0,commisionBalance=0 WHERE user_id=?',[uid]);
  }
  if(owner){await db.query('DELETE FROM admin_audit_log WHERE admin_id=?',[owner.id]);await db.query('DELETE FROM admin_users WHERE id=?',[owner.id]);}
 }finally{await db.end()}
});

for(const type of ['withdraw','commission'])test(`${type}: exact suffix, immutable history, one inbox/push receipt, and repeat completion`,async()=>{
 const f=await fixture(type,type==='commission'?'ch':'my');
 await db.query('INSERT INTO push_subscriptions(user_id,endpoint,subscription_keys) VALUES(?,?,?)',[f.uid,'https://example.test/fixture/'+randomUUID(),JSON.stringify({auth:'fixture-only',p256dh:'fixture-only'})]);
 await act(f,'claim');await act(f,'verify',{amount:5000});
 const before=await state(f);
 for(const value of [undefined,'','1234','123456','BANK-03127',3127]){
  await act(f,'complete',{bank_checked:true,transfer_reference:value},400);
  assert.deepEqual(await state(f),before,'invalid references must leave money, status and reference unchanged');
  const[[n]]=await db.query('SELECT COUNT(*) n FROM finance_transfer_receipts WHERE request_type=? AND request_id=?',[type,f.id]);assert.equal(n.n,0);
 }
 const path=`/finance-staff/requests/${type}/${f.id}`,d=await call(path);
 const body={operation_id:randomUUID(),review_token:d.review_token,risk_checked:true,bank_checked:true,transfer_reference:'０３１２７'};
 const results=await Promise.all([call(path+'/complete',{body}),call(path+'/complete',{body})]);
 assert.equal(results.filter(r=>r.result==='completed').length,1);assert.equal(results.filter(r=>r.result==='already_processed').length,1);
 const after=await state(f);assert.equal(after.status,'completed');assert.equal(after.transfer_reference_last5,'03127');
 assert.equal(Number(after.balance),45000);assert.equal(Number(after.withdraw_hold),0);assert.equal(Number(after.commisionBalance),type==='commission'?45000:50000);
 const detail=await call(path);assert.equal(detail.receipt.reference_last5,'03127');
 const list=await call(`/finance-staff/requests/${type}?status=completed&user_id=${f.uid}&q=03127`);assert.equal(list.data[0].transfer_reference_last5,'03127');
 const historyPath=type==='withdraw'?`/withdraw/history/${f.uid}`:`/withdraw/commission/history/${f.uid}`;
 const history=await call(historyPath,{auth:f});assert.equal(history.history.find(r=>r.id===f.id).transfer_reference_last5,'03127');
 const [notes]=await db.query('SELECT notification,myanmar_notification FROM notifications WHERE user_id=?',[f.uid]);assert.equal(notes.length,1);
 for(const text of [notes[0].notification,notes[0].myanmar_notification]){assert(text.includes('03127'));assert(text.includes('KBZPay'));assert(text.includes('6789'));assert(!text.includes('09123456789'));}
 const [pushes]=await db.query('SELECT payload FROM push_delivery WHERE user_id=?',[f.uid]);assert.equal(pushes.length,1);
 const payload=typeof pushes[0].payload==='string'?JSON.parse(pushes[0].payload):pushes[0].payload;assert.equal(payload.data.transfer_reference_last5,'03127');assert(payload.body.includes('03127'));
 await call(type==='withdraw'?`/admin/withdraw/${f.id}/approve`:`/admin/withdraw/commission/${f.id}/approve`,{body:{transfer_reference:'99999'},auth:owner,status:400});
 assert.equal((await state(f)).transfer_reference_last5,'03127');
});

test('owner approvals require the suffix; matching suffixes on distinct transfers are allowed',async()=>{
 for(const type of ['withdraw','commission'])for(let i=0;i<2;i++){
  const f=await fixture(type),path=type==='withdraw'?`/admin/withdraw/${f.id}/approve`:`/admin/withdraw/commission/${f.id}/approve`;
  const before=await state(f);await call(path,{body:{},auth:owner,status:400});assert.deepEqual(await state(f),before);
  await call(path,{body:{transfer_reference:'03127'},auth:owner});assert.equal((await state(f)).transfer_reference_last5,'03127');
  assert.equal((await call(`/admin/finance/requests/${type}/${f.id}`,{auth:owner})).request.transfer_reference_last5,'03127');
 }
});

test('inbox storage failure rolls back the complete receipt and wallet transaction',async()=>{
 for(const type of ['withdraw','commission']){
  const f=await fixture(type),before=await state(f),conn=await db.getConnection();
  const wrapped={beginTransaction:()=>conn.beginTransaction(),commit:()=>conn.commit(),rollback:()=>conn.rollback(),release:()=>conn.release(),query:(sql,...args)=>{
   if(/^INSERT INTO notifications\b/.test(sql))throw Error('Fixture inbox failure');return conn.query(sql,...args);
  }};
  const app={mysql:{getConnection:async()=>wrapped}};
  await assert.rejects(()=>(type==='withdraw'?completeWithdraw:completeCommission)(app,{id:f.id,actor:'fixture',requireVerified:false,checkClaim:false,transferReference:'03127'}),/Fixture inbox failure/);
  assert.deepEqual(await state(f),before);
  const[[n]]=await db.query('SELECT COUNT(*) n FROM notifications WHERE user_id=?',[f.uid]);assert.equal(n.n,0);
  const[[ledger]]=await db.query('SELECT COUNT(*) n FROM transactions WHERE user_id=?',[f.uid]);assert.equal(ledger.n,0);
 }
});
