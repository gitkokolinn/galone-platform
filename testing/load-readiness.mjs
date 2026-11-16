// Deliberately local only. Never point load traffic at a live wallet database.
import '../api/testing/guard.js';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {writeFile,mkdir} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import jwt from '../api/node_modules/jsonwebtoken/index.js';
import bcrypt from '../api/node_modules/bcrypt/bcrypt.js';
import WebSocket from '../api/node_modules/ws/wrapper.mjs';
import {getPool} from '../api/src/lib/db.js';
const base='http://127.0.0.1:4199',count=1000,db=getPool(),stamp='load_'+Date.now()+'_'+randomBytes(3).toString('hex');
const fixtures=[],sockets=[],latency=[],errors=[];let peak=0;
async function parallel(items,fn,concurrency=50){let next=0;await Promise.all(Array.from({length:concurrency},async()=>{while(next<items.length){const i=next++;await fn(items[i],i)}}))}
try{
 const health=await(await fetch(base+'/health')).json();assert.equal(health.real_money,false);
 const hash=await bcrypt.hash(randomBytes(24).toString('hex'),4);
 for(let offset=0;offset<count;offset+=100){const rows=Array.from({length:100},(_,i)=>[stamp+'_'+(offset+i),stamp+'_'+(offset+i),hash,'my']);await db.query('INSERT INTO users(username,phone,password,language) VALUES ?',[rows]);}
 const[users]=await db.query('SELECT user_id FROM users WHERE username LIKE ?',[stamp+'_%']);assert.equal(users.length,count);
 for(const u of users)fixtures.push({id:u.user_id,token:jwt.sign({user_id:u.user_id,auth_version:0,language:'my'},process.env.JWT_SECRET,{algorithm:'HS256'})});
 const started=performance.now();
 await parallel(fixtures,async(f,i)=>{
  await new Promise((resolve,reject)=>{
   const s=new WebSocket('ws://127.0.0.1:4199/ws/'+f.id+'?token='+encodeURIComponent(f.token));sockets.push(s);
   const timer=setTimeout(()=>{s.terminate();reject(Error('WebSocket initialization timeout'))},30000);
   s.on('error',()=>{clearTimeout(timer);reject(Error('WebSocket connection error'))});
   s.on('message',raw=>{const d=JSON.parse(raw.toString());if(d.type==='balance_update'){clearTimeout(timer);peak++;resolve()}});
  });
 });
 assert.equal(sockets.filter(s=>s.readyState===1).length,count);
 // Five authenticated reads per connected user; independent client IPs mirror Caddy.
 for(let round=0;round<5;round++)await parallel(fixtures,async(f,i)=>{
  const t=performance.now(),ip='198.18.'+Math.floor(i/250)+'.'+(i%250+1);
  const r=await fetch(base+'/api/auth/me',{headers:{Authorization:'Bearer '+f.token,'X-Forwarded-For':ip},signal:AbortSignal.timeout(15000)});latency.push(performance.now()-t);
  if(r.status!==200)errors.push(r.status);else assert.equal(Number((await r.json()).user_id),f.id);
 },100);
 await parallel(sockets,async s=>{await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('WebSocket ping timeout')),10000);s.once('pong',()=>{clearTimeout(timer);resolve()});s.ping()})},100);
 latency.sort((a,b)=>a-b);
 const result={environment:'isolated local backend; not a production capacity guarantee',connected_users:count,authenticated_requests:latency.length,errors:errors.length,http_p50_ms:Math.round(latency[Math.floor(latency.length*.5)]),http_p95_ms:Math.round(latency[Math.floor(latency.length*.95)]),http_max_ms:Math.round(latency.at(-1)),duration_seconds:Math.round((performance.now()-started)/1000),websocket_ping:'PASS'};
 await mkdir('exports',{recursive:true});await writeFile('exports/load-readiness.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));assert.deepEqual(errors,[]);
}finally{
 for(const s of sockets)s.terminate();
 await new Promise(r=>setTimeout(r,300));
 if(fixtures.length)await db.query('DELETE FROM users WHERE user_id IN (?)',[fixtures.map(f=>f.id)]);
 else await db.query('DELETE FROM users WHERE username LIKE ?',[stamp+'_%']);
 await db.end();
}
