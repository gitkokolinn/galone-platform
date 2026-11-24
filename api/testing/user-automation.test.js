import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {getPool} from '../src/lib/db.js';
import {queueDailyOpening,dailyOpeningWindow,queueRewardPushes,syncQualifiedAgents} from '../src/services/rewardAutomation.js';
import {enqueueUserPush,deliverPendingPush} from '../src/services/pushDelivery.js';
import {approveDeposit} from '../src/services/money.js';
const base='http://127.0.0.1:4000';
test('Myanmar noon window is exact, bounded and does not follow UTC noon',()=>{
 assert(!dailyOpeningWindow(new Date('2026-11-24T05:29:59Z')));
 assert(dailyOpeningWindow(new Date('2026-11-24T05:30:00Z')));
 assert(dailyOpeningWindow(new Date('2026-11-24T05:39:59Z')));
 assert(!dailyOpeningWindow(new Date('2026-11-24T05:40:00Z')));
 assert(!dailyOpeningWindow(new Date('2026-11-24T12:00:00Z')));
});
test('offline agent rewards, award pushes and per-device delivery survive retries without duplicate credit or broadcast', {timeout:30000}, async()=>{
 const db=getPool(),stamp=Date.now(),ids=[],log={error(){},warn(){},info(){}},app={mysql:db,log,broadcastToUser(){},broadcastToAdmins(){},broadcastPublicNotification(){},emitAdminTx:async()=>{},sendPrivateNotification:async()=>{}};
 // Keep older local-suite awards outside this bounded 100-row queue fixture.
 // Restoring both cutover values preserves the surrounding disposable database.
 const [floors]=await db.query("SELECT name,value FROM reward_automation_state WHERE name IN ('bonus_floor','cashback_floor')");
 const register=async(n,language='my')=>{const r=await fetch(base+'/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'auto'+String(stamp).slice(-7)+n,phone:'093'+stamp+String(n).charCodeAt(0),password:'Automation#2026',language})});assert.equal(r.status,200);const u=await r.json();ids.push(u.user_id);return u};
 const subscribe=async(user,suffix)=>{const endpoint='https://fcm.googleapis.com/fcm/send/local-automation-'+stamp+suffix;await db.query('INSERT INTO push_subscriptions(user_id,endpoint,subscription_keys) VALUES(?,?,?)',[user.user_id,endpoint,JSON.stringify({p256dh:'test',auth:'test'})]);return endpoint};
 const deliveries=async(user)=>{const[rows]=await db.query('SELECT * FROM push_delivery WHERE user_id=? ORDER BY id',[user.user_id]);return rows};
 try{
  await db.query("UPDATE reward_automation_state SET value=(SELECT COALESCE(MAX(id),0) FROM bonuses) WHERE name='bonus_floor'");
  await db.query("UPDATE reward_automation_state SET value=(SELECT COALESCE(MAX(id),0) FROM daily_cashback) WHERE name='cashback_floor'");
  const owner=await register('a'),ch=await register('b','ch'),frozen=await register('c');
  await db.query("UPDATE users SET is_frozen='true' WHERE user_id=?",[frozen.user_id]);
  await subscribe(owner,'a');await subscribe(owner,'a2');const chEndpoint=await subscribe(ch,'b');await subscribe(frozen,'c');
  const noon=new Date('2026-11-24T05:30:00Z');
  const result=await Promise.all([queueDailyOpening(app,noon),queueDailyOpening(app,noon)]);assert.equal(result.reduce((a,b)=>a+b),3);
  assert.equal((await deliveries(owner)).length,2);assert.equal((await deliveries(ch)).length,1);assert.equal((await deliveries(frozen)).length,0);
  const payload=JSON.parse(JSON.stringify((await deliveries(ch))[0].payload));const parsed=typeof payload==='string'?JSON.parse(payload):payload;assert.equal(parsed.language,'ch');assert(parsed.body.includes('12:00'));
  assert.equal(await queueDailyOpening(app,new Date('2026-11-25T12:00:00Z')),0,'no stale catch-up at night');
  await db.query("UPDATE push_delivery SET state='expired' WHERE event_key LIKE 'daily-opening:%'");
  const[draw]=await db.query("INSERT INTO drawing(status,resultOne,resultTwo,resultThree) VALUES('closed','tiger','fish','chicken')");
  for(let n=0;n<6;n++){
   const[u]=await db.query('INSERT INTO users(username,phone,password,inviter_id) VALUES(?,?,?,?)',['autop'+stamp+n,'092'+stamp+n,'no-login',owner.user_id]);ids.push(u.insertId);
   await db.query("INSERT INTO recharge_requests(user_id,amount,method,acc_name,acc_number,transaction_number,status) VALUES(?,10000,'test','local','local',?,'completed')",[u.insertId,'automation-'+stamp+n]);
   await db.query('INSERT INTO requestone(user_id,play_id,resultOne,amount,status) VALUES(?,?,?,500,?)',[u.insertId,draw.insertId,'tiger',n===5?'pending':'false']);
  }
  await Promise.all([syncQualifiedAgents(app),syncQualifiedAgents(app)]);
  const[rewards]=await db.query('SELECT * FROM agent_referral_milestones WHERE user_id=?',[owner.user_id]);assert.equal(rewards.length,1);assert.equal(Number(rewards[0].amount),10000);
  const[[balance]]=await db.query('SELECT balance FROM users WHERE user_id=?',[owner.user_id]);assert.equal(Number(balance.balance),0,'pending reward does not bypass claim rules');
  const[b]=await db.query("INSERT INTO bonuses(user_id,amount,description,status,bonus_type) VALUES(?,2345,'Manual award','pending','admin')",[ch.user_id]);
  await db.query("INSERT INTO daily_cashback(user_id,date,total_bet_amount,total_win_amount,net_loss,cashback_amount,status,rate,vip_level,promo_excluded) VALUES(?,'2026-11-23',10000,0,10000,200,'pending',0.02,1,0)",[ch.user_id]);
  const quickClaim=await fetch(base+'/api/cashback/claim-all',{method:'POST',headers:{Authorization:'Bearer '+ch.token}});assert.equal(quickClaim.status,200);
  await Promise.all([queueRewardPushes(app),queueRewardPushes(app)]);
  const chRows=(await deliveries(ch)).filter(row=>row.event_key==='bonus:'+b.insertId||row.event_key.startsWith('cashback:'));assert.equal(chRows.length,2);const cbPayload=chRows.find(row=>row.event_key.startsWith('cashback:')).payload;assert((typeof cbPayload==='string'?JSON.parse(cbPayload):cbPayload).body.includes('已到账'),'quickly claiming cashback must still notify its credited state');assert.equal((await deliveries(owner)).filter(row=>row.event_key==='bonus:'+rewards[0].bonus_id).length,2);
  // Remove all other test data from dispatch scope; exercise exactly one failed
  // device and a second device whose ownership changed before delivery.
  await db.query("UPDATE push_delivery SET state='expired' WHERE event_key NOT IN (?,?)",['bonus:'+b.insertId,'cashback:'+chRows.find(row=>row.event_key.startsWith('cashback:')).event_key.split(':')[1]]);
  let fail=true,sends=0;
  const send=async()=>{sends++;if(fail)throw Object.assign(Error('offline'),{statusCode:503})};
  await deliverPendingPush(app,{send});assert.equal(sends,2);
  assert((await deliveries(ch)).filter(row=>chRows.some(r=>r.id===row.id)).every(row=>row.state==='pending'&&row.attempts===1));
  fail=false;await Promise.all([deliverPendingPush(app,{now:new Date(Date.now()+61000),send}),deliverPendingPush(app,{now:new Date(Date.now()+61000),send})]);assert.equal(sends,4,'one success per event despite concurrent workers');
  await deliverPendingPush(app,{now:new Date(Date.now()+62000),send});assert.equal(sends,4);
  await enqueueUserPush(db,ch.user_id,'owner-change:'+stamp,{title:'test',body:'private'});
  await db.query('UPDATE push_subscriptions SET user_id=? WHERE endpoint=?',[owner.user_id,chEndpoint]);
  await deliverPendingPush(app,{send});assert.equal(sends,4,'old owner data never sent after reassignment');
  const[g]=await db.query("INSERT INTO recharge_requests(user_id,amount,method,acc_name,acc_number,transaction_number,status) VALUES(?,10000,'test','local','local',?,'pending')",[owner.user_id,'auto-deposit-'+stamp]);
  const approved=await approveDeposit(app,{id:g.insertId,actor:'local automation test'});assert(approved.bonus.granted);
  const depositRows=(await deliveries(owner)).filter(row=>row.event_key==='deposit:'+g.insertId);assert.equal(depositRows.length,3);const data=typeof depositRows[0].payload==='string'?JSON.parse(depositRows[0].payload):depositRows[0].payload;assert(data.body.includes(String(approved.bonus.amount)));assert(data.body.includes('10,000'));
  await approveDeposit(app,{id:g.insertId,actor:'local repeat'});assert.equal((await deliveries(owner)).filter(row=>row.event_key==='deposit:'+g.insertId).length,3);
  await enqueueUserPush(db,owner.user_id,'ttl-bound:'+stamp,{title:'test',body:'bounded',data:{type:'ttl_test'}},{expiresAt:new Date(Date.now()+5000)});let ttlChecked=0;
  await deliverPendingPush(app,{send:async(subscription,payload,options)=>{assert(options.TTL<=86400);if(JSON.parse(payload).data?.type==='ttl_test'){assert(options.TTL<=5);ttlChecked++}}});assert.equal(ttlChecked,3,'push provider expiry follows the event deadline on every device');
 }finally{
  for(const floor of floors)await db.query('UPDATE reward_automation_state SET value=? WHERE name=?',[floor.value,floor.name]);
  if(ids.length){await db.query('DELETE FROM push_delivery WHERE user_id IN (?)',[ids]);await db.query('DELETE FROM push_subscriptions WHERE user_id IN (?)',[ids]);}
  await db.query("DELETE FROM reward_push_events WHERE event_key='daily-opening:2026-11-24'");
  await db.end();
 }
});
