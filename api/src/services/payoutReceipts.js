import {staffActionText,STAFF_ACTION_DEFAULTS} from './staffActionText.js';
import sharp from 'sharp';
import {assertPayoutWork} from './payoutWork.js';
import {prepareUserNotification,publishPreparedNotification} from './notify.js';
import {randomUUID} from 'node:crypto';
import {mkdir,stat,unlink} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {resolve,extname} from 'node:path';
import {checkedChatFile,supportFileRoot,persistChatFile} from './supportFiles.js';
import {fingerprint,actorOf,auditFinance} from './financeData.js';

export const PAYOUT_IMAGE_LIMIT=5*1024*1024;
const tables={withdraw:'withdraw_requests',commission:'commission_withdraw_requests'};
const fail=(message,statusCode=409)=>{throw Object.assign(Error(message),{statusCode})};
export function payoutKind(type){if(!Object.hasOwn(tables,type))fail('ငွေထုတ် သို့မဟုတ် မိတ်ဆက်ခထုတ်ကို ရွေးပေးပါ။',400);return tables[type]}
const root=()=>resolve(supportFileRoot(),'payout-receipts');
export async function ensurePayoutReceipts(db){
 await db.query(`CREATE TABLE IF NOT EXISTS payout_transfer_states(request_type VARCHAR(20) NOT NULL,request_id BIGINT UNSIGNED NOT NULL,reported_by VARCHAR(100) NOT NULL,reported_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),fingerprint CHAR(64) NOT NULL,receipt_id BIGINT UNSIGNED NULL,version BIGINT UNSIGNED NOT NULL DEFAULT 1,PRIMARY KEY(request_type,request_id)) ENGINE=InnoDB`);
 const[columns]=await db.query('SHOW COLUMNS FROM payout_transfer_states');if(!columns.some(c=>c.Field==='handled_by'))await db.query('ALTER TABLE payout_transfer_states ADD COLUMN handled_by VARCHAR(100) NULL');
 await db.query(`CREATE TABLE IF NOT EXISTS payout_receipt_images(id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,request_type VARCHAR(20) NOT NULL,request_id BIGINT UNSIGNED NOT NULL,storage_key CHAR(36) NOT NULL UNIQUE,original_name VARCHAR(255) NOT NULL,mime_type VARCHAR(40) NOT NULL,size_bytes INT UNSIGNED NOT NULL,sha256 CHAR(64) NOT NULL,uploaded_by VARCHAR(100) NOT NULL,correction_note VARCHAR(1000) NULL,created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),UNIQUE KEY payout_image_replay(request_type,request_id,sha256),KEY payout_image_history(request_type,request_id,id)) ENGINE=InnoDB`);
}
export async function payoutState(db,type,id){const[[state]]=await db.query('SELECT * FROM payout_transfer_states WHERE request_type=? AND request_id=?',[type,id]);return state||null}
export async function assertNotTransferred(db,type,id){if(await payoutState(db,type,id))fail('ငွေလွှဲပြီးကြောင်း မှတ်သားထားပါသည်။ ပယ်ဖျက်ခြင်း သို့မဟုတ် ကိုင်တွယ်သူပြောင်းခြင်း မလုပ်ဘဲ ပြေစာတင်ပြီး ဆက်ဆောင်ရွက်ပေးပါ။')}
export async function reportPayout(db,type,row,actor){
 payoutKind(type);const old=await payoutState(db,type,row.id);
 if(old){if((old.handled_by||old.reported_by)!==actor||old.fingerprint!==fingerprint(type,row))fail('ငွေလွှဲမှတ်တမ်းကို အခြားဝန်ထမ်းက ကိုင်တွယ်ထားပါသည်။ Main admin စစ်ဆေးရန် လွှဲပေးပါ။');return{ok:true,result:'transfer_reported'}}
 await db.query('INSERT INTO payout_transfer_states(request_type,request_id,reported_by,fingerprint) VALUES(?,?,?,?)',[type,row.id,actor,fingerprint(type,row)]);
 await db.query("INSERT INTO request_audit(request_type,request_id,action,actor,detail) VALUES(?,?,'transfer_reported',?,?)",[type,row.id,actor,JSON.stringify({amount:Number(row.amount)})]);
 return{ok:true,result:'transfer_reported'};
}
export async function requirePayoutReceipt(db,type,row){
 const state=await payoutState(db,type,row.id);if(!state?.receipt_id||state.fingerprint!==fingerprint(type,row))fail('ငွေလွှဲပြီးကြောင်း မှတ်သားပြီး မှန်ကန်သော ငွေလွှဲပြေစာပုံကို အရင်တင်ပေးပါ။',400);
 const[[file]]=await db.query('SELECT * FROM payout_receipt_images WHERE id=? AND request_type=? AND request_id=?',[state.receipt_id,type,row.id]);
 if(!file)fail('ငွေလွှဲပြေစာ မတွေ့ပါ။ ပြန်စစ်ပေးပါ။',400);
 try{await stat(resolve(root(),file.storage_key))}catch{fail('ငွေလွှဲပြေစာကို ဖတ်မရသေးပါ။ အတည်မပြုဘဲ ပြန်စစ်ပေးပါ။',503)}
 return file;
}
export async function payoutView(db,type,id){
 if(!Object.hasOwn(tables,type))return null;
 const[[r]]=await db.query('SELECT s.reported_by,s.handled_by,s.reported_at,s.version,f.id,f.original_name,f.mime_type,f.size_bytes,f.created_at FROM payout_transfer_states s LEFT JOIN payout_receipt_images f ON f.id=s.receipt_id WHERE s.request_type=? AND s.request_id=?',[type,id]);
 const[revisions]=r?.id?await db.query('SELECT id,uploaded_by,correction_note,created_at FROM payout_receipt_images WHERE request_type=? AND request_id=? ORDER BY id DESC',[type,id]):[[]];
 return r?{revisions,reported:true,reported_by:r.reported_by,handled_by:r.handled_by||r.reported_by,reported_at:r.reported_at,version:Number(r.version),...(r.id?{id:Number(r.id),name:r.original_name,mime:r.mime_type,bytes:Number(r.size_bytes),created_at:r.created_at}:{})}:null;
}
export async function decoratePayouts(db,type,rows){
 if(!rows.length)return rows;
 const[states]=await db.query('SELECT request_id,receipt_id,reported_at FROM payout_transfer_states WHERE request_type=? AND request_id IN (?)',[type,rows.map(r=>r.id)]),map=new Map(states.map(s=>[Number(s.request_id),s]));
 return rows.map(r=>({...r,has_payout_receipt:r.status==='completed'&&!!map.get(Number(r.id))?.receipt_id,payout_reported_at:map.get(Number(r.id))?.reported_at||null}));
}
export async function checkPayoutImage(name,buffer){
 if(buffer.length>PAYOUT_IMAGE_LIMIT)fail('ပြေစာပုံတစ်ပုံလျှင် 5 MB အောက်သာ တင်နိုင်ပါသည်။',413);
 if(!['.jpg','.jpeg','.png','.webp'].includes(extname(name||'').toLowerCase()))fail('JPG၊ PNG သို့မဟုတ် WebP ပြေစာပုံကို ရွေးပေးပါ။',415);
 const checked=checkedChatFile(name,buffer);
 try{const decoder=sharp(buffer,{limitInputPixels:25000000,failOn:'warning'}),meta=await decoder.metadata();if((meta.pages||1)>1)throw Error('Animated receipt');await decoder.stats()}catch{fail('ပြေစာပုံ ပျက်နေပါသည်။ ဖွင့်ကြည့်၍ရသော ပုံကို ပြန်ရွေးပေးပါ။',415)}
 return checked;
}
export async function uploadPayoutReceipt(app,req,type,id){
 const table=payoutKind(type),actor=actorOf(req.financeStaff);id=Number(id);if(!Number.isSafeInteger(id)||id<1)fail('တောင်းဆိုချက် မတွေ့ပါ။',404);
 if(!req.isMultipart())fail('ပြေစာပုံကို ရွေးပေးပါ။',415);
 let buffer,name,note='',expectedVersion;for await(const part of req.parts({limits:{files:1,fields:2,parts:3,fileSize:PAYOUT_IMAGE_LIMIT,fieldSize:4000}})){
  if(part.type==='file'){if(part.fieldname!=='file'||buffer)fail('ပြေစာပုံတစ်ပုံသာ ရွေးပေးပါ။',400);name=part.filename;buffer=await part.toBuffer();if(part.file.truncated)fail('ပြေစာပုံတစ်ပုံလျှင် 5 MB အောက်သာ တင်နိုင်ပါသည်။',413)}
  else if(part.fieldname==='note')note=String(part.value).trim();else if(part.fieldname==='expected_version')expectedVersion=Number(part.value);else fail('ပြေစာအချက်အလက် မမှန်ပါ။',400);
 }
 if(!buffer)fail('ပြေစာပုံကို ရွေးပေးပါ။',400);const checked=await checkPayoutImage(name,buffer),key=randomUUID(),conn=await app.mysql.getConnection();let committed=false,written=false,result,notice,userId;
 try{
  await conn.beginTransaction();const[[row]]=await conn.query(`SELECT * FROM ${table} WHERE id=? FOR UPDATE`,[id]);if(!row)fail('တောင်းဆိုချက် မတွေ့ပါ။',404);
  if(row.status==='pending')await assertPayoutWork(conn,type,id,req.financeStaff.workHolder,row);
  note=staffActionText(note,row.status==='completed'?STAFF_ACTION_DEFAULTS.receipt:'');
  const state=await payoutState(conn,type,id);if(!state||state.fingerprint!==fingerprint(type,row))fail('ငွေလွှဲပြီးကြောင်း အရင်မှတ်သားပြီး အချက်အလက် ပြန်စစ်ပေးပါ။');
  if(row.status!=='pending'&&row.status!=='completed')fail('ပယ်ဖျက်ထားသော တောင်းဆိုချက်တွင် ပြေစာတင်မရပါ။');
  if(row.status==='pending'&&(state.handled_by||state.reported_by)!==actor)fail('ငွေလွှဲပြီးကြောင်း မှတ်သားထားသော ဝန်ထမ်းကသာ ပြေစာတင်နိုင်ပါသည်။',403);
  if(row.status==='completed'&&(req.financeStaff.kind!=='owner'))fail('အတည်ပြုပြီးပြေစာကို Main admin ကသာ ပြင်နိုင်ပါသည်။',403);
  const[[old]]=await conn.query('SELECT id FROM payout_receipt_images WHERE request_type=? AND request_id=? AND sha256=?',[type,id,checked.sha256]);
  if(old&&Number(state.receipt_id)===Number(old.id)){await conn.commit();committed=true;return{ok:true,receipt:await payoutView(app.mysql,type,id),duplicate:true}}
  if(old)fail('ဤပုံသည် ယခင်ပြေစာမှတ်တမ်းတွင် ရှိပြီးသားပါ။ နောက်ဆုံးပြေစာကို ပြန်စစ်ပေးပါ။');
  if(row.status==='completed'&&(!Number.isSafeInteger(expectedVersion)||expectedVersion!==Number(state.version)))fail('ပြေစာ ပြောင်းသွားပါပြီ။ နောက်ဆုံးပြေစာကို ပြန်ဖတ်ပြီး ဆက်လုပ်ပေးပါ။');
  const[[versions]]=await conn.query('SELECT COUNT(*) n FROM payout_receipt_images WHERE request_type=? AND request_id=?',[type,id]);if(Number(versions.n)>=10)fail('ပြေစာပြင်ဆင်မှုအကြိမ်များနေပါသည်။ Main admin စစ်ဆေးပေးပါ။');
  await mkdir(root(),{recursive:true,mode:0o700});await persistChatFile(root(),key,buffer);written=true;
  const[insert]=await conn.query('INSERT INTO payout_receipt_images(request_type,request_id,storage_key,original_name,mime_type,size_bytes,sha256,uploaded_by,correction_note) VALUES(?,?,?,?,?,?,?,?,?)',[type,id,key,checked.original_name,checked.mime_type,checked.size_bytes,checked.sha256,actor,note||null]);
  await conn.query('UPDATE payout_transfer_states SET receipt_id=?,version=version+1 WHERE request_type=? AND request_id=?',[insert.insertId,type,id]);
  await auditFinance(conn,req.financeStaff,row.status==='completed'?'payout_receipt_corrected':'payout_receipt_uploaded',type,id,{receipt_id:insert.insertId,previous_receipt_id:state.receipt_id,note:note||null});
  if(row.status==='completed'){userId=row.user_id;notice=await prepareUserNotification(conn,userId,'notif_payout_receipt_updated',{}, {type:type==='commission'?'commission_withdraw':'withdraw',data:{request_id:id,has_payout_receipt:true}})}
  await conn.commit();committed=true;result={ok:true,receipt:await payoutView(app.mysql,type,id)};
 }catch(error){await conn.rollback().catch(()=>{});throw error}finally{
  conn.release();if(written&&!committed){try{const[[used]]=await app.mysql.query('SELECT id FROM payout_receipt_images WHERE storage_key=?',[key]);if(!used)await unlink(resolve(root(),key)).catch(()=>{})}catch{/* An uncertain commit must keep its file. */}}
 }
 if(notice)await publishPreparedNotification(app,userId,notice).catch(error=>app.log?.error(error,'Receipt correction notification delayed'));
 app.broadcastToAdmins?.(type==='commission'?'commission_withdraw_updated':'withdraw_updated',{id});return result;
}
export async function downloadPayoutReceipt(app,req,reply,{userId}={}){
 const type=req.params.type,table=payoutKind(type),id=Number(req.params.id);
 if(!Number.isSafeInteger(id)||id<1)fail('ပြေစာ မတွေ့ပါ။',404);
 const[[row]]=await app.mysql.query(`SELECT user_id,status FROM ${table} WHERE id=?`,[id]);if(!row||userId&&(String(row.user_id)!==String(userId)||row.status!=='completed'))fail('ပြေစာ မတွေ့ပါ။',404);
 const state=await payoutState(app.mysql,type,id);if(!state?.receipt_id)fail('ဤမှတ်တမ်းတွင် ပြေစာပုံ မရှိပါ။',404);
 const requested=userId?state.receipt_id:req.query?.receipt_id||state.receipt_id;
 const[[file]]=await app.mysql.query('SELECT * FROM payout_receipt_images WHERE id=? AND request_type=? AND request_id=?',[requested,type,id]);if(!file||!/^[a-f0-9-]{36}$/.test(file.storage_key))fail('ပြေစာ မတွေ့ပါ။',404);
 try{await stat(resolve(root(),file.storage_key))}catch{fail('ပြေစာကို ဖတ်မရသေးပါ။ ပြန်စမ်းပေးပါ။',503)}
 reply.header('Cache-Control','private, no-store').header('X-Content-Type-Options','nosniff').header('Content-Security-Policy',"sandbox; default-src 'none'").header('Content-Disposition',`inline; filename="payout-${type}-${id}${extname(file.original_name)}"`).type(file.mime_type);
 return reply.send(createReadStream(resolve(root(),file.storage_key)));
}
