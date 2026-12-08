import {decorateChatFiles,cloneChatAttachment} from './supportFiles.js';
import {workspaceMutation} from './supportWorkspace.js';
import {chatTextParts} from '../../../shared/chatLinks.js';
const fail=(text,statusCode=400)=>{throw Object.assign(Error(text),{statusCode})};
const idOf=v=>{const n=Number(v);if(!Number.isSafeInteger(n)||n<1)fail('စာအမှတ် မမှန်ပါ။');return n};
export const messageFields=(alias='')=>['id','author_role','client_id','body','created_at','version','edited_at','deleted_at','reply_to_id','forwarded_from_id','source_saved_id','album_id'].map(c=>alias+ c).join(',');
export async function ensureSupportMessages(db){
 const[columns]=await db.query('SHOW COLUMNS FROM support_messages'),have=new Set(columns.map(c=>c.Field));
 const additions={version:'INT UNSIGNED NOT NULL DEFAULT 1',edited_at:'DATETIME(3) NULL',deleted_at:'DATETIME(3) NULL',initial_body:'TEXT NULL',reply_to_id:'BIGINT UNSIGNED NULL',forwarded_from_id:'BIGINT UNSIGNED NULL',source_saved_id:'BIGINT UNSIGNED NULL',album_id:'VARCHAR(80) NULL'};
 const missing=Object.entries(additions).filter(([name])=>!have.has(name));if(missing.length)await db.query('ALTER TABLE support_messages '+missing.map(([name,type])=>'ADD '+name+' '+type).join(','));
 await db.query(`CREATE TABLE IF NOT EXISTS support_message_changes(id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,conversation_id BIGINT UNSIGNED NOT NULL,message_id BIGINT UNSIGNED NOT NULL,created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),INDEX(conversation_id,id)) ENGINE=InnoDB`);
}
export async function decorateMessages(db,rows){
 const clean=rows.map(r=>({...r,id:Number(r.id),version:Number(r.version||1),body:r.deleted_at?'':r.body,forwarded:!!r.forwarded_from_id||!!r.source_saved_id,source_saved_id:undefined,reply_to_id:r.reply_to_id?Number(r.reply_to_id):null,forwarded_from_id:undefined,author_id:undefined}));
 const decorated=await decorateChatFiles(db,clean),replyIds=[...new Set(clean.map(r=>r.reply_to_id).filter(Boolean))];
 const[originals]=replyIds.length?await db.query('SELECT id,conversation_id,author_role,body,deleted_at FROM support_messages WHERE id IN (?)',[replyIds]):[[]];const quotes=new Map(originals.map(r=>[Number(r.id),r]));
 return decorated.map(r=>{const original=quotes.get(r.reply_to_id);return{...r,...(r.deleted_at?{attachment:null}:{}),reply:original?{id:Number(original.id),author_role:original.author_role,body:original.deleted_at?'':original.body.slice(0,240),deleted:!!original.deleted_at}:null}});
}
export async function validateReply(conn,conversationId,body){
 if(body?.reply_to_id==null)return null;const id=idOf(body.reply_to_id),[[row]]=await conn.query('SELECT id,deleted_at FROM support_messages WHERE id=? AND conversation_id=?',[id,conversationId]);if(!row||row.deleted_at)fail('ပြန်ဖြေမည့် မူလစာကို မတွေ့တော့ပါ။',409);return id;
}
export async function messageWindow(db,conversationId,query){
 const before=query.before?idOf(query.before):null,after=query.after?idOf(query.after):null,around=query.around?idOf(query.around):null;if(Number(!!before)+Number(!!after)+Number(!!around)>1)fail('စာမျက်နှာရွေးချယ်မှု မမှန်ပါ။');
 if(around){const[[target]]=await db.query('SELECT id FROM support_messages WHERE conversation_id=? AND id=?',[conversationId,around]);if(!target)fail('မူလစာကို ရှာမတွေ့ပါ။',404);
  const[older]=await db.query('SELECT '+messageFields()+',author_id FROM support_messages WHERE conversation_id=? AND id<=? ORDER BY id DESC LIMIT 26',[conversationId,around]),[newer]=await db.query('SELECT '+messageFields()+',author_id FROM support_messages WHERE conversation_id=? AND id>? ORDER BY id ASC LIMIT 25',[conversationId,around]);
  const rows=[...older.reverse(),...newer],[[extent]]=await db.query('SELECT EXISTS(SELECT 1 FROM support_messages WHERE conversation_id=? AND id<?) older,EXISTS(SELECT 1 FROM support_messages WHERE conversation_id=? AND id>?) newer',[conversationId,rows[0].id,conversationId,rows.at(-1).id]);return{rows,has_older:!!extent.older,has_newer:!!extent.newer};
 }
 const[rows]=await db.query('SELECT '+messageFields()+',author_id FROM support_messages WHERE conversation_id=? '+(before?'AND id<?':after?'AND id>?':'')+' ORDER BY id '+(after?'ASC':'DESC')+' LIMIT 51',[conversationId,...(before?[before]:after?[after]:[])]),more=rows.length>50,visible=rows.slice(0,50);if(!after)visible.reverse();return{rows:visible,has_older:!after&&more,has_newer:!!after&&more};
}
export async function chatMediaArchive(app,conversationId,query){
 const kind=query.kind||'image';if(!['image','file','link'].includes(kind))fail('ဖိုင်အမျိုးအစား မမှန်ပါ။');const before=query.before?idOf(query.before):null;
 const filter=kind==='link'?"m.body REGEXP 'https?://'":kind==='image'?"a.mime_type LIKE 'image/%'":"a.id IS NOT NULL AND a.mime_type NOT LIKE 'image/%'";
 const[rows]=await app.mysql.query('SELECT '+messageFields('m.')+' FROM support_messages m LEFT JOIN support_attachments a ON a.message_id=m.id WHERE m.conversation_id=? AND m.deleted_at IS NULL AND '+filter+(before?' AND m.id<?':'')+' ORDER BY m.id DESC LIMIT 31',[conversationId,...(before?[before]:[])]),page=rows.slice(0,30),messages=await decorateMessages(app.mysql,page);
 return{messages:messages.map(m=>({...m,...(kind==='link'?{links:chatTextParts(m.body).filter(part=>part.href)}:{})})),has_more:rows.length>30,next_before:page.at(-1)?.id||null};
}
export async function forwardMessageInput(conn,staffId,body,attachment){
 if(body?.saved_id!=null){if(!staffId||attachment||body.forward_from_id!=null)fail('ဤစာကို ရွေးပို့ခွင့် မရှိပါ။',403);const savedId=idOf(body.saved_id),[[saved]]=await conn.query('SELECT * FROM support_saved_messages WHERE id=? AND staff_id=? AND deleted=0',[savedId,staffId]);if(!saved)fail('သိမ်းထားသောစာကို မတွေ့တော့ပါ။',404);if(Number(saved.version)!==body.saved_version)fail('သိမ်းထားသောစာ ပြောင်းသွားပါပြီ။ ပြန်ရွေးပေးပါ။',409);const[[file]]=await conn.query('SELECT * FROM support_saved_attachments WHERE saved_id=?',[savedId]);if(body.saved_attachment_only===true&&!file)fail('သိမ်းထားသောပုံ / ဖိုင်ကို မတွေ့ပါ။',404);const text=body.saved_attachment_only===true?body.text:body.saved_language==='ch'?(saved.body_ch||saved.body_my):(saved.body_my||saved.body_ch);return{body:{...body,text},attachment:file?await cloneChatAttachment(file):null,savedFrom:savedId}}
 if(body?.forward_from_id==null)return{body,attachment};if(!staffId||attachment)fail('ဤစာကို ရွေးပို့ခွင့် မရှိပါ။',403);
 const id=idOf(body.forward_from_id),[[source]]=await conn.query('SELECT id,body,version,deleted_at FROM support_messages WHERE id=?',[id]);if(!source||source.deleted_at)fail('ရွေးပို့မည့်စာကို မတွေ့တော့ပါ။',409);
 if(Number(source.version)!==body.forward_version)fail('ရွေးပို့မည့်စာကို ပြင်ထားပါပြီ။ နောက်ဆုံးစာကို ပြန်ရွေးပေးပါ။',409);
 const[[file]]=await conn.query('SELECT * FROM support_attachments WHERE message_id=?',[id]);
 return{body:{...body,text:source.body},attachment:file?await cloneChatAttachment(file):null,forwardedFrom:id};
}
export async function messageChanges(db,conversationId,query,staffId){
 const[[{change_cursor:cursor}]]=await db.query('SELECT COALESCE(MAX(id),0) change_cursor FROM support_message_changes WHERE conversation_id=?',[conversationId]);
 if(query.changes_since==null)return{change_cursor:Number(cursor),changes:[],has_more_changes:false};
 const since=Number(query.changes_since);if(!Number.isSafeInteger(since)||since<0)fail('စာပြင်ဆင်မှု အမှတ် မမှန်ပါ။');
 const[events]=await db.query('SELECT id,message_id FROM support_message_changes WHERE conversation_id=? AND id>? ORDER BY id LIMIT 101',[conversationId,since]);const page=events.slice(0,100),ids=[...new Set(page.map(r=>Number(r.message_id)))];
 const[rows]=ids.length?await db.query('SELECT '+messageFields()+',author_id FROM support_messages WHERE conversation_id=? AND id IN (?)',[conversationId,ids]):[[]];
 return{change_cursor:events.length>100?Number(page.at(-1).id):Number(cursor),changes:await decorateMessages(db,rows.map(r=>({...r,can_edit:!!staffId&&r.author_role==='staff'&&Number(r.author_id)===staffId,...(!staffId&&r.author_role==='staff'?{client_id:undefined}:{})}))),has_more_changes:events.length>100};
}
export async function mutateMessages(app,staffId,conversationId,body){
 conversationId=idOf(conversationId);const action=body?.action;if(!['edit','delete'].includes(action))fail('စာလုပ်ဆောင်ချက် မမှန်ပါ။');
 const items=Array.isArray(body.messages)?body.messages:[{id:body.message_id,version:body.expected_version}];if(!items.length||items.length>50||new Set(items.map(r=>r.id)).size!==items.length)fail('တစ်ကြိမ်လျှင် စာ 50 စောင်အထိ ရွေးနိုင်ပါသည်။');
 const text=String(body.text||'').replace(/\r\n?/g,'\n').trim();if(action==='edit'&&(items.length!==1||!text||[...text].length>2000||/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(text)))fail('ပြင်မည့်စာကို စာလုံးရေ 2000 အတွင်း ရေးပေးပါ။');
 const result=await workspaceMutation(app,staffId,body,'messages:'+conversationId,async conn=>{
  const[[c]]=await conn.query('SELECT * FROM support_conversations WHERE id=? FOR UPDATE',[conversationId]);if(!c)fail('စကားဝိုင်း မတွေ့ပါ။',404);
  const records=[];for(const item of [...items].sort((a,b)=>Number(a.id)-Number(b.id))){const id=idOf(item.id),[[row]]=await conn.query('SELECT * FROM support_messages WHERE id=? AND conversation_id=? FOR UPDATE',[id,conversationId]);if(!row||row.author_role!=='staff'||Number(row.author_id)!==staffId)fail('မိမိပို့ထားသောစာကိုသာ ပြင် / ဖျက်နိုင်ပါသည်။',403);if(row.deleted_at||Number(row.version)!==item.version)fail('ဤစာကို ပြောင်းထားပါပြီ။ နောက်ဆုံးစာကို ပြန်ဖတ်ပေးပါ။',409);records.push(row)}
  for(const row of records){await conn.query(`UPDATE support_messages SET initial_body=COALESCE(initial_body,body),body=?,version=version+1,${action==='delete'?'deleted_at':'edited_at'}=UTC_TIMESTAMP(3) WHERE id=?`,[action==='delete'?'':text,row.id]);
   await conn.query('INSERT INTO support_workspace_audit(staff_id,action,target_id,detail) VALUES(?,?,?,?)',[staffId,'message-'+action,row.id,JSON.stringify({conversation_id:conversationId,before:row,after:action==='delete'?null:text})]);
   await conn.query('UPDATE support_messages SET version=version+1 WHERE conversation_id=? AND reply_to_id=?',[conversationId,row.id]);
   await conn.query('INSERT INTO support_message_changes(conversation_id,message_id) SELECT conversation_id,id FROM support_messages WHERE conversation_id=? AND (id=? OR reply_to_id=?)',[conversationId,row.id,row.id]);
  }
  // Cached translations are invalid after an edit. The translation service also
  // verifies the source hash before accepting an in-flight provider response.
  const ids=records.map(r=>r.id);await conn.query('DELETE FROM support_message_translations WHERE message_id IN (?)',[ids]);
  const[rows]=await conn.query('SELECT '+messageFields()+' FROM support_messages WHERE id IN (?)',[ids]);return{ok:true,messages:await decorateMessages(conn,rows.map(r=>({...r,can_edit:true}))),user_id:c.user_id};
 });await app.supportChanged(result.user_id,conversationId);return{ok:true,messages:result.messages};
}
