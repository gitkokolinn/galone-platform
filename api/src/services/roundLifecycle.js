import {randomInt} from 'node:crypto';
import {ensureLiveAutoPauseSchema} from './liveAutoPause.js';
import {markLiveRecoveryOutage,clearLiveRecovery} from './liveRecovery.js';
import {ensureTiltedVideoSchema,assertTestingReplay,REPLAY_START_BUFFER_MS} from './tiltedVideo.js';
import {livePayload} from './announcements.js';
import {fetchDrawing, revokeCommission} from '../plugins/helpers.js';
import {setDrawWait, clearWaitState} from '../plugins/broadcast-helpers.js';
import {liveResultDelaySeconds} from './liveResultTiming.js';
import {prepareUserTurnover,recordSettledTurnover} from './turnover.js';
import {settleBetFunding,withdrawalWallet} from './withdrawalWallet.js';
import {sendDrawingStarted,sendDrawingClosed,sendDrawingResult,sendDrawingCancelled,sendDrawingDayEnded,editTelegramMessage,withBetStatus,betMessage} from './activityFeed.js';
import {CHATS,tgSend} from './telegram.js';

export const RESULT_SECONDS=10;
export const AUTO_MANUAL_WINDOW_SECONDS=5;
export const AUTO_RESTART_SECONDS=20;
export const AUTO_HIGH_BET_THRESHOLD=30000;
export const DRAW_TIMEOUT_SECONDS=180;
export const BETTING_SECONDS=Number(process.env.ROUND_BETTING_SECONDS)||89;
const animalEmoji={'ကျား':'🐯','ဆင်':'🐘','ငါး':'🐟','လိပ်':'🐢','ကြက်':'🐓','ပုဇွန်':'🦐'};
export const STAFF_ROUND_TEXTS={
 opened:(id,live)=>`🟢 ပွဲစဉ် #${id} စတင်ပါပြီ။\nလောင်းကြေးများ လက်ခံနေပါပြီ။\n${live?'📺 Live ကို ပြန်ဖွင့်ပေးထားပါပြီ။':'📺 Live ရပ်ထားပါတယ်။ YouTube လင့်ခ် ထည့်ပြီး “Live ဖွင့်မည်” နှိပ်ပေးပါ။'}`,
 betting_closed:id=>`🔒 ပွဲစဉ် #${id} — လောင်းကြေးပိတ်ပါပြီ။\n🎲 အဆင်သင့်ဖြစ်ရင် “အလုံးစဆွဲမည်” ကို နှိပ်ပေးပါ။\n⏱️ 3 မိနစ်အတွင်း မစဆွဲရသေးရင် ပွဲပယ်ဖျက်ပြီး လောင်းကြေးများ ပြန်အမ်းပါမယ်။`,
 drawing_started:id=>`🎲 ပွဲစဉ် #${id} — အလုံးစဆွဲနေပါပြီ။\nအလုံးသုံးလုံး ပြည့်ရင် “ရလဒ်ထည့်မည်” ကို နှိပ်ပြီး ရလဒ်ရွေးပေးပါ။`,
 result_pending:(id,seconds)=>`📺 ပွဲစဉ် #${id} — ရလဒ်ကို လက်ခံသိမ်းဆည်းထားပါပြီ။\nကစားသူများ အလုံးဆွဲတာ ကြည့်နိုင်ရန် Live ကို ${seconds} စက္ကန့် ဆက်ပြပေးပြီးမှ ရလဒ်ကြေညာပါမယ်။ ရလဒ်ထပ်ပို့ရန် မလိုပါ။`,
 tilted_pending:(id,seconds)=>`📺 ပွဲစဉ် #${id} — အံစောင်းဖြစ်ကြောင်း လက်ခံသိမ်းဆည်းထားပါပြီ။\nကစားသူများ အံစောင်းဖြစ်တာ ကြည့်နိုင်ရန် Live ကို ${seconds} စက္ကန့် ဆက်ပြပေးပြီးမှ ပယ်ဖျက်ကြောင်း ကြေညာကာ လောင်းကြေးပြန်အမ်းပါမယ်။ အခုကတည်းက အံစောင်းဗီဒီယို ရိုက်ပို့နိုင်ပါပြီ။\n🎬 အံစောင်းဗီဒီယို ပွဲစဉ် #${id}\nဒီစာကို Reply လုပ်ပြီး ဗီဒီယိုပို့ပေးပါ။`,
 result:(id,results)=>`✅ ပွဲစဉ် #${id} — ရလဒ်ထွက်ပါပြီ။\n${results.map(a=>`${animalEmoji[a]||''} ${a}`).join('  |  ')}\n⏱️ ကစားသူများဘက်မှာ ရလဒ်ကို 10 စက္ကန့် ပြပေးနေပါတယ်။`,
 an_sao:id=>`⚠️ ပွဲစဉ် #${id} — အံစောင်းကြောင့် ပယ်ဖျက်ပါပြီ။\n💰 လောင်းကြေးများ ပြန်အမ်းပြီးပါပြီ။\n🎬 အံစောင်းဗီဒီယို ပွဲစဉ် #${id}\nဒီစာကို Reply လုပ်ပြီး အံစောင်းဖြစ်ချိန် ဗီဒီယိုကို ပို့ပေးပါ။ MP4 / 20 MB / 5 မိနစ်အတွင်း ဖြစ်ရပါမယ်။\n⏳ ဗီဒီယိုမတင်ရသေးမချင်း နောက်ပွဲ မစပါ။ User ဘက်မှာ ဗီဒီယိုပြပြီးမှ နောက်ပွဲစပါမယ်။`,
 timeout:id=>`⏸️ ပွဲစဉ် #${id} — အလိုအလျောက်ပယ်ဖျက်ပါပြီ။\n⏱️ လောင်းကြေးပိတ်ပြီး 3 မိနစ်အတွင်း အလုံးမစဆွဲရသေးလို့ပါ။\n💰 လောင်းကြေးများ ပြန်အမ်းပြီးပါပြီ။\n📺 Live နဲ့ လောင်းကြေးကို ခဏရပ်ထားပါတယ်။\n▶️ ပြန်ကစားဖို့ “ပြန်လည်စတင်” ကို နှိပ်ပေးပါ။`,
 manual:id=>`⊘ ပွဲစဉ် #${id} — ပုံမှန်ပယ်ဖျက်ပါပြီ။\n💰 လောင်းကြေးများ ပြန်အမ်းပြီးပါပြီ။`,
 closed:()=>`🎉 ဒီနေ့အတွက် ပွဲစဉ်တွေ ပြီးဆုံးသွားပါပြီနော်!\n💖 ဒီနေ့လည်း အားလုံးကြိုးစားပေးခဲ့ကြလို့ ကျေးဇူးအများကြီးတင်ပါတယ်။\n🥰 ကောင်းကောင်းအနားယူကြပါဦးနော်။ မနက်ဖြန် ပြန်တွေ့ကြမယ်နော်! 👋✨`
};
export async function ensureRoundLifecycleSchema(db){
 await ensureLiveAutoPauseSchema(db);
 await db.query(`CREATE TABLE IF NOT EXISTS game_control (id INT PRIMARY KEY,mode VARCHAR(20) NOT NULL DEFAULT 'running',close_requested TINYINT NOT NULL DEFAULT 0,previous_video_status VARCHAR(20) NULL,session_started_at DATETIME(3) NULL,updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)) ENGINE=InnoDB`);
 await db.query(`INSERT IGNORE INTO game_control(id) VALUES (1)`);
 const [sessionColumns]=await db.query("SHOW COLUMNS FROM game_control LIKE 'session_started_at'");
 if(!sessionColumns.length)await db.query('ALTER TABLE game_control ADD COLUMN session_started_at DATETIME(3) NULL AFTER previous_video_status');
 await db.query('UPDATE game_control SET session_started_at=UTC_TIMESTAMP(3) WHERE session_started_at IS NULL');
 await ensureTiltedVideoSchema(db);
 await db.query(`CREATE TABLE IF NOT EXISTS staff_round_events(id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,kind VARCHAR(30) NOT NULL,drawing_id BIGINT UNSIGNED NULL,message TEXT NOT NULL,action_label VARCHAR(100) NULL,created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)) ENGINE=InnoDB`);
 // Results remain private and unsettled until their persisted publication time.
 // A process restart must not lose an accepted result or shorten the Live window.
 await db.query(`CREATE TABLE IF NOT EXISTS pending_round_results(drawing_id BIGINT UNSIGNED PRIMARY KEY,results_json JSON NOT NULL,reason VARCHAR(30) NULL,actor VARCHAR(100) NULL,publish_at DATETIME(3) NOT NULL,created_at DATETIME(3) NOT NULL,KEY(publish_at)) ENGINE=InnoDB`);
 const[pendingColumns]=await db.query("SHOW COLUMNS FROM pending_round_results LIKE 'reason'");
 if(!pendingColumns.length)await db.query('ALTER TABLE pending_round_results ADD COLUMN reason VARCHAR(30) NULL');
 const [columns]=await db.query('SHOW COLUMNS FROM drawing');const names=new Set(columns.map(c=>c.Field));
 if(columns.find(column=>column.Field==='ended_at')?.Type !== 'datetime(3)')await db.query('ALTER TABLE drawing MODIFY ended_at DATETIME(3) NULL');
 for(const[name,type]of [['betting_deadline_at','DATETIME(3) NULL'],['closed_at','DATETIME(3) NULL'],['draw_started_at','DATETIME(3) NULL'],['cancel_reason','VARCHAR(30) NULL'],['auto_result_json','JSON NULL'],['auto_result_at','DATETIME(3) NULL'],['manual_requested_at','DATETIME(3) NULL'],['high_bet_notified_at','DATETIME(3) NULL']])if(!names.has(name))await db.query(`ALTER TABLE drawing ADD COLUMN ${name} ${type}`);
 // Continue any in-progress pre-upgrade round on the same original betting window.
 await db.query("UPDATE drawing SET betting_deadline_at=DATE_ADD(created_at,INTERVAL ? SECOND) WHERE betting_deadline_at IS NULL AND status='active' AND resultOne='none' AND operation='continue'",[BETTING_SECONDS]);
 // Persist an anchor for pre-migration unfinished closed rounds instead of restarting their timer per client.
 await db.query("UPDATE drawing SET closed_at=COALESCE(closed_at,created_at) WHERE status='closed' AND resultOne='none'");
}
function fail(message,statusCode=409){const error=new Error(message);error.statusCode=statusCode;throw error;}
async function transaction(fastify,fn){const conn=await fastify.mysql.getConnection();try{await conn.beginTransaction();const result=await fn(conn);await conn.commit();return result;}catch(error){await conn.rollback();throw error;}finally{conn.release();}}
async function broadcastSettings(fastify){
 const[[settings]]=await fastify.mysql.query('SELECT betting_status,video_status,video FROM settings WHERE id=1');
 fastify.broadcastToAll({type:'betting_status_changed',betting_status:settings.betting_status});
 fastify.broadcastToAll({type:'stream_changed',video:settings.video});
 fastify.broadcastToAll({type:'video_status',status:settings.video_status});
 const live=await livePayload(fastify);
 fastify.broadcastToAll({type:'live_display_changed',...live,live_ended:settings.video_status==='pause'});
}
async function control(conn){const[[row]]=await conn.query('SELECT * FROM game_control WHERE id=1 FOR UPDATE');return row;}
async function event(conn,kind,id,extra){await conn.query('INSERT INTO staff_round_events(kind,drawing_id,message,action_label) VALUES (?,?,?,?)',[kind,id,STAFF_ROUND_TEXTS[kind](id,extra),kind==='timeout'?'ပြန်လည်စတင်':kind==='betting_closed'?'အလုံးစဆွဲမည်':null]);}
export async function broadcastRound(fastify,type,details={}){
 const data=await fetchDrawing(fastify.mysql);fastify.broadcastToAll({type:'drawing_update',data});
 if(type)fastify.broadcastToAll({type,drawing_id:data?.id,...details});
 fastify.broadcastToAdmins('drawing_status',data);return data;
}
export async function createRound(fastify,{restart=false,actor='system',expectedDrawingId,expectedLive}={}){
 const id=await transaction(fastify,async conn=>{
  const state=await control(conn);const[[last]]=await conn.query('SELECT * FROM drawing ORDER BY id DESC LIMIT 1 FOR UPDATE');
  if(expectedDrawingId!==undefined&&Number(expectedDrawingId)!==(last?.id??0))fail('ဒီခလုတ်က ပွဲဟောင်းအတွက် ဖြစ်နေပါပြီ။ လက်ရှိပွဲအတွက် ခလုတ်အသစ်ကို သုံးပေးပါ။');
  if(last){const[[evidence]]=await conn.query('SELECT status FROM tilted_video_evidence WHERE drawing_id=? FOR UPDATE',[last.id]);if(evidence&&evidence.status!=='complete')fail('အံစောင်းဗီဒီယို မတင်ရသေးပါ သို့မဟုတ် User ဘက်တွင် ပြနေဆဲပါ။ ဗီဒီယိုပြပြီးမှ နောက်ပွဲစနိုင်ပါတယ်။');}
  if(last?.resultOne==='none')fail('လက်ရှိပွဲ မပြီးသေးပါ။ ရလဒ်ထည့်ပါ သို့မဟုတ် ပွဲပယ်ဖျက်ပြီးမှ ပွဲအသစ်စတင်ပါ။');
  if(state.mode!=='running'&&!restart)fail('ခဏရပ်ထားသောပွဲကို “ပွဲစတင်မည်” နှိပ်ပြီး ပြန်စတင်ပေးပါ။');
  if(state.mode==='closing')fail('နောက်ဆုံးရလဒ် ပြသပြီးသည်အထိ ခဏစောင့်ပေးပါ။');
  if(expectedLive){
   const[[settings]]=await conn.query('SELECT video FROM settings WHERE id=1 FOR UPDATE');
   const[[guard]]=await conn.query('SELECT video,revision FROM live_pause_guard WHERE id=1 FOR UPDATE');
   if((settings?.video||'')!==expectedLive.video||guard?.video!==expectedLive.video||Number(guard?.revision)!==expectedLive.revision)
    fail('Live လင့်ခ် သို့မဟုတ် အခြေအနေ ပြောင်းသွားပါပြီ။ လက်ရှိ Live ကို ပြန်စစ်ပြီးမှ ပွဲစတင်ပေးပါ။');
  }
  const[result]=await conn.query("INSERT INTO drawing(status,operation,betting_deadline_at) VALUES ('active','continue',DATE_ADD(UTC_TIMESTAMP(3),INTERVAL ? SECOND))",[BETTING_SECONDS]);
  if(!state.session_started_at||state.mode==='closed')await conn.query("UPDATE game_control SET mode='running',close_requested=0,session_started_at=UTC_TIMESTAMP(3),updated_at=UTC_TIMESTAMP(3) WHERE id=1");
  else await conn.query("UPDATE game_control SET mode='running',close_requested=0,updated_at=UTC_TIMESTAMP(3) WHERE id=1");
  if(restart){
   await conn.query("UPDATE settings s LEFT JOIN live_pause_guard g ON g.id=1 AND g.video=s.video SET s.betting_status='open',s.video_status=IF(COALESCE(s.video,'')<>'' AND g.reason IS NULL,'resume','pause') WHERE s.id=1");
   await conn.query("UPDATE live_pause_guard g JOIN settings s ON s.id=1 AND s.video=g.video SET g.revision=g.revision+1 WHERE g.reason IS NULL AND s.video_status='resume'");
   await conn.query("DELETE o FROM live_pause_observations o JOIN live_pause_guard g ON g.id=1 WHERE o.revision<>g.revision");
   await conn.query("UPDATE live_display SET mode='youtube',auto_restore_at=NULL,updated_at=UTC_TIMESTAMP() WHERE id=1");
   await conn.query("UPDATE game_control SET previous_video_status=NULL WHERE id=1");
  }
  const[[settings]]=await conn.query('SELECT video,video_status FROM settings WHERE id=1');
  await event(conn,'opened',result.insertId,Boolean(settings.video)&&settings.video_status==='resume');
  await conn.query('INSERT INTO admin_audit_log(admin_id,action,target_type,target_id,detail) VALUES (?, ?, ?, ?, ?)',[Number(actor)||null,restart?'test_restart':'test_new','drawing',String(result.insertId),JSON.stringify({restart})]);
  return result.insertId;
 });
 clearWaitState();if(restart)await broadcastSettings(fastify);await broadcastRound(fastify,'betting_opened');sendDrawingStarted({drawingId:id,bettingSeconds:BETTING_SECONDS});return id;
}
async function closedBets(fastify,id){
 const[rows]=await fastify.mysql.query(`
  SELECT u.username,b.resultOne AS a1,NULL AS a2,b.amount,1 AS multiplier,b.id AS sort_id
  FROM requestone b JOIN users u ON u.user_id=b.user_id
  WHERE b.play_id=? AND b.status='pending'
  UNION ALL
  SELECT u.username,b.resultOne AS a1,b.resultTwo AS a2,b.amount,GREATEST(1,ROUND(b.commision/NULLIF(b.amount,0))-1) AS multiplier,b.id AS sort_id
  FROM requesttwo b JOIN users u ON u.user_id=b.user_id
  WHERE b.play_id=? AND b.status='pending'
  ORDER BY username,sort_id LIMIT 50`,[id,id]);
 return rows.map(row=>({username:row.username,animals:[row.a1,row.a2].filter(Boolean),amount:Number(row.amount),multiplier:Number(row.multiplier)||1}))
}
async function drawingWinners(fastify,id){
 const[rows]=await fastify.mysql.query(`
  SELECT u.username,b.resultOne AS a1,NULL AS a2,b.amount,b.commision AS payout,u.balance,b.id AS sort_id
  FROM requestone b JOIN users u ON u.user_id=b.user_id
  WHERE b.play_id=? AND b.status='true' AND b.commision>0
  UNION ALL
  SELECT u.username,b.resultOne AS a1,b.resultTwo AS a2,b.amount,b.commision AS payout,u.balance,b.id AS sort_id
  FROM requesttwo b JOIN users u ON u.user_id=b.user_id
  WHERE b.play_id=? AND b.status='true' AND b.commision>0
  ORDER BY username,sort_id LIMIT 20`,[id,id]);
 return rows.map(row=>({username:row.username,animals:[row.a1,row.a2].filter(Boolean),amount:Number(row.amount),payout:Number(row.payout),balance:Number(row.balance)}))
}
async function updateDrawingBetActivities(fastify,id){
 try{
  const[rows]=await fastify.mysql.query(`
   SELECT b.telegram_message_id,b.telegram_message_text,b.status,b.resultOne,NULL AS resultTwo,b.amount,u.username
   FROM requestone b JOIN users u ON u.user_id=b.user_id
   WHERE b.play_id=? AND b.telegram_message_id IS NOT NULL
   UNION
   SELECT b.telegram_message_id,b.telegram_message_text,b.status,b.resultOne,b.resultTwo,b.amount,u.username
   FROM requesttwo b JOIN users u ON u.user_id=b.user_id
   WHERE b.play_id=? AND b.telegram_message_id IS NOT NULL`,[id,id]);
  const edits=new Map()
  for(const row of rows){
   // Result-based bet edits are temporarily disabled. Restore this condition to
   // update won/lost messages as well: if(!['true','false','refund'].includes(row.status))continue
   if(row.status!=='refund')continue
   const text=row.telegram_message_text||betMessage({username:row.username,animals:[row.resultOne,row.resultTwo].filter(Boolean),totalAmount:row.amount})
   edits.set(Number(row.telegram_message_id),withBetStatus(text,row.status))
  }
  for(const [messageId,text] of edits)await editTelegramMessage(messageId,text)
 }catch(error){fastify.log.warn(error,'Drawing bet activity update failed')}
}
const AUTO_ANIMALS=['ကျား','ဆင်','ငါး','လိပ်','ကြက်','ပုဇွန်'];
function randomAutoResults(){return [0,1,2].map(()=>AUTO_ANIMALS[randomInt(0,AUTO_ANIMALS.length)])}
async function notifyHighBet(fastify,id,total){
 const text=[`💰 <b>ပွဲစဉ် #${id}</b>`,`လောင်းကြေးစုစုပေါင်း <b>${Number(total).toLocaleString('en-US')} Ks</b>`,`${AUTO_HIGH_BET_THRESHOLD.toLocaleString('en-US')} ကျော်သွားပါပြီ။`,`Manual result ပေးလိုပါက ခလုတ်ကို နှိပ်ပါ။`].join('\n');
 await fastify.mysql.query("INSERT INTO staff_round_events(kind,drawing_id,message,action_label) VALUES('high_bet',?,?, 'Manual result')",[id,`ပွဲစဉ် #${id}: ${Number(total).toLocaleString('en-US')} Ks — manual result ပေးနိုင်ပါသည်။`]);
 const chat=CHATS.STAFF_ROUND||CHATS.ADMIN;if(chat)await tgSend(chat,text).catch(error=>fastify.log.warn(error,'High-bet alert delivery failed'));
 fastify.broadcastToAdmins?.('round_high_bet',{drawing_id:Number(id),total:Number(total),threshold:AUTO_HIGH_BET_THRESHOLD,manual_available:true});
}
async function markAutoResult(fastify,id){
 const results=randomAutoResults();
 await fastify.mysql.query("UPDATE drawing SET auto_result_json=?,auto_result_at=DATE_ADD(COALESCE(closed_at,UTC_TIMESTAMP(3)),INTERVAL ? SECOND) WHERE id=? AND resultOne='none'",[JSON.stringify(results),AUTO_MANUAL_WINDOW_SECONDS,id]);
 await broadcastRound(fastify,'auto_result_countdown',{drawing_id:Number(id),result_at:new Date(Date.now()+AUTO_MANUAL_WINDOW_SECONDS*1000).toISOString()});
 return results;
}
async function ensureHighBetAlert(fastify,drawing){
 if(!drawing||drawing.high_bet_notified_at||drawing.status!=='active')return;
 const[[total]]=await fastify.mysql.query('SELECT COALESCE(SUM(amount),0) total FROM (SELECT amount FROM requestone WHERE play_id=? AND status=\'pending\' UNION ALL SELECT amount FROM requesttwo WHERE play_id=? AND status=\'pending\') bets',[drawing.id,drawing.id]);
 const amount=Number(total?.total||0);if(amount<AUTO_HIGH_BET_THRESHOLD)return;
 const[update]=await fastify.mysql.query('UPDATE drawing SET high_bet_notified_at=UTC_TIMESTAMP(3) WHERE id=? AND high_bet_notified_at IS NULL',[drawing.id]);
 if(update.affectedRows)await notifyHighBet(fastify,drawing.id,amount);
}
export async function closeRound(fastify,id){
 await transaction(fastify,async conn=>{await control(conn);const[result]=await conn.query("UPDATE drawing SET status='closed',closed_at=UTC_TIMESTAMP(3) WHERE id=? AND status='active' AND resultOne='none'",[id]);if(!result.affectedRows)fail('ဒီပွဲမှာ လောင်းကြေးပိတ်ထားပြီးပါပြီ။');await event(conn,'betting_closed',id);});
 const[[total]]=await fastify.mysql.query(`SELECT COALESCE(SUM(amount),0) total FROM (SELECT amount FROM requestone WHERE play_id=? AND status='pending' UNION ALL SELECT amount FROM requesttwo WHERE play_id=? AND status='pending') bets`,[id,id]);
 await markAutoResult(fastify,id);
 if(Number(total?.total||0)>=AUTO_HIGH_BET_THRESHOLD){
  const[notified]=await fastify.mysql.query('UPDATE drawing SET high_bet_notified_at=UTC_TIMESTAMP(3) WHERE id=? AND high_bet_notified_at IS NULL',[id]);
  if(notified.affectedRows)await notifyHighBet(fastify,id,total.total);
 }
 setDrawWait({drawing_id:Number(id),closed_at:Date.now()/1000,draw_started:false});await broadcastRound(fastify,'betting_closed',{closed_at:Date.now()/1000,elapsed_sec:0});sendDrawingClosed({drawingId:id,bets:await closedBets(fastify,id).catch(()=>[])});
}
export async function startDraw(fastify,id){
 await transaction(fastify,async conn=>{const state=await control(conn);if(state.mode==='paused'||state.mode==='closed')fail('ပွဲကို ခဏရပ်ထားပါတယ်။ “ပွဲစတင်မည်” ကို အရင် နှိပ်ပေးပါ။');const[[d]]=await conn.query('SELECT * FROM drawing WHERE id=? FOR UPDATE',[id]);if(!d||d.status!=='closed'||d.resultOne!=='none')fail('လောင်းကြေးပိတ်ပြီး ရလဒ်မထည့်ရသေးတဲ့ ပွဲမှာသာ အလုံးစဆွဲနိုင်ပါတယ်။');if(!d.draw_started_at && d.closed_at && Date.now()-new Date(d.closed_at).getTime()>=DRAW_TIMEOUT_SECONDS*1000)fail('3 မိနစ် ပြည့်သွားပါပြီ။ အလိုအလျောက်ပယ်ဖျက်ပြီးမှ “ပွဲစတင်မည်” နှိပ်ပေးပါ။');await conn.query('UPDATE drawing SET draw_started_at=COALESCE(draw_started_at,UTC_TIMESTAMP(3)) WHERE id=?',[id]);if(!d.draw_started_at)await event(conn,'drawing_started',id);});
 const data=await fetchDrawing(fastify.mysql);setDrawWait({drawing_id:Number(id),closed_at:new Date(data.closed_at).getTime()/1000,draw_started:true});await broadcastRound(fastify,'draw_started',{closed_at:new Date(data.closed_at).getTime()/1000});
}
export async function settleRound(fastify,id,{results,reason=null,actor=null,now=new Date(),timeoutPolicy=process.env.DRAW_TIMEOUT_POLICY || 'not_started',auto=false}={}){
 return completeOrQueueRound(fastify,id,{results,reason,actor,now,timeoutPolicy,auto});
}
async function completeOrQueueRound(fastify,id,{results,reason=null,actor=null,now=new Date(),timeoutPolicy=process.env.DRAW_TIMEOUT_POLICY || 'not_started',releaseQueued=false,auto=false}={}){
 if(reason&&!['manual','timeout'].includes(reason))fail('Unknown cancel reason.',400);
 if(!reason&&!releaseQueued&&(!Array.isArray(results)||results.length!==3||results.some(a=>!['ကျား','ဆင်','ငါး','လိပ်','ကြက်','ပုဇွန်'].includes(a))))fail('Select three valid animals.',400);
 const affected=[];
 const outcome=await transaction(fastify,async conn=>{
  const state=await control(conn);const[[d]]=await conn.query('SELECT * FROM drawing WHERE id=? FOR UPDATE',[id]);
  const[[pending]]=await conn.query('SELECT * FROM pending_round_results WHERE drawing_id=? FOR UPDATE',[id]);
  if(releaseQueued){
   if(!pending||now<new Date(pending.publish_at)||d?.resultOne!=='none')return {skipped:true};
   const payload=typeof pending.results_json==='string'?JSON.parse(pending.results_json):pending.results_json;
   results=Array.isArray(payload)?payload:payload.results;actor=pending.actor;reason=pending.reason??null;
  }else if(pending){
   if(reason==='timeout')return {skipped:true};
   fail('ဒီပွဲအတွက် တောင်းဆိုချက်ကို လက်ခံသိမ်းဆည်းထားပြီးပါပြီ။ Live ကြည့်ချိန်ပြည့်လျှင် အလိုအလျောက် ကြေညာပေးပါမယ်။');
  }
  if(!d||d.resultOne!=='none'||(!reason&&d.status!=='closed'))fail('လောင်းကြေးကို အရင်ပိတ်ပေးပါ။ ပြီးဆုံးပြီးသောပွဲကို ရလဒ်ထပ်ပေးခြင်း / ပယ်ဖျက်ခြင်း မလုပ်နိုင်ပါ။');
  if(reason==='timeout'){
   const eligible=d.status==='closed'&&d.closed_at&&now.getTime()-new Date(d.closed_at).getTime()>=DRAW_TIMEOUT_SECONDS*1000;
   if(!eligible||!['missing_result','not_started'].includes(timeoutPolicy)||(timeoutPolicy==='not_started'&&d.draw_started_at))return {skipped:true};
  }
  if(!reason&&!releaseQueued&&!auto){
   const seconds=liveResultDelaySeconds();
   const[[settings]]=await conn.query('SELECT video,video_status FROM settings WHERE id=1');
   if(seconds>0&&(reason==='an_sao'||(settings?.video&&settings.video_status==='resume'))){
    const publishAt=new Date(now.getTime()+seconds*1000);
    // A tilted report can arrive while betting is open. Close immediately,
    // keeping the outcome/refund private until viewers have seen the Live.
    if(reason==='an_sao'){
     await conn.query("UPDATE drawing SET status='closed',closed_at=COALESCE(closed_at,?) WHERE id=?",[now,id]);
     await conn.query("INSERT INTO tilted_video_evidence(drawing_id,status) VALUES(?,'waiting')",[id]);
    }
    // The typed envelope also makes an older deployment fail closed rather
    // than accidentally interpret a queued tilted refund as a normal loss.
    const payload=reason?{kind:'tilted_refund',results:['refund','refund','refund']}:results;
    await conn.query('INSERT INTO pending_round_results(drawing_id,results_json,reason,actor,publish_at,created_at) VALUES(?,?,?,?,?,?)',[id,JSON.stringify(payload),reason,actor,publishAt,now]);
    await event(conn,reason==='an_sao'?'tilted_pending':'result_pending',id,seconds);
    await conn.query("INSERT INTO admin_audit_log(admin_id,action,target_type,target_id,detail) VALUES (?,'result_queued','drawing',?,?)",[Number(actor)||null,String(id),JSON.stringify({reason,publish_at:publishAt})]);
    return {pending:true,reason,publish_at:publishAt.toISOString()};
   }
  }
  const values=reason?['refund','refund','refund']:results;
  // Lock users in one order across one/two-animal bets; each pending bet is paid/refunded exactly once.
  const[userIds]=await conn.query('SELECT user_id FROM requestone WHERE play_id=? UNION SELECT user_id FROM requesttwo WHERE play_id=? ORDER BY user_id',[id,id]);
  for(const u of userIds){
    await conn.query('SELECT user_id FROM users WHERE user_id=? FOR UPDATE',[u.user_id]);
    await prepareUserTurnover(conn,u.user_id);
  }
  for(const table of ['requestone','requesttwo']){
   const[bets]=await conn.query(`SELECT * FROM ${table} WHERE play_id=? AND status='pending' ORDER BY user_id,id FOR UPDATE`,[id]);
   for(const bet of bets){const occurrences=reason?0:values.filter(a=>a===bet.resultOne).length;const payout=reason?Number(bet.amount):table==='requestone'?(occurrences?Number(bet.amount)*(occurrences+1):0):(occurrences&&values.includes(bet.resultTwo)?Number(bet.amount)*6:0);
    await conn.query(`UPDATE ${table} SET status=?,commision=? WHERE id=?`,[reason?'refund':payout>0?'true':'false',payout,bet.id]);
    await settleBetFunding(conn,bet.user_id,table==='requestone'?'one':'two',bet.id,Number(bet.amount),payout,{refund:!!reason});
    if(payout)await conn.query('UPDATE users SET balance=balance+? WHERE user_id=?',[payout,bet.user_id]);
    if(!reason)await recordSettledTurnover(conn,bet.user_id,table==='requestone'?'one':'two',bet.id,Number(bet.amount));
    if(reason)await revokeCommission(conn,bet.user_id,Number(bet.amount),[{type:table==='requestone'?'one':'two',id:bet.id}]);affected.push(String(bet.user_id));
   }
  }
  await conn.query("UPDATE drawing SET status='closed',resultOne=?,resultTwo=?,resultThree=?,cancel_reason=?,refund_type=?,operation=?,ended_at=? WHERE id=?",[...values,reason,reason==='manual'?'cancelled':reason,reason==='timeout'?'long_refund':'continue',now,id]);
  for(const u of userIds)await withdrawalWallet(conn,u.user_id);
  if(releaseQueued)await conn.query('DELETE FROM pending_round_results WHERE drawing_id=?',[id]);
  if(reason==='an_sao'){
   assertTestingReplay();
   await conn.query("INSERT IGNORE INTO tilted_video_evidence(drawing_id,status) VALUES(?,'waiting')",[id]);
   // Early uploads stay private. Start their full playback window only when
   // the ten-second Live margin actually publishes, including after a restart.
   await conn.query("UPDATE tilted_video_evidence SET status='showing',published_at=?,show_until_at=TIMESTAMPADD(MICROSECOND,(duration_ms+?)*1000,?) WHERE drawing_id=? AND status='queued'",[now,REPLAY_START_BUFFER_MS,now,id]);
   await conn.query("UPDATE drawing d JOIN tilted_video_evidence e ON e.drawing_id=d.id SET d.web_link=CONCAT('/api/drawing/replay-media/',e.file_name) WHERE d.id=? AND e.file_name IS NOT NULL",[id]);
  }
  if(!reason)await event(conn,'result',id,values);
  if(reason){await event(conn,reason,id);if(reason==='timeout'){
   const[[settings]]=await conn.query('SELECT video_status FROM settings WHERE id=1 FOR UPDATE');
   await markLiveRecoveryOutage(conn,{now});
   await conn.query("UPDATE game_control SET mode='paused',close_requested=0,previous_video_status=?,updated_at=UTC_TIMESTAMP(3) WHERE id=1",[settings.video_status]);
   await conn.query("UPDATE settings SET betting_status='close',video_status='pause' WHERE id=1");
  }}
  await conn.query("INSERT INTO admin_audit_log(admin_id,action,target_type,target_id,detail) VALUES (?,'test_round','drawing',?,?)",[Number(actor)||null,String(id),JSON.stringify({action:reason?'cancel':'settle',reason,results:values})]);
  return {results:values,reason,skipped:false,next_round_auto_start:!reason&&state.mode==='running'&&!state.close_requested};
 });
 if(outcome.skipped)return outcome;
 if(outcome.pending){await broadcastRound(fastify,null);return outcome;}
 if(reason==='timeout')await broadcastSettings(fastify);
 clearWaitState();
 for(const userId of new Set(affected)){const[[user]]=await fastify.mysql.query('SELECT balance FROM users WHERE user_id=?',[userId]);fastify.broadcastToUser(userId,{type:'balance_update',data:{balance:Number(user.balance)}});}
 await broadcastRound(fastify,reason?'drawing_cancelled':'results_announced',{results:outcome.results,reason,game_paused:reason==='timeout',next_round_auto_start:outcome.next_round_auto_start});
 if(!reason){const {broadcastResultsWithStatus}=await import('../controllers/broadcast/drawing.js');await broadcastResultsWithStatus({server:fastify,body:{drawing_id:Number(id),resultOne:results[0],resultTwo:results[1],resultThree:results[2]}},{code(){return this},send(){}},{announce:false});sendDrawingResult({drawingId:Number(id),results:outcome.results,winners:await drawingWinners(fastify,id).catch(()=>[])});/* Result-based bet activity edits temporarily disabled: void updateDrawingBetActivities(fastify,id); */}else{sendDrawingCancelled({drawingId:Number(id)});void updateDrawingBetActivities(fastify,id)}
 return outcome;
}
export async function requestDayClose(fastify,{expectedDrawingId}={}){
 let closedId=null;
 await transaction(fastify,async conn=>{const state=await control(conn);const[[latest]]=await conn.query('SELECT id FROM drawing ORDER BY id DESC LIMIT 1 FOR UPDATE');if(expectedDrawingId!==undefined&&Number(expectedDrawingId)!==latest?.id)fail('ပွဲပြောင်းသွားပါပြီ။ လက်ရှိပွဲကို ပြန်စစ်ပေးပါ။');if(['closing','closed'].includes(state.mode))return;await conn.query("UPDATE game_control SET mode='closing',close_requested=1,updated_at=UTC_TIMESTAMP(3) WHERE id=1");await clearLiveRecovery(conn);const[[d]]=await conn.query('SELECT * FROM drawing ORDER BY id DESC LIMIT 1 FOR UPDATE');if(d?.status==='active'&&d.resultOne==='none'){await conn.query("UPDATE drawing SET status='closed',closed_at=COALESCE(closed_at,UTC_TIMESTAMP(3)) WHERE id=?",[d.id]);await event(conn,'betting_closed',d.id);closedId=d.id;}});
 if(closedId)sendDrawingClosed({drawingId:closedId,bets:await closedBets(fastify,closedId).catch(()=>[])});
 await broadcastRound(fastify,null);await lifecycleTick(fastify);
}
export async function lifecycleTick(fastify,{now=new Date(),timeoutPolicy=process.env.DRAW_TIMEOUT_POLICY || 'not_started'}={}){
 const[due]=await fastify.mysql.query('SELECT drawing_id FROM pending_round_results WHERE publish_at<=? ORDER BY publish_at LIMIT 10',[now]);
 for(const pending of due)await completeOrQueueRound(fastify,pending.drawing_id,{now,releaseQueued:true});
 let[[d]]=await fastify.mysql.query('SELECT * FROM drawing ORDER BY id DESC LIMIT 1');
 const[[controlState]]=await fastify.mysql.query('SELECT mode,close_requested FROM game_control WHERE id=1');
 // A staff day-close is an explicit stop, unlike the normal 24/7 auto loop.
 if(controlState?.mode==='closed')return;
 if(!d){
  if(controlState?.mode==='closing')return;
  try{await createRound(fastify,{restart:true,actor:'auto-round-timer'})}catch(error){if(error.statusCode!==409)throw error}return
 }
 if(d.status==='active'&&d.resultOne==='none'){
  if(d.betting_deadline_at&&now>=new Date(d.betting_deadline_at)){
   try{await closeRound(fastify,d.id)}catch(error){if(error.statusCode!==409)throw error}
   ;[[d]]=await fastify.mysql.query('SELECT * FROM drawing WHERE id=?',[d.id])
  }
 }
 if(d.status==='closed'&&d.resultOne==='none'){
  if(!d.auto_result_at)await markAutoResult(fastify,d.id);
  else if(now>=new Date(d.auto_result_at)){
   const payload=typeof d.auto_result_json==='string'?JSON.parse(d.auto_result_json):d.auto_result_json;
   const results=Array.isArray(payload)?payload:payload?.results;
   if(Array.isArray(results)&&results.length===3){
    try{await settleRound(fastify,d.id,{results,actor:'auto-result',auto:true})}
    catch(error){if(error.statusCode!==409)throw error}
   }else await markAutoResult(fastify,d.id);
  }
 }
 // A completed manual or automatic result advances to the next round after the
 // 10-second result animation and the 10-second curtain. No staff timer is needed.
 const[[closeControl]]=await fastify.mysql.query('SELECT mode,close_requested FROM game_control WHERE id=1');
 const[[latest]]=await fastify.mysql.query('SELECT * FROM drawing ORDER BY id DESC LIMIT 1');
 if(closeControl?.close_requested&&latest&&latest.resultOne!=='none'&&latest.ended_at&&now-new Date(latest.ended_at)>=RESULT_SECONDS*1000){
  const closed=await transaction(fastify,async conn=>{
   await control(conn);
   const[[last]]=await conn.query('SELECT * FROM drawing WHERE id=? FOR UPDATE',[latest.id]);
   if(!last||last.resultOne==='none'||!last.ended_at||now-new Date(last.ended_at)<RESULT_SECONDS*1000)return false;
   await conn.query("UPDATE game_control SET mode='closed',close_requested=0,updated_at=UTC_TIMESTAMP(3) WHERE id=1");
   await conn.query("UPDATE drawing SET operation='break' WHERE id=?",[last.id]);
   await event(conn,'closed',last.id);
   return true;
  });
  if(closed){clearWaitState();await broadcastRound(fastify,'closed_for_today');sendDrawingDayEnded({});return;}
 }
 const[[ready]]=await fastify.mysql.query("SELECT d.id FROM drawing d JOIN game_control c ON c.id=1 WHERE d.id=(SELECT MAX(id) FROM drawing) AND c.mode='running' AND c.close_requested=0 AND d.resultOne NOT IN ('none','refund') AND d.ended_at<=?",[new Date(now.getTime()-AUTO_RESTART_SECONDS*1000)]);
 if(ready){try{await createRound(fastify,{restart:true,expectedDrawingId:ready.id,actor:'auto-round-timer'})}catch(error){if(error.statusCode!==409)throw error}}
}

