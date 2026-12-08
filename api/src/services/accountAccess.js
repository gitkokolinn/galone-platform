import {staffActionText} from './staffActionText.js';
import crypto from 'node:crypto';
import {normalizeReviewIp} from './networkIdentity.js';
import {ACCESS_REASONS,accessState} from '../../../shared/accountAccess.js';
export {ACCESS_REASONS,accessState};
export const accessFail=(message,statusCode=400)=>{throw Object.assign(Error(message),{statusCode})};
export async function ensureAccountAccess(db){
 const[columns]=await db.query('SHOW COLUMNS FROM users');const names=new Set(columns.map(c=>c.Field));
 for(const[name,type]of [['access_ban','JSON NULL'],['access_ban_version','BIGINT UNSIGNED NOT NULL DEFAULT 0']])if(!names.has(name))try{await db.query(`ALTER TABLE users ADD COLUMN ${name} ${type}`)}catch(e){if(e.code!=='ER_DUP_FIELDNAME')throw e}
 await db.query(`CREATE TABLE IF NOT EXISTS account_access_operations(admin_id BIGINT UNSIGNED NOT NULL,client_request_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,fingerprint CHAR(64) NOT NULL,response JSON NULL,created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),PRIMARY KEY(admin_id,client_request_id)) ENGINE=InnoDB`);
 await db.query(`CREATE TABLE IF NOT EXISTS finance_access_operations(staff_id BIGINT UNSIGNED NOT NULL,client_request_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,fingerprint CHAR(64) NOT NULL,response JSON NULL,created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),PRIMARY KEY(staff_id,client_request_id)) ENGINE=InnoDB`);
 await db.query(`CREATE TABLE IF NOT EXISTS registration_review_rules(id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,source_user_id BIGINT UNSIGNED NOT NULL,subject_type VARCHAR(10) NOT NULL,subject_value VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,active TINYINT NOT NULL DEFAULT 1,reason_code VARCHAR(40) NOT NULL,created_by BIGINT UNSIGNED NOT NULL,updated_by BIGINT UNSIGNED NOT NULL,version BIGINT UNSIGNED NOT NULL DEFAULT 1,created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),UNIQUE KEY review_source(source_user_id,subject_type,subject_value),KEY review_match(subject_type,subject_value,active)) ENGINE=InnoDB`);
 const[ruleColumns]=await db.query('SHOW COLUMNS FROM registration_review_rules');for(const name of ['created_actor_kind','updated_actor_kind'])if(!ruleColumns.some(c=>c.Field===name))await db.query(`ALTER TABLE registration_review_rules ADD COLUMN ${name} VARCHAR(10) NOT NULL DEFAULT 'owner'`);
}
const financeActor=req=>req.financeStaff&&req.financeStaff.kind!=='owner';
const rawBan=row=>typeof row.access_ban==='string'?JSON.parse(row.access_ban):row.access_ban;
export async function accountAccessDetail(db,id,{finance=false}={}){
 const[[user]]=await db.query("SELECT user_id,access_ban,access_ban_version FROM users WHERE user_id=? AND role='user'",[id]);if(!user)accessFail('ကစားသူအကောင့် မတွေ့ပါ။',404);
 const[devices]=await db.query('SELECT d.id,d.os,d.browser,d.kind,d.first_ip,d.last_ip,d.last_seen_at,(SELECT COUNT(*) FROM player_devices other WHERE other.device_hash=d.device_hash) AS same_device_accounts FROM player_devices d WHERE d.user_id=? ORDER BY d.last_seen_at DESC LIMIT 100',[id]);
 return{access_ban:accessState(user),devices,reasons:ACCESS_REASONS,can_release:!finance||rawBan(user)?.actor_kind==='finance'};
}
export const accessDenied=row=>({code:'ACCOUNT_ACCESS_BANNED',detail:'account_access_banned',access_ban:accessState(row)});
export function assertAccountAccess(row){if(accessState(row).active)throw Object.assign(Error('account_access_banned'),{statusCode:403,...accessDenied(row)})}
export async function lockedAccountAccess(conn,userId){const[[row]]=await conn.query('SELECT access_ban,access_ban_version FROM users WHERE user_id=? FOR UPDATE',[userId]);assertAccountAccess(row);return row}
export async function accessOperation(app,req,target,payload,run){
 const id=req.body?.client_request_id,isFinance=financeActor(req),adminId=Number(isFinance?req.financeStaff.id:req.currentAdmin?.admin_id),table=isFinance?'finance_access_operations':'account_access_operations',column=isFinance?'staff_id':'admin_id';
 if(!adminId||typeof id!=='string'||!/^[A-Za-z0-9-]{16,64}$/.test(id))accessFail('စာမျက်နှာပြန်ဖွင့်ပြီး ဆောင်ရွက်ချက်ကို ပြန်စစ်ပေးပါ။');
 const fingerprint=crypto.createHash('sha256').update(JSON.stringify([target,payload])).digest('hex'),conn=await app.mysql.getConnection();
 try{await conn.beginTransaction();await conn.query(`INSERT INTO ${table}(${column},client_request_id,fingerprint) VALUES(?,?,?) ON DUPLICATE KEY UPDATE client_request_id=client_request_id`,[adminId,id,fingerprint]);
  const[[op]]=await conn.query(`SELECT * FROM ${table} WHERE ${column}=? AND client_request_id=? FOR UPDATE`,[adminId,id]);
  if(op.fingerprint!==fingerprint)accessFail('ယခင်တောင်းဆိုချက်နှင့် မတူပါ။ နောက်ဆုံးအခြေအနေကို ပြန်စစ်ပေးပါ။',409);
  if(op.response){await conn.commit();return{...(typeof op.response==='string'?JSON.parse(op.response):op.response),duplicate:true}}
  const result=await run(conn);await conn.query(`UPDATE ${table} SET response=? WHERE ${column}=? AND client_request_id=?`,[JSON.stringify(result),adminId,id]);await conn.commit();return result;
 }catch(e){await conn.rollback();throw e}finally{conn.release()}
}
export async function accessAudit(conn,req,action,type,id,detail){const finance=financeActor(req);await conn.query(`INSERT INTO ${finance?'finance_audit':'admin_audit_log'}(${finance?'staff_id':'admin_id'},action,target_type,target_id,detail) VALUES(?,?,?,?,?)`,[finance?req.financeStaff.id:req.currentAdmin.admin_id,action,type,String(id),JSON.stringify(detail)])}
export function accessVersion(value){if(!Number.isSafeInteger(value)||value<0)accessFail('နောက်ဆုံးအခြေအနေကို ပြန်ဖတ်ပြီး ဆက်လုပ်ပေးပါ။');return value}
export function accessText(value,max=1000){if(typeof value!=='string'||!value.trim()||value.trim().length>max)accessFail('အကြောင်းရင်းကို သေချာဖြည့်ပေးပါ။');return value.trim()}
export async function changeAccessBan(app,req){
 const b=req.body||{},userId=Number(req.params.id);if(!Number.isSafeInteger(userId)||userId<1||typeof b.active!=='boolean')accessFail('အကောင့်နှင့် လုပ်ဆောင်ချက် ပြန်စစ်ပေးပါ။');
 const expected=accessVersion(b.expected_version),reason=Object.hasOwn(ACCESS_REASONS,b.reason_code)?ACCESS_REASONS[b.reason_code]:null;
 if(b.active&&!reason)accessFail('အသုံးပြုခွင့်ကန့်သတ်ရသည့် အကြောင်းရင်း ရွေးပေးပါ။');
 const note=staffActionText(b.note),texts=b.active?(b.reason_code==='custom'?{my:accessText(b.reason_my),ch:accessText(b.reason_ch)}:{my:reason.my,ch:reason.ch}):null;
 if(b.device_ids!==undefined&&!Array.isArray(b.device_ids)||b.ips!==undefined&&!Array.isArray(b.ips))accessFail('စက် / IP ရွေးချယ်မှု ပြန်စစ်ပေးပါ။');
 const deviceIds=[...new Set(b.device_ids||[])],ips=[...new Set((b.ips||[]).map(normalizeReviewIp))];if(deviceIds.length>20||ips.length>20||deviceIds.some(x=>!Number.isSafeInteger(x)||x<1)||ips.some(x=>!x))accessFail('စက် / IP ရွေးချယ်မှု ပြန်စစ်ပေးပါ။');
 const result=await accessOperation(app,req,['ban',userId],{active:b.active,expected,reason_code:b.reason_code||null,note,texts,deviceIds,ips},async conn=>{
  await conn.query('SELECT id FROM registration_review_mutex WHERE id=1 FOR UPDATE');
  const[[user]]=await conn.query("SELECT user_id,access_ban,access_ban_version FROM users WHERE user_id=? AND role='user' FOR UPDATE",[userId]);if(!user)accessFail('ကစားသူအကောင့် မတွေ့ပါ။',404);
  const isFinance=financeActor(req),actorKind=isFinance?'finance':'owner',actorId=isFinance?req.financeStaff.id:req.currentAdmin.admin_id;
  if(isFinance&&accessState(user).active){if(b.active)accessFail('ဤအကောင့်ကို Ban လုပ်ထားပြီးပါပြီ။ နောက်ဆုံးအခြေအနေကို ပြန်ဖတ်ပေးပါ။',409);if(rawBan(user)?.actor_kind!=='finance')accessFail('Main admin ချမှတ်ထားသော Ban ကို Main admin ကသာ ပြန်ဖြေနိုင်ပါသည်။',403);}
  if(Number(user.access_ban_version)!==expected)accessFail('ကန့်သတ်မှု ပြောင်းသွားပါပြီ။ နောက်ဆုံးအချက်အလက်ကို ပြန်ဖတ်ပေးပါ။',409);
  const[devices]=await conn.query('SELECT id,device_hash,first_ip,last_ip FROM player_devices WHERE user_id=?',[userId]);
  const allowedIps=new Set(devices.flatMap(d=>[d.first_ip,d.last_ip]).map(normalizeReviewIp).filter(Boolean));if(deviceIds.some(id=>!devices.some(d=>Number(d.id)===id))||ips.some(ip=>!allowedIps.has(ip)))accessFail('ဒီအကောင့်၏ စက် / IP မှတ်တမ်းကိုသာ ရွေးပေးပါ။');
  const ban=b.active?{reason_code:b.reason_code,...texts,at:new Date().toISOString(),actor_kind:actorKind,actor_id:actorId}:null;
  await conn.query('UPDATE users SET access_ban=?,access_ban_version=access_ban_version+1 WHERE user_id=?',[ban?JSON.stringify(ban):null,userId]);
  if(b.active){const subjects=[...devices.filter(d=>deviceIds.includes(Number(d.id))).map(d=>['device',d.device_hash]),...ips.map(ip=>['ip',ip])];
   for(const[type,value]of subjects)await conn.query('INSERT INTO registration_review_rules(source_user_id,subject_type,subject_value,reason_code,created_by,updated_by,created_actor_kind,updated_actor_kind) VALUES(?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE active=1,reason_code=VALUES(reason_code),updated_by=VALUES(updated_by),updated_actor_kind=VALUES(updated_actor_kind),version=version+1,updated_at=UTC_TIMESTAMP(3)',[userId,type,value,b.reason_code,actorId,actorId,actorKind,actorKind]);
  }
  const state=accessState({access_ban:ban,access_ban_version:expected+1});await accessAudit(conn,req,b.active?'access_banned':'access_restored','user',userId,{before:accessState(user),after:state,note,device_ids:deviceIds,ips});return{ok:true,access_ban:state};
 });
 if(!result.duplicate){app.broadcastToUser?.(userId,{type:'account_access',data:result.access_ban});app.broadcastToAdmins?.('user_updated',{user_id:userId});if(app.supportChanged)void app.mysql.query('SELECT id FROM support_conversations WHERE user_id=?',[userId]).then(([[row]])=>row&&app.supportChanged(userId,Number(row.id))).catch(error=>app.log?.error(error,'Access-ban support refresh delayed'));}
 return result;
}
