import {blockedChatSQL} from './supportModeration.js';
import {SUPPORT_PUSH_BRANDING} from '../../../shared/pushBranding.js';
import webpush from 'web-push';
import '../controllers/api/push.js';
import {createHash} from 'node:crypto';
import {SESSION_MAX_AGE} from './sessionPolicy.js';
import {validateSubscription} from './pushSubscriptions.js';
const hash=value=>createHash('sha256').update(value).digest('hex');
export async function ensureSupportPushSchema(db){
 await db.query(`CREATE TABLE IF NOT EXISTS support_push_subscriptions(
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,staff_id INT UNSIGNED NOT NULL,session_version INT NOT NULL,
 session_expires_at DATETIME NOT NULL,endpoint_hash CHAR(64) NOT NULL UNIQUE,endpoint TEXT NOT NULL,subscription_keys JSON NOT NULL,
 updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,INDEX(staff_id)) ENGINE=InnoDB`);
 await db.query(`CREATE TABLE IF NOT EXISTS support_push_delivery(
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,staff_id INT UNSIGNED NOT NULL,session_version INT NOT NULL,
 message_id BIGINT UNSIGNED NOT NULL,conversation_id BIGINT UNSIGNED NOT NULL,endpoint_hash CHAR(64) NOT NULL,
 state VARCHAR(16) NOT NULL DEFAULT 'pending',attempts INT NOT NULL DEFAULT 0,available_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 expires_at DATETIME NOT NULL,sent_at DATETIME NULL,last_error VARCHAR(80) NULL,
 UNIQUE KEY support_push_once(message_id,endpoint_hash),INDEX(state,available_at)) ENGINE=InnoDB`);
}
export async function subscribeSupportPush(db,staff,body){
 const {endpoint,keys}=validateSubscription(body);
 const conn=await db.getConnection();try{await conn.beginTransaction();const[[current]]=await conn.query("SELECT session_version FROM staff_accounts WHERE id=? AND role='support_staff' AND is_active=1 FOR UPDATE",[staff.id]);if(!current||Number(current.session_version)!==Number(staff.session_version))throw Object.assign(Error('ဝန်ထမ်းဝင်ခွင့် သက်တမ်းကုန်ပါပြီ။ ပြန်ဝင်ပေးပါ။'),{statusCode:401});
 await conn.query(`INSERT INTO support_push_subscriptions(staff_id,session_version,session_expires_at,endpoint_hash,endpoint,subscription_keys)
 VALUES(?,?,?,?,?,?) ON DUPLICATE KEY UPDATE staff_id=VALUES(staff_id),session_version=VALUES(session_version),session_expires_at=VALUES(session_expires_at),subscription_keys=VALUES(subscription_keys),updated_at=UTC_TIMESTAMP()`,[staff.id,staff.session_version,new Date(Number.isFinite(staff.expires)?staff.expires:Date.now()+SESSION_MAX_AGE*1000),hash(endpoint),endpoint,JSON.stringify(keys)]);await conn.commit();
 }catch(error){await conn.rollback();throw error}finally{conn.release()}return{ok:true};
}
export async function unsubscribeSupportPush(db,staffId,endpoint){
 if(typeof endpoint!=='string'||endpoint.length>2048)throw Object.assign(Error('အသိပေးချက် အချက်အလက် မမှန်ပါ။'),{statusCode:400});
 await db.query('DELETE FROM support_push_subscriptions WHERE staff_id=? AND endpoint_hash=?',[staffId,hash(endpoint)]);return{ok:true};
}
export async function enqueueSupportPush(db,conversation,messageId){
 // Called in the same transaction as a new incoming message. Retries and staff
 // replies do not enqueue notifications. Assigned chats go to their owner.
 await db.query(`INSERT IGNORE INTO support_push_delivery(staff_id,session_version,message_id,conversation_id,endpoint_hash,expires_at)
 SELECT p.staff_id,p.session_version,?,?,p.endpoint_hash,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 5 MINUTE)
 FROM support_push_subscriptions p JOIN staff_accounts s ON s.id=p.staff_id
 WHERE s.role='support_staff' AND s.is_active=1 AND s.session_version=p.session_version
 AND p.session_expires_at>UTC_TIMESTAMP() AND (? IS NULL OR p.staff_id=?) AND NOT EXISTS(SELECT 1 FROM support_chat_preferences pref WHERE pref.staff_id=p.staff_id AND pref.conversation_id=? AND pref.muted=1)`,[messageId,conversation.id,conversation.assigned_to,conversation.assigned_to,conversation.id]);
}
export async function deliverSupportPush(app,{send,now=new Date()}={}){
 if(!send&&(process.env.GALONE_TESTING==='true'||!process.env.VAPID_PUBLIC_KEY||!process.env.VAPID_PRIVATE_KEY))return{sent:0};
 send??=((subscription,payload,options)=>webpush.sendNotification(subscription,payload,options));
 await app.mysql.query("UPDATE support_push_delivery SET state='expired' WHERE state IN ('pending','sending') AND expires_at<=?",[now]);
 const[rows]=await app.mysql.query("SELECT * FROM support_push_delivery WHERE state IN ('pending','sending') AND available_at<=? AND expires_at>? ORDER BY id LIMIT 20",[now,now]);let sent=0;
 for(let start=0;start<rows.length;start+=5)await Promise.all(rows.slice(start,start+5).map(async row=>{
  const[lease]=await app.mysql.query("UPDATE support_push_delivery SET state='sending',attempts=attempts+1,available_at=? WHERE id=? AND state=? AND available_at<=?",[new Date(now.getTime()+30000),row.id,row.state,now]);if(!lease.affectedRows)return;
  const[[active]]=await app.mysql.query(`SELECT p.endpoint,p.subscription_keys FROM support_push_subscriptions p JOIN staff_accounts s ON s.id=p.staff_id
   JOIN support_conversations c ON c.id=? JOIN support_messages m ON m.id=? AND m.conversation_id=c.id AND m.author_role='user'
   WHERE p.endpoint_hash=? AND p.staff_id=? AND p.session_version=? AND s.session_version=p.session_version AND s.is_active=1 AND s.role='support_staff'
   AND p.session_expires_at>? AND c.staff_read_id<m.id AND c.status='open' AND (c.assigned_to IS NULL OR c.assigned_to=p.staff_id) AND NOT ${blockedChatSQL()} AND NOT EXISTS(SELECT 1 FROM support_chat_preferences pref WHERE pref.staff_id=p.staff_id AND pref.conversation_id=c.id AND pref.muted=1)`,[row.conversation_id,row.message_id,row.endpoint_hash,row.staff_id,row.session_version,now]);
  if(!active){await app.mysql.query("UPDATE support_push_delivery SET state='cancelled' WHERE id=?",[row.id]);return}
  try{
   const keys=typeof active.subscription_keys==='string'?JSON.parse(active.subscription_keys):active.subscription_keys;
   const payload=JSON.stringify({...SUPPORT_PUSH_BRANDING,title:'ကစားသူထံမှ စာအသစ်',body:'ဖောက်သည်ဝန်ဆောင်မှု စကားဝိုင်းကို ဖွင့်ကြည့်ပေးပါ။',tag:'support-chat-'+row.conversation_id,data:{conversation_id:Number(row.conversation_id),url:'/support-staff/?conversation='+row.conversation_id}});
   await send({endpoint:active.endpoint,keys},payload,{TTL:Math.max(0,Math.min(300,Math.floor((new Date(row.expires_at).getTime()-now.getTime())/1000))),timeout:8000});
   await app.mysql.query("UPDATE support_push_delivery SET state='sent',sent_at=?,last_error=NULL WHERE id=?",[now,row.id]);sent++;
  }catch(error){
   const gone=[404,410].includes(error.statusCode),attempts=Number(row.attempts)+1;
   if(gone)await app.mysql.query('DELETE FROM support_push_subscriptions WHERE staff_id=? AND endpoint_hash=?',[row.staff_id,row.endpoint_hash]);
   await app.mysql.query('UPDATE support_push_delivery SET state=?,available_at=?,last_error=? WHERE id=?',[gone?'expired':attempts>=4?'failed':'pending',new Date(now.getTime()+Math.min(120000,15000*2**(attempts-1))),String(error.statusCode||error.code||'delivery_failed').slice(0,80),row.id]);
  }
 }));
 await app.mysql.query('DELETE FROM support_push_delivery WHERE expires_at<DATE_SUB(?,INTERVAL 7 DAY) LIMIT 500',[now]);
 await app.mysql.query('DELETE FROM support_push_subscriptions WHERE session_expires_at<? LIMIT 100',[now]);return{sent};
}
export function startSupportPush(app){
 if(process.env.GALONE_TESTING==='true')return;let running=false;
 const tick=async()=>{if(running||app.operationsMaintenance)return;running=true;try{await deliverSupportPush(app)}catch(error){app.log.error(error,'Support notification delivery deferred')}finally{running=false}};
 const timer=setInterval(()=>void tick(),5000);timer.unref();app.addHook('onClose',async()=>clearInterval(timer));
}
