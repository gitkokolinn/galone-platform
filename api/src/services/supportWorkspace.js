import {createHash} from 'node:crypto';
import {savedCategories} from '../../../shared/supportSaved.js';
import {seedSavedReplies} from './supportSavedCatalog.js';
import {cloneChatAttachment,discardUnreferencedFile,sendChatFile} from './supportFiles.js';
const fail=(text,statusCode=400)=>{throw Object.assign(Error(text),{statusCode})};
const idOf=value=>{const n=Number(value);if(!Number.isSafeInteger(n)||n<1)fail('စာအမှတ် မမှန်ပါ။');return n};
const categories=new Set(savedCategories.map(([key])=>key));
export async function ensureSupportWorkspace(db){
 for(const sql of [
  `CREATE TABLE IF NOT EXISTS support_saved_messages(id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,staff_id INT UNSIGNED NOT NULL,client_id VARCHAR(80) NOT NULL,title VARCHAR(100) NOT NULL,category VARCHAR(30) NOT NULL DEFAULT 'general',shortcut VARCHAR(30) NOT NULL DEFAULT '',body_my TEXT NOT NULL,body_ch TEXT NOT NULL,favorite TINYINT NOT NULL DEFAULT 0,version INT UNSIGNED NOT NULL DEFAULT 1,deleted TINYINT NOT NULL DEFAULT 0,created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),UNIQUE KEY saved_once(staff_id,client_id),INDEX(staff_id,deleted,favorite,updated_at)) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS support_workspace_operations(staff_id INT UNSIGNED NOT NULL,operation_id VARCHAR(80) NOT NULL,fingerprint CHAR(64) NOT NULL,response JSON NOT NULL,created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),PRIMARY KEY(staff_id,operation_id)) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS support_workspace_audit(id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,staff_id INT UNSIGNED NOT NULL,action VARCHAR(40) NOT NULL,target_id BIGINT UNSIGNED NULL,detail JSON NOT NULL,created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),INDEX(staff_id,id)) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS support_chat_preferences(staff_id INT UNSIGNED NOT NULL,conversation_id BIGINT UNSIGNED NOT NULL,muted TINYINT NOT NULL DEFAULT 0,pinned TINYINT NOT NULL DEFAULT 0,follow_up TINYINT NOT NULL DEFAULT 0,note VARCHAR(1000) NOT NULL DEFAULT '',version INT UNSIGNED NOT NULL DEFAULT 1,updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),PRIMARY KEY(staff_id,conversation_id),INDEX(staff_id,muted,pinned)) ENGINE=InnoDB`
  ,`CREATE TABLE IF NOT EXISTS support_saved_attachments(saved_id BIGINT UNSIGNED PRIMARY KEY,storage_key CHAR(36) NOT NULL UNIQUE,original_name VARCHAR(255) NOT NULL,mime_type VARCHAR(120) NOT NULL,size_bytes INT UNSIGNED NOT NULL,sha256 CHAR(64) NOT NULL) ENGINE=InnoDB`
 ])await db.query(sql);
 const[columns]=await db.query('SHOW COLUMNS FROM support_saved_messages');if(!columns.some(c=>c.Field==='last_used_at'))await db.query('ALTER TABLE support_saved_messages ADD last_used_at DATETIME(3) NULL');
 if(!columns.some(c=>c.Field==='catalog_revision'))await db.query('ALTER TABLE support_saved_messages ADD catalog_revision INT UNSIGNED NOT NULL DEFAULT 0');
}
export async function workspaceMutation(app,staffId,body,target,work){
 const nonce=body?.operation_id;if(typeof nonce!=='string'||!/^[-\w]{12,80}$/.test(nonce))fail('လုပ်ဆောင်မှုအမှတ် မမှန်ပါ။');
 const fingerprint=createHash('sha256').update(JSON.stringify({target,body})).digest('hex'),conn=await app.mysql.getConnection();
 try{await conn.beginTransaction();const[[staff]]=await conn.query("SELECT id FROM staff_accounts WHERE id=? AND role='support_staff' AND is_active=1 FOR UPDATE",[staffId]);if(!staff)fail('အကောင့်ပြန်ဝင်ပေးပါ။',401);
  const[[prior]]=await conn.query('SELECT fingerprint,response FROM support_workspace_operations WHERE staff_id=? AND operation_id=?',[staffId,nonce]);
  if(prior){if(prior.fingerprint!==fingerprint)fail('လုပ်ဆောင်မှုအမှတ်တူဖြင့် အချက်အလက်အသစ် ပို့၍မရပါ။',409);await conn.commit();return typeof prior.response==='string'?JSON.parse(prior.response):prior.response}
  const result=await work(conn);
  await conn.query('INSERT INTO support_workspace_operations(staff_id,operation_id,fingerprint,response) VALUES(?,?,?,?)',[staffId,nonce,fingerprint,JSON.stringify(result)]);await conn.commit();return result;
 }catch(error){await conn.rollback();throw error}finally{conn.release()}
}
export async function listSaved(app,staffId,query={}){
 const conn=await app.mysql.getConnection();
 try{await conn.beginTransaction();await conn.query('SELECT id FROM staff_accounts WHERE id=? FOR UPDATE',[staffId]);
  await seedSavedReplies(conn,staffId);await conn.commit();
 }catch(error){await conn.rollback();throw error}finally{conn.release()}
 const text=String(query.q||'').trim().replace(/^\//,''),category=query.category||'all',favorite=query.favorite;
 const page=Number(query.page||1),pageSize=Number(query.page_size||100),prefix=query.shortcut_prefix;
 if(text.length>200||!categories.has(category)&&category!=='all'||favorite!==undefined&&!['0','1'].includes(String(favorite))||!Number.isSafeInteger(page)||page<1||page>10000||!Number.isSafeInteger(pageSize)||pageSize<1||pageSize>100||prefix!==undefined&&(typeof prefix!=='string'||prefix.length>30))fail('ရှာဖွေမှုနှင့် စာမျက်နှာရွေးချယ်မှုကို ပြန်စစ်ပေးပါ။');
 const where=['staff_id=?','deleted=0'],values=[staffId];
 if(text){where.push("LOCATE(LOWER(?),LOWER(CONCAT_WS(' ',title,shortcut,body_my,body_ch)))>0");values.push(text)}
 if(category!=='all'){where.push('category=?');values.push(category)}
 if(favorite!==undefined){where.push('favorite=?');values.push(Number(favorite))}
 if(prefix!==undefined){where.push("shortcut<>'' AND LOCATE(LOWER(?),LOWER(shortcut))=1");values.push(prefix)}
 const condition=where.join(' AND '),[[count]]=await app.mysql.query('SELECT COUNT(*) total FROM support_saved_messages WHERE '+condition,values),total=Number(count.total);
 const[rows]=await app.mysql.query('SELECT id,title,category,shortcut,body_my,body_ch,favorite,version,updated_at,last_used_at FROM support_saved_messages WHERE '+condition+' ORDER BY favorite DESC,last_used_at DESC,updated_at DESC,id DESC LIMIT ? OFFSET ?',[...values,pageSize,(page-1)*pageSize]);
 const[files]=rows.length?await app.mysql.query('SELECT saved_id,original_name,mime_type,size_bytes FROM support_saved_attachments WHERE saved_id IN (?)',[rows.map(r=>r.id)]):[[]],attachments=new Map(files.map(f=>[Number(f.saved_id),{id:Number(f.saved_id),name:f.original_name,mime:f.mime_type,bytes:Number(f.size_bytes),saved:true}]));
 return{messages:rows.map(row=>({...row,id:Number(row.id),favorite:!!row.favorite,attachment:attachments.get(Number(row.id))||null})),categories:savedCategories,total,page,page_size:pageSize,total_pages:Math.max(1,Math.ceil(total/pageSize)),has_more:page*pageSize<total};
}
export function savedInput(body){
 const title=String(body.title||'').trim(),category=body.category||'general',shortcut=String(body.shortcut||'').trim().replace(/^\//,''),body_my=String(body.body_my||'').trim(),body_ch=String(body.body_ch||'').trim();
 if(!title||[...title].length>100||!categories.has(category)||shortcut&&!/^[a-z0-9_-]{1,30}$/i.test(shortcut)||[...body_my].length>2000||[...body_ch].length>2000)fail('ခေါင်းစဉ်၊ အမျိုးအစားနှင့် စာသားကို ပြန်စစ်ပေးပါ။ စာသားတစ်မျိုးစီ 2000 လုံးအထိ သိမ်းနိုင်ပါသည်။');
 if(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(title+body_my+body_ch))fail('စာသားတွင် အသုံးမပြုနိုင်သော အက္ခရာ ပါနေပါသည်။');
 return{title,category,shortcut,body_my,body_ch,favorite:body.favorite===true};
}
export async function saveSaved(app,staffId,id,body,uploaded){
 const deleting=body?.action==='delete',value=deleting?null:savedInput(body);id=id?idOf(id):null;let cloned=null,result;
 try{result=await workspaceMutation(app,staffId,body,'saved:'+String(id||'new'),async conn=>{
  let prior=null;if(id){[[prior]]=await conn.query('SELECT * FROM support_saved_messages WHERE id=? AND staff_id=? FOR UPDATE',[id,staffId]);if(!prior||prior.deleted)fail('သိမ်းထားသောစာကို ရှာမတွေ့ပါ။',404);if(Number(prior.version)!==body.expected_version)fail('ဤစာကို အခြားဖုန်းမှ ပြင်ထားပါပြီ။ နောက်ဆုံးစာကို ပြန်ဖတ်ပေးပါ။',409)}
  let file=uploaded||null;if(uploaded){if(id)fail('ဖိုင်အသစ်ကို စာအသစ်တစ်ခုအဖြစ် သိမ်းပေးပါ။');cloned=uploaded}else if(!id&&body.source_message_id){const source=idOf(body.source_message_id),[[original]]=await conn.query('SELECT id FROM support_messages WHERE id=? AND deleted_at IS NULL',[source]);if(!original)fail('သိမ်းမည့် မူလစာကို မတွေ့တော့ပါ။',409);[[file]]=await conn.query('SELECT * FROM support_attachments WHERE message_id=?',[source]);if(file)cloned=await cloneChatAttachment(file)}
  if(!deleting){const[[stored]]=id?await conn.query('SELECT saved_id FROM support_saved_attachments WHERE saved_id=?',[id]):[[]];if(!value.body_my&&!value.body_ch&&!file&&!stored)fail('စာသား သို့မဟုတ် ပုံ / ဖိုင် ရှိရပါမည်။');if(!id){const[[count]]=await conn.query('SELECT COUNT(*) n FROM support_saved_messages WHERE staff_id=? AND deleted=0',[staffId]);if(Number(count.n)>=500)fail('စာ 500 ခု သိမ်းထားပြီးပါပြီ။ မသုံးတော့သောစာကို ဖျက်ပြီးမှ ထပ်သိမ်းပေးပါ။')}}
  if(deleting){if(!id)fail('ဖျက်မည့်စာကို ရွေးပေးပါ။');await conn.query('UPDATE support_saved_messages SET deleted=1,version=version+1,updated_at=UTC_TIMESTAMP(3) WHERE id=?',[id])}
  else if(id)await conn.query('UPDATE support_saved_messages SET title=?,category=?,shortcut=?,body_my=?,body_ch=?,favorite=?,version=version+1,updated_at=UTC_TIMESTAMP(3) WHERE id=?',[value.title,value.category,value.shortcut,value.body_my,value.body_ch,value.favorite,id]);
  else{const[insert]=await conn.query('INSERT INTO support_saved_messages(staff_id,client_id,title,category,shortcut,body_my,body_ch,favorite) VALUES(?,?,?,?,?,?,?,?)',[staffId,body.operation_id,value.title,value.category,value.shortcut,value.body_my,value.body_ch,value.favorite]);id=Number(insert.insertId)}
  if(cloned)await conn.query('INSERT INTO support_saved_attachments(saved_id,storage_key,original_name,mime_type,size_bytes,sha256) VALUES(?,?,?,?,?,?)',[id,cloned.storage_key,cloned.original_name,cloned.mime_type,cloned.size_bytes,cloned.sha256]);
  await conn.query('INSERT INTO support_workspace_audit(staff_id,action,target_id,detail) VALUES(?,?,?,?)',[staffId,deleting?'saved-delete':prior?'saved-edit':'saved-create',id,JSON.stringify({before:prior,after:value,attachment:cloned?{name:cloned.original_name,bytes:cloned.size_bytes}:null})]);return{ok:true,id,version:prior?Number(prior.version)+1:1};
 })}finally{if(cloned)await discardUnreferencedFile(app.mysql,cloned)}await app.supportChanged(null,0);return result;
}
export async function downloadSavedAttachment(app,req,reply){const[[file]]=await app.mysql.query('SELECT a.* FROM support_saved_attachments a JOIN support_saved_messages s ON s.id=a.saved_id WHERE s.id=? AND s.staff_id=? AND s.deleted=0',[idOf(req.params.id),req.supportStaff.id]);return sendChatFile(file,reply)}
export async function conversationPreference(db,staffId,id){
 const[[row]]=await db.query('SELECT muted,pinned,follow_up,note,version,updated_at FROM support_chat_preferences WHERE staff_id=? AND conversation_id=?',[staffId,id]);return row?{...row,muted:!!row.muted,pinned:!!row.pinned,follow_up:!!row.follow_up,version:Number(row.version)}:{muted:false,pinned:false,follow_up:false,note:'',version:0};
}
export async function saveConversationPreference(app,staffId,id,body){
 id=idOf(id);if(!Number.isSafeInteger(body?.expected_version)||body.expected_version<0)fail('နောက်ဆုံးအခြေအနေကို ပြန်ဖတ်ပေးပါ။');
 for(const key of ['muted','pinned','follow_up'])if(key in body&&typeof body[key]!=='boolean')fail('ရွေးချယ်မှု မမှန်ပါ။');
 if('note' in body&&(typeof body.note!=='string'||[...body.note].length>1000))fail('မှတ်စုကို စာလုံးရေ 1000 အတွင်း ရေးပေးပါ။');
 const result=await workspaceMutation(app,staffId,body,'preference:'+id,async conn=>{
  const[[c]]=await conn.query('SELECT id FROM support_conversations WHERE id=?',[id]);if(!c)fail('စကားဝိုင်း မတွေ့ပါ။',404);
  const prior=await conversationPreference(conn,staffId,id);if(prior.version!==body.expected_version)fail('အခြားဖုန်းမှ ပြောင်းထားပါပြီ။ နောက်ဆုံးအခြေအနေကို ပြန်ဖတ်ပေးပါ။',409);
  const next={...prior,...Object.fromEntries(['muted','pinned','follow_up','note'].filter(k=>k in body).map(k=>[k,body[k]]))};
  await conn.query('INSERT INTO support_chat_preferences(staff_id,conversation_id,muted,pinned,follow_up,note) VALUES(?,?,?,?,?,?) ON DUPLICATE KEY UPDATE muted=VALUES(muted),pinned=VALUES(pinned),follow_up=VALUES(follow_up),note=VALUES(note),version=version+1,updated_at=UTC_TIMESTAMP(3)',[staffId,id,next.muted,next.pinned,next.follow_up,next.note]);
  if(next.muted)await conn.query("UPDATE support_push_delivery SET state='cancelled' WHERE staff_id=? AND conversation_id=? AND state IN ('pending','sending')",[staffId,id]);
  await conn.query('INSERT INTO support_workspace_audit(staff_id,action,target_id,detail) VALUES(?,?,?,?)',[staffId,'chat-preference',id,JSON.stringify({before:prior,after:next})]);return{ok:true,preference:{...next,version:prior.version+1}};
 });await app.supportChanged(null,0);return result;
}

export async function useSavedMessage(app,staffId,id,body){id=idOf(id);return workspaceMutation(app,staffId,body,'saved-use:'+id,async conn=>{const[result]=await conn.query('UPDATE support_saved_messages SET last_used_at=UTC_TIMESTAMP(3) WHERE id=? AND staff_id=? AND deleted=0',[id,staffId]);if(!result.affectedRows)fail('သိမ်းထားသောစာကို ရှာမတွေ့ပါ။',404);return{ok:true,id}})}
