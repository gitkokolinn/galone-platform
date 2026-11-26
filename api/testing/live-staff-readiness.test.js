import './guard.js';
import test from 'node:test';import assert from 'node:assert/strict';
import Fastify from 'fastify';import cookie from '@fastify/cookie';
import {getPool} from '../src/lib/db.js';
import liveStaff from '../src/routes/api/live-staff.js';

const db=getPool(),app=Fastify(),events=[],broadcasts=[];let insertDuringRead=false,roundId,headers;
const wrapped={getConnection:()=>db.getConnection(),query:async(sql,params)=>{
 const result=await db.query(sql,params);
 if(insertDuringRead&&sql.includes('FROM staff_round_events ORDER BY id DESC LIMIT 15')){
  insertDuringRead=false;
  const[r]=await db.query("INSERT INTO staff_round_events(kind,drawing_id,message) VALUES('betting_closed',?,'LOCAL CONCURRENT STAFF EVENT')",[roundId]);events.push(r.insertId);
 }
 return result;
}};
app.decorate('mysql',wrapped);
for(const name of ['broadcastToAll','broadcastToAdmins','broadcastToUser'])app.decorate(name,(...args)=>broadcasts.push({name,args}));
test.before(async()=>{
 await app.register(cookie);await app.register(liveStaff,{prefix:'/api/live-staff'});await app.ready();
 const[[round]]=await db.query('SELECT id FROM drawing ORDER BY id DESC LIMIT 1');roundId=round.id;
 const login=await app.inject({method:'POST',url:'/api/live-staff/login',payload:{username:process.env.TEST_LIVE_STAFF_USERNAME,password:process.env.TEST_LIVE_STAFF_PASSWORD}});assert.equal(login.statusCode,200);headers={cookie:login.headers['set-cookie'].split(';')[0]};
});
test.after(async()=>{try{if(events.length)await db.query('DELETE FROM staff_round_events WHERE id IN (?)',[events]);await app.close()}finally{await db.end()}});
test('a concurrent event after the initial read is returned by the next incremental poll',async()=>{
 insertDuringRead=true;
 const first=await app.inject({url:'/api/live-staff/state',headers});assert.equal(first.statusCode,200);const initial=first.json(),added=events.at(-1);assert(added);assert(!initial.events.some(e=>e.id===added));assert(initial.cursor<added);
 const next=await app.inject({url:'/api/live-staff/state?after='+initial.cursor,headers});assert.equal(next.statusCode,200);const current=next.json();assert(current.events.some(e=>e.id===added));assert(current.cursor>=added);
 const again=await app.inject({url:'/api/live-staff/state?after='+current.cursor,headers});assert(!again.json().events.some(e=>e.id===added));
});

test('history keeps Myanmar day boundaries, filtered keyset pages and private Live/video audit scope',async()=>{
 const historyRound=1000000000+Math.floor(Math.random()*100000000),created=[],audits=[];
 try{
  for(const table of ['staff_round_events','staff_action_audit']){const[indexes]=await db.query('SHOW INDEX FROM '+table);assert(indexes.some(index=>index.Key_name===(table==='staff_round_events'?'staff_history_round':'staff_audit_action')))}
  for(const at of ['2026-11-25 17:29:59','2026-11-25 17:30:00','2026-11-26 17:29:59','2026-11-26 17:30:00']){
   const[r]=await db.query("INSERT INTO staff_round_events(kind,drawing_id,message,created_at) VALUES('opened',?,'LOCAL HISTORY FILTER',?)",[historyRound,at]);created.push(r.insertId);
  }
  const path='/api/live-staff/history?drawing_id='+historyRound+'&kind=opened&from=2026-11-26&to=2026-11-26&limit=1';
  const first=await app.inject({url:path,headers});assert.equal(first.statusCode,200);const page=first.json();assert.equal(page.events[0].id,created[2]);assert(page.has_more);assert.equal(page.next_before,created[2]);
  const[r]=await db.query("INSERT INTO staff_round_events(kind,drawing_id,message,created_at) VALUES('opened',?,'LOCAL NEW ARRIVAL','2026-11-26 10:00:00')",[historyRound]);created.push(r.insertId);
  const next=(await app.inject({url:path+'&before='+page.next_before,headers})).json();assert.deepEqual(next.events.map(e=>e.id),[created[1]]);assert.equal(next.has_more,false);
  const refreshed=(await app.inject({url:path,headers})).json();assert.equal(refreshed.events[0].id,created.at(-1));
  const[[staff]]=await db.query('SELECT id FROM staff_accounts WHERE username=?',[process.env.TEST_LIVE_STAFF_USERNAME]);
  for(const action of ['live','camera-video']){const[a]=await db.query("INSERT INTO staff_action_audit(staff_id,action,drawing_id,outcome) VALUES(?,?,?,'success')",[staff.id,action,historyRound]);audits.push(a.insertId)}
  for(const[source,id]of[['live',audits[0]],['video',audits[1]]]){const response=await app.inject({url:'/api/live-staff/history?source='+source+'&drawing_id='+historyRound,headers});assert.equal(response.statusCode,200);const rows=response.json().events;assert.equal(rows.length,1);assert.equal(rows[0].id,id);assert.equal(rows[0].source,source);assert(rows[0].message.includes('အောင်မြင်'))}
  assert.equal((await app.inject('/api/live-staff/history')).statusCode,401);
  for(const query of ['source=owner','drawing_id=-1','limit=999','from=2026-02-30','from=2026-11-27&to=2026-11-26'])assert.equal((await app.inject({url:'/api/live-staff/history?'+query,headers})).statusCode,400);
 }finally{if(created.length)await db.query('DELETE FROM staff_round_events WHERE id IN (?)',[created]);if(audits.length)await db.query('DELETE FROM staff_action_audit WHERE id IN (?)',[audits])}
});

test('staff saves skip unchanged canonical links without rotating generations or rebroadcasting; save+resume is atomic',async()=>{
 const[[settings]]=await db.query('SELECT video,video_status FROM settings WHERE id=1'),[[control]]=await db.query('SELECT mode FROM game_control WHERE id=1'),[[guard]]=await db.query('SELECT * FROM live_pause_guard WHERE id=1'),[[display]]=await db.query('SELECT * FROM live_display WHERE id=1'),[observations]=await db.query('SELECT * FROM live_pause_observations');
 const[[auditStart]]=await db.query('SELECT COALESCE(MAX(id),0) AS id FROM staff_action_audit'),[[adminStart]]=await db.query('SELECT COALESCE(MAX(id),0) AS id FROM admin_audit_log');
 const session=(await app.inject({url:'/api/live-staff/session',headers})).json(),post=payload=>app.inject({method:'POST',url:'/api/live-staff/live',headers:{...headers,'x-live-staff-csrf':session.csrf},payload});
 try{
  await db.query("UPDATE game_control SET mode='running' WHERE id=1");await db.query("UPDATE settings SET video='https://www.youtube.com/embed/UXPLAYER01A',video_status='pause' WHERE id=1");await db.query("UPDATE live_pause_guard SET video='https://www.youtube.com/embed/UXPLAYER01A',revision=500,reason='ended' WHERE id=1");
  broadcasts.length=0;let response=await post({url:'https://youtu.be/UXPLAYER01A?si=shared'});assert.equal(response.statusCode,200);assert(response.json().unchanged);let[[g]]=await db.query('SELECT revision,reason FROM live_pause_guard WHERE id=1');assert.equal(Number(g.revision),500);assert.equal(g.reason,'ended');assert.equal(broadcasts.length,0);
  response=await post({url:'https://www.youtube.com/live/KQhNZQ_Uag8',status:'resume'});assert.equal(response.statusCode,200);assert.equal(response.json().video,'https://www.youtube.com/embed/KQhNZQ_Uag8');assert.equal(response.json().status,'resume');assert(!response.json().unchanged);[[g]]=await db.query('SELECT revision,reason FROM live_pause_guard WHERE id=1');assert.equal(Number(g.revision),501);assert.equal(g.reason,null);const delivered=broadcasts.length;assert(delivered>0);
  response=await post({url:'https://youtu.be/KQhNZQ_Uag8',status:'resume'});assert.equal(response.statusCode,200);assert(response.json().unchanged);[[g]]=await db.query('SELECT revision FROM live_pause_guard WHERE id=1');assert.equal(Number(g.revision),501);assert.equal(broadcasts.length,delivered);
  response=await post({status:'pause'});assert.equal(response.statusCode,200);[[g]]=await db.query('SELECT revision FROM live_pause_guard WHERE id=1');assert.equal(Number(g.revision),502);const pausedMessages=broadcasts.length;assert(pausedMessages>delivered);response=await post({status:'pause'});assert(response.json().unchanged);assert.equal(broadcasts.length,pausedMessages);
 }finally{
  await db.query('UPDATE settings SET video=?,video_status=? WHERE id=1',[settings.video,settings.video_status]);await db.query('UPDATE game_control SET mode=? WHERE id=1',[control.mode]);await db.query('UPDATE live_pause_guard SET video=?,revision=?,reason=? WHERE id=1',[guard.video,guard.revision,guard.reason]);await db.query('DELETE FROM live_pause_observations');if(observations.length)await db.query('INSERT INTO live_pause_observations(revision,actor,observation,reason,first_seen) VALUES ?',[observations.map(x=>[x.revision,x.actor,x.observation,x.reason,x.first_seen])]);if(display)await db.query('UPDATE live_display SET mode=?,auto_restore_at=?,updated_at=? WHERE id=1',[display.mode,display.auto_restore_at,display.updated_at]);await db.query("DELETE FROM staff_action_audit WHERE id>? AND staff_id=? AND action='live'",[auditStart.id,session.staff.id]);await db.query("DELETE FROM admin_audit_log WHERE id>? AND action='telegram_live' AND JSON_UNQUOTE(JSON_EXTRACT(detail,'$.actor'))=?",[adminStart.id,'live-staff:'+session.staff.id]);
 }
});
