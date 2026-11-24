import './guard.js';
import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID,createHash} from 'node:crypto';import {getPool} from '../src/lib/db.js';
test('finance reconciliation exports references and completion time, finds payout references, and exposes exact complete user histories',{timeout:30000},async()=>{
 const db=getPool(),stamp=randomUUID().slice(0,8),users=[],withdrawals=[];
 async function call(path,staff,text=false){const r=await fetch('http://127.0.0.1:4000/api/finance-staff'+path,{headers:{Cookie:staff.cookie},signal:AbortSignal.timeout(12000)});assert.equal(r.status,200,path);return text?r.text():r.json()}
 try{
  const response=await fetch('http://127.0.0.1:4000/api/finance-staff/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:process.env.TEST_FINANCE_STAFF_USERNAME,password:process.env.TEST_FINANCE_STAFF_PASSWORD})});assert.equal(response.status,200);const signed=await response.json(),staff={cookie:response.headers.get('set-cookie').split(';')[0]};
  for(const ending of ['a','b']){const[r]=await db.query("INSERT INTO users(username,phone,password,balance) VALUES(?,?,'not-a-login-hash',0)",['recon'+stamp.slice(0,4)+ending,'09recon'+stamp+ending]);users.push(r.insertId)}
  const tx='LOCAL-RECON-'+stamp;
  for(let i=0;i<26;i++)await db.query("INSERT INTO recharge_requests(user_id,amount,original_amount,method,acc_name,acc_number,transaction_number,recipient_phone,recipient_name,status,created_at,updated_at,completed_by) VALUES(?,5000,5000,'kpay','=FORMULA TEST','09000000000',?,'09123456789','LOCAL RECEIVER','completed',DATE_SUB(UTC_TIMESTAMP(),INTERVAL 2 DAY),UTC_TIMESTAMP(),?)",[users[0],tx+'-'+i,'finance#'+signed.staff.id]);
  await db.query("INSERT INTO recharge_requests(user_id,amount,original_amount,method,acc_name,acc_number,transaction_number,status,created_at,updated_at) VALUES(?,5000,5000,'kpay','OTHER USER','09000000001',?,'completed',UTC_TIMESTAMP(),UTC_TIMESTAMP())",[users[1],tx+'-other']);
  const today=new Date(Date.now()+390*60000).toISOString().slice(0,10),filter='status=completed&user_id='+users[0]+'&from='+today+'&to='+today;
  assert.equal((await call('/requests/deposit?'+filter+'&date_field=created',staff)).total,0);
  assert.equal((await call('/requests/deposit?'+filter+'&date_field=completed',staff)).total,26);
  const csv=await call('/export/deposit?'+filter+'&date_field=completed',staff,true);for(const value of [tx+'-0','LOCAL RECEIVER','09123456789','ဆောင်ရွက်ချိန် (မြန်မာ)',"'=FORMULA TEST"])assert(csv.includes(value),value);
  const profile=await call('/users/'+users[0],staff);assert.equal(profile.deposits.length,20);assert.equal(profile.deposits_total,26);assert.equal(profile.withdrawals_total,0);
  const ref='LOCAL-BANK-REF-'+stamp,[w]=await db.query("INSERT INTO withdraw_requests(user_id,amount,method,acc_name,acc_number,status,hold_state,created_at,updated_at,completed_by) VALUES(?,5000,'kpay','LOCAL PAYEE','09000000000','completed','paid',DATE_SUB(UTC_TIMESTAMP(),INTERVAL 2 DAY),UTC_TIMESTAMP(),?)",[users[0],'finance#'+signed.staff.id]);withdrawals.push(w.insertId);
  await db.query("INSERT INTO finance_transfer_receipts(request_id,staff_id,method,reference,reference_hash) VALUES(?,?,'kpay',?,?)",[w.insertId,signed.staff.id,ref,createHash('sha256').update(ref).digest('hex')]);
  const results=await call('/requests/withdraw?status=completed&q='+encodeURIComponent(ref),staff);assert.equal(results.total,1);assert.equal(Number(results.data[0].id),w.insertId);
  const payout=await call('/export/withdraw?status=completed&user_id='+users[0]+'&from='+today+'&to='+today+'&date_field=completed',staff,true);assert(payout.includes(ref));assert(payout.includes('ဆောင်ရွက်ချိန် (မြန်မာ)'));
 }finally{
  for(const id of withdrawals)await db.query('DELETE FROM finance_transfer_receipts WHERE request_id=?',[id]);for(const id of users){await db.query('DELETE FROM withdraw_requests WHERE user_id=?',[id]);await db.query('DELETE FROM recharge_requests WHERE user_id=?',[id]);await db.query('DELETE FROM users WHERE user_id=?',[id])}await db.end();
 }
});
