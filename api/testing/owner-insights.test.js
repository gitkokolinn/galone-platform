import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import {randomUUID} from 'node:crypto';
import {getPool} from '../src/lib/db.js';
const db=getPool(),prefix='oi'+randomUUID().slice(0,6),users=[],draws=[],admins=[];
let token;
const get=async(path,status=200,auth=token)=>{const r=await fetch('http://127.0.0.1:4000/api/admin/insights'+path,{headers:auth?{Authorization:'Bearer '+auth}:{},signal:AbortSignal.timeout(20000)});const data=r.headers.get('content-type')?.includes('csv')?await r.text():await r.json();assert.equal(r.status,status,JSON.stringify(data));return data};
const url=(path,q={})=>path+'?'+new URLSearchParams({from:'2026-11-20',to:'2026-11-20',q:prefix,...q});
test.before(async()=>{
 const[a]=await db.query("INSERT INTO admin_users(name,email,password,role) VALUES('Analytics fixture',?,'not-a-login-hash','super_admin')",[prefix+'@example.test']);admins.push(a.insertId);token=jwt.sign({admin_id:a.insertId,version:1},process.env.ADMIN_JWT_SECRET,{expiresIn:'10m'});
 for(let i=0;i<5;i++){const[u]=await db.query("INSERT INTO users(username,phone,password,balance,created_at,role) VALUES(?,?,'not-a-login-hash',?,'2026-10-01 00:00:00',?)",[prefix+i,'09'+prefix+i,10000+i*1000,i===4?'staff':'user']);users.push(u.insertId)}
 for(const ended of ['2026-11-19 17:30:00','2026-11-19 17:29:59','2026-11-01 00:00:00']){const[d]=await db.query("INSERT INTO drawing(status,resultOne,resultTwo,resultThree,ended_at) VALUES('closed','ကျား','ဆင်','လိပ်',?)",[ended]);draws.push(d.insertId)}
 await db.query("INSERT INTO requestone(user_id,play_id,resultOne,amount,commision,status,created_at) VALUES(?,?,'ကျား',1000,5000,'true','2026-11-20 00:00:00'),(?,?,'ကျား',99000,99000,'refund','2026-11-20 00:00:00'),(?,?,'ကျား',9000,0,'pending','2026-11-20 00:00:00'),(?,?,'ကျား',1000,0,'false','2026-11-01 00:00:00'),(?,?,'ကျား',1000,1000,'true','2026-11-20 00:00:00'),(?,?,'ကျား',99000,0,'false','2026-11-19 17:29:59')",[users[0],draws[0],users[0],draws[0],users[0],draws[0],users[1],draws[2],users[3],draws[0],users[0],draws[1]]);
 await db.query("INSERT INTO requesttwo(user_id,play_id,resultOne,resultTwo,amount,commision,status,created_at) VALUES(?,?,'ကျား','ဆင်',2000,0,'false','2026-11-20 00:00:00')",[users[0],draws[0]]);
 await db.query("INSERT INTO recharge_requests(user_id,method,acc_name,acc_number,transaction_number,amount,status,updated_at) VALUES(?,'kpay','LOCAL','0900000000','owner-fixture',10000,'completed','2026-11-19 17:30:00'),(?,'kpay','LOCAL','0900000000','owner-fixture',15000,'completed','2026-11-20 00:00:00'),(?,'kpay','LOCAL','0900000000','owner-fixture',99000,'pending','2026-11-20 00:00:00'),(?,'kpay','LOCAL','0900000000','owner-fixture',99000,'completed','2026-11-19 17:29:59')",[users[0],users[0],users[0],users[0]]);
 await db.query("INSERT INTO withdraw_requests(user_id,method,acc_name,acc_number,amount,status,updated_at) VALUES(?,'kpay','LOCAL','0900000000',5000,'completed','2026-11-20 00:00:00')",[users[0]]);
 await db.query("INSERT INTO owner_activity_daily(user_id,day,first_seen_at,last_seen_at) VALUES(?,'2026-11-20','2026-11-20 00:00:00','2026-11-20 01:00:00')",[users[0]]);
 await db.query('UPDATE users SET is_agent=1,commisionBalance=5000,commision=10000 WHERE user_id=?',[users[0]]);
 await db.query('UPDATE users SET inviter_id=? WHERE user_id IN (?,?)',[users[0],users[1],users[2]]);
 await db.query('UPDATE users SET inviter_id=?,second_inviter_id=? WHERE user_id=?',[users[1],users[0],users[3]]);
 await db.query("UPDATE users SET created_at='2026-11-20 00:00:00' WHERE user_id=?",[users[2]]);
 await db.query("INSERT INTO recharge_requests(user_id,method,acc_name,acc_number,transaction_number,amount,status,updated_at) VALUES(?,'kpay','LOCAL','0900000000','owner-qualified',10000,'completed','2026-11-01 00:00:00'),(?,'kpay','LOCAL','0900000000','owner-not-qualified',99000,'pending','2026-11-20 00:00:00')",[users[1],users[2]]);
 await db.query("INSERT INTO commission_withdraw_requests(user_id,method,acc_name,acc_number,amount,status,updated_at) VALUES(?,'kpay','LOCAL','0900000000',5000,'completed','2026-11-20 00:00:00'),(?,'kpay','LOCAL','0900000000',3000,'pending','2026-11-20 00:00:00')",[users[0],users[0]]);
});
test.after(async()=>{try{for(const id of users){for(const table of ['requestone','requesttwo','recharge_requests','withdraw_requests','commission_withdraw_requests','owner_activity_daily'])await db.query('DELETE FROM '+table+' WHERE user_id=?',[id]);await db.query('DELETE FROM users WHERE user_id=?',[id])}for(const id of draws)await db.query('DELETE FROM drawing WHERE id=?',[id]);for(const id of admins){await db.query('DELETE FROM admin_audit_log WHERE admin_id=?',[id]);await db.query('DELETE FROM admin_users WHERE id=?',[id])}}finally{await db.end()}});
test('owner counts, page data and CSV share the same settled ledger without join multiplication',async()=>{
 const d=await get(url('/users',{sort:'net_high',limit:2}));assert.equal(d.total,4);assert.equal(d.summary.deposited,25000);assert.equal(d.summary.withdrawn,5000);assert.equal(d.summary.stake,4000);assert.equal(d.summary.payout,6000);assert.equal(d.summary.net,2000);assert.equal(d.summary.winners,1);assert.equal(d.summary.even,1);assert.equal(d.data[0].user_id,users[0]);assert.equal(d.data[0].stake,3000);assert.equal(d.data[0].deposit_count,2);
 const page=await get(url('/users',{sort:'net_high',limit:2,page:2}));assert.equal(page.total,4);assert(!page.data.some(r=>d.data.some(a=>a.user_id===r.user_id)));
 const winners=await get(url('/users',{win_state:'won'}));assert.deepEqual(winners.data.map(r=>r.user_id),[users[0]]);assert.equal(winners.summary.net,2000);
 const csv=await get(url('/users/export',{win_state:'won'}));assert(csv.includes(prefix+'0'));assert(!csv.includes(prefix+'1'));assert(csv.includes('"25000"'));assert.equal(csv.split('\r\n').length,2);
});
test('historical play inactivity separates never-played accounts and unknown app visits',async()=>{
 const inactive=await get(url('/users',{activity:'inactive',inactive_days:7}));assert.deepEqual(inactive.data.map(r=>r.user_id),[users[1]]);
 const never=await get(url('/users',{activity:'never_played'}));assert.deepEqual(never.data.map(r=>r.user_id),[users[2]]);
 const unknown=await get(url('/users',{activity:'not_visited'}));assert.equal(unknown.total,0,'old untracked visits are not labelled inactive');
 const known=await get(url('/users',{activity:'visited'}));assert.deepEqual(known.data.map(r=>r.user_id),[users[0]]);
});
test('empty outcome lists distinguish a quiet date from a restrictive amount without changing the selected day',async()=>{
 const quiet=await get(url('/users',{from:'2026-11-21',to:'2026-11-21',win_state:'won'}));assert.equal(quiet.total,0);assert.equal(quiet.outcome_context.bettors,0);assert.equal(quiet.range.start,'2026-11-21');assert(quiet.outcome_context.latest_day>='2026-11-20');
 const restricted=await get(url('/users',{win_state:'won',net_min:999999}));assert.equal(restricted.total,0);assert(restricted.outcome_context.bettors>=2);assert(restricted.outcome_context.winners>=1);
});
test('owner filters bind hostile input, enforce permission and reject invalid ranges and whole amounts',async()=>{
 await get('/users',401,null);for(const p of [{from:'2026-02-30'},{net_min:'1.5'},{deposit_min:'1e3'},{activity:'unknown'},{sort:'net DESC'},{inactive_days:0,activity:'inactive'}])await get(url('/users',p),400);
 assert.equal((await get(url('/users',{q:prefix+"%' OR 1=1 --"}))).total,0);
 const[a]=await db.query("INSERT INTO admin_users(name,email,password,role) VALUES('Analytics non-owner',?,'not-a-login-hash','support_admin')",[prefix+'-staff@example.test']);admins.push(a.insertId);await get(url('/users'),403,jwt.sign({admin_id:a.insertId,version:1},process.env.ADMIN_JWT_SECRET,{expiresIn:'10m'}));
});
test('agent reports share qualification rules, split direct/second earnings and preserve existing referral codes',async()=>{
 const before=(await db.query('SELECT COUNT(*) n FROM agent_referral_sequence WHERE user_id IN (?)',[users]))[0][0].n;
 const result=await get(url('/agents'));assert.equal(result.total,2);const parent=result.data.find(r=>r.user_id===users[0]),child=result.data.find(r=>r.user_id===users[1]);
 assert.equal(parent.direct_count,2);assert.equal(parent.second_count,1);assert.equal(parent.new_direct,1);assert.equal(parent.qualified,1);assert.equal(parent.next.remaining,4);assert.equal(parent.direct_earned,0);assert.equal(parent.second_earned,10);assert.equal(parent.paid,5000);assert.equal(parent.pending,3000);assert.equal(parent.commission_balance,5000);assert.equal(child.direct_earned,20);
 const detail=await get(url('/agents/'+users[0]));assert.equal(detail.progress.verified_players,parent.qualified);assert.equal(detail.referrals.total,2);
 const second=await get(url('/agents/'+users[0],{referral_level:'second'}));assert.deepEqual(second.referrals.data.map(r=>r.user_id),[users[3]]);
 const referred=await get(url('/users',{referrer_id:users[0],referral_level:'direct'}));assert.equal(referred.total,2);
 const csv=await get(url('/agents/export'));assert(csv.includes(prefix+'0'));assert(csv.includes(prefix+'1'));
 assert.equal((await db.query('SELECT COUNT(*) n FROM agent_referral_sequence WHERE user_id IN (?)',[users]))[0][0].n,before,'reporting must never allocate a new referral code');
});
