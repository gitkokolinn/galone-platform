import './guard.js';
import test from 'node:test';import assert from 'node:assert/strict';
import {getPool} from '../src/lib/db.js';
import {randomUUID} from 'node:crypto';
const base='http://127.0.0.1:4000';
test('withdrawal confirmation retries reuse a committed request even after staff resolution, and changed details cannot reuse its identity',async()=>{
 const db=getPool(),stamp=Date.now();
 try{
  const registered=await fetch(base+'/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'idem'+stamp,phone:'091'+stamp,password:'Idempotency#2026',language:'my'})});assert.equal(registered.status,200);const user=await registered.json();
  await db.query('UPDATE users SET balance=100000,commisionBalance=10000,turnover_required=0,turnover_done=0 WHERE user_id=?',[user.user_id]);
  await db.query("INSERT INTO recharge_requests(user_id,amount,method,acc_name,acc_number,transaction_number,status) VALUES(?,10000,'test','local','local',?,'completed')",[user.user_id,'idem-deposit-'+stamp]);
  const headers={Authorization:'Bearer '+user.token,'Content-Type':'application/json'};
  for(const kind of ['balance','commission']){
   const path=kind==='balance'?'/withdraw':'/withdraw/commission',table=kind==='balance'?'withdraw_requests':'commission_withdraw_requests';
   const body={user_id:user.user_id,amount:kind==='balance'?10000:2000,method:'kpay',acc_name:'Local account',acc_number:'09123456789',client_request_id:randomUUID()};
   const send=async data=>{const r=await fetch(base+'/api'+path,{method:'POST',headers,body:JSON.stringify(data)});return{status:r.status,body:await r.json()}};
   const responses=await Promise.all([send(body),send(body),send(body)]);assert(responses.every(r=>r.status===200),JSON.stringify(responses));
   assert(responses.every(r=>r.body.withdraw_id===responses[0].body.withdraw_id));
   const[[count]]=await db.query(`SELECT COUNT(*) n FROM ${table} WHERE user_id=?`,[user.user_id]);assert.equal(Number(count.n),1);
   await db.query(`UPDATE ${table} SET status='completed' WHERE id=?`,[responses[0].body.withdraw_id]);
   const later=await send(body);assert.equal(later.status,200);assert.equal(later.body.withdraw_id,responses[0].body.withdraw_id);
   const conflict=await send({...body,amount:body.amount+1000});assert.equal(conflict.status,409);
  }
  const[[account]]=await db.query('SELECT balance,withdraw_hold FROM users WHERE user_id=?',[user.user_id]);assert.equal(Number(account.balance),90000);assert.equal(Number(account.withdraw_hold),10000,'a repeated acknowledgement never reserves another amount');
  const bad=await fetch(base+'/api/withdraw',{method:'POST',headers,body:JSON.stringify({user_id:user.user_id,amount:10000,method:'kpay',acc_name:'local',acc_number:'09123456789',client_request_id:'invalid'})});assert.equal(bad.status,400);
 }finally{await db.end()}
});
