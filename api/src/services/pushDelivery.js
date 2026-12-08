import webpush from 'web-push';
import '../controllers/api/push.js';
import {createHash} from 'node:crypto';
import {USER_PUSH_BRANDING} from '../../../shared/pushBranding.js';
import {liveRecoveryNoticeEligible} from './liveRecovery.js';
export async function ensurePushDelivery(db){
 await db.query(`CREATE TABLE IF NOT EXISTS push_delivery (
 id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, event_key VARCHAR(190) NOT NULL,
 user_id BIGINT UNSIGNED NOT NULL, endpoint_hash CHAR(64) NOT NULL, endpoint TEXT NOT NULL, subscription_keys JSON NOT NULL,
 payload JSON NOT NULL, state VARCHAR(16) NOT NULL DEFAULT 'pending', attempts INT NOT NULL DEFAULT 0,
 available_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, expires_at DATETIME NOT NULL,
 sent_at DATETIME NULL, last_error VARCHAR(80) NULL,
 UNIQUE KEY push_event_device(event_key,endpoint_hash), KEY push_due(state,available_at),KEY push_owner(user_id)) ENGINE=InnoDB`);
}
export async function enqueueUserPush(db,userId,eventKey,payload,{expiresAt=new Date(Date.now()+86400000)}={}){
 const[subs]=await db.query('SELECT endpoint,subscription_keys FROM push_subscriptions WHERE user_id=?',[userId]);
 let queued=0;
 for(const sub of subs){
  const hash=createHash('sha256').update(sub.endpoint).digest('hex');
  const[r]=await db.query(`INSERT IGNORE INTO push_delivery(event_key,user_id,endpoint_hash,endpoint,subscription_keys,payload,expires_at) VALUES(?,?,?,?,?,?,?)`,[eventKey,userId,hash,sub.endpoint,typeof sub.subscription_keys==='string'?sub.subscription_keys:JSON.stringify(sub.subscription_keys),JSON.stringify({...payload,...USER_PUSH_BRANDING,tag:eventKey}),expiresAt]);
  queued+=r.affectedRows;
 }
 return queued;
}
export async function deliverPendingPush(app,{now=new Date(),send,onlyLiveRecovery=false}={}){
 // Automated tests inject a transport; production never sends under GALONE_TESTING.
 if(!send&&(process.env.GALONE_TESTING==='true'||!process.env.VAPID_PUBLIC_KEY||!process.env.VAPID_PRIVATE_KEY))return {sent:0};
 send??=((subscription,payload,options)=>webpush.sendNotification(subscription,payload,options));
 let sent=0;
 await app.mysql.query("UPDATE push_delivery SET state='expired' WHERE state IN ('pending','sending') AND expires_at<=?",[now]);
 const[rows]=await app.mysql.query("SELECT * FROM push_delivery WHERE ((state='pending' AND available_at<=?) OR (state='sending' AND available_at<=?)) AND expires_at>?"+(onlyLiveRecovery?" AND event_key LIKE 'live-recovery:%'":"")+" ORDER BY id LIMIT 20",[now,now,now]);
 for(let start=0;start<rows.length;start+=5)await Promise.all(rows.slice(start,start+5).map(async row=>{
  const[lease]=await app.mysql.query("UPDATE push_delivery SET state='sending',attempts=attempts+1,available_at=? WHERE id=? AND state=? AND available_at<=?",[new Date(now.getTime()+120000),row.id,row.state,now]);
  if(!lease.affectedRows)return;
  try{
   // An unsubscribed/reassigned device must never receive a previous owner's payload.
   const[[active]]=await app.mysql.query('SELECT id FROM push_subscriptions WHERE user_id=? AND endpoint=? LIMIT 1',[row.user_id,row.endpoint]);
   if(!active){await app.mysql.query("UPDATE push_delivery SET state='cancelled' WHERE id=?",[row.id]);return}
   const stored=typeof row.payload==='string'?JSON.parse(row.payload):row.payload;
   if(stored.data?.type==='live_recovered'&&!await liveRecoveryNoticeEligible(app.mysql,stored.data.live_recovery_id,{now,userId:row.user_id})){
    await app.mysql.query("UPDATE push_delivery SET state='cancelled' WHERE id=?",[row.id]);return;
   }
   const payload=JSON.stringify({...stored,...USER_PUSH_BRANDING}),keys=typeof row.subscription_keys==='string'?JSON.parse(row.subscription_keys):row.subscription_keys;
   const ttl=Math.max(0,Math.min(86400,Math.floor((new Date(row.expires_at).getTime()-now.getTime())/1000)));
   await send({endpoint:row.endpoint,keys},payload,{TTL:ttl,timeout:8000});
   await app.mysql.query("UPDATE push_delivery SET state='sent',sent_at=?,last_error=NULL WHERE id=?",[now,row.id]);sent++;
   const data=JSON.parse(payload);
   await app.mysql.query("INSERT INTO push_notifications(user_id,title,body,notification_data,sent_at,status) VALUES(?,?,?,?,?,'sent')",[row.user_id,data.title,data.body,JSON.stringify(data.data||{}),now]).catch(()=>{});
  }catch(error){
   const gone=error.statusCode===404||error.statusCode===410,attempts=Number(row.attempts)+1;
   if(gone)await app.mysql.query('DELETE FROM push_subscriptions WHERE user_id=? AND endpoint=?',[row.user_id,row.endpoint]);
   const state=gone?'expired':attempts>=5?'failed':'pending';
   await app.mysql.query('UPDATE push_delivery SET state=?,available_at=?,last_error=? WHERE id=?',[state,new Date(now.getTime()+Math.min(3600000,60000*2**(attempts-1))),String(error.statusCode||error.code||'delivery_failed').slice(0,80),row.id]);
   app.log.warn({deliveryId:row.id,status:error.statusCode||error.code},'Push delivery deferred');
  }
 }));
 // Payloads contain personal reward information: keep delivery history bounded.
 await app.mysql.query("DELETE FROM push_delivery WHERE expires_at<DATE_SUB(?,INTERVAL 7 DAY) LIMIT 500",[now]);
 return {sent,checked:rows.length};
}
const recoveryDrains=new WeakMap();
// Health reporting stays fast; the durable queue/lease also handles restarts
// and more than one worker. The regular automation tick drains any remainder.
export function wakeLiveRecoveryPush(app){
 if(recoveryDrains.has(app))return;
 const work=(async()=>{for(let batch=0;batch<10;batch++){const result=await deliverPendingPush(app,{onlyLiveRecovery:true});if(!result.checked||result.checked<20)break}})().catch(error=>app.log.warn(error,'Live recovery push will retry')).finally(()=>recoveryDrains.delete(app));
 recoveryDrains.set(app,work);
}
