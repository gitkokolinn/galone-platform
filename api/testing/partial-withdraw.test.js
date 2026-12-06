import {seedPayoutReceipt} from './payout-fixture.js';
import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {getPool} from '../src/lib/db.js';
import {approveDeposit,cancelWithdraw,completeWithdraw as rawCompleteWithdraw} from '../src/services/money.js';
import {settleRound} from '../src/services/roundLifecycle.js';
import {snapshotPaymentOverrides,restorePaymentOverrides,setAllPaymentOverrides} from './payment-state-fixture.js';

const base='http://127.0.0.1:4000/api';
test('cleared cash remains withdrawable while newly funded cash completes wagering',{timeout:60000},async t=>{
 const db=getPool(),prior=await snapshotPaymentOverrides(db),[[control]]=await db.query('SELECT mode,close_requested FROM game_control WHERE id=1');
 const quiet=()=>{},app={mysql:db,wsConnections:new Map(),log:{info:quiet,error:quiet,warn:quiet},broadcastToUser:quiet,broadcastToAll:quiet,broadcastToAdmins:quiet,broadcastPublicNotification:quiet,emitAdminTx:async()=>{},sendPrivateNotification:async()=>{}};
 const stamp=String(Date.now()),rounds=[];let serial=0;
 const api=async(path,u,body,status=200)=>{const r=await fetch(base+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(u?{Authorization:'Bearer '+u.token}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(12000)});const data=await r.json();assert.equal(r.status,status,path+': '+JSON.stringify(data));return data};
 const make=async()=>api('/auth/register',null,{username:'pw'+stamp.slice(-6)+(++serial),phone:'098'+stamp+serial,password:'PartialWithdrawal2026',language:serial%2?'my':'ch'});
 const eligibility=u=>api('/withdraw/eligibility/'+u.user_id,u);
 const claim=async u=>{const[[b]]=await db.query("SELECT id FROM bonuses WHERE user_id=? AND bonus_type='register'",[u.user_id]);await api('/bonus/claim/'+b.id,u,{})};
 const deposit=async(u,amount=10000)=>{const[r]=await db.query("INSERT INTO recharge_requests(user_id,amount,method,acc_name,acc_number,transaction_number,status) VALUES(?,?,'test','LOCAL','local',?,'pending')",[u.user_id,amount,'partial-'+randomUUID()]);const out=await approveDeposit(app,{id:r.insertId,actor:'local partial-withdraw test'});assert.equal(out.result,'completed');return r.insertId};
 const qualified=async()=>{const u=await make();await claim(u);await deposit(u);await db.query('UPDATE users SET balance=20000,turnover_done=turnover_required WHERE user_id=?',[u.user_id]);assert.equal((await eligibility(u)).withdrawableAmount,20000);return u};
 const round=async()=>{const[r]=await db.query("INSERT INTO drawing(status,operation,resultOne,resultTwo,resultThree,betting_deadline_at) VALUES('active','continue','none','none','none',DATE_ADD(UTC_TIMESTAMP(),INTERVAL 5 MINUTE))");rounds.push(r.insertId);return r.insertId};
 const bet=async(u,id,amount,{kind='one',key=randomUUID()}={})=>api('/bet/'+kind,u,{user_id:u.user_id,play_id:id,amount,...(kind==='one'?{animal:'ကျား'}:kind==='two'?{animal1:'ကျား',animal2:'ဆင်'}:{animal1:'ကျား',animal2:'ဆင်',animal3:'ငါး'}),client_request_id:key});
 const settle=async(id,won=false)=>{await db.query("UPDATE drawing SET status='closed' WHERE id=?",[id]);await settleRound(app,id,{results:won?['ကျား','ဆင်','ငါး']:['လိပ်','ကြက်','ပုဇွန်']})};
 const withdrawBody=(u,amount,key=randomUUID())=>({user_id:u.user_id,amount,method:'kpay',acc_name:'LOCAL ONLY',acc_number:'09123456789',client_request_id:key});
 const split=async(u,balance,cleared,restricted,remaining)=>{const e=await eligibility(u);assert.deepEqual([e.balance,e.clearedAmount,e.restrictedAmount,e.turnover.remaining],[balance,cleared,restricted,remaining]);return e};
 try{
  await setAllPaymentOverrides(db);await db.query("UPDATE game_control SET mode='paused',close_requested=0 WHERE id=1");
  await t.test('20,000 cleared + 10,000 deposit permits only the original 20,000; response retries hold it once',async()=>{
   const u=await qualified(),id=await deposit(u);let e=await split(u,30000,20000,10000,10000);assert(e.canWithdraw);assert.equal(e.withdrawableAmount,20000);assert(!e.wageringRequirementMet);assert.equal(e.hasCompletedWithdrawal,false);
   assert.equal((await approveDeposit(app,{id,actor:'same local deposit'})).result,'already_processed');await split(u,30000,20000,10000,10000);
   const tooMuch=await api('/withdraw',u,withdrawBody(u,25000),400);assert.equal(tooMuch.code,'withdrawable_exceeded');assert(tooMuch.detail.includes('20,000'));await split(u,30000,20000,10000,10000);
   const request=withdrawBody(u,20000),receipt=await api('/withdraw',u,request),again=await api('/withdraw',u,request);assert.equal(again.withdraw_id,receipt.withdraw_id);
   e=await split(u,10000,0,10000,10000);assert(e.hasPendingWithdraw);assert.equal(e.heldAmount,20000);assert.equal(e.hasCompletedWithdrawal,false,'pending is not a completed withdrawal');
   const cancelled=await cancelWithdraw(app,{id:receipt.withdraw_id,reason:'local verification only',actor:'local',checkClaim:false});assert.equal(cancelled.result,'cancelled');
   assert.equal((await split(u,30000,20000,10000,10000)).hasCompletedWithdrawal,false,'cancelled is not a completed withdrawal');
  });
  await t.test('rejecting a held withdrawal restores cleared cash even after another deposit; cancellation retry adds nothing',async()=>{
   const u=await qualified();await deposit(u);const receipt=await api('/withdraw',u,withdrawBody(u,20000));await deposit(u,5000);
   await split(u,15000,0,15000,15000);
   await cancelWithdraw(app,{id:receipt.withdraw_id,reason:'local rollback',actor:'local',checkClaim:false});
   await split(u,35000,20000,15000,15000);
   assert.equal((await cancelWithdraw(app,{id:receipt.withdraw_id,reason:'local retry',actor:'local',checkClaim:false})).result,'already_processed');await split(u,35000,20000,15000,15000);
  });
  await t.test('restricted stakes absorb losses and retain their winnings until wagering completes; protected cash is unchanged',async()=>{
   const u=await qualified();await deposit(u);
   let d=await round();await bet(u,d,1000);await settle(d);await split(u,29000,20000,9000,9000);
   d=await round();await bet(u,d,1000);await settle(d,true);await split(u,30000,20000,10000,8000);
   d=await round();await bet(u,d,8000);await settle(d);const e=await split(u,22000,22000,0,0);assert(e.canWithdraw);
  });
  await t.test('mixed-source winning bets return each source proportionately; a cancelled mixed stake restores both sources',async()=>{
   const u=await make();await db.query('UPDATE users SET balance=20000 WHERE user_id=?',[u.user_id]);assert.equal((await eligibility(u)).withdrawableAmount,20000);await claim(u);await split(u,22000,20000,2000,10000);
   let d=await round();const receipt=await bet(u,d,3000);await api('/bet/clear',u,{user_id:u.user_id,play_id:d,bet_type:'one',bet_id:receipt.bet_id});await split(u,22000,20000,2000,10000);
   await settleRound(app,d,{reason:'manual'});d=await round();await bet(u,d,3000);await settle(d,true);await split(u,25000,21000,4000,7000);
  });
  await t.test('three-pair stakes allocate each debit once; clear-all restores the exact split without wagering credit',async()=>{
   const u=await make();await db.query('UPDATE users SET balance=20000 WHERE user_id=?',[u.user_id]);await eligibility(u);await claim(u);
   const d=await round(),key=randomUUID(),receipt=await bet(u,d,1000,{kind:'three',key});assert.equal(receipt.total_amount,3000);await bet(u,d,1000,{kind:'three',key});
   const[[funding]]=await db.query("SELECT COUNT(*) n,SUM(stake) staked,SUM(cleared_stake) cleared FROM withdrawal_bet_funding WHERE user_id=? AND bet_id IN (?,?,?) AND bet_type='two'",[u.user_id,...receipt.bet_ids]);assert.deepEqual([Number(funding.n),Number(funding.staked),Number(funding.cleared)],[3,3000,1000]);
   await api('/bet/clear-all',u,{user_id:u.user_id,play_id:d});await split(u,22000,20000,2000,10000);await settleRound(app,d,{reason:'manual'});
  });
  await t.test('two-animal and three-pair winnings preserve the exact cleared/restricted source split',async()=>{
   for(const kind of ['two','three']){
    const u=await make();await db.query('UPDATE users SET balance=20000 WHERE user_id=?',[u.user_id]);await eligibility(u);await claim(u);
    const d=await round();await bet(u,d,kind==='two'?3000:1000,{kind});await settle(d,true);
    await split(u,37000,25000,12000,7000);
   }
  });
  await t.test('a previously cleared pending return stays cleared after a new deposit opens another cycle',async()=>{
   const u=await qualified(),d=await round(),receipt=await bet(u,d,1000);await deposit(u);
   const pending=await eligibility(u);assert.equal(pending.clearedAmount,19000);assert(pending.hasUnsettledBet);assert(pending.canWithdraw);assert(!pending.reasons.includes('bet_unsettled'));
   await api('/bet/clear',u,{user_id:u.user_id,play_id:d,bet_type:'one',bet_id:receipt.bet_id});await split(u,30000,20000,10000,10000);await settleRound(app,d,{reason:'manual'});
  });
  await t.test('concurrent withdrawals never reserve more than cleared cash',async()=>{
   const u=await qualified();await deposit(u);
   const requests=await Promise.all([1,2].map(()=>fetch(base+'/withdraw',{method:'POST',headers:{Authorization:'Bearer '+u.token,'Content-Type':'application/json'},body:JSON.stringify(withdrawBody(u,15000))})));
   assert.equal(requests.filter(r=>r.status===200).length,1);assert(requests.every(r=>[200,400].includes(r.status)));await split(u,15000,5000,10000,10000);
  });
  await t.test('cleared cash can be paid before a pending result; only later settlement credits its winnings',async()=>{
   for(const kind of ['one','two','three']){
    const u=await qualified(),d=await round();await bet(u,d,kind==='three'?1000:5000,{kind});
    const remaining=kind==='three'?17000:15000,e=await split(u,remaining,remaining,0,0);
    assert(e.canWithdraw);assert(e.hasUnsettledBet);assert.equal(e.withdrawableAmount,remaining);assert(!e.reasons.includes('bet_unsettled'));
    const denied=await api('/withdraw',u,withdrawBody(u,remaining+1),400);assert.equal(denied.code,'insufficient_balance');
    const body=withdrawBody(u,remaining),receipt=await api('/withdraw',u,body);assert.equal((await api('/withdraw',u,body)).withdraw_id,receipt.withdraw_id);
    const held=await split(u,0,0,0,0);assert.equal(held.heldAmount,remaining);assert(held.hasUnsettledBet);
    assert.equal((await completeWithdraw(app,{id:receipt.withdraw_id,actor:'local pending-result check',requireVerified:false,checkClaim:false,transferReference:'03127'})).result,'completed');
    assert.equal((await eligibility(u)).balance,0,'no pending winnings credited when payment completes');
    await settle(d,true);const paid=await eligibility(u);assert(!paid.hasUnsettledBet);assert(paid.balance>0);assert.equal(paid.withdrawableAmount,paid.balance);
   }
  });
  await t.test('a pending restricted stake cannot meet wagering or unlock a new deposit, while old cleared cash remains available',async()=>{
   const u=await qualified();await deposit(u);const d=await round();await bet(u,d,1000);
   let e=await split(u,29000,20000,9000,10000);assert(e.canWithdraw);assert(e.hasUnsettledBet);assert.equal(e.withdrawableAmount,20000);
   assert.equal((await api('/withdraw',u,withdrawBody(u,20001),400)).code,'withdrawable_exceeded');
   const receipt=await api('/withdraw',u,withdrawBody(u,20000));e=await split(u,9000,0,9000,10000);assert.equal(e.heldAmount,20000);
   await settle(d);await split(u,9000,0,9000,9000);
   await cancelWithdraw(app,{id:receipt.withdraw_id,reason:'local pending stake rollback',actor:'local',checkClaim:false});await split(u,29000,20000,9000,9000);
  });
  await t.test('round refund and withdrawal cancellation restore their own funds once while a hold exists',async()=>{
   const u=await qualified(),d=await round();await bet(u,d,5000);const receipt=await api('/withdraw',u,withdrawBody(u,15000));
   await settleRound(app,d,{reason:'manual'});let e=await split(u,5000,5000,0,0);assert.equal(e.heldAmount,15000);
   await assert.rejects(()=>settleRound(app,d,{reason:'manual'}),e=>e.statusCode===409);await split(u,5000,5000,0,0);
   await cancelWithdraw(app,{id:receipt.withdraw_id,reason:'local independent refunds',actor:'local',checkClaim:false});await split(u,20000,20000,0,0);
   assert.equal((await cancelWithdraw(app,{id:receipt.withdraw_id,reason:'local retry',actor:'local',checkClaim:false})).result,'already_processed');await split(u,20000,20000,0,0);
  });
  await t.test('a concurrent bet and withdrawal cannot spend the same cleared cash',async()=>{
   const u=await qualified(),d=await round();const results=await Promise.all([
    fetch(base+'/withdraw',{method:'POST',headers:{Authorization:'Bearer '+u.token,'Content-Type':'application/json'},body:JSON.stringify(withdrawBody(u,15000))}),
    fetch(base+'/bet/one',{method:'POST',headers:{Authorization:'Bearer '+u.token,'Content-Type':'application/json'},body:JSON.stringify({user_id:u.user_id,play_id:d,amount:10000,animal:'ကျား',client_request_id:randomUUID()})})
   ]);
   assert.equal(results.filter(r=>r.status===200).length,1);assert(results.every(r=>[200,400].includes(r.status)));
   const e=await eligibility(u),[[stake]]=await db.query('SELECT COALESCE(SUM(amount),0) amount FROM requestone WHERE user_id=? AND play_id=?',[u.user_id,d]);
   assert.equal(e.balance+e.heldAmount+Number(stake.amount),20000);assert(e.balance>=0);assert(e.clearedAmount>=0);
  });
  await t.test('cleared cash below the existing 5,000 minimum is explained without unlocking restricted money',async()=>{
   const u=await qualified();await db.query('UPDATE users SET balance=3000 WHERE user_id=?',[u.user_id]);await eligibility(u);await deposit(u);
   const e=await split(u,13000,3000,10000,10000);assert(!e.canWithdraw);assert(e.reasons.includes('cleared_below_minimum'));assert(e.message.includes('3,000'));assert(e.message.includes('5,000'));
   const rejected=await api('/withdraw',u,withdrawBody(u,5000),400);assert.equal(rejected.code,'cleared_below_minimum');
  });
  await t.test('legacy requests without a hold cannot debit newly restricted funds; valid legacy completion remains exact-once',async()=>{
   const u=await qualified();await deposit(u);
   const legacy=async amount=>{const[r]=await db.query("INSERT INTO withdraw_requests(user_id,amount,method,acc_name,acc_number,status,hold_state) VALUES(?,?,'test','LOCAL','local','pending','none')",[u.user_id,amount]);return r.insertId};
   const excessive=await legacy(25000);let result=await completeWithdraw(app,{id:excessive,actor:'local',requireVerified:false,checkClaim:false,transferReference:'03127'});assert.equal(result.result,'insufficient_withdrawable');await split(u,30000,20000,10000,10000);
   await assert.rejects(()=>cancelWithdraw(app,{id:excessive,reason:'local legacy replacement',actor:'local',checkClaim:false}),e=>e.statusCode===409);
   assert.equal((await eligibility(u)).hasCompletedWithdrawal,false);
   const valid=await legacy(10000);result=await completeWithdraw(app,{id:valid,actor:'local',requireVerified:false,checkClaim:false,transferReference:'03127'});assert.equal(result.result,'completed');assert.equal((await split(u,20000,10000,10000,10000)).hasCompletedWithdrawal,true);
   assert.equal((await completeWithdraw(app,{id:valid,actor:'local',requireVerified:false,checkClaim:false,transferReference:'03127'})).result,'already_processed');assert.equal((await split(u,20000,10000,10000,10000)).hasCompletedWithdrawal,true,'completion remains authoritative on later reads');
   await deposit(u,5000);assert.equal((await eligibility(u)).hasCompletedWithdrawal,true,'a later deposit never reintroduces the welcome explanation');
   const later=await legacy(5000);await cancelWithdraw(app,{id:later,reason:'local later cancellation',actor:'local',checkClaim:false});assert.equal((await eligibility(u)).hasCompletedWithdrawal,true,'later cancellation does not undo a prior completion');
  });
  await t.test('legacy unfulfilled balances are not guessed free; pre-existing fully qualified balances remain available',async()=>{
   const u=await make();await db.query('UPDATE users SET balance=30000,turnover_required=20000,turnover_done=10000 WHERE user_id=?',[u.user_id]);
   const e=await split(u,30000,0,30000,10000);assert(!e.canWithdraw);
   const v=await make();await db.query('UPDATE users SET balance=20000,turnover_required=10000,turnover_done=10000 WHERE user_id=?',[v.user_id]);assert.equal((await eligibility(v)).withdrawableAmount,20000);await deposit(v);await split(v,30300,20000,10300,10000);
  });
 }finally{
  for(const id of rounds){const[[r]]=await db.query('SELECT resultOne FROM drawing WHERE id=?',[id]);if(r?.resultOne==='none')await settleRound(app,id,{reason:'manual'}).catch(()=>{})}
  await restorePaymentOverrides(db,prior);if(control)await db.query('UPDATE game_control SET mode=?,close_requested=? WHERE id=1',[control.mode,control.close_requested]);await new Promise(r=>setTimeout(r,150));await db.end();
 }
});

async function completeWithdraw(app,options){await seedPayoutReceipt(app.mysql,'withdraw',options.id,options.actor);return rawCompleteWithdraw(app,options)}
