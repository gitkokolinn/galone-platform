import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import jwt from 'jsonwebtoken';
import {getPool} from '../src/lib/db.js';
import {manualActionIdentity,reserveManualAction,rememberManualAction} from '../src/services/adminManualActions.js';
import {enqueueUserPush} from '../src/services/pushDelivery.js';

const base='http://127.0.0.1:4000/api';
test('owner manual adjustments and bonuses retain one atomic outcome across concurrent, lost-response and later retries',{timeout:60000},async()=>{
  const db=getPool(),stamp=String(Date.now()),admins=[],users=[];
  const auth=id=>jwt.sign({admin_id:id,version:1},process.env.ADMIN_JWT_SECRET,{expiresIn:'10m'});
  const send=async(actor,user,kind,body)=>{
    const response=await fetch(`${base}/admin/users/${user}/${kind==='bonus'?'bonus':'adjust-balance'}`,{method:'POST',headers:{Authorization:'Bearer '+auth(actor),'Content-Type':'application/json'},body:JSON.stringify(body)});
    return{status:response.status,body:await response.json()};
  };
  try{
    for(let i=0;i<2;i++){
      const[r]=await db.query("INSERT INTO admin_users(name,email,password,role) VALUES('Disposable manual-action owner',?,'not-a-login-hash','super_admin')",[`manual${stamp}-${i}@example.test`]);admins.push(r.insertId);
      const[u]=await db.query("INSERT INTO users(username,phone,password,balance,language) VALUES(?,?,'not-a-login-hash',1000,'my')",['manual'+stamp.slice(-5)+i,'09manual'+stamp+i]);users.push(u.insertId);
    }
    const[owner,other]=admins,[user,target]=users;
    const adjustment={amount:'100',reason:'တစ်ကြိမ်သာ ချိန်ညှိရန် — 测试',client_request_id:randomUUID()};
    const concurrent=await Promise.all(Array.from({length:8},()=>send(owner,user,'adjust',adjustment)));
    assert(concurrent.every(x=>x.status===200),JSON.stringify(concurrent));
    for(const result of concurrent)assert.deepEqual(result.body,concurrent[0].body);
    assert.equal(concurrent[0].body.new_balance,1100);
    const[[balance]]=await db.query('SELECT balance FROM users WHERE user_id=?',[user]);assert.equal(balance.balance,'1100.00');
    const[[count]]=await db.query("SELECT COUNT(*) n FROM transactions WHERE user_id=? AND type='admin_adjustment'",[user]);assert.equal(Number(count.n),1);
    const[[notice]]=await db.query("SELECT COUNT(*) n FROM notifications WHERE user_id=? AND type='admin_adjustment'",[user]);assert.equal(Number(notice.n),1);
    const[[audit]]=await db.query("SELECT COUNT(*) n FROM admin_audit_log WHERE admin_id=? AND action='adjust_balance' AND target_id=?",[owner,String(user)]);assert.equal(Number(audit.n),1);
    assert.equal((await send(owner,user,'adjust',{...adjustment,amount:101})).status,409);
    assert.equal((await send(owner,user,'adjust',{...adjustment,reason:'different'})).status,409);
    assert.equal((await send(owner,target,'adjust',adjustment)).status,409,'same actor/key cannot target another user');
    assert.equal((await send(owner,user,'bonus',adjustment)).status,409,'same actor/key cannot become another operation');
    const independent=await send(other,user,'adjust',adjustment);assert.equal(independent.status,200,'another actor has an independent identity namespace');
    assert.equal(independent.body.new_balance,1200);
    assert.deepEqual((await send(owner,user,'adjust',{...adjustment,amount:100})).body,concurrent[0].body,'replay returns original result, never a recalculated current balance');
    const missing=await send(owner,user,'adjust',{amount:1,reason:'missing identity'});assert.equal(missing.status,400);
    for(const id of ['bad','x'.repeat(65)])assert.equal((await send(owner,user,'adjust',{...adjustment,client_request_id:id})).status,400);

    // The successful response body is discarded; its durable acknowledgement
    // must still be recoverable without producing another award or receipt.
    const bonus={amount:250,reason:'ဆုကြေး — 奖励',client_request_id:randomUUID()};
    const lost=await fetch(`${base}/admin/users/${user}/bonus`,{method:'POST',headers:{Authorization:'Bearer '+auth(owner),'Content-Type':'application/json'},body:JSON.stringify(bonus)});
    assert.equal(lost.status,200);await lost.body.cancel();
    const rewards=await Promise.all(Array.from({length:6},()=>send(owner,user,'bonus',bonus)));
    assert(rewards.every(x=>x.status===200),JSON.stringify(rewards));for(const r of rewards)assert.deepEqual(r.body,rewards[0].body);
    const bonusId=rewards[0].body.bonus_id;
    const[[bonusCount]]=await db.query("SELECT COUNT(*) n FROM bonuses WHERE user_id=? AND bonus_type='admin'",[user]);assert.equal(Number(bonusCount.n),1);
    const[[bonusNotice]]=await db.query("SELECT COUNT(*) n FROM notifications WHERE user_id=? AND type='bonus'",[user]);assert.equal(Number(bonusNotice.n),1);
    const[[bonusAudit]]=await db.query("SELECT COUNT(*) n FROM admin_audit_log WHERE admin_id=? AND action='send_bonus' AND target_id=?",[owner,String(user)]);assert.equal(Number(bonusAudit.n),1);
    // The existing reward worker derives its durable push key from bonus_id.
    // All recovered responses must therefore queue the same event/device row.
    await db.query('INSERT INTO push_subscriptions(user_id,endpoint,subscription_keys,created_at,updated_at) VALUES(?,?,?,NOW(),NOW())',[user,'https://fcm.googleapis.com/fcm/send/manual-fixture-'+stamp,JSON.stringify({p256dh:'fixture',auth:'fixture'})]);
    for(const response of rewards)await enqueueUserPush(db,user,`bonus:${response.body.bonus_id}`,{title:'Disposable test',body:'Local-only',data:{bonus_id:bonusId}});
    const[[push]]=await db.query('SELECT COUNT(*) n FROM push_delivery WHERE user_id=? AND event_key=?',[user,`bonus:${bonusId}`]);assert.equal(Number(push.n),1);
    assert.equal((await send(owner,user,'bonus',{...bonus,amount:251})).status,409);

    // A known rejected adjustment remains rejected even if the balance later
    // changes. A retry cannot quietly turn that old rejected intent into money.
    const rejected={amount:-5000,reason:'Disposable insufficient balance',client_request_id:randomUUID()};
    const first=await send(owner,user,'adjust',rejected);assert.equal(first.status,400);assert.equal(first.body.action_rejected,true);
    await db.query('UPDATE users SET balance=10000 WHERE user_id=?',[user]);
    assert.deepEqual(await send(owner,user,'adjust',rejected),first);
    const[[unchanged]]=await db.query('SELECT balance FROM users WHERE user_id=?',[user]);assert.equal(unchanged.balance,'10000.00');
    const caseKey='Manual-'+randomUUID();
    assert.equal((await send(owner,target,'adjust',{amount:'1',reason:'case identity',client_request_id:caseKey})).status,200);
    assert.equal((await send(owner,target,'adjust',{amount:'1',reason:'case identity',client_request_id:caseKey.toUpperCase()})).status,200,'ASCII binary identity does not alias key case');
    const[[precise]]=await db.query('SELECT balance FROM users WHERE user_id=?',[target]);assert.equal(precise.balance,'1002.00');
    assert.equal((await send(owner,target,'adjust',{amount:'1.25',reason:'fraction rejected',client_request_id:randomUUID()})).status,400);
    assert.equal((await send(owner,target,'bonus',{amount:'1.25',reason:'fraction rejected',client_request_id:randomUUID()})).status,400);
    // An old, already committed fractional receipt remains replayable after the
    // new integer-only entry rule. It must never be re-executed.
    const legacy={amount:'100.25',reason:'legacy receipt',client_request_id:randomUUID()},legacyKey=manualActionIdentity({body:legacy,currentAdmin:{admin_id:owner},params:{id:String(target)}},'adjust',{amount:'100.25',reason:legacy.reason}),conn=await db.getConnection();
    try{await conn.beginTransaction();await reserveManualAction(conn,legacyKey);await rememberManualAction(conn,legacyKey,200,{success:true,new_balance:1100.25,client_request_id:legacy.client_request_id});await conn.commit()}finally{conn.release()}
    const old=await send(owner,target,'adjust',legacy);assert.equal(old.status,200);assert.equal(old.body.new_balance,1100.25);assert.equal((await db.query('SELECT balance FROM users WHERE user_id=?',[target]))[0][0].balance,'1002.00');
    const detail=await fetch(`${base}/admin/users/${user}`,{headers:{Authorization:'Bearer '+auth(owner)}});assert.equal(detail.status,200);const summary=await detail.json();
    assert.equal(summary.vipLevel,1);assert.equal(summary.withdrawHold,0);assert.equal(summary.turnover.remaining,0);assert.equal(summary.withdrawalEligibility.turnover.met,true);
  }finally{
    for(const id of users){
      await db.query('DELETE FROM push_delivery WHERE user_id=?',[id]);await db.query('DELETE FROM push_subscriptions WHERE user_id=?',[id]);
      await db.query('DELETE FROM notifications WHERE user_id=?',[id]);await db.query('DELETE FROM transactions WHERE user_id=?',[id]);await db.query('DELETE FROM bonuses WHERE user_id=?',[id]);
      await db.query('DELETE FROM admin_manual_actions WHERE user_id=?',[id]);await db.query('DELETE FROM users WHERE user_id=?',[id]);
    }
    for(const id of admins){await db.query('DELETE FROM admin_audit_log WHERE admin_id=?',[id]);await db.query('DELETE FROM admin_manual_actions WHERE admin_id=?',[id]);await db.query('DELETE FROM admin_users WHERE id=?',[id]);}
    await db.end();
  }
});
