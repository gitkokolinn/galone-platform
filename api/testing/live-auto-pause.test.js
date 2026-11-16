import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {getPool} from '../src/lib/db.js';
import {ensureRoundLifecycleSchema,createRound,settleRound} from '../src/services/roundLifecycle.js';
import {setTestingStream} from '../src/services/streamControl.js';
import {liveGuardView,reportLiveAutoPause} from '../src/services/liveAutoPause.js';
const db=getPool(),events=[];
const app={mysql:db,wsConnections:new Map(),log:{info(){},error(){}},broadcastToAll:m=>events.push(m),broadcastToAdmins(){},broadcastToUser(){}};
const one=async(sql,args=[])=>{const[[r]]=await db.query(sql,args);return r};
const video='https://www.youtube.com/embed/Hz1cNNgtLtM';
test('authenticated player evidence pauses public stream without resuming a known ended link',async t=>{
 await ensureRoundLifecycleSchema(db);
 const old=await one('SELECT video,video_status FROM settings WHERE id=1'),control=await one('SELECT mode,close_requested FROM game_control WHERE id=1');
 try{
  await db.query("UPDATE game_control SET mode='running',close_requested=0 WHERE id=1");
  await setTestingStream(app,{url:video,status:'resume',actor:'auto-pause-test'});
  let revision=(await liveGuardView(db,video)).revision;
  const start=new Date(),report=(extra={})=>reportLiveAutoPause(app,{video,revision,reason:'ended',observation:'continuous-001',actor:'test-staff-1',now:start,...extra});
  await t.test('rejects ambiguous status and stale stream generation',async()=>{
   for(const reason of ['buffering','unknown','stopped','error'])await assert.rejects(()=>report({reason}),e=>e.statusCode===400);
   await assert.rejects(()=>report({revision:revision-1}),e=>[400,409].includes(e.statusCode));
   await assert.rejects(()=>report({video:'https://www.youtube.com/embed/abcdefghijk'}),e=>e.statusCode===409);
  });
  await t.test('independent staff observations, recovery IDs, confirmation delay and exactly once broadcast',async()=>{
   events.length=0;
   assert.equal((await report()).pending,true);
   assert.equal((await report({actor:'test-staff-2',observation:'continuous-002',now:new Date(+start+1000)})).pending,true);
   assert.equal((await report({now:new Date(+start+2999)})).pending,true);
   assert.equal((await report({observation:'recovered-then-ended',now:new Date(+start+3100)})).pending,true);
   assert.equal((await report({now:new Date(+start+3500)})).paused,true);
   assert.equal((await one('SELECT video_status FROM settings WHERE id=1')).video_status,'pause');
   assert.equal((await liveGuardView(db,video)).auto_pause_reason,'ended');
   assert.equal((await report({now:new Date(+start+4000)})).already_paused,true);
   assert.equal(events.filter(e=>e.type==='video_status'&&e.status==='pause').length,1);
   assert.equal(events.filter(e=>e.type==='live_display_changed'&&e.live_ended).length,1);
  });
  await t.test('round restart preserves auto pause; explicit resume replaces the generation',async()=>{
   const last=await one('SELECT * FROM drawing ORDER BY id DESC LIMIT 1');
   if(last?.resultOne==='none')await settleRound(app,last.id,{reason:'manual'});
   const id=await createRound(app,{restart:true,actor:'auto-pause-test'});
   assert.equal((await one('SELECT video_status FROM settings WHERE id=1')).video_status,'pause');
   await settleRound(app,id,{reason:'manual'});
   await setTestingStream(app,{status:'pause'});
   assert.equal((await liveGuardView(db,video)).auto_pause_reason,'ended');
   await setTestingStream(app,{status:'resume'});
   const next=await liveGuardView(db,video);assert.ok(next.revision>revision);assert.equal(next.auto_pause_reason,null);
   await assert.rejects(()=>report(),e=>e.statusCode===409);revision=next.revision;
  });
  await t.test('expired observations cannot confirm; recorded broadcast also stops',async()=>{
   assert.equal((await report({reason:'not_live'})).pending,true);
   assert.equal((await report({reason:'not_live',now:new Date(+start+16000)})).pending,true);
   assert.equal((await report({reason:'not_live',now:new Date(+start+19500)})).paused,true);
   assert.equal((await liveGuardView(db,video)).auto_pause_reason,'not_live');
  });
 }finally{
  await db.query('UPDATE game_control SET mode=?,close_requested=? WHERE id=1',[control.mode,control.close_requested]);
  await db.query('UPDATE settings SET video=?,video_status=? WHERE id=1',[old.video,old.video_status]);
  await db.query('UPDATE live_pause_guard SET video=?,reason=NULL,revision=revision+1 WHERE id=1',[old.video]);
  await db.query('DELETE FROM live_pause_observations');
 }
});
test.after(()=>db.end());
