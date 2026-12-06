import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {getPool} from '../src/lib/db.js';
import {applyDeleteSteps} from '../src/services/prelaunchReset.js';
import Fastify from 'fastify';import cookie from '@fastify/cookie';
import liveStaff from '../src/routes/api/live-staff.js';
const db=getPool();test.after(()=>db.end());

test('prelaunch SQL is atomic with real InnoDB FKs; settings survive and deleted IDs never get reused',async()=>{
 const conn=await db.getConnection(),prefix='reset_fixture_'+randomBytes(5).toString('hex'),parent=prefix+'_users',child=prefix+'_bets',settings=prefix+'_settings';
 try{
  await conn.query(`CREATE TABLE ${parent}(id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,name VARCHAR(30)) ENGINE=InnoDB`);
  await conn.query(`CREATE TABLE ${child}(id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,user_id BIGINT UNSIGNED NOT NULL,FOREIGN KEY(user_id) REFERENCES ${parent}(id)) ENGINE=InnoDB`);
  await conn.query(`CREATE TABLE ${settings}(id INT PRIMARY KEY,value VARCHAR(30)) ENGINE=InnoDB`);
  await conn.query(`INSERT INTO ${parent}(name) VALUES('old account'),('another old account')`);await conn.query(`INSERT INTO ${child}(user_id) VALUES(1),(2)`);await conn.query(`INSERT INTO ${settings} VALUES(1,'preserved receiver')`);
  await conn.beginTransaction();await assert.rejects(applyDeleteSteps(conn,[{table:parent,where:'1=1',rows:2}]),{code:'ER_ROW_IS_REFERENCED_2'});await conn.rollback();
  await conn.beginTransaction();await assert.rejects(applyDeleteSteps(conn,[{table:child,where:'1=1',rows:2},{table:parent,where:'1=1',rows:3}]),{code:'reset_changed'});await conn.rollback();
  assert.equal(Number((await conn.query(`SELECT COUNT(*) n FROM ${child}`))[0][0].n),2);assert.equal(Number((await conn.query(`SELECT COUNT(*) n FROM ${parent}`))[0][0].n),2);
  await conn.beginTransaction();await applyDeleteSteps(conn,[{table:child,where:'1=1',rows:2},{table:parent,where:'1=1',rows:2}]);await conn.commit();
  assert.equal(Number((await conn.query(`SELECT COUNT(*) n FROM ${child}`))[0][0].n),0);assert.equal((await conn.query(`SELECT value FROM ${settings}`))[0][0].value,'preserved receiver');
  const[result]=await conn.query(`INSERT INTO ${parent}(name) VALUES('new account')`);assert(Number(result.insertId)>2,'old account IDs must not authenticate as new accounts');
 }finally{await conn.rollback().catch(()=>{});await conn.query(`DROP TABLE IF EXISTS ${child}`);await conn.query(`DROP TABLE IF EXISTS ${parent}`);await conn.query(`DROP TABLE IF EXISTS ${settings}`);conn.release()}
});

test('Live Staff starts the first empty-database round once and rejects the stale empty-state request after it exists',async()=>{
 const prefix='reset_start_'+randomBytes(4).toString('hex')+'_',tables=['drawing','settings','game_control','live_pause_guard','live_pause_observations','live_display','tilted_video_evidence','pending_round_results','staff_round_events','staff_action_audit','admin_audit_log'],mapping=Object.fromEntries(tables.map(t=>[t,prefix+t])),created=[];
 const pattern=new RegExp('\\b('+tables.join('|')+')\\b','g'),sql=s=>s.replace(pattern,t=>mapping[t]),values=p=>p?.map(v=>typeof v==='string'&&mapping[v]?mapping[v]:v);
 const wrapped={query:(s,p)=>db.query(sql(s),values(p)),getConnection:async()=>{const c=await db.getConnection();return{query:(s,p)=>c.query(sql(s),values(p)),beginTransaction:()=>c.beginTransaction(),commit:()=>c.commit(),rollback:()=>c.rollback(),release:()=>c.release()}}};
 const app=Fastify();app.decorate('mysql',wrapped);for(const name of ['broadcastToAll','broadcastToAdmins','broadcastToUser'])app.decorate(name,()=>{});
 try{
  for(const table of tables){await db.query(`CREATE TABLE ${mapping[table]} LIKE ${table}`);created.push(mapping[table])}
  for(const table of ['settings','game_control','live_pause_guard','live_display'])await db.query(`INSERT INTO ${mapping[table]} SELECT * FROM ${table} WHERE id=1`);
  await db.query(`UPDATE ${mapping.game_control} SET mode='paused',close_requested=0 WHERE id=1`);await db.query(`UPDATE ${mapping.settings} SET video='',video_status='pause',betting_status='closed' WHERE id=1`);
  await app.register(cookie);await app.register(liveStaff,{prefix:'/api/live-staff'});await app.ready();
  const login=await app.inject({method:'POST',url:'/api/live-staff/login',payload:{username:process.env.TEST_LIVE_STAFF_USERNAME,password:process.env.TEST_LIVE_STAFF_PASSWORD}});assert.equal(login.statusCode,200);
  const headers={cookie:login.headers['set-cookie'].split(';')[0],'x-live-staff-csrf':login.json().csrf};
  assert.equal((await app.inject({url:'/api/live-staff/state',headers})).json().drawing,null);
  assert.equal((await app.inject({method:'POST',url:'/api/live-staff/round/close',headers,payload:{drawing_id:0}})).statusCode,409);
  const started=await app.inject({method:'POST',url:'/api/live-staff/round/restart',headers,payload:{drawing_id:0}});assert.equal(started.statusCode,200,started.body);
  const state=(await app.inject({url:'/api/live-staff/state',headers})).json();assert.equal(state.drawing.status,'active');assert.equal(state.drawing.game_paused,false);assert(state.drawing.id>0);
  assert.equal((await db.query(`SELECT betting_status FROM ${mapping.settings}`))[0][0].betting_status,'open');
  assert.equal((await app.inject({method:'POST',url:'/api/live-staff/round/restart',headers,payload:{drawing_id:0}})).statusCode,409);
  assert.equal(Number((await db.query(`SELECT COUNT(*) n FROM ${mapping.drawing}`))[0][0].n),1);
 }finally{await app.close();for(const table of created.reverse())await db.query(`DROP TABLE IF EXISTS ${table}`)}
});
