import {staffActionText,STAFF_ACTION_DEFAULTS} from './staffActionText.js';
import crypto from 'node:crypto';import {normalizeReviewIp} from './networkIdentity.js';
export {normalizeReviewIp};
import {browserDeviceHash} from './playerDevices.js';
import {accessFail,accessText,accessVersion,accessOperation,accessAudit} from './accountAccess.js';
import {normalizePhoneInput,validPhoneInput,normalizeUsername,usernameIssue} from './accountIdentity.js';
export const APPROVAL_MESSAGE={my:'ဤစက် သို့မဟုတ် အင်တာနက်ချိတ်ဆက်မှုမှ အကောင့်ဖွင့်ရန် အတည်ပြုချက် လိုအပ်ပါသည်။ ဖောက်သည်ဝန်ဆောင်မှုကို ဆက်သွယ်ပေးပါ။',ch:'此设备或网络注册账户需要管理员审核。请联系客服申请注册许可。'};
export const reviewIdentity=(req,reply)=>({device:browserDeviceHash(req,reply),ip:normalizeReviewIp(req.ip)});
export async function ensureRegistrationApprovals(db){
 await db.query(`CREATE TABLE IF NOT EXISTS registration_approval_requests(id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,reference CHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,device_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,ip_address VARCHAR(64) NULL,username VARCHAR(100) NOT NULL,phone VARCHAR(40) NOT NULL,language VARCHAR(4) NOT NULL,status VARCHAR(16) NOT NULL DEFAULT 'pending',version BIGINT UNSIGNED NOT NULL DEFAULT 1,rule_snapshot JSON NOT NULL,allow_bonus TINYINT NOT NULL DEFAULT 0,reviewed_by BIGINT UNSIGNED NULL,review_note VARCHAR(1000) NULL,reviewed_at DATETIME(3) NULL,expires_at DATETIME(3) NULL,consumed_user_id BIGINT UNSIGNED NULL,consumed_at DATETIME(3) NULL,guest_id BIGINT UNSIGNED NULL,created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),UNIQUE KEY approval_browser_phone(device_hash,phone),KEY approval_queue(status,created_at,id),KEY approval_guest(guest_id,id)) ENGINE=InnoDB`);
 // All matching registrations and rule changes serialize on this small mutex.
 // It closes the gap between checking a rule and inserting the new account.
 await db.query('CREATE TABLE IF NOT EXISTS registration_review_mutex(id TINYINT PRIMARY KEY) ENGINE=InnoDB');await db.query('INSERT IGNORE INTO registration_review_mutex(id) VALUES(1)');
}
export async function lockRegistrationReview(conn){await conn.query('SELECT id FROM registration_review_mutex WHERE id=1 FOR UPDATE')}
export async function matchingReviewRules(db,identity){const[rows]=await db.query("SELECT id,version FROM registration_review_rules WHERE active=1 AND ((subject_type='device' AND subject_value=?) OR (subject_type='ip' AND subject_value=?)) ORDER BY id",[identity.device,identity.ip]);return rows.map(r=>[Number(r.id),Number(r.version)])}
const parse=value=>typeof value==='string'?JSON.parse(value):value;
export function approvalUsable(row,rules,now=Date.now()){
 if(!row||row.status!=='approved'||!row.expires_at||new Date(row.expires_at).getTime()<=now)return false;
 const snapshot=parse(row.rule_snapshot)||[];return rules.every(([id,version])=>snapshot.some(([oldId,oldVersion])=>id===oldId&&version===oldVersion));
}
export function publicApproval(row){if(!row)return null;return{reference:row.reference,phone:row.phone,username:row.username,status:row.status==='approved'&&new Date(row.expires_at).getTime()<=Date.now()?'expired':row.status,version:Number(row.version),expires_at:row.expires_at,allow_bonus:!!Number(row.allow_bonus)}}
export async function registrationGate(db,identity,phone=null){
 const rules=await matchingReviewRules(db,identity);let approval=null;
 if(phone){const[[row]]=await db.query('SELECT * FROM registration_approval_requests WHERE device_hash=? AND phone=?',[identity.device,phone]);approval=row;}
 const usable=approvalUsable(approval,rules);return{required:rules.length>0,rules,approval,usable};
}
export async function createRegistrationApproval(req,reply){
 const identity=reviewIdentity(req,reply),b=req.body||{},phone=normalizePhoneInput(b.phone),username=normalizeUsername(b.username),language=b.language==='ch'?'ch':'my';
 if(typeof b.phone!=='string'||!validPhoneInput(phone)||usernameIssue(username))accessFail('အမည်နှင့် ဖုန်းနံပါတ်ကို ပြန်စစ်ပေးပါ။');
 const conn=await req.server.mysql.getConnection();try{await conn.beginTransaction();await lockRegistrationReview(conn);
  const rules=await matchingReviewRules(conn,identity);if(!rules.length)accessFail('လက်ရှိ အတည်ပြုချက်တောင်းရန် မလိုပါ။ အကောင့်ဖွင့်ရန် ပြန်သွားပေးပါ။',409);
  const[[old]]=await conn.query('SELECT * FROM registration_approval_requests WHERE device_hash=? AND phone=? FOR UPDATE',[identity.device,phone]);
  if(old){await conn.commit();return{approval:publicApproval(old)}}
  const[[count]]=await conn.query('SELECT COUNT(*) n FROM registration_approval_requests WHERE device_hash=? AND created_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 DAY)',[identity.device]);if(Number(count.n)>=10)accessFail('ယနေ့ တောင်းဆိုမှုအကြိမ်များနေပါသည်။ ဖောက်သည်ဝန်ဆောင်မှုကို ဆက်သွယ်ပေးပါ။',429);
  const reference=crypto.randomBytes(10).toString('hex').toUpperCase();
  const[r]=await conn.query('INSERT INTO registration_approval_requests(reference,device_hash,ip_address,username,phone,language,rule_snapshot) VALUES(?,?,?,?,?,?,?)',[reference,identity.device,identity.ip,username,phone,language,JSON.stringify(rules)]);
  const[[row]]=await conn.query('SELECT * FROM registration_approval_requests WHERE id=?',[r.insertId]);await conn.commit();req.server.broadcastToAdmins?.('registration_review',{id:r.insertId});return{approval:publicApproval(row)};
 }catch(error){await conn.rollback();throw error}finally{conn.release()}
}
export async function readRegistrationApproval(req,reply){
 const identity=reviewIdentity(req,reply),phone=normalizePhoneInput(req.query.phone);if(!validPhoneInput(phone))accessFail('ဖုန်းနံပါတ် ပြန်စစ်ပေးပါ။');
 const db=req.server.mysql;let gate=await registrationGate(db,identity,phone);
 // Observe this browser's latest address without granting any permission. A
 // decision against an older observation must be reviewed again by the owner.
 if(gate.approval&&identity.ip&&gate.approval.status!=='consumed'&&gate.approval.ip_address!==identity.ip){await db.query('UPDATE registration_approval_requests SET ip_address=?,version=version+1,updated_at=UTC_TIMESTAMP(3) WHERE id=? AND version=?',[identity.ip,gate.approval.id,gate.approval.version]);gate=await registrationGate(db,identity,phone)}
 if(gate.approval?.status==='approved'&&new Date(gate.approval.expires_at)>new Date()&&!gate.usable){await db.query("UPDATE registration_approval_requests SET status='pending',allow_bonus=0,expires_at=NULL,version=version+1,updated_at=UTC_TIMESTAMP(3) WHERE id=? AND version=? AND status='approved'",[gate.approval.id,gate.approval.version]);gate=await registrationGate(db,identity,phone)}
 const approval=publicApproval(gate.approval);
 if(approval?.status==='approved'&&!gate.usable)approval.status='review_required';return{approval,review_required:gate.required};
}
export async function consumeRegistrationApproval(conn,gate,userId){
 if(!gate.usable)return;
 const[result]=await conn.query("UPDATE registration_approval_requests SET status='consumed',consumed_user_id=?,consumed_at=UTC_TIMESTAMP(3),updated_at=UTC_TIMESTAMP(3),version=version+1 WHERE id=? AND status='approved' AND expires_at>UTC_TIMESTAMP(3)",[userId,gate.approval.id]);
 if(result.affectedRows!==1)accessFail('ခွင့်ပြုချက်ကို အသုံးပြုပြီးပါပြီ။ နောက်ဆုံးအခြေအနေ ပြန်စစ်ပေးပါ။',409);
}
export async function decideRegistrationApproval(app,req){
 const id=Number(req.params.id),b=req.body||{},expected=accessVersion(b.expected_version),note=staffActionText(b.note,STAFF_ACTION_DEFAULTS['registration_'+b.action]);if(!Number.isSafeInteger(id)||id<1||!['approve','reject'].includes(b.action)||typeof b.allow_bonus!=='boolean')accessFail('အတည်ပြုမည့် အချက်အလက် ပြန်စစ်ပေးပါ။');
 const result=await accessOperation(app,req,['signup',id],{action:b.action,expected,note,allow_bonus:b.allow_bonus},async conn=>{
  await lockRegistrationReview(conn);const[[row]]=await conn.query('SELECT * FROM registration_approval_requests WHERE id=? FOR UPDATE',[id]);if(!row)accessFail('တောင်းဆိုချက် မတွေ့ပါ။',404);
  if(Number(row.version)!==expected||row.status==='consumed')accessFail('တောင်းဆိုချက် ပြောင်းသွားပါပြီ။ အသစ်ပြန်ဖတ်ပေးပါ။',409);
  const[[existing]]=await conn.query('SELECT user_id FROM users WHERE phone=? OR username=? LIMIT 1',[row.phone,row.username]);if(b.action==='approve'&&existing)accessFail('ဒီဖုန်းနံပါတ် သို့မဟုတ် အမည်ဖြင့် အကောင့်ရှိပြီးသားပါ။ မူလအကောင့်ကို စစ်ဆေးပေးပါ။',409);
  const rules=await matchingReviewRules(conn,{device:row.device_hash,ip:row.ip_address});
  await conn.query("UPDATE registration_approval_requests SET status=?,allow_bonus=?,reviewed_by=?,review_note=?,reviewed_at=UTC_TIMESTAMP(3),expires_at=?,rule_snapshot=?,version=version+1,updated_at=UTC_TIMESTAMP(3) WHERE id=?",[b.action==='approve'?'approved':'rejected',b.action==='approve'&&b.allow_bonus?1:0,req.currentAdmin.admin_id,note,b.action==='approve'?new Date(Date.now()+86400000):null,JSON.stringify(rules),id]);
  await accessAudit(conn,req,'registration_'+b.action,'registration',id,{reference:row.reference,note,allow_bonus:b.action==='approve'&&b.allow_bonus,phone:row.phone,ip_address:row.ip_address,rule_snapshot:rules});return{ok:true};
 });
 if(!result.duplicate&&app.supportChanged)void app.mysql.query('SELECT c.id FROM registration_approval_requests r JOIN support_conversations c ON c.guest_id=r.guest_id WHERE r.id=?',[id]).then(([[row]])=>row&&app.supportChanged(null,Number(row.id))).catch(error=>app.log?.error(error,'Signup-review support refresh delayed'));
 return result;
}
export async function releaseRegistrationRule(app,req){
 const id=Number(req.params.id),b=req.body||{},expected=accessVersion(b.expected_version),note=staffActionText(b.note,STAFF_ACTION_DEFAULTS.rule_release);if(!Number.isSafeInteger(id)||id<1)accessFail('စည်းမျဉ်း မမှန်ပါ။');
 return accessOperation(app,req,['rule',id],{expected,note},async conn=>{await lockRegistrationReview(conn);const[[r]]=await conn.query('SELECT * FROM registration_review_rules WHERE id=? FOR UPDATE',[id]);if(!r)accessFail('စည်းမျဉ်း မတွေ့ပါ။',404);if(Number(r.version)!==expected||!r.active)accessFail('စည်းမျဉ်း ပြောင်းသွားပါပြီ။ ပြန်ဖတ်ပေးပါ။',409);await conn.query('UPDATE registration_review_rules SET active=0,version=version+1,updated_actor_kind=?,updated_by=?,updated_at=UTC_TIMESTAMP(3) WHERE id=?',['owner',req.currentAdmin.admin_id,id]);await accessAudit(conn,req,'registration_rule_released','user',r.source_user_id,{rule_id:id,note});return{ok:true}});
}
