import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {getPool} from '../src/lib/db.js';
import {approveDeposit} from '../src/services/money.js';
import {snapshotPaymentOverrides,restorePaymentOverrides,setAllPaymentOverrides} from './payment-state-fixture.js';

const base='http://127.0.0.1:4000/api';
test('welcome wagering, deposits, legacy progress and withdrawals use one durable settled-bet ledger',{timeout:60000},async t=>{
  const db=getPool(),prior=await snapshotPaymentOverrides(db),stamp=String(Date.now());let serial=0;
  const quiet=()=>{},app={mysql:db,log:{error:quiet,info:quiet,warn:quiet},broadcastToUser:quiet,broadcastToAll:quiet,broadcastToAdmins:quiet,broadcastPublicNotification:quiet,emitAdminTx:async()=>{},sendPrivateNotification:async()=>{}};
  const api=async(path,user,body,status=200)=>{
    const r=await fetch(base+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(user?{Authorization:'Bearer '+user.token}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000)});
    const data=await r.json();assert.equal(r.status,status,path+': '+JSON.stringify(data));return data;
  };
  const make=async()=>api('/auth/register',null,{username:'wt'+stamp.slice(-6)+(++serial),phone:'097'+stamp+serial,password:'WelcomeTurnover2026',language:serial%2?'my':'ch'});
  const welcome=async u=>{const[[b]]=await db.query("SELECT * FROM bonuses WHERE user_id=? AND bonus_type='register'",[u.user_id]);return b};
  const eligibility=u=>api('/withdraw/eligibility/'+u.user_id,u);
  const bet=async(u,amount,{kind='one',status='false',at='2030-01-01 00:00:00',refund=false}={})=>{
    const[d]=await db.query("INSERT INTO drawing(status,resultOne,resultTwo,resultThree) VALUES('closed',?,?,?)",refund?['refund','refund','refund']:['ကျား','ဆင်','ငါး']);
    const table=kind==='one'?'requestone':'requesttwo';
    const[b]=await db.query(`INSERT INTO ${table}(user_id,play_id,resultOne,${kind==='two'?'resultTwo,':''}amount,status,created_at) VALUES(?,?,'ကျား',${kind==='two'?"'ဆင်',":''}?,?,?)`,[u.user_id,d.insertId,amount,status,at]);return {id:b.insertId,table,drawing:d.insertId};
  };
  const withdraw=u=>api('/withdraw',u,{user_id:u.user_id,amount:5000,method:'kpay',acc_name:'LOCAL ONLY',acc_number:'09123456789',client_request_id:randomUUID()});
  const deposit=async u=>{const[r]=await db.query("INSERT INTO recharge_requests(user_id,amount,method,acc_name,acc_number,transaction_number,status) VALUES(?,5000,'test','LOCAL','local',?,'pending')",[u.user_id,'wt-'+stamp+'-'+randomUUID()]);return r.insertId};
  try{
    await setAllPaymentOverrides(db);
    await t.test('concurrent welcome claims add exactly 2,000 balance and exactly 10,000 wagering once',async()=>{
      const u=await make(),b=await welcome(u);
      const responses=await Promise.all([1,2,3].map(()=>fetch(base+'/bonus/claim/'+b.id,{method:'POST',headers:{Authorization:'Bearer '+u.token}})));
      assert.equal(responses.filter(r=>r.status===200).length,1);assert(responses.every(r=>[200,400,409].includes(r.status)));
      const[[row]]=await db.query('SELECT balance,turnover_required,turnover_done FROM users WHERE user_id=?',[u.user_id]);
      assert.deepEqual([Number(row.balance),Number(row.turnover_required),Number(row.turnover_done)],[2000,10000,0]);
      const e=await eligibility(u);assert.equal(e.turnover.remaining,10000);assert(!e.reasons.includes('no_qualifying_deposit'));
    });
    await t.test('8,000 already played plus approved 5,000 deposit leaves exactly 7,000; retries add nothing',async()=>{
      const u=await make();await api('/bonus/claim/'+(await welcome(u)).id,u,{});
      await db.query('UPDATE users SET balance=10000 WHERE user_id=?',[u.user_id]);
      await bet(u,4000);await bet(u,4000,{kind:'two',status:'true'});
      await bet(u,90000,{status:'pending'});const canceled=await bet(u,90000,{status:'refund'});await bet(u,90000,{refund:true});
      let e=await eligibility(u);assert.equal(e.turnover.done,8000);assert.equal(e.turnover.remaining,2000);
      const id=await deposit(u);assert.equal((await eligibility(u)).turnover.required,10000,'pending deposit adds no requirement');
      const approved=await approveDeposit(app,{id,actor:'local welcome test'});assert.equal(approved.result,'completed');
      assert.equal((await approveDeposit(app,{id,actor:'local retry'})).result,'already_processed');
      e=await eligibility(u);assert.deepEqual(e.turnover,{required:15000,done:8000,remaining:7000,met:false});
      assert(e.hasUnsettledBet);assert(!e.reasons.includes('bet_unsettled'));assert(e.reasons.includes('turnover_not_met'));
      await db.query("UPDATE requestone SET status='refund' WHERE user_id=? AND status='pending'",[u.user_id]);
      await bet(u,7000,{kind:'two'});e=await eligibility(u);assert(e.canWithdraw);assert.equal(e.turnover.done,15000);
      const receipt=await withdraw(u);assert(receipt.withdraw_id);assert.equal(receipt.held_amount,5000);
      const[[marker]]=await db.query('SELECT COUNT(*) n FROM welcome_turnover_requirements WHERE user_id=?',[u.user_id]);assert.equal(Number(marker.n),1);
      const[[excluded]]=await db.query('SELECT COUNT(*) n FROM turnover_ledger WHERE user_id=? AND bet_type=? AND bet_id=?',[u.user_id,'one',canceled.id]);assert.equal(Number(excluded.n),0);
    });
    await t.test('10,000 settled welcome wagering permits withdrawal without any deposit; refunds restore the exact shortfall',async()=>{
      const u=await make();await api('/bonus/claim/'+(await welcome(u)).id,u,{});
      await db.query('UPDATE users SET balance=10000 WHERE user_id=?',[u.user_id]);
      const counted=await bet(u,4000);await bet(u,6000,{kind:'two'});
      assert((await eligibility(u)).canWithdraw);
      await db.query("UPDATE requestone SET status='refund' WHERE id=?",[counted.id]);
      let e=await eligibility(u);assert.equal(e.turnover.done,6000);assert.equal(e.turnover.remaining,4000);assert(!e.canWithdraw);
      assert.equal((await eligibility(u)).turnover.remaining,4000,'a refund is reversed only once');
      await bet(u,4000);e=await eligibility(u);assert(e.canWithdraw);assert.equal(e.minRechargeHistoryMet,true);
      const[[deposits]]=await db.query('SELECT COUNT(*) n FROM recharge_requests WHERE user_id=?',[u.user_id]);assert.equal(Number(deposits.n),0);
      assert((await withdraw(u)).withdraw_id);
    });
    await t.test('legacy claimed welcome keeps 8,000 historical wagering including zero-count ledger entries, once across concurrent reads',async()=>{
      const u=await make();await db.query("UPDATE bonuses SET status='claimed',claimed_at='2020-01-01' WHERE user_id=? AND bonus_type='register'",[u.user_id]);
      const old=await bet(u,3000,{at:'2020-01-02'});await bet(u,5000,{kind:'two',at:'2020-01-03'});
      await db.query("INSERT INTO turnover_ledger(user_id,bet_type,bet_id,amount,counted) VALUES(?,'one',?,3000,0)",[u.user_id,old.id]);
      const reads=await Promise.all([1,2,3].map(()=>eligibility(u)));for(const e of reads)assert.deepEqual(e.turnover,{required:10000,done:8000,remaining:2000,met:false});
      const id=await deposit(u);await approveDeposit(app,{id,actor:'legacy welcome local'});
      assert.deepEqual((await eligibility(u)).turnover,{required:15000,done:8000,remaining:7000,met:false});
    });
    await t.test('legacy bets already used for deposit progress are never credited twice',async()=>{
      const u=await make();await db.query("UPDATE bonuses SET status='claimed',claimed_at='2020-01-01' WHERE user_id=? AND bonus_type='register'",[u.user_id]);
      await db.query('UPDATE users SET turnover_required=5000,turnover_done=5000 WHERE user_id=?',[u.user_id]);
      const old=await bet(u,8000,{at:'2020-01-02'});
      await db.query("INSERT INTO turnover_ledger(user_id,bet_type,bet_id,amount,counted) VALUES(?,'one',?,8000,5000)",[u.user_id,old.id]);
      assert.deepEqual((await eligibility(u)).turnover,{required:15000,done:8000,remaining:7000,met:false});
      await db.query("UPDATE requestone SET status='refund' WHERE id=?",[old.id]);assert.equal((await eligibility(u)).turnover.done,0);
    });
    await t.test('pre-claim bets and old surplus cannot satisfy a newly added obligation; unrelated rewards add none',async()=>{
      const u=await make();await bet(u,8000,{at:'2020-01-01'});
      await api('/bonus/claim/'+(await welcome(u)).id,u,{});assert.equal((await eligibility(u)).turnover.done,0);
      await bet(u,10000);assert((await eligibility(u)).turnover.met);
      await bet(u,9000);const id=await deposit(u);await approveDeposit(app,{id,actor:'no carryover local'});
      assert.deepEqual((await eligibility(u)).turnover,{required:15000,done:10000,remaining:5000,met:false});
      const[b]=await db.query("INSERT INTO bonuses(user_id,amount,bonus_type,status) VALUES(?,500,'admin','pending')",[u.user_id]);
      await api('/bonus/claim/'+b.insertId,u,{});assert.equal((await eligibility(u)).turnover.required,15000);
    });
  }finally{await restorePaymentOverrides(db,prior);await new Promise(r=>setTimeout(r,150));await db.end()}
});
