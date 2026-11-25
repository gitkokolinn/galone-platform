import './guard.js';
import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import jwt from 'jsonwebtoken';import bcrypt from 'bcrypt';
import {playerHistory} from '../src/services/playerHistory.js';
import {archiveCancelledBets,linkPlayerDevice} from '../src/services/playerDevices.js';
import {getPool} from '../src/lib/db.js';
const db=getPool();test.after(()=>db.end());
const base='http://127.0.0.1:4000/api';
export async function fixture(){
 const stamp=randomUUID().slice(0,7),ids={users:[],draws:[],admin:null};
 const[a]=await db.query("INSERT INTO admin_users(name,email,password,role) VALUES('History owner',?,?,'super_admin')",['history'+stamp+'@example.test',await bcrypt.hash('LocalHistory#2026!',4)]);ids.admin=a.insertId;
 const auth=jwt.sign({admin_id:ids.admin,version:1},process.env.ADMIN_JWT_SECRET,{expiresIn:'10m'});
 for(const n of[1,2]){const[u]=await db.query("INSERT INTO users(username,phone,password,balance,created_at) VALUES(?,?,'not-a-login-hash',20000,'2026-11-01 00:00:00')",['hist'+stamp+n,'09hist'+stamp+n]);ids.users.push(u.insertId)}
 const uid=ids.users[0];
 for(const status of['closed','open']){const[d]=await db.query("INSERT INTO drawing(status,resultOne,resultTwo,resultThree,created_at,ended_at) VALUES(?,?,?,?,?,?)",[status,status==='closed'?'ကျား':'none',status==='closed'?'ဆင်':'none',status==='closed'?'ငါး':'none','2026-11-24 17:00:00',status==='closed'?'2026-11-24 17:30:00':null]);ids.draws.push(d.insertId)}
 for(const [status,amount,payout,draw]of[['true',1000,2000,0],['false',500,0,0],['refund',700,700,0],['pending',800,0,1]])await db.query("INSERT INTO requestone(user_id,play_id,resultOne,amount,commision,status,created_at) VALUES(?,?,'ကျား',?,?,?,'2026-11-24 17:00:00')",[uid,ids.draws[draw],amount,payout,status]);
 await db.query("INSERT INTO requesttwo(user_id,play_id,resultOne,resultTwo,amount,commision,status,created_at) VALUES(?,?,'ကျား','ဆင်',1500,9000,'true','2026-11-24 17:00:00')",[uid,ids.draws[0]]);
 for(let i=0;i<26;i++)await db.query("INSERT INTO recharge_requests(user_id,amount,original_amount,method,acc_name,acc_number,transaction_number,status,created_at,updated_at) VALUES(?, ?,?,'kpay','Local account','09000000001',?,'completed','2026-11-22 00:00:00','2026-11-24 17:30:00')",[uid,i?1000:10000,i?1000:10000,'000'+stamp+i]);
 for(const[status,amount]of[['pending',5000],['cancelled',9000]])await db.query("INSERT INTO recharge_requests(user_id,amount,method,acc_name,acc_number,transaction_number,status,created_at,updated_at) VALUES(?,?,'wave','Local pending','09000000001',?,?,'2026-11-25 01:00:00','2026-11-25 01:00:00')",[uid,amount,stamp+status,status]);
 for(const[status,amount]of[['completed',5000],['pending',2000]])await db.query("INSERT INTO withdraw_requests(user_id,amount,method,acc_name,acc_number,status,created_at,updated_at) VALUES(?,?,'wave','Local payee','09000000002',?,'2026-11-23 00:00:00','2026-11-25 01:00:00')",[uid,amount,status]);
 await db.query("INSERT INTO bonuses(user_id,amount,description,status,bonus_type,created_at,claimed_at) VALUES(?,1000,'Local bonus','claimed','admin','2026-11-23 00:00:00','2026-11-25 01:00:00'),(?,9999,'Pending bonus','pending','admin','2026-11-25 01:00:00',NULL)",[uid,uid]);
 const call=async(path,status=200)=>{const r=await fetch(base+'/admin/users/'+uid+'/history'+path,{headers:{Authorization:'Bearer '+auth}});const data=await r.json();assert.equal(r.status,status,JSON.stringify(data));return data};
 const close=async()=>{for(const id of ids.users){for(const table of ['player_request_devices','player_cancelled_bets','player_security_events','player_devices','transactions','notifications','requestone','requesttwo','recharge_requests','withdraw_requests','bonuses'])await db.query('DELETE FROM '+table+' WHERE user_id=?',[id]);await db.query('DELETE FROM users WHERE user_id=?',[id])}for(const id of ids.draws)await db.query('DELETE FROM drawing WHERE id=?',[id]);await db.query('DELETE FROM admin_manual_actions WHERE admin_id=?',[ids.admin]);await db.query('DELETE FROM admin_audit_log WHERE admin_id=?',[ids.admin]);await db.query('DELETE FROM admin_users WHERE id=?',[ids.admin])};
 return{uid,ids,auth,call,close,stamp};
}
test('lifetime and Myanmar-day summaries use only completed money and settled net outcomes',{timeout:30000},async()=>{const f=await fixture();try{
 const day=await f.call('?from=2026-11-25&to=2026-11-25');assert.equal(day.summary.deposited,35000);assert.equal(day.summary.withdrawn,5000);assert.equal(day.summary.stake,3000);assert.equal(day.summary.returned,11000);assert.equal(day.summary.net,8000);assert.equal(day.summary.refunded,700);assert.equal(day.summary.bonus,1000);assert.equal(day.summary.settled_rounds,1);
 const before=await f.call('?from=2026-11-24&to=2026-11-24');assert.equal(before.summary.net,0);assert.equal(before.summary.stake,0);
 const all=await f.call('?limit=25');assert(all.total>50);assert.equal(all.data.length,25);const second=await f.call('?limit=25&page=2&as_of='+encodeURIComponent(all.range.as_of));assert(!second.data.some(row=>all.data.some(other=>row.event_id===other.event_id)));
 const ref=await f.call('?q='+encodeURIComponent('000'+f.stamp+'0'));assert(ref.data.length);assert.equal(ref.data[0].reference,'000'+f.stamp+'0');const connection=await db.getConnection();let previous;try{[[{value:previous}]]=await connection.query('SELECT @@collation_connection value');await connection.query("SET collation_connection='utf8mb4_0900_ai_ci'");assert.equal((await playerHistory(connection,f.uid,{from:'2026-11-25',to:'2026-11-25'})).summary.net,8000)}finally{if(previous)await connection.query('SET collation_connection=?',[previous]);connection.release()}
 const daily=await f.call('/daily?from=2026-11-25&to=2026-11-25');assert.equal(daily.data[0].day,'2026-11-25');assert.equal(daily.data[0].net,day.summary.net);assert.equal(daily.data[0].deposited,day.summary.deposited);
 const csvResponse=await fetch(base+'/admin/users/'+f.uid+'/history/export?from=2026-11-25&to=2026-11-25&category=deposit&method=kpay',{headers:{Authorization:'Bearer '+f.auth}});assert.equal(csvResponse.status,200);const csv=await csvResponse.text();assert(csv.includes('000'+f.stamp+'0'));assert(csv.includes('ငွေသွင်း အတည်ပြုပြီး'));assert(!csv.includes('Local pending'));
 const dayCsv=await fetch(base+'/admin/users/'+f.uid+'/history/export?view=daily&from=2026-11-25&to=2026-11-25',{headers:{Authorization:'Bearer '+f.auth}});assert.equal(dayCsv.status,200);assert((await dayCsv.text()).includes('8000'));
 await f.call('?from=2026-11-30&to=2026-11-01',400);await f.call('?category=bad',400);await f.call('?page=0',400);
 const anonymous=await fetch(base+'/admin/users/'+f.uid+'/history');assert.equal(anonymous.status,401);
 }finally{await f.close()}});

test('browser device logs reuse their identity, preserve permanent login and coalesce ordinary reads',{timeout:30000},async()=>{
 const stamp=Date.now().toString().slice(-8),phone='099'+stamp,ua='Mozilla/5.0 (Linux; Android 14; Test Phone) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36';let id;
 try{
  const register=await fetch(base+'/auth/register',{method:'POST',headers:{'Content-Type':'application/json','User-Agent':ua},body:JSON.stringify({username:'dev'+stamp,phone,password:'LocalDevicePassword#2026',language:'my'})});assert.equal(register.status,200);const created=await register.json();id=Number(created.user_id);
  const cookie=register.headers.getSetCookie().find(value=>value.startsWith('galone_player_device=')).split(';')[0];assert(cookie);let token=created.token;
  const signed=await fetch(base+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json','User-Agent':ua,Cookie:cookie},body:JSON.stringify({phone,password:'LocalDevicePassword#2026',language:'my'})});assert.equal(signed.status,200);token=(await signed.json()).token;assert.equal(jwt.decode(token).exp,undefined);
  const bad=await fetch(base+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json','User-Agent':ua,Cookie:cookie},body:JSON.stringify({phone,password:'WrongPassword#2026',language:'my'})});assert.equal(bad.status,401);
  const[devices]=await db.query('SELECT * FROM player_devices WHERE user_id=?',[id]);assert.equal(devices.length,1);assert.equal(devices[0].os,'Android');assert.equal(devices[0].browser,'Chrome');assert.equal(devices[0].kind,'phone');const registration=await playerHistory(db,id,{category:'account',device_id:devices[0].id});assert(registration.data.some(event=>event.action==='registered'&&Number(event.detail.device_id)===Number(devices[0].id)));const last=devices[0].last_seen_at;
  const[[{total:events}]]=await db.query('SELECT COUNT(*) total FROM player_security_events WHERE user_id=?',[id]);assert.equal(Number(events),3);
  for(let i=0;i<5;i++){const r=await fetch(base+'/auth/me',{headers:{Authorization:'Bearer '+token,'User-Agent':ua,Cookie:cookie}});assert.equal(r.status,200)}
  const[after]=await db.query('SELECT * FROM player_devices WHERE user_id=?',[id]);assert.equal(after.length,1);assert.equal(after[0].last_seen_at.getTime(),last.getTime());
  const[[{total:afterEvents}]]=await db.query('SELECT COUNT(*) total FROM player_security_events WHERE user_id=?',[id]);assert.equal(Number(afterEvents),3);
  assert(!JSON.stringify(devices).includes(token));
 }finally{if(id){for(const table of ['player_security_events','player_devices','notifications','public_notifications','fraud_alerts','bonuses'])await db.query('DELETE FROM '+table+' WHERE user_id=?',[id]);await db.query('DELETE FROM users WHERE user_id=?',[id])}}
});

test('manual balance evidence and cancelled bet history remain exact and replay safe',{timeout:30000},async()=>{const f=await fixture();try{
 const client_request_id=randomUUID(),body={amount:1000,reason:'Local audited correction',client_request_id};
 for(let i=0;i<2;i++){const response=await fetch(base+'/admin/users/'+f.uid+'/adjust-balance',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+f.auth},body:JSON.stringify(body)});assert.equal(response.status,200)}
 const audit=await f.call('?category=staff');const corrections=audit.data.filter(r=>r.action==='admin_adjust_balance');assert.equal(corrections.length,1);assert.equal(corrections[0].detail.old_balance,20000);assert.equal(corrections[0].detail.new_balance,21000);assert.equal(audit.summary.adjusted,1000);
 const[[bet]]=await db.query("SELECT id FROM requestone WHERE user_id=? AND status='pending'",[f.uid]);const conn=await db.getConnection();try{
 await conn.beginTransaction();await archiveCancelledBets(conn,{currentUser:{user_id:f.uid}},'one',f.ids.draws[1],bet.id);await conn.rollback();const[[{n}]]=await db.query('SELECT COUNT(*) n FROM player_cancelled_bets WHERE user_id=?',[f.uid]);assert.equal(Number(n),0);
 await conn.beginTransaction();await archiveCancelledBets(conn,{currentUser:{user_id:f.uid}},'one',f.ids.draws[1],bet.id);await archiveCancelledBets(conn,{currentUser:{user_id:f.uid}},'one',f.ids.draws[1],bet.id);await conn.query('DELETE FROM requestone WHERE id=?',[bet.id]);await conn.commit();
 }finally{conn.release()}
 const after=await f.call('?category=bet&limit=50');assert.equal(after.data.filter(r=>r.action==='bet_cancelled').length,1);assert.equal(after.summary.net,8000);assert.equal(after.summary.refunded,1500);assert(after.data.some(r=>r.action==='bet_placed'&&Number(r.entity_id)===Number(bet.id)));
 }finally{await f.close()}});

test('finance can read the same player ledger while device secrets and owner IP remain private',{timeout:30000},async()=>{const f=await fixture();try{
 const[d]=await db.query("INSERT INTO player_devices(user_id,device_hash,os,browser,kind,user_agent,first_ip,last_ip) VALUES(?,?,'Android','Chrome','phone','fixture browser','192.0.2.10','192.0.2.11')",[f.uid,'f'.repeat(64)]);
 const[[deposit]]=await db.query('SELECT id FROM recharge_requests WHERE user_id=? ORDER BY id LIMIT 1',[f.uid]);await db.query("UPDATE recharge_requests SET completed_by='Local acceptance reviewer' WHERE id=?",[deposit.id]);await linkPlayerDevice(db,{currentUser:{user_id:f.uid},playerDeviceId:d.insertId},'deposit',deposit.id);const linked=await f.call('?device_id='+d.insertId);assert(linked.data.some(r=>r.category==='deposit'&&r.detail.os==='Android'));assert.equal(linked.data.find(r=>r.action==='deposit_requested').actor,null);assert.equal(linked.data.find(r=>r.action==='deposit_completed').actor,'Local acceptance reviewer');const[[bonus]]=await db.query("SELECT id FROM bonuses WHERE user_id=? AND status='claimed'",[f.uid]);await linkPlayerDevice(db,{currentUser:{user_id:f.uid},playerDeviceId:d.insertId},'bonus',bonus.id);const reward=await f.call('?category=bonus&device_id='+d.insertId);assert.equal(reward.total,1);assert.equal(reward.data[0].action,'bonus_claimed');await linkPlayerDevice(db,{currentUser:{user_id:f.ids.users[1]},playerDeviceId:d.insertId},'withdraw',deposit.id);const[[{n:crossLinks}]]=await db.query('SELECT COUNT(*) n FROM player_request_devices WHERE user_id=?',[f.ids.users[1]]);assert.equal(Number(crossLinks),0);
 const login=await fetch(base+'/finance-staff/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:process.env.TEST_FINANCE_STAFF_USERNAME,password:process.env.TEST_FINANCE_STAFF_PASSWORD})});assert.equal(login.status,200);const cookie=login.headers.get('set-cookie').split(';')[0];
 const read=await fetch(base+'/finance-staff/users/'+f.uid+'/history',{headers:{Cookie:cookie}});assert.equal(read.status,200);assert.equal((await read.json()).summary.net,8000);
 const devices=await fetch(base+'/finance-staff/users/'+f.uid+'/history/devices',{headers:{Cookie:cookie}});assert.equal(devices.status,200);const text=await devices.text();assert(!text.includes('192.0.2.'));assert(!text.includes('device_hash'));assert(!text.includes('user_agent'));assert.equal(JSON.parse(text).data[0].id,d.insertId);
 const owner=await f.call('/devices');assert.equal(owner.data[0].last_ip,'192.0.2.11');const another=await fetch(base+'/admin/users/'+f.ids.users[1]+'/history?device_id='+d.insertId,{headers:{Authorization:'Bearer '+f.auth}});assert.equal((await another.json()).total,0);
 const denied=await fetch(base+'/finance-staff/users/'+f.uid+'/history',{headers:{Authorization:'Bearer '+jwt.sign({user_id:f.uid,version:1},process.env.JWT_SECRET)}});assert.equal(denied.status,401);
 }finally{await f.close()}});


test('deleting an empty account cleans new device history but financial records continue to prevent deletion',{timeout:30000},async()=>{const f=await fixture();try{
 for(const uid of f.ids.users){const[d]=await db.query("INSERT INTO player_devices(user_id,device_hash,os,browser,kind,user_agent) VALUES(?,?,'iOS','Safari','phone','fixture')",[uid,'a'.repeat(64)]);await db.query("INSERT INTO player_security_events(user_id,device_id,action) VALUES(?,?,'login')",[uid,d.insertId]);}
 const remove=uid=>fetch(base+'/admin/users/'+uid,{method:'DELETE',headers:{Authorization:'Bearer '+f.auth}});
 assert.equal((await remove(f.uid)).status,409);const[[before]]=await db.query('SELECT COUNT(*) total FROM player_devices WHERE user_id=?',[f.uid]);assert.equal(Number(before.total),1);
 assert.equal((await remove(f.ids.users[1])).status,200);for(const table of ['player_devices','player_security_events']){const[[after]]=await db.query('SELECT COUNT(*) total FROM '+table+' WHERE user_id=?',[f.ids.users[1]]);assert.equal(Number(after.total),0)}
 }finally{await f.close()}});
