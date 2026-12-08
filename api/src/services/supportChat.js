import {typingState,clearTyping} from './supportTyping.js';
import {ensureSupportModeration,assertChatAllowed,moderationView,blockedChatSQL} from './supportModeration.js';
import {accessState} from './accountAccess.js';
import {ensureSupportPushSchema,enqueueSupportPush} from './supportPush.js';
import {ensureSupportTranslationSchema,supportTranslationConfig} from './supportTranslation.js';
import {ensureSupportFileSchema,discardUnreferencedFile} from './supportFiles.js';
import {ensureSupportWorkspace,conversationPreference} from './supportWorkspace.js';
import {ensureSupportMessages,messageFields,decorateMessages,validateReply,forwardMessageInput,messageChanges,messageWindow} from './supportMessages.js';
export const chatFail=(detail,statusCode=400)=>{throw Object.assign(new Error(detail),{statusCode})};
export const chatId=v=>{const n=Number(v);if(!Number.isSafeInteger(n)||n<1)chatFail('အမှတ် မမှန်ပါ။');return n};
export async function ensureSupportSchema(db){
 for(const sql of [
 `CREATE TABLE IF NOT EXISTS support_guests(id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,session_hash CHAR(64) NOT NULL UNIQUE,language VARCHAR(5) NOT NULL DEFAULT 'my',expires_at DATETIME(3) NOT NULL,upload_day DATE NULL,upload_bytes BIGINT UNSIGNED NOT NULL DEFAULT 0,created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)) ENGINE=InnoDB`,
 `CREATE TABLE IF NOT EXISTS support_conversations(id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,user_id BIGINT UNSIGNED NOT NULL UNIQUE,status VARCHAR(20) NOT NULL DEFAULT 'open',assigned_to INT UNSIGNED NULL,user_read_id BIGINT UNSIGNED NOT NULL DEFAULT 0,staff_read_id BIGINT UNSIGNED NOT NULL DEFAULT 0,created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),INDEX(status,updated_at,id),INDEX(assigned_to,status,updated_at)) ENGINE=InnoDB`,
 `CREATE TABLE IF NOT EXISTS support_messages(id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,conversation_id BIGINT UNSIGNED NOT NULL,author_role VARCHAR(10) NOT NULL,author_id BIGINT UNSIGNED NOT NULL,client_id VARCHAR(80) NOT NULL,body TEXT NOT NULL,created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),UNIQUE KEY support_dedup(conversation_id,author_role,author_id,client_id),INDEX(conversation_id,id)) ENGINE=InnoDB`,
 `CREATE TABLE IF NOT EXISTS support_chat_audit(id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,conversation_id BIGINT UNSIGNED NOT NULL,staff_id INT UNSIGNED NOT NULL,action VARCHAR(30) NOT NULL,created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),INDEX(conversation_id,id)) ENGINE=InnoDB`,
 `CREATE TABLE IF NOT EXISTS staff_accounts(id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,name VARCHAR(100) NOT NULL,username VARCHAR(80) NOT NULL UNIQUE,password_hash VARCHAR(255) NOT NULL,role VARCHAR(30) NOT NULL DEFAULT 'live_staff',is_active TINYINT NOT NULL DEFAULT 1,session_version INT NOT NULL DEFAULT 1,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB`,
 ])await db.query(sql);
 const[columns]=await db.query('SHOW COLUMNS FROM support_conversations');
 if(!columns.some(c=>c.Field==='guest_id'))await db.query('ALTER TABLE support_conversations ADD guest_id BIGINT UNSIGNED NULL UNIQUE');
 if(columns.find(c=>c.Field==='user_id')?.Null==='NO')await db.query('ALTER TABLE support_conversations MODIFY user_id BIGINT UNSIGNED NULL');
 const[incomingIndexes]=await db.query("SHOW INDEX FROM support_messages WHERE Key_name='support_incoming'");if(!incomingIndexes.length)await db.query('ALTER TABLE support_messages ADD INDEX support_incoming(author_role,id),ALGORITHM=INPLACE,LOCK=NONE');
 // Persist the first unanswered message, independently of the read cursor.
 // Initialize legacy rows only while adding the column; ordinary boots never reset a wait.
 if(!columns.some(c=>c.Field==='awaiting_reply_since')){
  await db.query('ALTER TABLE support_conversations ADD awaiting_reply_since DATETIME(3) NULL, ADD INDEX support_waiting(status,awaiting_reply_since,id)');
  await db.query(`UPDATE support_conversations c LEFT JOIN (
   SELECT m.conversation_id,MIN(m.created_at) waiting_since FROM support_messages m
   LEFT JOIN (SELECT conversation_id,MAX(id) last_reply FROM support_messages WHERE author_role='staff' GROUP BY conversation_id) r ON r.conversation_id=m.conversation_id
   WHERE m.author_role='user' AND m.id>COALESCE(r.last_reply,0) GROUP BY m.conversation_id
  ) w ON w.conversation_id=c.id SET c.awaiting_reply_since=IF(c.status='open',w.waiting_since,NULL)`);
 }
 await ensureSupportFileSchema(db);await ensureSupportPushSchema(db);await ensureSupportModeration(db);
 await ensureSupportTranslationSchema(db);
 await ensureSupportWorkspace(db);await ensureSupportMessages(db);
}
export function initSupportEvents(app){
 if(app.hasDecorator('supportSockets'))return;
 app.decorate('supportSockets',new Set());app.decorate('supportTypingStates',new Map());app.decorate('supportGuestSockets',new Set());
 app.decorate('supportChanged',async function(userId,conversationId){
  try{if(userId!=null)this.broadcastToUser?.(String(userId),{type:'support_chat_updated',conversation_id:conversationId});
  if(userId==null&&this.supportGuestSockets?.size){const[[c]]=await this.mysql.query('SELECT guest_id FROM support_conversations WHERE id=?',[conversationId]);for(const socket of this.supportGuestSockets)if(socket.readyState===1&&socket.guestId===Number(c?.guest_id))socket.send(JSON.stringify({type:'chat_changed',conversation_id:conversationId}));}
  const[active]=await this.mysql.query("SELECT id,session_version FROM staff_accounts WHERE role='support_staff' AND is_active=1");const valid=new Map(active.map(a=>[Number(a.id),Number(a.session_version)]));
  for(const s of this.supportSockets){if(s.readyState!==1)continue;if(valid.get(s.staffId)!==s.version||s.expires<Date.now()){s.close(4401,'session expired');continue}try{s.send(JSON.stringify({type:'chat_changed',conversation_id:conversationId}))}catch{}}
  }catch{this.log.warn('Support chat invalidation delayed; saved messages remain available.')}
 });
 app.addHook('onClose',async()=>{for(const s of app.supportSockets)s.close(1001,'server stopping');app.supportSockets.clear();app.supportTypingStates.clear();for(const socket of app.supportGuestSockets||[])socket.close(1001,'server stopping');app.supportGuestSockets?.clear()});
}
export const onlineSupport=app=>new Set([...app.supportSockets].filter(s=>s.readyState===1&&s.expires>Date.now()).map(s=>s.staffId)).size>0;
export function chatRateLimiter(app){const map=new Map(),timer=setInterval(()=>{for(const[k,v]of map)if(v.until<Date.now())map.delete(k)},60000);timer.unref();app.addHook('onClose',async()=>clearInterval(timer));return(key,max=30)=>{let v=map.get(key);if(!v||v.until<Date.now()){v={n:0,until:Date.now()+60000};map.set(key,v)}if(++v.n>max)chatFail('စာပို့သည့်အကြိမ် များနေပါသည်။ ခဏနားပြီး ပြန်ပို့ပါ။',429)}}
export function messageInput(b,allowEmpty=false){if(!b||typeof b.text!=='string')chatFail('ပို့လိုသောစာကို ရေးပေးပါ။');const text=b.text.replace(/\r\n?/g,'\n').trim();if((!text&&!allowEmpty)||[...text].length>2000||/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(text))chatFail('စာကို အက္ခရာ 2000 အတွင်း ရေးပေးပါ။');if(typeof b.client_id!=='string'||!/^[-\w]{12,80}$/.test(b.client_id))chatFail('စာပို့အမှတ် မမှန်ပါ။');return{text,clientId:b.client_id}}
const shape=r=>({...r,id:Number(r.id),user_id:r.user_id==null?null:Number(r.user_id),guest_id:r.guest_id==null?null:Number(r.guest_id),is_guest:r.guest_id!=null,assigned_to:r.assigned_to==null?null:Number(r.assigned_to),user_read_id:Number(r.user_read_id),staff_read_id:Number(r.staff_read_id),unread:Number(r.unread||0)});
export async function conversationForUser(db,userId){const[[r]]=await db.query('SELECT * FROM support_conversations WHERE user_id=?',[userId]);return r?shape(r):null}
export async function conversationForGuest(db,guestId){const[[r]]=await db.query('SELECT * FROM support_conversations WHERE guest_id=?',[guestId]);return r?shape(r):null}
const displayNameSQL="COALESCE(NULLIF(u.username,''),CONCAT('ဧည့်သည် #',g.id),CONCAT('ကစားသူ #',c.user_id),'အကောင့်ဟောင်း')";
export async function conversationForStaff(db,id){const[[r]]=await db.query(`SELECT c.*,${displayNameSQL} AS username,COALESCE(u.language,g.language) AS language,COALESCE(u.account_restricted,0) AS account_restricted,u.access_ban,u.access_ban_version,s.name AS assigned_name FROM support_conversations c LEFT JOIN users u ON u.user_id=c.user_id LEFT JOIN support_guests g ON g.id=c.guest_id LEFT JOIN staff_accounts s ON s.id=c.assigned_to WHERE c.id=?`,[chatId(id)]);if(!r)chatFail('စကားဝိုင်း ရှာမတွေ့ပါ။',404);return shape(r)}
export async function staffMessageReceipt(app,id,staffId,clientId){
 id=chatId(id);if(typeof clientId!=='string'||!/^[-\w]{12,80}$/.test(clientId))chatFail('စာပို့အမှတ် မမှန်ပါ။');
 await conversationForStaff(app.mysql,id);
 const[[message]]=await app.mysql.query(`SELECT ${messageFields()} FROM support_messages WHERE conversation_id=? AND author_role='staff' AND author_id=? AND client_id=?`,[id,staffId,clientId]);
 return message?{found:true,conversation_id:id,message:(await decorateMessages(app.mysql,[{...message,id:Number(message.id),can_edit:true}]))[0]}:{found:false,conversation_id:id};
}
export async function userMessageReceipt(app,conversation,authorId,clientId){
 if(typeof clientId!=='string'||!/^[-\w]{12,80}$/.test(clientId))chatFail('စာပို့အမှတ် မမှန်ပါ။');
 if(!conversation)return{found:false};
 const[[message]]=await app.mysql.query(`SELECT ${messageFields()} FROM support_messages WHERE conversation_id=? AND author_role='user' AND author_id=? AND client_id=?`,[conversation.id,authorId,clientId]);
 return message?{found:true,conversation_id:conversation.id,message:(await decorateMessages(app.mysql,[{...message,id:Number(message.id)}]))[0]}:{found:false};
}
export async function chatHistory(app,conversation,query={},staff=false,identity={}){
 const restriction=await moderationView(app.mysql,{conversation,guestId:conversation?.guest_id,...identity},staff);
 const translationEnabled=(app.supportTranslationConfig?.()||supportTranslationConfig()).enabled;
 if(!conversation)return{restriction,translation_enabled:translationEnabled,conversation:null,messages:[],has_older:false,next_before:null,has_newer:false,staff_online:onlineSupport(app)};
 const updates=await messageChanges(app.mysql,conversation.id,query,identity.staffId);
 const window=await messageWindow(app.mysql,conversation.id,query),messages=window.rows.map(m=>({...m,id:Number(m.id),can_edit:staff&&m.author_role==='staff'&&Number(m.author_id)===identity.staffId,...(staff||m.author_role==='user'?{}:{client_id:undefined})}));
 let registration_review=null;
 if(staff&&conversation.guest_id){const[[row]]=await app.mysql.query('SELECT reference,username,phone,status,created_at FROM registration_approval_requests WHERE guest_id=? ORDER BY id DESC LIMIT 1',[conversation.guest_id]);registration_review=row||null}
 const preference=staff&&identity.staffId?await conversationPreference(app.mysql,identity.staffId,conversation.id):undefined;
 const[[unread]]=await app.mysql.query(`SELECT MIN(id) first_unread_id,COUNT(*) unread_count FROM support_messages WHERE conversation_id=? AND author_role=? AND deleted_at IS NULL AND id>?`,[conversation.id,staff?'user':'staff',staff?conversation.staff_read_id:conversation.user_read_id]);
 const safe=staff?conversation:{id:conversation.id,status:conversation.status,user_read_id:conversation.user_read_id,staff_read_id:conversation.staff_read_id,created_at:conversation.created_at,updated_at:conversation.updated_at};
 return{restriction,translation_enabled:translationEnabled,conversation:staff?{...safe,access_ban:accessState(safe),registration_review,preference}:safe,...updates,typing:typingState(app,conversation.id,staff?'user':'staff'),first_unread_id:Number(unread.first_unread_id||0),unread_count:Number(unread.unread_count||0),messages:await decorateMessages(app.mysql,messages),has_older:window.has_older,next_before:messages[0]?.id||null,has_newer:window.has_newer,staff_online:onlineSupport(app),server_time:new Date()};
}
export async function sendChat(app,{userId,guestId,conversationId,staffId,body,attachment,browserHash}){
 if(!staffId&&Number(!!userId)+Number(!!guestId)!==1)chatFail('စာပို့သူ မမှန်ပါ။',403);
 if(!staffId&&(body?.forward_from_id!=null||body?.saved_id!=null))chatFail('ဤစာကို ရွေးပို့ခွင့် မရှိပါ။',403);
 let{text,clientId}=messageInput(body,!!attachment||staffId&&(body?.forward_from_id!=null||body?.saved_id!=null)),forwardedFrom=null,savedFrom=null,cloned=null;
 const role=staffId?'staff':'user',authorId=staffId||guestId||userId,conn=await app.mysql.getConnection();let result;
 try{await conn.beginTransaction();
 if(userId){const[[player]]=await conn.query('SELECT user_id FROM users WHERE user_id=? FOR UPDATE',[userId]);if(!player)chatFail('စာပို့ရန် အကောင့်ပြန်ဝင်ပေးပါ။',401)}
 // Acquire an exclusive conversation lock immediately. INSERT IGNORE takes a shared
 // duplicate-key lock; simultaneous retries could deadlock while upgrading to FOR UPDATE.
 if(!staffId){await conn.query(`INSERT INTO support_conversations(${guestId?'guest_id':'user_id'}) VALUES(?) ON DUPLICATE KEY UPDATE id=id`,[guestId||userId])}
 const[[c]]=await conn.query(`SELECT * FROM support_conversations WHERE ${staffId?'id':guestId?'guest_id':'user_id'}=? FOR UPDATE`,[staffId?chatId(conversationId):guestId||userId]);if(!c)chatFail('စကားဝိုင်း ရှာမတွေ့ပါ။',404);
 const[[prior]]=await conn.query(`SELECT ${messageFields()},COALESCE(initial_body,body) AS original_body FROM support_messages WHERE conversation_id=? AND author_role=? AND author_id=? AND client_id=?`,[c.id,role,authorId,clientId]);
 if(prior){const [[file]]=await conn.query('SELECT id,original_name,mime_type,size_bytes,sha256 FROM support_attachments WHERE message_id=?',[prior.id]);
  if(body?.forward_from_id==null&&body?.saved_id==null&&(!!file!==!!attachment||(file&&(file.sha256!==attachment.sha256||file.original_name!==attachment.original_name))))chatFail('စာပို့အမှတ်တူဖြင့် ဖိုင်အသစ် ထပ်ပို့၍မရပါ။',409);
  if(prior.original_body!==text||Number(prior.reply_to_id||0)!==Number(body?.reply_to_id||0)||Number(prior.forwarded_from_id||0)!==Number(body?.forward_from_id||0)||Number(prior.source_saved_id||0)!==Number(body?.saved_id||0))chatFail('စာပို့အမှတ်တူဖြင့် စာအသစ် ထပ်ပို့၍မရပါ။',409);
  result={message:(await decorateMessages(conn,[{...prior,original_body:undefined,can_edit:!!staffId}]))[0],conversation_id:Number(c.id),duplicate:true};await conn.commit();return result}
 const forwarded=await forwardMessageInput(conn,staffId,body,attachment);if(forwarded.forwardedFrom||forwarded.savedFrom){body=forwarded.body;text=messageInput(body,!!forwarded.attachment).text;attachment=forwarded.attachment;cloned=attachment;forwardedFrom=forwarded.forwardedFrom||null;savedFrom=forwarded.savedFrom||null}
 const replyTo=await validateReply(conn,c.id,body),albumId=body?.album_id??null;if(albumId!==null&&(!staffId||typeof albumId!=='string'||!/^[-\w]{12,80}$/.test(albumId)))chatFail('ပုံတွဲအမှတ် မမှန်ပါ။');

 if(!staffId){await assertChatAllowed(conn,{conversation:c,guestId,browserHash},true);if(guestId&&browserHash)await conn.query('UPDATE support_conversations SET last_browser_hash=? WHERE id=?',[browserHash,c.id])}
 if(guestId&&attachment){
  const[[guest]]=await conn.query('SELECT upload_day,upload_bytes FROM support_guests WHERE id=? FOR UPDATE',[guestId]);
  const day=new Date().toISOString().slice(0,10),used=(guest?.upload_day instanceof Date?guest.upload_day.toISOString().slice(0,10):String(guest?.upload_day||'').slice(0,10))===day?Number(guest.upload_bytes):0;
  if(!guest||used+attachment.size_bytes>50*1024*1024)chatFail('ယနေ့ ဖိုင်ပို့မှု ကန့်သတ်ချက် ပြည့်နေပါပြီ။ စာဖြင့် ဆက်သွယ်နိုင်ပါတယ်။',429);
  await conn.query('UPDATE support_guests SET upload_day=?,upload_bytes=? WHERE id=?',[day,used+attachment.size_bytes,guestId]);
 }
 if(staffId&&c.assigned_to&&Number(c.assigned_to)!==staffId)chatFail('အခြားဝန်ထမ်း ကိုင်တွယ်နေပါသည်။ ပြန်စာ မပို့ရသေးပါ။',409);
 const[insert]=await conn.query('INSERT INTO support_messages(conversation_id,author_role,author_id,client_id,body,reply_to_id,forwarded_from_id,source_saved_id,album_id) VALUES(?,?,?,?,?,?,?,?,?)',[c.id,role,authorId,clientId,text,replyTo,forwardedFrom,savedFrom,albumId]);
 await conn.query(`UPDATE support_conversations SET status='open',assigned_to=?,updated_at=UTC_TIMESTAMP(3),awaiting_reply_since=${staffId?'NULL':'COALESCE(awaiting_reply_since,UTC_TIMESTAMP(3))'} WHERE id=?`,[staffId||c.assigned_to,c.id]);
 if(staffId&&!c.assigned_to)await conn.query("INSERT INTO support_chat_audit(conversation_id,staff_id,action) VALUES(?,?,'claim')",[c.id,staffId]);
 if(attachment)await conn.query('INSERT INTO support_attachments(message_id,conversation_id,storage_key,original_name,mime_type,size_bytes,sha256) VALUES(?,?,?,?,?,?,?)',[insert.insertId,c.id,attachment.storage_key,attachment.original_name,attachment.mime_type,attachment.size_bytes,attachment.sha256]);
 if(!staffId)await enqueueSupportPush(conn,c,insert.insertId);
 const[[message]]=await conn.query(`SELECT ${messageFields()} FROM support_messages WHERE id=?`,[insert.insertId]);await conn.commit();result={message:(await decorateMessages(conn,[{...message,id:Number(message.id),can_edit:!!staffId}]))[0],conversation_id:Number(c.id),duplicate:false};userId=c.user_id==null?null:Number(c.user_id);guestId=c.guest_id==null?undefined:Number(c.guest_id);
 }catch(e){await conn.rollback();throw e}finally{conn.release();if(cloned)await discardUnreferencedFile(app.mysql,cloned)}
 clearTyping(app,{id:result.conversation_id,user_id:userId,guest_id:guestId},role);await app.supportChanged(userId,result.conversation_id);return result;
}
export async function readChat(app,conversation,role,lastId){
 const id=chatId(lastId),column=role==='user'?'user_read_id':'staff_read_id';const[[m]]=await app.mysql.query('SELECT id FROM support_messages WHERE id=? AND conversation_id=? AND author_role=?',[id,conversation.id,role==='user'?'staff':'user']);if(!m)chatFail('စာအမှတ် မမှန်ပါ။');
 const[changed]=await app.mysql.query(`UPDATE support_conversations SET ${column}=GREATEST(${column},?) WHERE id=? AND ${column}<?`,[id,conversation.id,id]);if(changed.affectedRows)await app.supportChanged(conversation.user_id,conversation.id);return{ok:true};
}
export async function listChats(app,q,staffId){
 let page=Number(q.page||1);if(!Number.isSafeInteger(page)||page<1||page>10000)chatFail('စာမျက်နှာ မမှန်ပါ။');const filter=q.filter||'open';if(!['open','resolved','all','mine','unassigned','unread','unanswered','blocked','appeals','muted','pinned','follow_up','account_review','account_banned'].includes(filter))chatFail('စာရင်းရွေးချယ်မှု မမှန်ပါ။');
 const blocked=blockedChatSQL(),where=['1=1'],p=[];if(filter==='blocked')where.push(blocked);else if(filter==='appeals')where.push("EXISTS(SELECT 1 FROM support_chat_appeals a WHERE a.conversation_id=c.id AND a.status='pending')");else if(!['all','muted','pinned','follow_up','account_review','account_banned'].includes(filter))where.push('NOT '+blocked);if(['open','resolved'].includes(filter)){where.push('c.status=?');p.push(filter)}if(filter==='mine'){where.push("c.assigned_to=? AND c.status='open'");p.push(staffId)}if(filter==='unassigned')where.push("c.assigned_to IS NULL AND c.status='open'");
 if(filter==='unanswered')where.push("c.status='open' AND c.awaiting_reply_since IS NOT NULL");
 if(filter==='unread')where.push("EXISTS(SELECT 1 FROM support_messages um WHERE um.conversation_id=c.id AND um.author_role='user' AND um.id>c.staff_read_id)");
 if(['muted','pinned','follow_up'].includes(filter))where.push('prefs.'+filter+'=1');if(filter==='account_review')where.push('COALESCE(u.account_restricted,0)>0');if(filter==='account_banned')where.push('u.access_ban IS NOT NULL');
 const search=String(q.q||'').trim().slice(0,80);if(search){where.push("(u.username LIKE ? OR c.user_id=? OR CONCAT('ဧည့်သည် #',g.id) LIKE ?)");p.push('%'+search.replace(/[\\%_]/g,'\\$&')+'%',/^\d+$/.test(search)?Number(search):0,'%'+search.replace(/[\\%_]/g,'\\$&')+'%')}
 const from='FROM support_conversations c LEFT JOIN users u ON u.user_id=c.user_id LEFT JOIN support_guests g ON g.id=c.guest_id LEFT JOIN staff_accounts s ON s.id=c.assigned_to LEFT JOIN support_chat_preferences prefs ON prefs.conversation_id=c.id AND prefs.staff_id='+chatId(staffId),w=where.join(' AND ');const[[{total}]]=await app.mysql.query(`SELECT COUNT(*) AS total ${from} WHERE ${w}`,p);const totalPages=Math.max(1,Math.ceil(Number(total)/30));page=Math.min(page,totalPages);
 const[rows]=await app.mysql.query(`SELECT c.*,COALESCE(prefs.muted,0) muted,COALESCE(prefs.pinned,0) pinned,COALESCE(prefs.follow_up,0) follow_up,prefs.updated_at preference_updated_at,u.access_ban,GREATEST(0,TIMESTAMPDIFF(SECOND,c.awaiting_reply_since,UTC_TIMESTAMP(3))) AS waiting_seconds,${displayNameSQL} AS username,COALESCE(u.language,g.language) AS language,COALESCE(u.account_restricted,0) AS account_restricted,s.name AS assigned_name,(SELECT COUNT(*) FROM support_messages m WHERE m.conversation_id=c.id AND m.author_role='user' AND m.id>c.staff_read_id) AS unread,(SELECT IF(m.deleted_at IS NOT NULL,'စာဖျက်ထားသည်',COALESCE(NULLIF(m.body,''),CONCAT('📎 ',a.original_name))) FROM support_messages m LEFT JOIN support_attachments a ON a.message_id=m.id WHERE m.conversation_id=c.id ORDER BY m.id DESC LIMIT 1) AS last_message ${from} WHERE ${w} ORDER BY ${filter==='unanswered'?'c.awaiting_reply_since ASC,c.id ASC':'COALESCE(prefs.pinned,0) DESC,c.updated_at DESC,c.id DESC'} LIMIT 30 OFFSET ?`,[...p,(page-1)*30]);
 const[[counts]]=await app.mysql.query(`SELECT (SELECT COUNT(*) FROM support_chat_preferences WHERE staff_id=${chatId(staffId)} AND muted=1) muted_count,(SELECT COUNT(*) FROM support_chat_preferences WHERE staff_id=${chatId(staffId)} AND pinned=1) pinned_count,(SELECT COUNT(*) FROM support_chat_preferences WHERE staff_id=${chatId(staffId)} AND follow_up=1) follow_up_count,(SELECT COUNT(*) FROM support_conversations q JOIN users v ON v.user_id=q.user_id WHERE COALESCE(v.account_restricted,0)>0) account_review_count,(SELECT COUNT(*) FROM support_conversations q JOIN users v ON v.user_id=q.user_id WHERE v.access_ban IS NOT NULL) account_banned_count,COUNT(*) AS all_count,SUM(NOT ${blocked} AND c.status='open') AS open_count,SUM(NOT ${blocked} AND c.status='resolved') AS resolved_count,SUM(NOT ${blocked} AND c.status='open' AND c.awaiting_reply_since IS NOT NULL) AS unanswered_count,SUM(NOT ${blocked} AND c.status='open' AND c.assigned_to=?) AS mine_count,SUM(NOT ${blocked} AND c.status='open' AND c.assigned_to IS NULL) AS unassigned_count,SUM(NOT ${blocked} AND EXISTS(SELECT 1 FROM support_messages um WHERE um.conversation_id=c.id AND um.author_role='user' AND um.id>c.staff_read_id)) AS unread_conversations,(SELECT COUNT(*) FROM support_messages m JOIN support_conversations a ON a.id=m.conversation_id WHERE m.author_role='user' AND m.id>a.staff_read_id AND NOT ${blockedChatSQL('a')}) AS unread_count,(SELECT COALESCE(MAX(m.id),0) FROM support_messages m JOIN support_conversations x ON x.id=m.conversation_id WHERE m.author_role='user' AND NOT ${blockedChatSQL('x')}) AS latest_user_message_id,(SELECT COALESCE(MAX(m.id),0) FROM support_messages m JOIN support_conversations x ON x.id=m.conversation_id WHERE m.author_role='user' AND NOT ${blockedChatSQL('x')} AND NOT EXISTS(SELECT 1 FROM support_chat_preferences pref WHERE pref.staff_id=${chatId(staffId)} AND pref.conversation_id=x.id AND pref.muted=1)) latest_audible_message_id,SUM(${blocked}) AS blocked_count,(SELECT COUNT(DISTINCT conversation_id) FROM support_chat_appeals WHERE status='pending') AS appeals_count FROM support_conversations c`,[staffId]);
 return{data:rows.map(r=>({...shape(r),access_ban:accessState(r),muted:!!r.muted,pinned:!!r.pinned,follow_up:!!r.follow_up,last_message:r.last_message?.slice(0,140)})),total:Number(total),page,total_pages:totalPages,counts:Object.fromEntries(Object.entries(counts).map(([k,v])=>[k,Number(v||0)]))};
}
export async function searchChat(app,conversation,query={}){
 if(!conversation)chatFail('စကားဝိုင်း ရှာမတွေ့ပါ။',404);
 const text=typeof query.q==='string'?query.q.trim():'';
 if(!text||[...text].length>100)chatFail('ရှာဖွေမည့် စာသားကို စာလုံးရေ 100 အတွင်း ရေးပေးပါ။');
 const before=query.before?chatId(query.before):null,pattern='%'+text.replace(/[=%_]/g,'=$&')+'%';
 const from="FROM support_messages m LEFT JOIN support_attachments a ON a.message_id=m.id WHERE m.conversation_id=? AND m.deleted_at IS NULL AND (m.body LIKE ? ESCAPE '=' OR a.original_name LIKE ? ESCAPE '=')",params=[conversation.id,pattern,pattern];
 const[[{total}]]=await app.mysql.query('SELECT COUNT(*) total '+from,params);
 const[rows]=await app.mysql.query('SELECT '+messageFields('m.')+' '+from+(before?' AND m.id<?':'')+' ORDER BY m.id DESC LIMIT 21',[...params,...(before?[before]:[])]);
 const messages=await decorateMessages(app.mysql,rows.slice(0,20).map(m=>({...m,id:Number(m.id)})));
 return{messages,total:Number(total),has_more:rows.length>20,next_before:messages.at(-1)?.id||null};
}
export async function chatAssignment(app,id,staffId,action){
 if(!['claim','release','resolve'].includes(action))chatFail('လုပ်ဆောင်ချက် မမှန်ပါ။');const conn=await app.mysql.getConnection();let c;
 try{await conn.beginTransaction();const[[r]]=await conn.query('SELECT * FROM support_conversations WHERE id=? FOR UPDATE',[chatId(id)]);if(!r)chatFail('စကားဝိုင်း ရှာမတွေ့ပါ။',404);c=r;if(c.assigned_to&&Number(c.assigned_to)!==staffId)chatFail('အခြားဝန်ထမ်း ကိုင်တွယ်နေပါသည်။',409);if(action!=='claim'&&Number(c.assigned_to)!==staffId)chatFail('မိမိကိုင်တွယ်ထားသော စကားဝိုင်းအတွက်သာ ဖြစ်သည်။',409);
 if(action==='claim')await conn.query("UPDATE support_conversations SET assigned_to=?,status='open' WHERE id=?",[staffId,id]);else await conn.query(`UPDATE support_conversations SET assigned_to=NULL${action==='resolve'?",status='resolved',awaiting_reply_since=NULL":''} WHERE id=?`,[id]);
 await conn.query('INSERT INTO support_chat_audit(conversation_id,staff_id,action) VALUES(?,?,?)',[id,staffId,action]);await conn.commit();
 }catch(e){await conn.rollback();throw e}finally{conn.release()}
 await app.supportChanged(c.user_id,Number(id));return{ok:true};
}
