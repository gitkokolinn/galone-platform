import './guard.js';
import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID,createHmac,createHash} from 'node:crypto';import jwt from 'jsonwebtoken';import WebSocket from 'ws';
import {getPool} from '../src/lib/db.js';import {playerPresence} from '../src/services/playerPresence.js';import {playerDevices} from '../src/services/playerDevices.js';import {resolveIpLocation,publicLocationIp,rememberFirstLocation,copyFirstLocationFromCache} from '../src/services/playerLocations.js';
const db=getPool(),base='http://127.0.0.1:4000/api';let uid,token,owner,staff;const sockets=[];
async function read(path,auth,status=200){const r=await fetch(base+path,{headers:{...(auth?.token?{Authorization:'Bearer '+auth.token}:{}),...(auth?.cookie?{Cookie:auth.cookie}:{})},signal:AbortSignal.timeout(12000)});assert.equal(r.status,status,path);return r.json()}
async function socket(nonce){const cookie=nonce+'.'+createHmac('sha256',process.env.JWT_SECRET).update(nonce).digest('hex'),s=new WebSocket('ws://127.0.0.1:4000/ws/'+uid+'?token='+encodeURIComponent(token),{headers:{Cookie:'galone_player_device='+cookie,'User-Agent':'Mozilla/5.0 (Linux; Android 13; Mobile) Chrome/120.0'}});sockets.push(s);await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('presence readiness missing')),8000);s.on('error',reject);s.on('message',raw=>{if(JSON.parse(raw.toString()).type==='presence_ready'){clearTimeout(timer);resolve()}})});return s}
async function until(fn){for(let i=0;i<50;i++){const r=await fn();if(r)return r;await new Promise(r=>setTimeout(r,40))}throw Error('Foreground state did not reach expected state')}
test.before(async()=>{const k=randomUUID().slice(0,8),[u]=await db.query("INSERT INTO users(username,phone,password,balance) VALUES(?,?,'local-only',10000)",['pr'+k,'09pr'+k]);uid=u.insertId;token=jwt.sign({user_id:String(uid),auth_version:0},process.env.JWT_SECRET);const[[a]]=await db.query("SELECT id,session_version FROM admin_users WHERE role='super_admin' AND is_active=1 LIMIT 1");owner={token:jwt.sign({admin_id:a.id,version:Number(a.session_version)},process.env.ADMIN_JWT_SECRET)};const r=await fetch(base+'/finance-staff/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:process.env.TEST_FINANCE_STAFF_USERNAME,password:process.env.TEST_FINANCE_STAFF_PASSWORD})});assert.equal(r.status,200);staff={cookie:r.headers.get('set-cookie').split(';')[0]}});
test.after(async()=>{for(const s of sockets)s.close();await db.end()});
test('authenticated foreground use, background return and two browsers are separate from socket connectivity',{timeout:20000},async()=>{
 const path='/admin/users/'+uid+'/presence';assert.equal((await read(path,owner)).state,'unknown');await read(path,null,401);
 const s=await socket(randomUUID().replaceAll('-',''));s.send(JSON.stringify({type:'presence',visible:true,page:'withdraw'}));
 let p=await until(async()=>{const d=await read(path,owner);return d.state==='active'&&d});assert.equal(p.devices[0].page,'withdraw');assert(p.last_active_at);assert(p.devices[0].ip);const first=p.last_active_at;
 const finance=await read('/finance-staff/users/'+uid,staff);assert.equal(finance.presence.state,'active');assert.equal('ip' in finance.presence.devices[0],false);
 s.send(JSON.stringify({type:'presence',visible:false,page:'secret'}));await until(async()=>{const d=await read(path,owner);return d.state==='inactive'&&d});
 s.send(JSON.stringify({type:'ping'}));assert.equal((await read(path,owner)).state,'inactive','ping does not mean active foreground');
 const second=await socket(randomUUID().replaceAll('-',''));second.send(JSON.stringify({type:'presence',visible:true,page:'play'}));p=await until(async()=>{const d=await read(path,owner);return d.state==='active'&&d});assert.equal(p.devices.filter(x=>x.active).length,1);assert.equal(p.devices.length,2);assert(p.last_active_at>=first);second.close();await until(async()=>{const d=await read(path,owner);return d.state==='inactive'&&d});
 const history=await read('/finance-staff/users/'+uid+'/history/devices',staff);assert.equal(history.data.length,2);assert(history.data.some(x=>x.last_active_at));assert(history.data.every(x=>!Object.hasOwn(x,'last_ip')));assert(history.data.every(x=>x.location.state==='unavailable'));
 const foreign={token:jwt.sign({user_id:String(uid),auth_version:0},process.env.JWT_SECRET)};await read(path,foreign,401);
});
test('missing signals become stale, hidden sockets never overwrite another foreground tab',async()=>{
 const[devices]=await db.query('SELECT id FROM player_devices WHERE user_id=? ORDER BY id',[uid]);const d=devices[0].id,now=Date.now();
 const fresh={readyState:1,playerPresence:{deviceId:d,visible:true,lastActiveAt:now,lastSignalAt:now,page:'play'}},hidden={readyState:1,playerPresence:{deviceId:d,visible:false,lastActiveAt:now-1000,lastSignalAt:now+1,page:null}};
 const app={mysql:db,wsConnections:new Map([[String(uid),new Set([fresh,hidden])]])};assert.equal((await playerPresence(app,uid,{now})).state,'active');assert.equal((await playerPresence(app,uid,{now:now+56000})).state,'stale');hidden.playerPresence.lastSignalAt=now+56000;assert.equal((await playerPresence(app,uid,{now:now+56000})).state,'stale');
});
test('location lookup validates public IPs, caches estimates, respects durable quotas and excludes raw provider fields',async()=>{
 for(const ip of ['localhost','127.0.0.1','10.0.0.1','192.168.0.1','::1','::ffff:127.0.0.1','2001:db8::1','169.254.169.254'])assert.equal(publicLocationIp(ip),null,ip);
 const ips=['8.8.8.8','9.9.9.9','1.1.1.1'];const[prior]=await db.query('SELECT * FROM player_geo_usage WHERE day=UTC_DATE()');await db.query('DELETE FROM player_geo_usage WHERE day=UTC_DATE()');for(const ip of ips)await db.query('DELETE FROM player_ip_locations WHERE ip=?',[ip]);let calls=0;
 try{const fake=async url=>{calls++;const ip=new URL(url).searchParams.get('q');return {ok:true,json:async()=>({ip,city:'LOCAL TEST CITY',country:'LOCAL TEST COUNTRY',lat:0,other:'private'})}};
  let place=await resolveIpLocation(db,ips[0],{fetcher:fake,limit:2});assert.equal(place.state,'ready');assert.equal(place.city,'LOCAL TEST CITY');assert.equal('lat' in place,false);
  await resolveIpLocation(db,ips[0],{fetcher:fake,limit:2});assert.equal(calls,1);await resolveIpLocation(db,ips[1],{fetcher:fake,limit:2});assert.equal(calls,2);place=await resolveIpLocation(db,ips[2],{fetcher:fake,limit:2});assert.equal(place.state,'quota');assert.equal(calls,2);
 }finally{for(const ip of ips)await db.query('DELETE FROM player_ip_locations WHERE ip=?',[ip]);await db.query('DELETE FROM player_geo_usage WHERE day=UTC_DATE()');for(const row of prior)await db.query('INSERT INTO player_geo_usage(day,calls) VALUES(?,?)',[row.day,row.calls])}
});

test('first location is a stable new-device snapshot; historical gaps are not invented',async()=>{
 const[rows]=await db.query('SELECT id FROM player_devices WHERE user_id=? ORDER BY id',[uid]);const id=rows[0].id;
 await db.query('UPDATE player_devices SET first_ip=?,first_location=NULL WHERE id=?',['8.8.8.8',id]);
 await rememberFirstLocation(db,'8.8.8.8',{state:'ready',city:'FIRST TEST CITY',country:'TEST'});
 await rememberFirstLocation(db,'8.8.8.8',{state:'ready',city:'LATER TEST CITY',country:'TEST'});
 let[[row]]=await db.query('SELECT first_location FROM player_devices WHERE id=?',[id]);let saved=typeof row.first_location==='string'?JSON.parse(row.first_location):row.first_location;assert.equal(saved.city,'FIRST TEST CITY');
 await db.query('UPDATE player_devices SET first_location=NULL,first_seen_at=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 90 DAY) WHERE id=?',[id]);
 await rememberFirstLocation(db,'8.8.8.8',{state:'ready',city:'TODAY ONLY',country:'TEST'});[[row]]=await db.query('SELECT first_location FROM player_devices WHERE id=?',[id]);assert.equal(row.first_location,null);
});

test('a new browser reuses an already-cached location without waiting for another provider lookup',async()=>{
 const conn=await db.getConnection();try{await conn.beginTransaction();const[[d]]=await conn.query('SELECT id FROM player_devices WHERE user_id=? ORDER BY id LIMIT 1',[uid]);
 await conn.query("INSERT INTO player_ip_locations(ip,state,city,country,expires_at) VALUES('8.8.8.8','ready','CACHED TEST CITY','TEST',DATE_ADD(UTC_TIMESTAMP(),INTERVAL 1 DAY)) ON DUPLICATE KEY UPDATE state='ready',city='CACHED TEST CITY',country='TEST',expires_at=VALUES(expires_at)");
 await conn.query('UPDATE player_devices SET first_seen_at=UTC_TIMESTAMP(3),first_ip=?,first_location=NULL WHERE id=?',['8.8.8.8',d.id]);await copyFirstLocationFromCache(conn,d.id);
 const[[row]]=await conn.query('SELECT first_location FROM player_devices WHERE id=?',[d.id]);const value=typeof row.first_location==='string'?JSON.parse(row.first_location):row.first_location;assert.equal(value.city,'CACHED TEST CITY');
 }finally{await conn.rollback();conn.release()}
});
