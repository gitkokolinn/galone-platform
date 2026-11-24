import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import jwt from 'jsonwebtoken';
import {getPool} from '../src/lib/db.js';
import {settleRound} from '../src/services/roundLifecycle.js';

test('large whole bets use available balance without a 100,000 cap or repeated debit',{timeout:60000},async t=>{
 const db=getPool(),[[control]]=await db.query('SELECT mode,close_requested FROM game_control WHERE id=1'),rounds=[],stamp=Date.now();let serial=0;
 const quiet=()=>{},app={mysql:db,wsConnections:new Map(),log:{info:quiet,error:quiet,warn:quiet},broadcastToUser:quiet,broadcastToAll:quiet,broadcastToAdmins:quiet,broadcastPublicNotification:quiet};
 const user=async balance=>{const[r]=await db.query("INSERT INTO users(username,phone,password,balance,verified_recharge_amount,language) VALUES(?,?,'not-a-login-hash',?,5000,'my')",['lb'+String(stamp).slice(-6)+(++serial),'09large'+stamp+serial,balance]);return{id:r.insertId,token:jwt.sign({user_id:String(r.insertId),username:'Large',language:'my',version:1},process.env.JWT_SECRET)}};
 const round=async()=>{const[r]=await db.query("INSERT INTO drawing(status,operation,resultOne,resultTwo,resultThree,betting_deadline_at) VALUES('active','continue','none','none','none',DATE_ADD(UTC_TIMESTAMP(),INTERVAL 5 MINUTE))");rounds.push(r.insertId);return r.insertId};
 const send=async(u,kind,id,amount,key=randomUUID())=>{const response=await fetch('http://127.0.0.1:4000/api/bet/'+kind,{method:'POST',headers:{Authorization:'Bearer '+u.token,'Content-Type':'application/json'},body:JSON.stringify({user_id:String(u.id),play_id:id,amount,...(kind==='one'?{animal:'ကျား'}:kind==='two'?{animal1:'ကျား',animal2:'ဆင်'}:{animal1:'ကျား',animal2:'ဆင်',animal3:'ငါး'}),client_request_id:key}),signal:AbortSignal.timeout(12000)});return{status:response.status,body:await response.json()}};
 const balance=async u=>{const[[row]]=await db.query('SELECT balance FROM users WHERE user_id=?',[u.id]);return Number(row.balance)};
 try{
  await db.query("UPDATE game_control SET mode='paused',close_requested=0 WHERE id=1");
  for(const kind of ['one','two','three'])await t.test(kind+' accepts and settles a 2,000,000,000 stake with exact refunds/returns',async()=>{
   const u=await user(10000000000),id=await round(),key=randomUUID(),stake=2000000000,total=stake*(kind==='three'?3:1);
   const first=await send(u,kind,id,stake,key);assert.equal(first.status,200,JSON.stringify(first));assert.equal(first.body.new_balance,10000000000-total);
   assert.deepEqual(await send(u,kind,id,stake,key),first);assert.equal(await balance(u),10000000000-total);
   const[[funding]]=await db.query('SELECT COUNT(*) n,SUM(stake) amount FROM withdrawal_bet_funding WHERE user_id=?',[u.id]);assert.equal(Number(funding.n),kind==='three'?3:1);assert.equal(Number(funding.amount),total);
   await db.query("UPDATE drawing SET status='closed' WHERE id=?",[id]);await settleRound(app,id,{results:['ကျား','ဆင်','ငါး']});
   const returned=stake*(kind==='one'?2:kind==='two'?6:18);assert.equal(await balance(u),10000000000-total+returned);
   assert.deepEqual(await send(u,kind,id,stake,key),first,'the same large intent remains recoverable after settlement');assert.equal(await balance(u),10000000000-total+returned);
  });
  await t.test('100,001 and 150,000 are accepted, but total stake still cannot exceed available balance',async()=>{
   const u=await user(1000000),id=await round();assert.equal((await send(u,'one',id,100001)).status,200);assert.equal((await send(u,'two',id,150000)).status,200);
   const before=await balance(u);const over=await send(u,'one',id,before+1);assert.equal(over.status,400);assert(over.body.action_rejected);assert.equal(await balance(u),before);
   const three=await send(u,'three',id,300000);assert.equal(three.status,400);assert.equal(await balance(u),before);
  });
  await t.test('large cancelled stakes refund their original debit once',async()=>{
   for(const kind of ['one','two','three']){
    const u=await user(10000000000),id=await round();assert.equal((await send(u,kind,id,2000000000)).status,200);
    const clear=()=>fetch('http://127.0.0.1:4000/api/bet/clear-all',{method:'POST',headers:{Authorization:'Bearer '+u.token,'Content-Type':'application/json'},body:JSON.stringify({user_id:String(u.id),play_id:id}),signal:AbortSignal.timeout(12000)});
    const receipt=await clear();assert.equal(receipt.status,200);assert.equal((await receipt.json()).total_refunded,2000000000*(kind==='three'?3:1));assert.equal(await balance(u),10000000000);
    await clear();assert.equal(await balance(u),10000000000,'a repeated cancellation cannot credit a large stake twice');
   }
  });
  await t.test('fractional, subminimum and unrepresentable amounts fail without a debit',async()=>{
   const u=await user(1000000),id=await round();for(const amount of [499,500.5,0,-500,'150000',Number.MAX_SAFE_INTEGER,Number.MAX_SAFE_INTEGER+1]){
    assert.equal((await send(u,'one',id,amount)).status,400);assert.equal(await balance(u),1000000);
   }
  });
  await t.test('concurrent large requests cannot overdraw and repeated three-pair intents debit once',async()=>{
   const u=await user(1000000),id=await round();const attempts=await Promise.all([send(u,'one',id,750000),send(u,'two',id,750000)]);assert.equal(attempts.filter(r=>r.status===200).length,1);assert(attempts.every(r=>[200,400].includes(r.status)));assert.equal(await balance(u),250000);
   const v=await user(1000000),key=randomUUID();const repeated=await Promise.all(Array.from({length:5},()=>send(v,'three',id,150000,key)));assert(repeated.every(r=>r.status===200));for(const row of repeated)assert.deepEqual(row,repeated[0]);assert.equal(await balance(v),550000);
  });
 }finally{
  for(const id of rounds){const[[row]]=await db.query('SELECT resultOne FROM drawing WHERE id=?',[id]);if(row?.resultOne==='none')await settleRound(app,id,{reason:'manual'}).catch(()=>{})}
  if(control)await db.query('UPDATE game_control SET mode=?,close_requested=? WHERE id=1',[control.mode,control.close_requested]);await db.end();
 }
});
