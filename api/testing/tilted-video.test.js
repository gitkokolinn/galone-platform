import './guard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {getPool} from '../src/lib/db.js';
import staffRoutes from '../src/routes/api/staff.js';
import {serveTiltedVideo,mp4DurationMs,publishTiltedVideo} from '../src/services/tiltedVideo.js';
import {ensureRoundLifecycleSchema,createRound,settleRound,lifecycleTick,requestDayClose} from '../src/services/roundLifecycle.js';
import {fetchDrawing} from '../src/plugins/helpers.js';
const bytes=await readFile(new URL('./fixtures/tilted-sample.mp4',import.meta.url));
test('MP4 duration is derived from the actual file; malformed/unbounded headers are rejected',()=>{
 assert.equal(mp4DurationMs(bytes),2000);assert.throws(()=>mp4DurationMs(Buffer.from('<html>bad</html>')));
 const broken=Buffer.from(bytes);broken.writeUInt32BE(0xffffffff,0);assert.throws(()=>mp4DurationMs(broken));
 const unsupported=Buffer.from(bytes);for(let at=unsupported.indexOf('avc1');at>=0;at=unsupported.indexOf('avc1',at+4))unsupported.write('hvc1',at);assert.throws(()=>mp4DurationMs(unsupported));
});
test('tilted simulator waits for clip, publishes seekable media once, and advances only after its full display window',{timeout:20000},async()=>{
 // A valid MP4 metadata box makes this run's recording distinct from clips
 // published by earlier local runs; within-run duplicate detection still uses
 // identical bytes. A previously public content hash cannot test private media.
 const marker=Buffer.from(randomUUID()),padding=Buffer.alloc(8+marker.length);
 padding.writeUInt32BE(padding.length,0);padding.write('free',4);marker.copy(padding,8);
 const bytes=Buffer.concat([await readFile(new URL('./fixtures/tilted-sample.mp4',import.meta.url)),padding]);
 const db=getPool(),app=Fastify(),dir=await mkdtemp(join(tmpdir(),'galone-tilted-test-')),oldDir=process.env.TEST_MEDIA_DIR,oldKey=process.env.STAFF_API_KEY;
 process.env.TEST_MEDIA_DIR=dir;process.env.STAFF_API_KEY='test-only-tilted-key-'.repeat(4);
 app.decorate('mysql',db);app.decorate('wsConnections',new Map());const messages=[];
 for(const name of['broadcastToAll','broadcastToAdmins','broadcastToUser'])app.decorate(name,message=>messages.push(message));
 await ensureRoundLifecycleSchema(db);await app.register(staffRoutes,{prefix:'/staff'});app.get('/api/drawing/replay-media/:file',serveTiltedVideo);await app.ready();
 const headers={'x-staff-key':process.env.STAFF_API_KEY,'x-staff-actor':'111','content-type':'video/mp4'};const owned=[];
 try{
  const old=await fetchDrawing(db);if(old?.resultOne==='none')await settleRound(app,old.id,{reason:'manual'});
  // Staff can capture/upload during the public Live margin. Queueing must
  // survive a delayed publication tick without consuming any clip runtime.
  const priorDelay=process.env.LIVE_RESULT_DELAY_SECONDS;process.env.LIVE_RESULT_DELAY_SECONDS='10';
  try{
   const early=await createRound(app,{restart:true});owned.push(early);const reported=new Date();
   await settleRound(app,early,{reason:'an_sao',now:reported});
   assert.equal((await fetchDrawing(db)).tilted_video,null);
   const privateRound=await fetchDrawing(db,{staff:true});assert.equal(privateRound.tilted_video.status,'waiting');assert.equal(privateRound.result_pending_reason,'an_sao');
   assert.equal((await app.inject({url:'/staff/snapshot',headers})).json().drawing.tilted_video.status,'waiting');
   messages.length=0;
   const earlyUpload=await app.inject({method:'POST',url:`/staff/replay-video/${early}`,headers,payload:bytes});assert.equal(earlyUpload.statusCode,200,earlyUpload.body);
   const queued=earlyUpload.json().evidence;assert.equal(queued.status,'queued');assert.equal(queued.published_at,null);assert.equal(queued.show_until_at,null);
   assert.equal((await fetchDrawing(db)).tilted_video,null);const[[privateLink]]=await db.query('SELECT web_link FROM drawing WHERE id=?',[early]);assert.equal(privateLink.web_link,null);
   assert.equal((await app.inject(queued.url)).statusCode,404,'unpublished media is private even when its URL is known');
   assert(!messages.some(message=>message.type==='tilted_video_ready'));
   const earlyDuplicate=await app.inject({method:'POST',url:`/staff/replay-video/${early}`,headers,payload:bytes});assert.equal(earlyDuplicate.json().duplicate,true);assert.equal(earlyDuplicate.json().evidence.status,'queued');
   await lifecycleTick(app,{now:new Date(+reported+9999)});assert.equal((await fetchDrawing(db)).tilted_video,null);await assert.rejects(()=>createRound(app,{restart:true}));
   const released=new Date(+reported+17000);await lifecycleTick(app,{now:released});
   const published=(await fetchDrawing(db)).tilted_video;assert.equal(published.status,'showing');assert.equal(published.published_at,released.toISOString());assert.equal(new Date(published.show_until_at).getTime(),+released+5000);
   assert.equal((await app.inject(queued.url)).statusCode,200);assert.equal((await fetchDrawing(db)).id,early);
   await lifecycleTick(app,{now:new Date(+released+4999)});assert.equal((await fetchDrawing(db)).id,early);await assert.rejects(()=>createRound(app,{restart:true}));
   await lifecycleTick(app,{now:new Date(+released+5000)});const afterEarly=await fetchDrawing(db);owned.push(afterEarly.id);assert.equal(afterEarly.id,early+1);await settleRound(app,afterEarly.id,{reason:'manual'});
  }finally{if(priorDelay===undefined)delete process.env.LIVE_RESULT_DELAY_SECONDS;else process.env.LIVE_RESULT_DELAY_SECONDS=priorDelay;}
  const id=await createRound(app,{restart:true});owned.push(id);await settleRound(app,id,{reason:'an_sao'});
  assert.equal((await fetchDrawing(db)).tilted_video.status,'waiting');
  for(const restart of[true,false])await assert.rejects(()=>createRound(app,{restart}),e=>e.statusCode===409);
  await lifecycleTick(app,{now:new Date(Date.now()+3600000)});assert.equal((await fetchDrawing(db)).id,id);
  const denied=await app.inject({method:'POST',url:`/staff/replay-video/${id}`,headers:{'content-type':'video/mp4'},payload:bytes});assert.equal(denied.statusCode,403);
  assert.equal((await app.inject({method:'POST',url:`/staff/replay-video/${id}`,headers,payload:Buffer.from('not a video')})).statusCode,400);
  const upload=await app.inject({method:'POST',url:`/staff/replay-video/${id}`,headers,payload:bytes});assert.equal(upload.statusCode,200,upload.body);
  const data=upload.json(),until=new Date(data.evidence.show_until_at);assert.equal(data.evidence.duration_ms,2000);assert.ok(data.evidence.url.startsWith('/api/drawing/replay-media/'));
  const duplicate=await app.inject({method:'POST',url:`/staff/replay-video/${id}`,headers,payload:bytes});assert.equal(duplicate.json().duplicate,true);assert.equal(duplicate.json().evidence.show_until_at,data.evidence.show_until_at);
  const media=await app.inject(data.evidence.url);assert.equal(media.statusCode,200);assert.deepEqual(media.rawPayload,bytes);assert.equal(media.headers['content-type'],'video/mp4');
  const range=await app.inject({url:data.evidence.url,headers:{range:'bytes=0-31'}});assert.equal(range.statusCode,206);assert.deepEqual(range.rawPayload,bytes.subarray(0,32));
  const suffix=await app.inject({url:data.evidence.url,headers:{range:'bytes=-16'}});assert.equal(suffix.statusCode,206);assert.deepEqual(suffix.rawPayload,bytes.subarray(-16));
  const head=await app.inject({url:data.evidence.url,method:'HEAD'});assert.equal(head.statusCode,200);assert.equal(Number(head.headers['content-length']),bytes.length);assert.equal(head.rawPayload.length,0);
  assert.equal((await app.inject({url:data.evidence.url,headers:{range:'bytes=999999-'}})).statusCode,416);
  await lifecycleTick(app,{now:new Date(until.getTime()-1)});assert.equal((await fetchDrawing(db)).id,id);await assert.rejects(()=>createRound(app,{restart:true}));
  await lifecycleTick(app,{now:until});const next=await fetchDrawing(db);owned.push(next.id);assert.equal(next.id,id+1);assert.equal(next.status,'active');
  await lifecycleTick(app,{now:until});assert.equal((await fetchDrawing(db)).id,next.id);
  assert.equal((await app.inject({method:'POST',url:`/staff/replay-video/${id}`,headers,payload:bytes})).statusCode,409);
  await settleRound(app,next.id,{reason:'manual'});
  const final=await createRound(app,{restart:true});owned.push(final);await settleRound(app,final,{reason:'an_sao'});await requestDayClose(app);
  await lifecycleTick(app,{now:new Date(Date.now()+3600000)});assert.equal((await fetchDrawing(db)).closing_requested,true);
  const shown=await publishTiltedVideo(app,{drawingId:final,buffer:bytes,actor:'111'});await lifecycleTick(app,{now:new Date(Math.max(new Date(shown.evidence.show_until_at).getTime(),Date.now()+11000))});
  const ended=await fetchDrawing(db);assert.equal(ended.id,final);assert.equal(ended.operation,'break');assert.ok(messages.some(m=>m.type==='tilted_video_finished'));
 }finally{
  for(const id of owned)await db.query('DELETE FROM tilted_video_evidence WHERE drawing_id=?',[id]);
  await db.query("UPDATE game_control SET mode='running',close_requested=0 WHERE id=1");
  if(oldDir===undefined)delete process.env.TEST_MEDIA_DIR;else process.env.TEST_MEDIA_DIR=oldDir;
  if(oldKey===undefined)delete process.env.STAFF_API_KEY;else process.env.STAFF_API_KEY=oldKey;
  await app.close();await db.end();await rm(dir,{recursive:true,force:true});
 }
});
