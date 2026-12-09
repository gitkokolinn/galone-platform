import './guard.js';
import test from 'node:test';import assert from 'node:assert/strict';
import {getPool} from '../src/lib/db.js';
import {randomUUID,createHmac} from 'node:crypto';
import jwt from 'jsonwebtoken';
const base='http://127.0.0.1:4000';
test('withdrawal confirmation retries reuse a committed request even after staff resolution, and changed details cannot reuse its identity',async()=>{
 const db=getPool(),stamp=Date.now();
 try{
  const registered=await fetch(base+'/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'idem'+String(stamp).slice(-8),phone:'091'+stamp,password:'Idempotency#2026',language:'my'})});assert.equal(registered.status,200);const user=await registered.json();
  await db.query('UPDATE users SET balance=100000,commisionBalance=10000,turnover_required=0,turnover_done=0 WHERE user_id=?',[user.user_id]);
  await db.query("INSERT INTO recharge_requests(user_id,amount,method,acc_name,acc_number,transaction_number,status) VALUES(?,10000,'test','local','local',?,'completed')",[user.user_id,'idem-deposit-'+stamp]);
  const headers={Authorization:'Bearer '+user.token,'Content-Type':'application/json'};
  for(const kind of ['balance','commission']){
   const path=kind==='balance'?'/withdraw':'/withdraw/commission',table=kind==='balance'?'withdraw_requests':'commission_withdraw_requests';
   const body={user_id:user.user_id,amount:kind==='balance'?10000:5000,method:'kpay',acc_name:'Local account',acc_number:'09123456789',client_request_id:randomUUID()};
   const send=async data=>{const r=await fetch(base+'/api'+path,{method:'POST',headers,body:JSON.stringify(data)});return{status:r.status,body:await r.json()}};
   const responses=await Promise.all([send(body),send(body),send(body)]);assert(responses.every(r=>r.status===200),JSON.stringify(responses));
   assert(responses.every(r=>r.body.withdraw_id===responses[0].body.withdraw_id));
   const[[count]]=await db.query(`SELECT COUNT(*) n FROM ${table} WHERE user_id=?`,[user.user_id]);assert.equal(Number(count.n),1);
   await db.query(`UPDATE ${table} SET status='completed' WHERE id=?`,[responses[0].body.withdraw_id]);
   const later=await send(body);assert.equal(later.status,200);assert.equal(later.body.withdraw_id,responses[0].body.withdraw_id);
   const conflict=await send({...body,amount:body.amount+1000});assert.equal(conflict.status,409);
  }
  const[[account]]=await db.query('SELECT balance,withdraw_hold FROM users WHERE user_id=?',[user.user_id]);assert.equal(Number(account.balance),90000);assert.equal(Number(account.withdraw_hold),10000,'a repeated acknowledgement never reserves another amount');
  const recipientToken=jwt.sign({id:null,method:'kpay',phone:'09123456789',name:'Local receiver',user_id:String(user.user_id)},createHmac('sha256',process.env.JWT_SECRET).update('galone:deposit-recipient:v1').digest('hex'),{algorithm:'HS256',audience:'deposit-recipient',issuer:'galone',expiresIn:'30m'});
  const depositBody={user_id:user.user_id,amount:5000,method:'kpay',acc_name:'Local sender',acc_number:'09123456789',transaction_number:'idem-recharge-'+stamp,recipient_token:recipientToken,client_request_id:randomUUID()};
  const deposit=async body=>{const r=await fetch(base+'/api/recharge',{method:'POST',headers,body:JSON.stringify(body)});return {status:r.status,body:await r.json()}};
  const submitted=await Promise.all([deposit(depositBody),deposit(depositBody)]);assert(submitted.every(r=>r.status===200),JSON.stringify(submitted));assert.equal(submitted[0].body.recharge_id,submitted[1].body.recharge_id);
  await db.query("UPDATE recharge_requests SET status='completed' WHERE id=?",[submitted[0].body.recharge_id]);
  const acknowledged=await deposit({...depositBody,recipient_token:'expired-assignment'});assert.equal(acknowledged.status,200);assert.equal(acknowledged.body.recharge_id,submitted[0].body.recharge_id,'receipt survives recipient expiry');
  const duplicate={...depositBody,client_request_id:randomUUID()};const pending=await deposit(duplicate);assert.equal(pending.status,200);const repeated=await deposit(duplicate);assert.equal(repeated.status,200);assert.equal(repeated.body.recharge_id,pending.body.recharge_id,'same new submission receipt is reused without interpreting a suffix as unique');
  const[[deposits]]=await db.query('SELECT COUNT(*) n FROM recharge_requests WHERE user_id=? AND transaction_number=?',[user.user_id,depositBody.transaction_number]);assert.equal(Number(deposits.n),2,'one resolved request and one pending bank verification request only');
  const bad=await fetch(base+'/api/withdraw',{method:'POST',headers,body:JSON.stringify({user_id:user.user_id,amount:10000,method:'kpay',acc_name:'local',acc_number:'09123456789',client_request_id:'invalid'})});assert.equal(bad.status,400);
 }finally{await db.end()}
});
