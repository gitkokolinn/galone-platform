import {runtimeInfo} from '../../services/runtime.js';
import {publishTiltedVideo,MAX_REPLAY_BYTES} from '../../services/tiltedVideo.js';
import {setRoundReplay} from '../../services/roundReplay.js';
import {setTestingStream} from '../../services/streamControl.js';
import crypto from 'node:crypto';
import {createRound,closeRound,startDraw,settleRound,requestDayClose,broadcastRound} from '../../services/roundLifecycle.js';
import {fetchDrawing} from '../../plugins/helpers.js';
import * as wallet from '../../controllers/internal/bot.js';
export default async function staffRoutes(app){
 app.addHook('onRequest',async(request,reply)=>{const expected=process.env.STAFF_API_KEY||'';if(expected.length<32)return reply.code(503).send({detail:'Dedicated test staff connector is not configured.'});const a=Buffer.from(String(request.headers['x-staff-key']||'')),b=Buffer.from(expected);if(a.length!==b.length||!crypto.timingSafeEqual(a,b))return reply.code(403).send({detail:'Unauthorized staff connector.'});});
 const safe=fn=>async(request,reply)=>{try{return await fn(request,reply);}catch(error){if(error.statusCode)return reply.code(error.statusCode).send({detail:error.message});throw error;}};
 app.addContentTypeParser('video/mp4',{parseAs:'buffer',bodyLimit:MAX_REPLAY_BYTES},(request,body,done)=>done(null,body));
 app.post('/replay-video/:id',{bodyLimit:MAX_REPLAY_BYTES},safe(async request=>{
  const result=await publishTiltedVideo(app,{drawingId:request.params.id,buffer:request.body,actor:request.headers['x-staff-actor']});
  if(!result.duplicate)await broadcastRound(app,result.evidence.status==='queued'?null:'tilted_video_ready');return result;
 }));
 app.post('/replay',safe(async request=>setRoundReplay(app,{drawingId:request.body?.drawing_id,url:request.body?.url,actor:request.body?.actor})));
 app.get('/live',async()=>{const[[settings]]=await app.mysql.query('SELECT video,video_status FROM settings WHERE id=1');return{video:settings?.video||'',status:settings?.video_status||'pause'};});
 app.post('/live',safe(async request=>{const{url,status,actor}=request.body||{};return setTestingStream(app,{url,status,actor});}));
 app.get('/snapshot',async()=>({drawing:await fetchDrawing(app.mysql,{staff:true}),...runtimeInfo()}));
 app.get('/events',async request=>{const after=Math.max(0,Number(request.query.after)||0),since=process.env.NOTIFICATIONS_SINCE?new Date(process.env.NOTIFICATIONS_SINCE):null;const[events]=await app.mysql.query('SELECT * FROM staff_round_events WHERE id>? AND (? IS NULL OR created_at>=?) ORDER BY id LIMIT 50',[after,since,since]);return{events};});
 app.get('/requests',async()=>{const since=process.env.NOTIFICATIONS_SINCE?new Date(process.env.NOTIFICATIONS_SINCE):null,args=[since,since];const[deposits]=await app.mysql.query("SELECT id,user_id,amount,method,acc_name,acc_number,transaction_number,tg_message_id FROM recharge_requests WHERE status='pending' AND (? IS NULL OR created_at>=?) ORDER BY id LIMIT 50",args);const[withdrawals]=await app.mysql.query("SELECT id,user_id,amount,method,acc_name,acc_number,tg_message_id FROM withdraw_requests WHERE status='pending' AND (? IS NULL OR created_at>=?) ORDER BY id LIMIT 50",args);return{deposits,withdrawals};});
 app.get('/requests/:type/:id',async(request,reply)=>{
  const table={deposit:'recharge_requests',withdraw:'withdraw_requests'}[request.params.type];
  if(!table||!/^\d+$/.test(request.params.id))return reply.code(400).send({detail:'တောင်းဆိုချက် အမှတ် မမှန်ပါ။'});
  const columns='id,user_id,amount,method,acc_name,acc_number,status,cancel_reason,processing_by,tg_chat_id,tg_message_id,created_at';
  const extra=request.params.type==='deposit'?',transaction_number,pending_edit_amount,bonus_amount':',claimed_by,amount_verified_at';
  const[[row]]=await app.mysql.query(`SELECT ${columns}${extra} FROM ${table} WHERE id=?`,[request.params.id]);
  if(!row)return reply.code(404).send({detail:'ဒီတောင်းဆိုချက်ကို ရှာမတွေ့ပါ။'});
  return{request:{...row,amount:Number(row.amount)}};
 });
 app.post('/requests/:type/:id/posted',async(request,reply)=>{const table=request.params.type==='deposit'?'recharge_requests':request.params.type==='withdraw'?'withdraw_requests':null;if(!table)return reply.code(400).send({detail:'Unknown request type'});await app.mysql.query(`UPDATE ${table} SET tg_chat_id=?,tg_message_id=? WHERE id=? AND tg_message_id IS NULL`,[request.body.chat_id,request.body.message_id,request.params.id]);return{ok:true};});
 app.post('/round/:action',safe(async(request,reply)=>{const{action}=request.params,body=request.body||{},drawing=await fetchDrawing(app.mysql);let id=drawing?.id;
  if(body.drawing_id!==undefined&&Number(body.drawing_id)!==id)return reply.code(409).send({detail:'ဒီခလုတ်က ပွဲဟောင်းအတွက် ဖြစ်နေပါပြီ။ လက်ရှိပွဲအတွက် ခလုတ်အသစ်ကို သုံးပေးပါ။'});
  if(action==='start'||action==='restart')id=await createRound(app,{restart:action==='restart',actor:body.actor,expectedDrawingId:body.drawing_id});
  else if(action==='close')await closeRound(app,id);
  else if(action==='draw')await startDraw(app,id);
  else if(action==='finish')await requestDayClose(app,{expectedDrawingId:body.drawing_id});
  else if(action==='result')await settleRound(app,id,{results:body.results,actor:body.actor});
  else if(action==='cancel')await settleRound(app,id,{reason:body.reason==='an_sao'?'an_sao':'manual',actor:body.actor});
  else return reply.code(400).send({detail:'Unknown staff action'});
  return{ok:true,id,drawing:await fetchDrawing(app.mysql)};
 }));
 for(const[type,handlers]of Object.entries({deposit:{approve:wallet.depositApprove,edit:wallet.depositEdit,'supervisor-approve':wallet.depositSupervisorApprove,cancel:wallet.depositCancel},withdraw:{claim:wallet.withdrawClaim,release:wallet.withdrawReleaseClaim,verify:wallet.withdrawVerifyAmount,complete:wallet.withdrawComplete,cancel:wallet.withdrawCancel}}))for(const[action,handler]of Object.entries(handlers))app.post(`/${type}/:id/${action}`,async(request,reply)=>{
  // Only this shared-key-authenticated connector may attest a live Telegram admin check.
  request.staffGroupAdmin=request.body?.telegram_admin_verified===true;
  return handler(request,reply);
 });
}
