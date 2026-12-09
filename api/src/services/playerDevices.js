import {queueIpLocation,locationView,copyFirstLocationFromCache} from './playerLocations.js';
import crypto from 'node:crypto';
import {recordOwnerActivity} from './ownerAnalytics.js';
import {idOf} from './financeData.js';
import {financeFail} from './financeAuth.js';
const cookieName='galone_player_device',seen=new Map(),pendingSeen=new Map();
export async function ensurePlayerDevices(db){
 await db.query(`CREATE TABLE IF NOT EXISTS player_history_meta(id TINYINT PRIMARY KEY,started_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)) ENGINE=InnoDB`);
 await db.query('INSERT IGNORE INTO player_history_meta(id) VALUES(1)');
 await db.query(`CREATE TABLE IF NOT EXISTS player_devices(id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,user_id BIGINT UNSIGNED NOT NULL,device_hash CHAR(64) NOT NULL,os VARCHAR(40) NOT NULL,browser VARCHAR(40) NOT NULL,kind VARCHAR(20) NOT NULL,user_agent VARCHAR(400) NOT NULL,first_ip VARCHAR(64),last_ip VARCHAR(64),first_seen_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),last_seen_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),UNIQUE KEY player_device_identity(user_id,device_hash),KEY player_device_recent(user_id,last_seen_at,id)) ENGINE=InnoDB`);
 await db.query(`CREATE TABLE IF NOT EXISTS player_security_events(id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,user_id BIGINT UNSIGNED NOT NULL,device_id BIGINT UNSIGNED NULL,action VARCHAR(40) NOT NULL,ip_address VARCHAR(64),occurred_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),KEY player_security_recent(user_id,occurred_at,id),KEY player_security_device(user_id,device_id,occurred_at),CONSTRAINT player_security_device_ref FOREIGN KEY(device_id) REFERENCES player_devices(id) ON DELETE SET NULL) ENGINE=InnoDB`);
 await db.query(`CREATE TABLE IF NOT EXISTS player_request_devices(user_id BIGINT UNSIGNED NOT NULL,entity_type VARCHAR(24) NOT NULL,entity_id BIGINT UNSIGNED NOT NULL,device_id BIGINT UNSIGNED NULL,created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),PRIMARY KEY(entity_type,entity_id),KEY player_request_device_user(user_id,device_id),CONSTRAINT player_request_device_ref FOREIGN KEY(device_id) REFERENCES player_devices(id) ON DELETE SET NULL) ENGINE=InnoDB`);
 await db.query(`CREATE TABLE IF NOT EXISTS player_cancelled_bets(user_id BIGINT UNSIGNED NOT NULL,bet_type VARCHAR(8) NOT NULL,bet_id BIGINT UNSIGNED NOT NULL,play_id BIGINT UNSIGNED NOT NULL,amount DECIMAL(18,2) NOT NULL,animals VARCHAR(150) NOT NULL,placed_at DATETIME(3) NOT NULL,cancelled_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),placed_device_id BIGINT UNSIGNED NULL,cancelled_device_id BIGINT UNSIGNED NULL,PRIMARY KEY(bet_type,bet_id),KEY player_cancelled_recent(user_id,cancelled_at,bet_id)) ENGINE=InnoDB`);
 // Use guarded, additive indexes; historical user_id column types are preserved.
 for(const[table,name,columns]of[
 ['requestone','player_history_created','user_id,created_at,id'],['requesttwo','player_history_created','user_id,created_at,id'],
 ['recharge_requests','player_history_created','user_id,created_at,id'],['recharge_requests','player_history_processed','user_id,updated_at,id'],
 ['withdraw_requests','player_history_created','user_id,created_at,id'],['withdraw_requests','player_history_processed','user_id,updated_at,id'],
 ['commission_withdraw_requests','player_history_created','user_id,created_at,id'],['bonuses','player_history_created','user_id,created_at,id'],
 ['admin_audit_log','player_history_target','target_type,target_id,created_at,id'],['finance_audit','player_history_target','target_type,target_id,created_at,id']]){
  const[[index]]=await db.query('SELECT COUNT(*) n FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND INDEX_NAME=?',[table,name]);
  if(!Number(index.n))try{await db.query(`ALTER TABLE ${table} ADD INDEX ${name} (${columns})`)}catch(error){if(error.code!=='ER_DUP_KEYNAME')throw error}
 }
}
export function deviceDescription(ua=''){
 const text=String(ua).slice(0,400),os=/Android/i.test(text)?'Android':/iPhone|iPad|iPod/i.test(text)?'iOS':/Windows/i.test(text)?'Windows':/Macintosh|Mac OS/i.test(text)?'macOS':/Linux/i.test(text)?'Linux':'Unknown';
 const browser=/Edg\//i.test(text)?'Edge':/Firefox|FxiOS/i.test(text)?'Firefox':/Chrome|CriOS/i.test(text)?'Chrome':/Safari/i.test(text)?'Safari':'Unknown';
 const kind=/iPad/i.test(text)||/Android/i.test(text)&&!/Mobile/i.test(text)?'tablet':/iPhone|iPod|Android.*Mobile/i.test(text)?'phone':['Windows','macOS','Linux'].includes(os)?'computer':'unknown';
 return {os,browser,kind,user_agent:text};
}
const signature=value=>crypto.createHmac('sha256',process.env.JWT_SECRET).update(value).digest('hex');
function deviceToken(request,reply,userId,action){
 if(request.browserDeviceHash)return request.browserDeviceHash;
 const old=request.cookies?.[cookieName],parts=typeof old==='string'?old.split('.'):[];
 let nonce;if(parts.length===2&&/^[\w-]{32}$/.test(parts[0])&&/^[a-f0-9]{64}$/.test(parts[1])&&crypto.timingSafeEqual(Buffer.from(parts[1]),Buffer.from(signature(parts[0]))))nonce=parts[0];
 if(!nonce){if(action==='seen'&&!/Mozilla\//i.test(request.headers?.['user-agent']||''))return null;
  const auth=request.headers?.authorization||request.cookies?.token;
  nonce=action==='seen'&&auth?crypto.createHmac('sha256',process.env.JWT_SECRET).update(String(userId)+'|'+auth+'|'+String(request.headers?.['user-agent']||'')+'|'+String(request.ip||'')).digest('base64url').slice(0,32):crypto.randomBytes(24).toString('base64url');
 }
 const token=nonce+'.'+signature(nonce);reply?.setCookie?.(cookieName,token,{path:'/',httpOnly:true,sameSite:'lax',secure:request.protocol==='https'||process.env.NODE_ENV==='production',maxAge:365*86400});
 request.browserDeviceHash=crypto.createHash('sha256').update(nonce).digest('hex');
 return request.browserDeviceHash;
}
// Registration and the response's device-history hook must use the same cookie,
// including the first request before the browser has any saved identity.
export const browserDeviceHash=(request,reply)=>deviceToken(request,reply,null,'registered');
export async function observePlayerDevice(request,reply,userId,action='seen'){
 try{
  if(!userId)return null;const hash=deviceToken(request,reply,userId,action);if(!hash)return null;
  const key=userId+':'+hash,old=seen.get(key),now=Date.now();if(action==='seen'&&old&&now-old.at<300000&&old.ip===String(request.ip||'unknown').slice(0,64)&&Math.floor((now+390*60000)/86400000)===Math.floor((old.at+390*60000)/86400000)){request.playerDeviceId=old.id;return old.id}
  if(action==='seen'&&pendingSeen.has(key)){const id=await pendingSeen.get(key);request.playerDeviceId=id;return id}
  const info=deviceDescription(request.headers?.['user-agent']),ip=String(request.ip||'unknown').slice(0,64),db=request.server.mysql;
  const operation=(async()=>{const[result]=await db.query(`INSERT INTO player_devices(user_id,device_hash,os,browser,kind,user_agent,first_ip,last_ip) VALUES(?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id),os=VALUES(os),browser=VALUES(browser),kind=VALUES(kind),user_agent=VALUES(user_agent),last_ip=VALUES(last_ip),last_seen_at=UTC_TIMESTAMP(3)`,[userId,hash,info.os,info.browser,info.kind,info.user_agent,ip,ip]);
  const id=Number(result.insertId);if(result.affectedRows===1)await copyFirstLocationFromCache(db,id);await recordOwnerActivity(db,userId,new Date(now));seen.set(key,{id,at:now,ip});queueIpLocation(request.server,ip);request.playerDeviceId=id;
  if(action!=='seen')await db.query('INSERT INTO player_security_events(user_id,device_id,action,ip_address) VALUES(?,?,?,?)',[userId,id,action,ip]);
  while(seen.size>10000)seen.delete(seen.keys().next().value);return id;})();
  if(action==='seen')pendingSeen.set(key,operation);try{return await operation}finally{if(action==='seen')pendingSeen.delete(key)}
 }catch(error){request.server?.log?.error({err:error},'player device history unavailable');return null}
}
export async function playerDevices(db,userId,q={},sensitive=false){
 const id=idOf(userId),[[user]]=await db.query("SELECT user_id FROM users WHERE user_id=? AND role='user'",[id]);if(!user)financeFail('ကစားသူအကောင့် မတွေ့ပါ။',404);
 const page=Number(q.page||1),limit=Number(q.limit||25);if(!Number.isSafeInteger(page)||page<1||![10,25,50].includes(limit))financeFail('စာမျက်နှာကို ပြန်စစ်ပေးပါ။');
 const[[{total}]]=await db.query('SELECT COUNT(*) total FROM player_devices WHERE user_id=?',[id]);
 const[rows]=await db.query(`SELECT d.id,d.os,d.browser,d.kind,d.first_seen_at,d.last_seen_at,p.last_active_at,l.state AS location_state,l.city,l.country,l.country_code,l.checked_at,d.first_location,${sensitive?'d.first_ip,d.last_ip,':''}(SELECT MAX(occurred_at) FROM player_security_events e WHERE e.user_id=d.user_id AND e.device_id=d.id AND e.action IN ('login','registered')) last_login_at FROM player_devices d LEFT JOIN player_device_presence p ON p.device_id=d.id LEFT JOIN player_ip_locations l ON l.ip=d.last_ip WHERE d.user_id=? ORDER BY d.last_seen_at DESC,d.id DESC LIMIT ? OFFSET ?`,[id,limit,(page-1)*limit]);
 const[[meta]]=await db.query('SELECT started_at FROM player_history_meta WHERE id=1');
 return {user_id:id,data:rows.map(r=>{const{location_state,city,country,country_code,checked_at,first_location,...device}=r;return {...device,location:locationView({state:location_state,city,country,country_code,checked_at}),first_location:typeof first_location==='string'?JSON.parse(first_location):first_location||{state:'unavailable',source:'ip'}}}),total:Number(total),page,limit,total_pages:Math.max(1,Math.ceil(Number(total)/limit)),range:{as_of:new Date().toISOString()},tracking_started_at:meta.started_at,device_identity:'browser_cookie',physical_device_verified:false};
}

export async function linkPlayerDevice(conn,request,type,entityId){
 if(!request.playerDeviceId)return;
 await conn.query(`INSERT IGNORE INTO player_request_devices(user_id,entity_type,entity_id,device_id) SELECT user_id,?,?,id FROM player_devices WHERE id=? AND user_id=?`,[type,entityId,request.playerDeviceId,request.currentUser.user_id]);
}
export async function archiveCancelledBets(conn,request,kind,playId,betId){
 const table=kind==='one'?'requestone':kind==='two'?'requesttwo':null;if(!table)throw Error('Invalid archived bet kind');
 await conn.query(`INSERT IGNORE INTO player_cancelled_bets(user_id,bet_type,bet_id,play_id,amount,animals,placed_at,placed_device_id,cancelled_device_id)
 SELECT b.user_id,?,b.id,b.play_id,b.amount,CONCAT_WS(' / ',b.resultOne,${kind==='two'?'b.resultTwo':'NULL'}),b.created_at,l.device_id,?
 FROM ${table} b LEFT JOIN player_request_devices l ON l.entity_type=? AND l.entity_id=b.id AND l.user_id=b.user_id
 WHERE b.user_id=? AND b.play_id=? AND b.status='pending' ${betId?'AND b.id=?':''}`,[kind,request.playerDeviceId||null,'bet_'+kind,request.currentUser.user_id,playId,...(betId?[betId]:[])]);
}

export async function purgePlayerDeviceHistory(conn,userId){
 for(const table of ['player_security_events','player_request_devices','player_cancelled_bets','player_devices','owner_activity_daily'])await conn.query(`DELETE FROM ${table} WHERE user_id=?`,[userId]);
 for(const key of seen.keys())if(key.startsWith(userId+':'))seen.delete(key);
}
