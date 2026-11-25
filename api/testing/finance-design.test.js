import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {getPool} from '../src/lib/db.js';
const db=getPool();test.after(()=>db.end());

test('finance profile reads the canonical cleared wallet without changing wallet state',async()=>{
 let id;
 try{
  const login=await fetch('http://127.0.0.1:4000/api/finance-staff/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:process.env.TEST_FINANCE_STAFF_USERNAME,password:process.env.TEST_FINANCE_STAFF_PASSWORD})});assert.equal(login.status,200);const cookie=login.headers.get('set-cookie').split(';')[0];
  const stamp=randomUUID().slice(0,8),[created]=await db.query("INSERT INTO users(username,phone,password,balance,turnover_required,turnover_done) VALUES(?,?,'not-a-login-hash',30000,10000,0)",['ux'+stamp,'09ux'+stamp]);id=created.insertId;
  await db.query('INSERT INTO withdrawal_wallets(user_id,cleared_balance,cycle,requirement_open,last_done) VALUES(?,20000,2,1,0)',[id]);
  const [before]=await db.query('SELECT * FROM withdrawal_wallets WHERE user_id=?',[id]);
  const response=await fetch('http://127.0.0.1:4000/api/finance-staff/users/'+id,{headers:{Cookie:cookie}});assert.equal(response.status,200);const profile=await response.json();assert.equal(profile.user.withdrawable_amount,20000);assert.equal(profile.user.withdrawal_restricted_amount,10000);assert.equal(profile.user.balance,30000);
  const [after]=await db.query('SELECT * FROM withdrawal_wallets WHERE user_id=?',[id]);assert.deepEqual(after,before);
 }finally{if(id){await db.query('DELETE FROM withdrawal_wallets WHERE user_id=?',[id]);await db.query('DELETE FROM users WHERE user_id=?',[id])}}
});

test('completion-date list and CSV sorting match the selected date basis',async()=>{
 let id;try{
 const login=await fetch('http://127.0.0.1:4000/api/finance-staff/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:process.env.TEST_FINANCE_STAFF_USERNAME,password:process.env.TEST_FINANCE_STAFF_PASSWORD})});assert.equal(login.status,200);const cookie=login.headers.get('set-cookie').split(';')[0],stamp=randomUUID().slice(0,8),[created]=await db.query("INSERT INTO users(username,phone,password) VALUES(?,?,'not-a-login-hash')",['sort'+stamp,'09sort'+stamp]);id=created.insertId;const ids=[];
 for(const[submitted,completed]of[['2026-11-20 01:00:00','2026-11-25 03:00:00'],['2026-11-22 01:00:00','2026-11-25 01:00:00']]){const[r]=await db.query("INSERT INTO recharge_requests(user_id,amount,original_amount,method,acc_name,acc_number,transaction_number,status,created_at,updated_at) VALUES(?,5000,5000,'kpay','LOCAL','09000000000',?,'completed',?,?)",[id,stamp+submitted,submitted,completed]);ids.push(r.insertId)}
 const base='http://127.0.0.1:4000/api/finance-staff',params='status=completed&user_id='+id;async function list(field){const r=await fetch(base+'/requests/deposit?'+params+'&date_field='+field,{headers:{Cookie:cookie}});assert.equal(r.status,200);return(await r.json()).data.map(v=>Number(v.id))}
 assert.deepEqual(await list('created'),[ids[1],ids[0]]);assert.deepEqual(await list('completed'),ids);
 const csv=await fetch(base+'/export/deposit?'+params+'&date_field=completed&from=2026-11-01&to=2026-11-30',{headers:{Cookie:cookie}});assert.equal(csv.status,200);const text=await csv.text();assert(text.indexOf('"'+ids[0]+'"')<text.indexOf('"'+ids[1]+'"'));
 }finally{if(id){await db.query('DELETE FROM recharge_requests WHERE user_id=?',[id]);await db.query('DELETE FROM users WHERE user_id=?',[id])}}
});

test('audit filters isolate staff actions, target kinds, identifiers and Myanmar date ranges',async()=>{
 let id;const auditIds=[];try{
 const login=await fetch('http://127.0.0.1:4000/api/finance-staff/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:process.env.TEST_FINANCE_STAFF_USERNAME,password:process.env.TEST_FINANCE_STAFF_PASSWORD})});assert.equal(login.status,200);const signed=await login.json(),cookie=login.headers.get('set-cookie').split(';')[0],stamp=randomUUID().slice(0,8),[created]=await db.query("INSERT INTO users(username,phone,password) VALUES(?,?,'not-a-login-hash')",['audit'+stamp.slice(0,7),'09audit'+stamp]);id=created.insertId;
 for(const[type,action]of[['user','note'],['user','notify'],['withdraw','note']]){const[r]=await db.query('INSERT INTO finance_audit(staff_id,action,target_type,target_id,detail) VALUES(?,?,?,?,?)',[signed.staff.id,action,type,id,JSON.stringify({reason:'local audit '+stamp})]);auditIds.push(r.insertId)}
 const today=new Date(Date.now()+390*60000).toISOString().slice(0,10),query=new URLSearchParams({staff:String(signed.staff.id),action:'note',target_type:'user',target_id:String(id),from:today,to:today});
 const response=await fetch('http://127.0.0.1:4000/api/finance-staff/audit?'+query,{headers:{Cookie:cookie}});assert.equal(response.status,200);const result=await response.json();assert.equal(result.total,1);assert.equal(Number(result.data[0].id),auditIds[0]);
 query.set('action','notify');const second=await fetch('http://127.0.0.1:4000/api/finance-staff/audit?'+query,{headers:{Cookie:cookie}});assert.equal(Number((await second.json()).data[0].id),auditIds[1]);
 query.set('target_type','invalid');const invalid=await fetch('http://127.0.0.1:4000/api/finance-staff/audit?'+query,{headers:{Cookie:cookie}});assert.equal(invalid.status,400);
 }finally{for(const auditId of auditIds)await db.query('DELETE FROM finance_audit WHERE id=?',[auditId]);if(id)await db.query('DELETE FROM users WHERE user_id=?',[id])}
});
