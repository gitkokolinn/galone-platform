import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHmac} from 'node:crypto';
import jwt from 'jsonwebtoken';
import {getPool} from '../src/lib/db.js';
import {approveDeposit} from '../src/services/money.js';
import {settleRound} from '../src/services/roundLifecycle.js';
import {snapshotPaymentOverrides,restorePaymentOverrides,setAllPaymentOverrides} from './payment-state-fixture.js';

test('deposit requests during pending results preserve payment guards and exact wallet funding',{timeout:60000},async t=>{
 const db=getPool(),prior=await snapshotPaymentOverrides(db),[[control]]=await db.query('SELECT mode,close_requested FROM game_control WHERE id=1'),rounds=[],stamp=String(Date.now());let serial=0;
 const quiet=()=>{},app={mysql:db,wsConnections:new Map(),log:{info:quiet,error:quiet,warn:quiet},broadcastToUser:quiet,broadcastToAll:quiet,broadcastToAdmins:quiet,broadcastPublicNotification:quiet,emitAdminTx:async()=>{},sendPrivateNotification:async()=>{}};
 const api=async(path,u,body,status=200)=>{const r=await fetch('http://127.0.0.1:4000/api'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+u.token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(12000)});const data=await r.json();assert.equal(r.status,status,path+': '+JSON.stringify(data));return data};
 const make=async()=>{const language=++serial%2?'my':'ch';const[r]=await db.query("INSERT INTO users(username,phone,password,balance,verified_recharge_amount,language) VALUES(?,?,'not-a-login-hash',20000,5000,?)",['dp'+stamp.slice(-6)+serial,'09dp'+stamp+serial,language]);const id=String(r.insertId);return{id,language,token:jwt.sign({user_id:id,username:'Deposit test',language,version:1},process.env.JWT_SECRET)}};
 const recipient=u=>jwt.sign({id:null,method:'kpay',phone:'09123456789',name:'LOCAL TEST RECEIVER',user_id:u.id},createHmac('sha256',process.env.JWT_SECRET).update('galone:deposit-recipient:v1').digest('hex'),{algorithm:'HS256',audience:'deposit-recipient',issuer:'galone',expiresIn:'30m'});
 const body=u=>({user_id:u.id,amount:5000,method:'kpay',acc_name:'LOCAL TEST SENDER',acc_number:'09123456789',transaction_number:'dp-'+randomUUID(),recipient_token:recipient(u),client_request_id:randomUUID()});
 const wallet=async u=>{const[[row]]=await db.query('SELECT balance,turnover_required,turnover_done FROM users WHERE user_id=?',[u.id]);return{balance:Number(row.balance),required:Number(row.turnover_required),done:Number(row.turnover_done)}};
 try{
  await setAllPaymentOverrides(db);await db.query("UPDATE game_control SET mode='paused',close_requested=0 WHERE id=1");
  for(const state of ['active','closed'])for(const kind of ['one','two','three'])await t.test(state+' result waiting with '+kind+' stakes accepts the deposit without crediting pending money',async()=>{
   const u=await make(),[drawing]=await db.query("INSERT INTO drawing(status,operation,resultOne,resultTwo,resultThree,betting_deadline_at) VALUES('active','continue','none','none','none',DATE_ADD(UTC_TIMESTAMP(),INTERVAL 5 MINUTE))");const id=drawing.insertId;rounds.push(id);
   await api('/bet/'+kind,u,{user_id:u.id,play_id:id,amount:1000,...(kind==='one'?{animal:'ကျား'}:kind==='two'?{animal1:'ကျား',animal2:'ဆင်'}:{animal1:'ကျား',animal2:'ဆင်',animal3:'ငါး'}),client_request_id:randomUUID()});
   if(state==='closed')await db.query("UPDATE drawing SET status='closed' WHERE id=?",[id]);
   const before=await wallet(u),request=body(u),responses=await Promise.all([api('/recharge',u,request),api('/recharge',u,request)]);assert.equal(responses[0].recharge_id,responses[1].recharge_id);
   assert.deepEqual(await wallet(u),before,'submission does not credit the deposit or alter wagering progress');
   const pending=await api('/withdraw/eligibility/'+u.id,u);assert(pending.hasUnsettledBet);assert.equal(pending.turnover.done,0);
   const[[rows]]=await db.query("SELECT COUNT(*) n FROM recharge_requests WHERE user_id=? AND status='pending'",[u.id]);assert.equal(Number(rows.n),1);
   assert.equal((await api('/recharge',u,body(u),400)).code,'recharge_pending_exists');
   const approved=await approveDeposit(app,{id:responses[0].recharge_id,actor:'local pending-result test'});assert.equal(approved.result,'completed');const credited=await wallet(u);
   assert.equal(credited.required,5000);assert.equal(credited.done,0);assert(credited.balance>=before.balance+5000);
   const split=await api('/withdraw/eligibility/'+u.id,u);assert.equal(split.clearedAmount,before.balance);assert.equal(split.turnover.remaining,5000);assert.equal(split.restrictedAmount,credited.balance-before.balance);
   assert.equal((await approveDeposit(app,{id:responses[0].recharge_id,actor:'local receipt retry'})).result,'already_processed');assert.deepEqual(await wallet(u),credited);
   const duplicate=await api('/recharge',u,{...request,client_request_id:randomUUID()},409);assert.equal(duplicate.code,'duplicate_transaction_id');assert.deepEqual(await wallet(u),credited);
   await settleRound(app,id,{reason:'manual'});const refunded=await api('/withdraw/eligibility/'+u.id,u);assert.equal(refunded.clearedAmount,20000);assert.equal(refunded.turnover.remaining,5000);assert.equal(refunded.turnover.done,0);
  });
  await t.test('closed service, minimum amount, recipient binding and ownership remain enforced',async()=>{
   const u=await make(),request=body(u),[drawing]=await db.query("INSERT INTO drawing(status,operation,resultOne,resultTwo,resultThree,betting_deadline_at) VALUES('active','continue','none','none','none',DATE_ADD(UTC_TIMESTAMP(),INTERVAL 5 MINUTE))");rounds.push(drawing.insertId);
   await api('/bet/one',u,{user_id:u.id,play_id:drawing.insertId,amount:1000,animal:'ကျား',client_request_id:randomUUID()});const before=await wallet(u);
   await setAllPaymentOverrides(db,'closed');assert.equal((await api('/recharge',u,request,403)).code,'payment_closed');await setAllPaymentOverrides(db);
   await api('/recharge',u,{...request,amount:4999},400);assert.equal((await api('/recharge',u,{...request,transaction_number:''},400)).code,'txn_number_required');
   await api('/recharge',u,{...request,recipient_token:'invalid-recipient'},409);await api('/recharge',u,{...request,user_id:'1'},403);
   assert.deepEqual(await wallet(u),before);const[[rows]]=await db.query('SELECT COUNT(*) n FROM recharge_requests WHERE user_id=?',[u.id]);assert.equal(Number(rows.n),0);
  });
 }finally{
  for(const id of rounds){const[[row]]=await db.query('SELECT resultOne FROM drawing WHERE id=?',[id]);if(row?.resultOne==='none')await settleRound(app,id,{reason:'manual'}).catch(()=>{})}
  await restorePaymentOverrides(db,prior);if(control)await db.query('UPDATE game_control SET mode=?,close_requested=? WHERE id=1',[control.mode,control.close_requested]);await db.end();
 }
});
