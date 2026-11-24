import {randomUUID} from 'node:crypto';
import './guard.js';
import test from 'node:test';import assert from 'node:assert/strict';
import {getPool} from '../src/lib/db.js';
import {ensureRoundLifecycleSchema,createRound,closeRound,startDraw,settleRound,lifecycleTick,requestDayClose} from '../src/services/roundLifecycle.js';
const messages=[];const db=getPool();const app={mysql:db,wsConnections:new Map(),log:{info(){},error(){}},broadcastToAll(message){messages.push(message)},broadcastToAdmins(){},broadcastToUser(){}};let user;
async function api(path,body,status=200){if(/^\/bet\/(one|two|three)$/.test(path))body={...body,client_request_id:body.client_request_id||randomUUID()};const response=await fetch('http://127.0.0.1:4000/api'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(user?{Authorization:'Bearer '+user.token}:{})},...(body?{body:JSON.stringify(body)}:{})});const data=await response.json();assert.equal(response.status,status,JSON.stringify(data));return data;}
async function one(sql,args=[]){const[[value]]=await db.query(sql,args);return value;}
const row=id=>one('SELECT * FROM drawing WHERE id=?',[id]);const state=()=>one('SELECT * FROM game_control WHERE id=1');
const balance=async()=>Number((await one('SELECT balance FROM users WHERE user_id=?',[user.user_id])).balance);
const next=()=>createRound(app,{restart:true});const bet=id=>api('/bet/one',{user_id:user.user_id,play_id:id,animal:'ကျား',amount:500});
test('PDF round lifecycle acceptance',async t=>{
 await ensureRoundLifecycleSchema(db);const old=await one('SELECT * FROM drawing ORDER BY id DESC LIMIT 1');if(old?.resultOne==='none')await settleRound(app,old.id,{reason:'manual'});await db.query("UPDATE game_control SET mode='running',close_requested=0 WHERE id=1");
 const suffix=Date.now().toString().slice(-10);user=await api('/auth/register',{username:'life'+String(suffix).slice(-8),phone:'09'+suffix,password:'Lifecycle#2026',language:'my'});await db.query('UPDATE users SET balance=2000 WHERE user_id=?',[user.user_id]);
 await t.test('manual/tilted cancellations: distinct reasons and text-only staff messages, exactly-once refund',async()=>{
  for(const reason of ['manual','an_sao']){const id=await next(),before=await balance();await bet(id);await settleRound(app,id,{reason});assert.equal(await balance(),before);assert.equal((await row(id)).cancel_reason,reason);await assert.rejects(()=>settleRound(app,id,{reason}),e=>e.statusCode===409);assert.equal(await balance(),before);const event=await one('SELECT * FROM staff_round_events ORDER BY id DESC LIMIT 1');assert.equal(event.kind,reason);assert.equal(event.action_label,null);assert.ok(event.message.includes(reason==='an_sao'?'အံစောင်း':'ပယ်ဖျက်'));if(reason==='an_sao'){await assert.rejects(()=>next(),e=>e.statusCode===409);await db.query('DELETE FROM tilted_video_evidence WHERE drawing_id=?',[id]);}}
 });
 await t.test('180-second boundary, concurrent timeout, pause and explicit restart',async()=>{
  const id=await next(),before=await balance();await bet(id);await db.query("UPDATE settings SET video='https://www.youtube.com/embed/Hz1cNNgtLtM',video_status='pause' WHERE id=1");await db.query("UPDATE live_display SET mode='custom' WHERE id=1");await closeRound(app,id);const closed=(await row(id)).closed_at;
  await lifecycleTick(app,{now:new Date(closed.getTime()+179999),timeoutPolicy:'missing_result'});assert.equal((await row(id)).resultOne,'none');assert.equal(await balance(),before-500);
  await Promise.all([lifecycleTick(app,{now:new Date(closed.getTime()+180000),timeoutPolicy:'missing_result'}),lifecycleTick(app,{now:new Date(closed.getTime()+180000),timeoutPolicy:'missing_result'})]);
  const timeoutUpdate=messages.filter(m=>m.type==='drawing_update'&&m.data?.id===id).at(-1)?.data;
  assert.equal(timeoutUpdate?.cancel_reason,'timeout');assert.equal(timeoutUpdate?.operation,'long_refund');assert.equal(timeoutUpdate?.game_paused,true);
  assert.equal(timeoutUpdate?.betting_state.type,'cancelled_refund');assert.deepEqual(timeoutUpdate?.betting_state.results,['refund','refund','refund']);
  assert.equal((await api('/drawing/current')).betting_state.type,'cancelled_refund','refresh must preserve the cancellation outcome while paused');
  assert.equal(await balance(),before);assert.equal((await row(id)).cancel_reason,'timeout');assert.equal((await state()).mode,'paused');let settings=await one('SELECT * FROM settings WHERE id=1');assert.equal(settings.video_status,'pause');assert.equal(settings.betting_status,'close');assert.equal((await one('SELECT MAX(id) AS id FROM drawing')).id,id);await assert.rejects(()=>createRound(app),e=>e.statusCode===409);
  const event=await one('SELECT * FROM staff_round_events ORDER BY id DESC LIMIT 1');assert.equal(event.kind,'timeout');assert.equal(event.action_label,'ပြန်လည်စတင်');assert.ok(event.message.includes('3 မိနစ်'));
  messages.length=0;const fresh=await next();assert.equal(fresh,id+1);assert.equal((await state()).mode,'running');settings=await one('SELECT video_status FROM settings WHERE id=1');assert.equal(settings.video_status,'resume');const live=messages.find(m=>m.type==='live_display_changed');assert.equal(live.mode,'youtube');assert.equal(live.live_ended,false);assert.ok(messages.some(m=>m.type==='video_status'&&m.status==='resume'));await settleRound(app,fresh,{reason:'manual'});
 });
 await t.test('both owner-selectable timeout policies',async()=>{
  const id=await next();await closeRound(app,id);await startDraw(app,id);const closed=(await row(id)).closed_at;
  await lifecycleTick(app,{now:new Date(closed.getTime()+181000),timeoutPolicy:'not_started'});assert.equal((await row(id)).resultOne,'none');
  await lifecycleTick(app,{now:new Date(closed.getTime()+181000),timeoutPolicy:'missing_result'});assert.equal((await row(id)).cancel_reason,'timeout');
 });
 await t.test('finish waits for final settlement and 10 seconds before closing; no winning lists',async()=>{
  const id=await next();await bet(id);await requestDayClose(app);assert.equal((await state()).mode,'closing');assert.equal((await row(id)).resultOne,'none');assert.notEqual((await row(id)).operation,'break');
  const ended=new Date();await settleRound(app,id,{results:['ကျား','ဆင်','ငါး'],now:ended});await lifecycleTick(app,{now:new Date(ended.getTime()+9999)});assert.equal((await state()).mode,'closing');await lifecycleTick(app,{now:new Date(ended.getTime()+10000)});assert.equal((await state()).mode,'closed');assert.equal((await row(id)).operation,'break');
  const[events]=await db.query('SELECT kind,message FROM staff_round_events WHERE drawing_id=?',[id]);assert.deepEqual(events.map(e=>e.kind),['opened','betting_closed','result','closed']);assert.ok(events.at(-1).message.startsWith('🎉'));assert.ok(!events.some(e=>/winner|နိုင်သူ|နိုင်သည့်စာရင်း/i.test(e.message)));
 });
 await t.test('normal results remain visible for 10 seconds, then concurrent server ticks create exactly one round',async()=>{
  const id=await next();await closeRound(app,id);await startDraw(app,id);const ended=new Date();
  await settleRound(app,id,{results:['ကျား','ဆင်','ငါး'],now:ended});
  assert.ok(messages.some(m=>m.type==='results_announced'&&m.next_round_auto_start===true));
  await lifecycleTick(app,{now:new Date(ended.getTime()+9999)});assert.equal((await one('SELECT MAX(id) AS id FROM drawing')).id,id);
  await Promise.all(Array.from({length:3},()=>lifecycleTick({...app},{now:new Date(ended.getTime()+10000)})));
  const fresh=await one('SELECT * FROM drawing ORDER BY id DESC LIMIT 1');assert.equal(fresh.id,id+1);assert.equal(fresh.status,'active');
  const[events]=await db.query("SELECT id FROM staff_round_events WHERE drawing_id=? AND kind='opened'",[fresh.id]);assert.equal(events.length,1);await settleRound(app,fresh.id,{reason:'manual'});
 });
 await t.test('paused normal result never starts another round',async()=>{
  const id=await next();await closeRound(app,id);const ended=new Date();await settleRound(app,id,{results:['ငါး','ငါး','ငါး'],now:ended});
  await db.query("UPDATE game_control SET mode='paused' WHERE id=1");await lifecycleTick(app,{now:new Date(ended.getTime()+30000)});assert.equal((await one('SELECT MAX(id) AS id FROM drawing')).id,id);
  await db.query("UPDATE game_control SET mode='running' WHERE id=1");
 });
 await t.test('Live result stays private until publication, cannot be replaced/timed out, and day close waits',async()=>{
  const prior=process.env.LIVE_RESULT_DELAY_SECONDS;process.env.LIVE_RESULT_DELAY_SECONDS='10';
  try{
   const id=await next(),before=await balance();await bet(id);await closeRound(app,id);
   await db.query("UPDATE settings SET video_status='resume' WHERE id=1");
   const submitted=new Date();await db.query('UPDATE drawing SET closed_at=? WHERE id=?',[new Date(+submitted-175000),id]);
   messages.length=0;
   const queued=await settleRound(app,id,{results:['ကျား','ဆင်','ငါး'],now:submitted,actor:'live-staff:fixture'});
   assert.equal(queued.pending,true);assert.equal(Date.parse(queued.publish_at),+submitted+10000);
   assert.equal((await row(id)).resultOne,'none');assert.equal((await row(id)).ended_at,null);assert.equal(await balance(),before-500);
   assert.equal((await one('SELECT COUNT(*) n FROM pending_round_results WHERE drawing_id=?',[id])).n,1);
   const publicRound=await api('/drawing/current');assert.equal(publicRound.resultOne,'none');assert.equal(publicRound.result_publish_at,queued.publish_at);assert.equal(publicRound.betting_state.can_bet,false);assert.equal(publicRound.results_json,undefined);
   assert.ok(!messages.some(m=>m.type==='results_announced'||m.type==='results_with_status'));
   await assert.rejects(()=>settleRound(app,id,{results:['ငါး','ငါး','ငါး']}),e=>e.statusCode===409);
   await assert.rejects(()=>settleRound(app,id,{reason:'manual'}),e=>e.statusCode===409);
   await assert.rejects(()=>next(),e=>e.statusCode===409);
   await requestDayClose(app);await lifecycleTick(app,{now:new Date(+submitted+9999),timeoutPolicy:'missing_result'});
   assert.equal((await row(id)).resultOne,'none');assert.equal(await balance(),before-500);assert.equal((await state()).mode,'closing');
   await Promise.all(Array.from({length:3},()=>lifecycleTick({...app},{now:new Date(+submitted+10000),timeoutPolicy:'missing_result'})));
   assert.equal((await row(id)).resultOne,'ကျား');assert.equal((await row(id)).ended_at.getTime(),+submitted+10000);assert.equal(await balance(),before+500);
   assert.equal((await one('SELECT COUNT(*) n FROM pending_round_results WHERE drawing_id=?',[id])).n,0);
   assert.equal(messages.filter(m=>m.type==='results_announced'&&m.drawing_id===id).length,1);
   assert.equal((await one("SELECT COUNT(*) n FROM staff_round_events WHERE drawing_id=? AND kind='result'",[id])).n,1);
   await lifecycleTick(app,{now:new Date(+submitted+19999)});assert.equal((await state()).mode,'closing');
   await lifecycleTick(app,{now:new Date(+submitted+20000)});assert.equal((await state()).mode,'closed');
  }finally{if(prior===undefined)delete process.env.LIVE_RESULT_DELAY_SECONDS;else process.env.LIVE_RESULT_DELAY_SECONDS=prior;}
 });
 await t.test('queued normal result gives the full result window before exactly one next round',async()=>{
  const prior=process.env.LIVE_RESULT_DELAY_SECONDS;process.env.LIVE_RESULT_DELAY_SECONDS='10';
  try{
   const id=await next();await closeRound(app,id);await startDraw(app,id);await db.query("UPDATE settings SET video_status='resume' WHERE id=1");const submitted=new Date();
   await settleRound(app,id,{results:['ငါး','ငါး','ငါး'],now:submitted});
   await lifecycleTick(app,{now:new Date(+submitted+10000)});
   await lifecycleTick(app,{now:new Date(+submitted+19999)});assert.equal((await one('SELECT MAX(id) id FROM drawing')).id,id);
   await Promise.all(Array.from({length:3},()=>lifecycleTick({...app},{now:new Date(+submitted+20000)})));
   const fresh=await one('SELECT * FROM drawing ORDER BY id DESC LIMIT 1');assert.equal(fresh.id,id+1);await settleRound(app,fresh.id,{reason:'manual'});
  }finally{if(prior===undefined)delete process.env.LIVE_RESULT_DELAY_SECONDS;else process.env.LIVE_RESULT_DELAY_SECONDS=prior;}
 });
 await t.test('tilted reports close betting immediately, then publish/refund once after the Live viewing margin',async()=>{
  const prior=process.env.LIVE_RESULT_DELAY_SECONDS;process.env.LIVE_RESULT_DELAY_SECONDS='10';
  try{
   for(const closed of [false,true]){
    const id=await next(),before=await balance();await bet(id);if(closed)await closeRound(app,id);
    await db.query("UPDATE settings SET video_status='resume' WHERE id=1");const submitted=new Date();messages.length=0;
    const pending=await settleRound(app,id,{reason:'an_sao',actor:'live-staff:123',now:submitted});assert.equal(pending.pending,true);assert.equal(pending.reason,'an_sao');
    const d=await row(id);assert.equal(d.status,'closed');assert.equal(d.resultOne,'none');assert.equal(d.cancel_reason,null);assert.equal(await balance(),before-500);
    const privateRound=await (await import('../src/plugins/helpers.js')).fetchDrawing(db,{staff:true});assert.equal(privateRound.tilted_video.status,'waiting');
    const publicRound=await api('/drawing/current');assert.equal(publicRound.result_pending_reason,undefined);assert.equal(publicRound.tilted_video,null);assert.equal(publicRound.betting_state.can_bet,false);
    await api('/bet/one',{user_id:user.user_id,play_id:id,animal:'ကျား',amount:500},400);
    await assert.rejects(()=>settleRound(app,id,{reason:'manual'}),e=>e.statusCode===409);
    await assert.rejects(()=>settleRound(app,id,{reason:'an_sao'}),e=>e.statusCode===409);
    await lifecycleTick(app,{now:new Date(+submitted+9999)});assert.equal((await row(id)).resultOne,'none');assert.equal(await balance(),before-500);assert.ok(!messages.some(m=>m.type==='drawing_cancelled'));
    await Promise.all(Array.from({length:3},()=>lifecycleTick({...app},{now:new Date(+submitted+10000)})));
    assert.equal((await row(id)).cancel_reason,'an_sao');assert.equal(await balance(),before);assert.equal((await one('SELECT status FROM tilted_video_evidence WHERE drawing_id=?',[id])).status,'waiting');
    assert.equal(messages.filter(m=>m.type==='drawing_cancelled'&&m.drawing_id===id).length,1);assert.ok(!messages.some(m=>m.type==='results_announced'));
    assert.equal((await one("SELECT COUNT(*) n FROM staff_round_events WHERE drawing_id=? AND kind='an_sao'",[id])).n,1);
    await lifecycleTick(app,{now:new Date(+submitted+60000)});await assert.rejects(()=>next(),e=>e.statusCode===409);
    await db.query('DELETE FROM tilted_video_evidence WHERE drawing_id=?',[id]);
   }
  }finally{if(prior===undefined)delete process.env.LIVE_RESULT_DELAY_SECONDS;else process.env.LIVE_RESULT_DELAY_SECONDS=prior;}
 });
 await t.test('server closes at the stored deadline and persists one staff notice even without the bot',async()=>{
  const id=await next();const d=await row(id);await lifecycleTick(app,{now:new Date(d.betting_deadline_at.getTime()-1)});assert.equal((await row(id)).status,'active');
  await lifecycleTick(app,{now:d.betting_deadline_at});assert.equal((await row(id)).status,'closed');
  await lifecycleTick(app,{now:d.betting_deadline_at});await assert.rejects(()=>closeRound(app,id),e=>e.statusCode===409);
  const[events]=await db.query("SELECT * FROM staff_round_events WHERE drawing_id=? AND kind='betting_closed'",[id]);assert.equal(events.length,1);assert.ok(events[0].message.includes('3 မိနစ်'));assert.equal(events[0].action_label,'အလုံးစဆွဲမည်');
  await settleRound(app,id,{reason:'manual'});
 });
 await t.test('5,000 deposit minimum/recharge requirement, unchanged 10,000 balance trigger, UTC timestamps',async()=>{
  await api('/recharge',{user_id:user.user_id,amount:4999,method:'kpay',acc_name:'TEST',acc_number:'09000000000',transaction_number:'lc-min-'+Date.now()},400);const deposit=await api('/recharge',{user_id:user.user_id,amount:5000,method:'kpay',acc_name:'TEST',acc_number:'09000000000',transaction_number:'lc-ok-'+Date.now()});assert.ok(deposit.recharge_id);
  const id=await next();await db.query('UPDATE users SET balance=10000,verified_recharge_amount=4999 WHERE user_id=?',[user.user_id]);await api('/bet/one',{user_id:user.user_id,play_id:id,animal:'ကျား',amount:500},400);await db.query('UPDATE users SET verified_recharge_amount=5000 WHERE user_id=?',[user.user_id]);await bet(id);await settleRound(app,id,{reason:'manual'});
  const stamp=await one('SELECT created_at FROM requestone WHERE user_id=? ORDER BY id DESC LIMIT 1',[user.user_id]);assert.ok(Math.abs(Date.now()-stamp.created_at.getTime())<60000);
 });
 await db.query("UPDATE settings SET video_status='pause',betting_status='open' WHERE id=1");
});
test.after(async()=>{await db.end()});
