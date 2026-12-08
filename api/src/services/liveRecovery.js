import {youtubeEmbed} from './youtube.js';
import {USER_PUSH_BRANDING} from '../../../shared/pushBranding.js';
import {LIVE_RECOVERY,LIVE_RECOVERY_COPY,recoveryGameActive,recoveryCanPlay,recoveryProofFresh,recoveryNoticeCurrent} from '../../../shared/liveRecovery.js';
const fail=(text,statusCode=400)=>{throw Object.assign(Error(text),{statusCode})};
export async function ensureLiveRecoverySchema(db){
 await db.query(`CREATE TABLE IF NOT EXISTS live_recovery_state(id TINYINT UNSIGNED PRIMARY KEY,healthy_video VARCHAR(512) NULL,healthy_revision BIGINT UNSIGNED NULL,healthy_at DATETIME(3) NULL,incident_id BIGINT UNSIGNED NULL) ENGINE=InnoDB`);
 await db.query(`CREATE TABLE IF NOT EXISTS live_recovery_incidents(id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,started_at DATETIME(3) NOT NULL,expires_at DATETIME(3) NOT NULL,state VARCHAR(20) NOT NULL DEFAULT 'active',recovered_at DATETIME(3) NULL,recovery_video VARCHAR(512) NULL,recovery_revision BIGINT UNSIGNED NULL,drawing_id BIGINT UNSIGNED NULL,queued_devices INT UNSIGNED NOT NULL DEFAULT 0,KEY(state,expires_at)) ENGINE=InnoDB`);
 await db.query(`CREATE TABLE IF NOT EXISTS live_recovery_observations(actor VARCHAR(80) NOT NULL,observation VARCHAR(80) NOT NULL,video VARCHAR(512) NOT NULL,revision BIGINT UNSIGNED NOT NULL,position DOUBLE NOT NULL,first_seen DATETIME(3) NOT NULL,last_seen DATETIME(3) NOT NULL,PRIMARY KEY(actor,observation),KEY(last_seen)) ENGINE=InnoDB`);
 await db.query('INSERT IGNORE INTO live_recovery_state(id) VALUES(1)');
}
export async function liveRecoveryContext(db,{lock=false}={}){
 if(lock){await db.query('SELECT id FROM game_control WHERE id=1 FOR UPDATE');await db.query('SELECT id FROM settings WHERE id=1 FOR UPDATE')}
 const[[c]]=await db.query(`SELECT c.mode AS game_mode,c.close_requested,s.video,s.video_status,s.betting_status,g.video AS guard_video,g.revision,l.mode AS display_mode,d.id AS drawing_id,d.status,d.operation,d.resultOne,d.betting_deadline_at,q.publish_at AS result_publish_at,e.status AS evidence_status
 FROM game_control c JOIN settings s ON s.id=1 LEFT JOIN live_pause_guard g ON g.id=1 LEFT JOIN live_display l ON l.id=1 LEFT JOIN drawing d ON d.id=(SELECT MAX(id) FROM drawing) LEFT JOIN pending_round_results q ON q.drawing_id=d.id LEFT JOIN tilted_video_evidence e ON e.drawing_id=d.id WHERE c.id=1`);
 return c||{};
}
async function lockedState(conn){await conn.query('INSERT IGNORE INTO live_recovery_state(id) VALUES(1)');const[[state]]=await conn.query('SELECT * FROM live_recovery_state WHERE id=1 FOR UPDATE');return state}
async function cancelIncident(conn,id,state='cancelled'){
 if(!id)return;
 await conn.query("UPDATE live_recovery_incidents SET state=? WHERE id=? AND state IN ('active','queued')",[state,id]);
 await conn.query("UPDATE push_delivery SET state='cancelled' WHERE event_key=? AND state IN ('pending','sending')",['live-recovery:'+id]);
}
// Existing stream writers call this before a real global resume -> pause change
// in their own transaction. Local network/buffering reports never call it.
export async function markLiveRecoveryOutage(conn,{now=new Date()}={}){
 const c=await liveRecoveryContext(conn,{lock:true}),state=await lockedState(conn);
 if(c.game_mode!=='running'||!recoveryGameActive(c)||c.video_status!=='resume'||!recoveryProofFresh(c,state,now.getTime(),LIVE_RECOVERY.baselineMs))return {created:false};
 const[[previous]]=state.incident_id?await conn.query('SELECT * FROM live_recovery_incidents WHERE id=? FOR UPDATE',[state.incident_id]):[[]];
 let id=previous?.state==='active'&&new Date(previous.expires_at)>now?Number(previous.id):null;
 if(!id){await cancelIncident(conn,state.incident_id);const[result]=await conn.query('INSERT INTO live_recovery_incidents(started_at,expires_at) VALUES(?,?)',[now,new Date(now.getTime()+LIVE_RECOVERY.outageMs)]);id=Number(result.insertId)}
 await conn.query('UPDATE live_recovery_state SET healthy_at=NULL,healthy_video=NULL,healthy_revision=NULL,incident_id=? WHERE id=1',[id]);
 await conn.query('DELETE FROM live_recovery_observations');
 return {created:!previous||Number(previous.id)!==id,incident_id:id};
}
export async function clearLiveRecovery(conn){
 const state=await lockedState(conn);await cancelIncident(conn,state.incident_id);
 await conn.query('UPDATE live_recovery_state SET healthy_at=NULL,healthy_video=NULL,healthy_revision=NULL,incident_id=NULL WHERE id=1');
 await conn.query('DELETE FROM live_recovery_observations');
}
async function queueReady(conn,c,state,now){
 if(!state.incident_id)return 0;
 const[[incident]]=await conn.query('SELECT * FROM live_recovery_incidents WHERE id=? FOR UPDATE',[state.incident_id]);
 if(!incident)return 0;
 if(!recoveryGameActive(c)){await clearLiveRecovery(conn);return 0}
 if(new Date(incident.expires_at)<=now){await cancelIncident(conn,incident.id,'expired');return 0}
 if(incident.state==='queued'){
  if(c.video_status!=='resume'||incident.recovery_video!==c.video||Number(incident.recovery_revision)!==Number(c.revision)||Number(incident.drawing_id)!==Number(c.drawing_id)||!recoveryCanPlay(c,now.getTime()))await cancelIncident(conn,incident.id);
  return 0;
 }
 if(incident.state!=='active'||!recoveryProofFresh(c,state,now.getTime())||!recoveryCanPlay(c,now.getTime(),LIVE_RECOVERY.minBetMs))return 0;
 const expiry=new Date(Math.min(now.getTime()+LIVE_RECOVERY.pushMs,new Date(c.betting_deadline_at).getTime())),key='live-recovery:'+incident.id;
 const payload=language=>JSON.stringify({...USER_PUSH_BRANDING,...LIVE_RECOVERY_COPY[language],language,tag:key,data:{type:'live_recovered',url:'/',live_recovery_id:Number(incident.id),drawing_id:Number(c.drawing_id)}});
 const[result]=await conn.query(`INSERT IGNORE INTO push_delivery(event_key,user_id,endpoint_hash,endpoint,subscription_keys,payload,expires_at)
 SELECT ?,u.user_id,SHA2(p.endpoint,256),p.endpoint,p.subscription_keys,IF(u.language='ch',CAST(? AS JSON),CAST(? AS JSON)),?
 FROM push_subscriptions p JOIN users u ON u.user_id=p.user_id WHERE u.role='user' AND COALESCE(u.is_frozen,'false') IN ('false','0') AND u.access_ban IS NULL AND COALESCE(u.account_restricted,0)=0`,[key,payload('ch'),payload('my'),expiry]);
 await conn.query("UPDATE live_recovery_incidents SET state='queued',recovered_at=?,expires_at=?,recovery_video=?,recovery_revision=?,drawing_id=?,queued_devices=? WHERE id=?",[now,expiry,c.video,c.revision,c.drawing_id,result.affectedRows,incident.id]);
 return Number(result.affectedRows);
}
export async function reportLiveRecoveryPlayback(app,{actor,video,revision,position,is_live,player_state,observation,now=new Date()}){
 if(!/^live-staff:[1-9][0-9]*$/.test(actor||'')||is_live!==true||player_state!==1||!Number.isSafeInteger(revision)||revision<1||!Number.isFinite(position)||position<0||position>1e12||!/^[-A-Za-z0-9_]{8,80}$/.test(observation||''))fail('Live စစ်ဆေးမှု အချက်အလက် မမှန်ပါ။');
 let canonical;try{canonical=youtubeEmbed(video)}catch{fail('Live လင့်ခ်ကို ပြန်စစ်ပေးပါ။')}
 const conn=await app.mysql.getConnection();
 try{
  await conn.beginTransaction();const c=await liveRecoveryContext(conn,{lock:true});
  if(!canonical||c.video!==canonical||c.guard_video!==canonical||Number(c.revision)!==revision||c.video_status!=='resume')fail('Live လင့်ခ် သို့မဟုတ် အခြေအနေ ပြောင်းသွားပါပြီ။',409);
  const state=await lockedState(conn);
  if(!recoveryGameActive(c)){await clearLiveRecovery(conn);await conn.commit();return{ok:true,queued:0}}
  const[[old]]=await conn.query('SELECT * FROM live_recovery_observations WHERE actor=? AND observation=? FOR UPDATE',[actor,observation]);
  const gap=old?now-new Date(old.last_seen):Infinity,same=old?.video===canonical&&Number(old?.revision)===revision;
  if(same&&gap>=0&&gap<LIVE_RECOVERY.gapMs&&position===Number(old.position)){await conn.commit();return{ok:true,queued:0}}
  if(same&&gap>=0&&gap<500){await conn.commit();return{ok:true,queued:0}}
  const continuous=same&&gap>=0&&gap<=LIVE_RECOVERY.gapMs&&position>Number(old.position),first=continuous?new Date(old.first_seen):now;
  await conn.query('INSERT INTO live_recovery_observations(actor,observation,video,revision,position,first_seen,last_seen) VALUES(?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE video=VALUES(video),revision=VALUES(revision),position=VALUES(position),first_seen=VALUES(first_seen),last_seen=VALUES(last_seen)',[actor,observation,canonical,revision,position,first,now]);
  if(continuous&&now-first>=LIVE_RECOVERY.stableMs){Object.assign(state,{healthy_video:canonical,healthy_revision:revision,healthy_at:now});await conn.query('UPDATE live_recovery_state SET healthy_video=?,healthy_revision=?,healthy_at=? WHERE id=1',[canonical,revision,now])}
  const queued=await queueReady(conn,c,state,now);await conn.commit();return{ok:true,queued};
 }catch(error){await conn.rollback();throw error}finally{conn.release()}
}
export async function queueLiveRecoveryNotifications(app,{now=new Date()}={}){
 const conn=await app.mysql.getConnection();try{await conn.beginTransaction();const c=await liveRecoveryContext(conn,{lock:true}),state=await lockedState(conn);if(!recoveryGameActive(c)){await clearLiveRecovery(conn);await conn.commit();return 0}const queued=await queueReady(conn,c,state,now);await conn.query('DELETE FROM live_recovery_observations WHERE last_seen<? LIMIT 500',[new Date(now.getTime()-3600000)]);await conn.query("DELETE FROM live_recovery_incidents WHERE id<>COALESCE(?,0) AND expires_at<? LIMIT 500",[state.incident_id,new Date(now.getTime()-7*86400000)]);await conn.commit();return queued}catch(error){await conn.rollback();throw error}finally{conn.release()}
}
export async function liveRecoveryNoticeEligible(db,id,{now=new Date(),userId}={}){
 if(!Number.isSafeInteger(Number(id))||Number(id)<1)return false;
 const c=await liveRecoveryContext(db),[[state]]=await db.query('SELECT * FROM live_recovery_state WHERE id=1'),[[incident]]=await db.query('SELECT * FROM live_recovery_incidents WHERE id=?',[id]);
 if(!recoveryNoticeCurrent(c,state,incident,now.getTime()))return false;
 if(userId){const[[u]]=await db.query("SELECT user_id FROM users WHERE user_id=? AND role='user' AND COALESCE(is_frozen,'false') IN ('false','0') AND access_ban IS NULL AND COALESCE(account_restricted,0)=0",[userId]);if(!u)return false}
 return true;
}
