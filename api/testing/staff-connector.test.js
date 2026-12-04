import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {randomBytes} from 'node:crypto';
import {getPool} from '../src/lib/db.js';
import staffRoutes from '../src/routes/api/staff.js';
import {settleRound} from '../src/services/roundLifecycle.js';
const db=getPool();const app=Fastify();app.decorate('mysql',db);
for(const name of ['broadcastToAll','broadcastToAdmins','broadcastToUser'])app.decorate(name,()=>{});
const original=process.env.STAFF_API_KEY;
await app.register(staffRoutes,{prefix:'/api/staff'});await app.ready();
test('staff connector denies missing/wrong keys and permits authenticated round actions',async()=>{
 delete process.env.STAFF_API_KEY;
 assert.equal((await app.inject('/api/staff/snapshot')).statusCode,503);
 process.env.STAFF_API_KEY=randomBytes(32).toString('hex');
 assert.equal((await app.inject('/api/staff/snapshot')).statusCode,403);
 assert.equal((await app.inject({url:'/api/staff/snapshot',headers:{'x-staff-key':'wrong'}})).statusCode,403);
 const headers={'x-staff-key':process.env.STAFF_API_KEY};
 const snapshot=await app.inject({url:'/api/staff/snapshot',headers});assert.equal(snapshot.statusCode,200);assert.equal(snapshot.json().real_money,false);
 const d=snapshot.json().drawing;if(d?.resultOne==='none')await settleRound(app,d.id,{reason:'manual'});
 async function command(action,payload={}){const response=await app.inject({method:'POST',url:'/api/staff/round/'+action,headers,payload:{actor:'test-admin',...payload}});assert.equal(response.statusCode,200,response.body);return response.json();}
 const fresh=await command('restart');const stale=await app.inject({method:'POST',url:'/api/staff/round/draw',headers,payload:{drawing_id:fresh.id-1}});assert.equal(stale.statusCode,409);await command('close');await command('draw');await command('cancel',{reason:'manual'});
 const repeat=await app.inject({method:'POST',url:'/api/staff/round/cancel',headers,payload:{reason:'manual'}});assert.equal(repeat.statusCode,409);
 const events=await app.inject({url:'/api/staff/events?after=0',headers});assert.equal(events.statusCode,200);assert.ok(Array.isArray(events.json().events));
 const requests=await app.inject({url:'/api/staff/requests',headers});assert.equal(requests.statusCode,200);assert.ok(Array.isArray(requests.json().deposits));
 assert.ok(fresh.id);
});
test('authenticated Telegram Live controls normalize links, broadcast, pause/resume and preserve betting settings',async()=>{
 const headers={'x-staff-key':process.env.STAFF_API_KEY};
 const[[before]]=await db.query('SELECT video,video_status,betting_status FROM settings WHERE id=1');
 const[[state]]=await db.query('SELECT mode FROM game_control WHERE id=1');
 try{
  await db.query("UPDATE game_control SET mode='running' WHERE id=1");
  const bad=await app.inject({method:'POST',url:'/api/staff/live',headers,payload:{url:'https://evil.test/live/Hz1cNNgtLtM',status:'resume'}});assert.equal(bad.statusCode,400);
  const set=await app.inject({method:'POST',url:'/api/staff/live',headers,payload:{url:'https://www.youtube.com/live/Hz1cNNgtLtM?si=test',status:'resume',actor:'123'}});assert.equal(set.statusCode,200,set.body);assert.equal(set.json().video,'https://www.youtube.com/embed/Hz1cNNgtLtM');assert.equal(set.json().status,'resume');
  const status=await app.inject({url:'/api/staff/live',headers});assert.equal(status.json().video,set.json().video);
  const paused=await app.inject({method:'POST',url:'/api/staff/live',headers,payload:{status:'pause',actor:'123'}});assert.equal(paused.json().status,'pause');
  await db.query("UPDATE game_control SET mode='paused' WHERE id=1");
  const resumed=await app.inject({method:'POST',url:'/api/staff/live',headers,payload:{status:'resume',actor:'123'}});assert.equal(resumed.statusCode,200,resumed.body);
  const[[after]]=await db.query('SELECT video_status,betting_status FROM settings WHERE id=1');assert.equal(after.video_status,'resume');assert.equal(after.betting_status,before.betting_status);
  assert.equal((await db.query('SELECT mode FROM game_control WHERE id=1'))[0][0].mode,'paused','preparing Live must not restart a paused game');
 }finally{await db.query('UPDATE settings SET video=?,video_status=? WHERE id=1',[before.video,before.video_status]);await db.query('UPDATE game_control SET mode=? WHERE id=1',[state.mode]);}
});
test('wallet detail is staff-only, type/id validated and includes the original message binding',async()=>{
 const headers={'x-staff-key':process.env.STAFF_API_KEY};
 const [insert]=await db.query("INSERT INTO recharge_requests(user_id,amount,method,acc_name,acc_number,transaction_number,status,tg_chat_id,tg_message_id,created_at) VALUES(1,5000,'kpay','TEST ONLY','09000000000',?,'pending','-102',99,NOW())",['staff-detail-'+Date.now()]);
 try{
  const url='/api/staff/requests/deposit/'+insert.insertId;
  assert.equal((await app.inject(url)).statusCode,403);
  assert.equal((await app.inject({url:'/api/staff/requests/unknown/1',headers})).statusCode,400);
  assert.equal((await app.inject({url:'/api/staff/requests/deposit/bad',headers})).statusCode,400);
  assert.equal((await app.inject({url:'/api/staff/requests/deposit/999999999',headers})).statusCode,404);
  const response=await app.inject({url,headers});assert.equal(response.statusCode,200);
  const r=response.json().request;assert.equal(r.amount,5000);assert.equal(r.status,'pending');assert.equal(String(r.tg_chat_id),'-102');assert.equal(Number(r.tg_message_id),99);assert.equal('password' in r,false);
 }finally{await db.query('DELETE FROM recharge_requests WHERE id=?',[insert.insertId]);}
});
test('production cutover suppresses historical automatic notices while preserving staff access to old requests',async()=>{
 const prior=process.env.NOTIFICATIONS_SINCE,headers={'x-staff-key':process.env.STAFF_API_KEY};const ids=[];
 try{
  for(const days of [-2,2]){const [r]=await db.query("INSERT INTO recharge_requests(user_id,amount,method,acc_name,acc_number,transaction_number,status,created_at) VALUES(1,5000,'kpay','ISOLATED FIXTURE','09000000000',?,'pending',DATE_ADD(UTC_TIMESTAMP(),INTERVAL ? DAY))",['cutover-'+Date.now()+'-'+days,days]);ids.push(r.insertId)}
  process.env.NOTIFICATIONS_SINCE=new Date().toISOString();
  const response=await app.inject({url:'/api/staff/requests',headers});assert.equal(response.statusCode,200);const found=response.json().deposits.map(r=>r.id);assert(!found.includes(ids[0]));assert(found.includes(ids[1]));
  const detail=await app.inject({url:'/api/staff/requests/deposit/'+ids[0],headers});assert.equal(detail.statusCode,200);assert.equal(detail.json().request.status,'pending');
 }finally{if(prior===undefined)delete process.env.NOTIFICATIONS_SINCE;else process.env.NOTIFICATIONS_SINCE=prior;for(const id of ids)await db.query('DELETE FROM recharge_requests WHERE id=?',[id])}
});
test.after(async()=>{if(original===undefined)delete process.env.STAFF_API_KEY;else process.env.STAFF_API_KEY=original;await app.close();await db.end();});
