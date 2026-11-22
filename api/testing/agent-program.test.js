import './guard.js';
import test from 'node:test';import assert from 'node:assert/strict';
import {getPool} from '../src/lib/db.js';
import {awardCommission,revokeCommission} from '../src/plugins/helpers.js';
import {AGENT_PROGRAM,agentProgress,syncAgentMilestones,nextAgentTarget} from '../src/services/agentProgram.js';
const base=process.env.AGENT_TEST_API||'http://127.0.0.1:4000';
test('agent program: verified eligibility, 43-player progress, exact milestones, concurrent rewards, existing claims and ownership',async()=>{
 const health=await(await fetch(base+'/health')).json();assert.equal(health.real_money,false);
 const db=getPool(),stamp=String(Date.now()),password='AgentGuide#2026';
 try{
  const r=await fetch(base+'/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'guide'+String(stamp).slice(-7),phone:'095'+stamp,password,language:'my'})});assert.equal(r.status,200);const owner=await r.json();
  const [draw]=await db.query("INSERT INTO drawing(status,resultOne,resultTwo,resultThree) VALUES('closed','tiger','fish','chicken')");
  let n=0;async function player({inviter=owner.user_id,deposit=10000,depositStatus='completed',bet='false'}={}){n++;const phone='094'+stamp+n;const [u]=await db.query("INSERT INTO users(username,phone,password,inviter_id) VALUES(?,?,?,?)",['vp'+stamp+n,phone,'not-used-for-login',inviter]);if(deposit)await db.query("INSERT INTO recharge_requests(user_id,amount,method,acc_name,acc_number,transaction_number,status) VALUES(?,?,'test','local','local',?,?)",[u.insertId,deposit,'guide'+stamp+n,depositStatus]);if(bet)await db.query('INSERT INTO requestone(user_id,play_id,resultOne,amount,status) VALUES(?,?,?,500,?)',[u.insertId,draw.insertId,'tiger',bet]);return u.insertId}
  let direct;for(let i=0;i<43;i++)direct=await player();
  await player({deposit:0,bet:null});await player({depositStatus:'pending'});await player({deposit:9999});await player({bet:'refund'});await player({bet:'pending'});const secondary=await player({inviter:direct});
  const [refunded]=await db.query("INSERT INTO drawing(status,resultOne,resultTwo,resultThree) VALUES('closed','refund','refund','refund')");const cancelledPlayer=await player();await db.query('UPDATE requestone SET play_id=? WHERE user_id=?',[refunded.insertId,cancelledPlayer]);
  await awardCommission(db,direct,1000);await awardCommission(db,secondary,1000);let [[commission]]=await db.query('SELECT commisionBalance FROM users WHERE user_id=?',[owner.user_id]);assert.equal(Number(commission.commisionBalance),30);await revokeCommission(db,direct,1000);await revokeCommission(db,secondary,1000);[[commission]]=await db.query('SELECT commisionBalance FROM users WHERE user_id=?',[owner.user_id]);assert.equal(Number(commission.commisionBalance),0);
  const before=await agentProgress(db,owner.user_id);assert.equal(before.verified_players,43);assert.deepEqual(before.next,{players:50,amount:20000,remaining:7});assert.equal(before.rewards.length,0);
  await Promise.all(Array.from({length:5},()=>syncAgentMilestones(db,owner.user_id)));
  let progress=await agentProgress(db,owner.user_id);assert.equal(progress.rewards.length,5);assert.equal(progress.rewards.reduce((s,m)=>s+Number(m.amount),0),80000);
  const headers={Authorization:'Bearer '+owner.token};const denied=await fetch(base+'/api/agent/progress/'+direct,{headers});assert.equal(denied.status,403);const deniedWrite=await fetch(base+'/api/agent/milestones/'+direct,{method:'POST',headers});assert.equal(deniedWrite.status,403);
  const claim=await fetch(base+'/api/bonus/claim/'+progress.rewards[0].bonus_id,{method:'POST',headers});assert.equal(claim.status,200);const secondClaim=await fetch(base+'/api/bonus/claim/'+progress.rewards[0].bonus_id,{method:'POST',headers});assert.equal(secondClaim.status,400);
  const [[balance]]=await db.query('SELECT balance,verified_recharge_amount FROM users WHERE user_id=?',[owner.user_id]);assert.equal(Number(balance.balance),Number(owner.balance)+10000);assert.equal(Number(balance.verified_recharge_amount),10000);
  for(let i=43;i<100;i++)await player();progress=await syncAgentMilestones(db,owner.user_id);assert.equal(progress.verified_players,100);assert.deepEqual(progress.next,{players:110,amount:30000,remaining:10});assert.equal(progress.rewards.length,11);assert.equal(progress.rewards.reduce((s,m)=>s+Number(m.amount),0),200000);assert.equal(AGENT_PROGRAM.milestones.reduce((s,m)=>s+m.amount,0),200000);
  await player();progress=await syncAgentMilestones(db,owner.user_id);assert.equal(progress.verified_players,101);assert.deepEqual(progress.next,{players:110,amount:30000,remaining:9});assert.equal(progress.rewards.length,11);
  for(let i=101;i<110;i++)await player();await Promise.all(Array.from({length:4},()=>syncAgentMilestones(db,owner.user_id)));progress=await agentProgress(db,owner.user_id);assert.equal(progress.rewards.length,12);assert.equal(progress.rewards.reduce((s,m)=>s+Number(m.amount),0),230000);assert.deepEqual(progress.next,{players:120,amount:30000,remaining:10});
  for(let i=110;i<130;i++)await player();progress=await syncAgentMilestones(db,owner.user_id);assert.equal(progress.rewards.length,14);assert.equal(progress.rewards.reduce((s,m)=>s+Number(m.amount),0),290000);assert.deepEqual(progress.next,{players:140,amount:30000,remaining:10});
  const legacy=progress.rewards.find(m=>Number(m.threshold)===40);await db.query('UPDATE agent_referral_milestones SET amount=25000 WHERE user_id=? AND threshold=40',[owner.user_id]);await db.query('UPDATE bonuses SET amount=25000 WHERE id=?',[legacy.bonus_id]);progress=await syncAgentMilestones(db,owner.user_id);assert.equal(Number(progress.rewards.find(m=>Number(m.threshold)===40).amount),25000);assert.equal(progress.rewards.length,14);
  const api=await(await fetch(base+'/api/agent/progress/'+owner.user_id,{headers})).json();assert.equal(api.verified_players,130);assert.equal(api.rewards.filter(m=>m.status==='claimed').length,1);

 }finally{await db.end()}
});

test('invitation targets cross 100 without resetting or stopping',()=>{
 for(const [count,players,amount] of [[0,5,10000],[5,10,10000],[10,20,20000],[43,50,20000],[99,100,20000],[100,110,30000],[101,110,30000],[109,110,30000],[110,120,30000],[500,510,30000]])assert.deepEqual(nextAgentTarget(count),{players,amount});
});
