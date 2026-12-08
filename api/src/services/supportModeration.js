import {createHash} from 'node:crypto';
const fail=(message,statusCode=400,code)=>{throw Object.assign(Error(message),{statusCode,code})};
const active="m.active=1 AND (m.expires_at IS NULL OR m.expires_at>UTC_TIMESTAMP(3))";
export const blockedChatSQL=(alias='c')=>`EXISTS(SELECT 1 FROM support_chat_moderation m WHERE (${alias}.id=m.conversation_id OR (${alias}.guest_id IS NOT NULL AND EXISTS(SELECT 1 FROM support_chat_browser_blocks b WHERE b.conversation_id=m.conversation_id AND b.browser_hash=${alias}.last_browser_hash))) AND ${active})`;
export const moderationReasons={general:{label:'စာပို့ခွင့်ပိတ်ခြင်း',my:'ဖောက်သည်ဝန်ဆောင်မှုထံ စာပို့ခွင့်ကို ပိတ်ထားပါသည်။ ငွေသွင်း / ငွေထုတ်ကိစ္စရှိပါက အောက်တွင် ပြန်လည်စစ်ဆေးရန် တောင်းဆိုနိုင်ပါသည်။',ch:'您向客服发送消息的权限已被关闭。如涉及充值或提现问题，可在下方申请复核。'},abuse:{label:'ဆဲဆိုခြင်း / စော်ကားခြင်း',my:'ဆဲဆိုခြင်း သို့မဟုတ် စော်ကားသောစာများကြောင့် စာပို့ခွင့်ကို ကန့်သတ်ထားပါသည်။',ch:'因发送辱骂或侮辱性内容，您的聊天发送权限已被限制。'},spam:{label:'စာအကြိမ်များစွာ ထပ်ပို့ခြင်း',my:'စာများကို အကြိမ်များစွာ ထပ်ပို့နေခြင်းကြောင့် စာပို့ခွင့်ကို ကန့်သတ်ထားပါသည်။',ch:'因反复发送垃圾消息，您的聊天发送权限已被限制。'},threat:{label:'ခြိမ်းခြောက်ခြင်း / မသင့်လျော်သောဖိုင်',my:'ခြိမ်းခြောက်သောစာ သို့မဟုတ် မသင့်လျော်သောဖိုင်များကြောင့် စာပို့ခွင့်ကို ကန့်သတ်ထားပါသည်။',ch:'因发送威胁性内容或不当文件，您的聊天发送权限已被限制。'}};
export async function ensureSupportModeration(db){
 const[columns]=await db.query('SHOW COLUMNS FROM support_conversations');if(!columns.some(x=>x.Field==='last_browser_hash'))await db.query('ALTER TABLE support_conversations ADD last_browser_hash CHAR(64) NULL');
 for(const sql of [
 `CREATE TABLE IF NOT EXISTS support_chat_moderation(conversation_id BIGINT UNSIGNED PRIMARY KEY,active TINYINT NOT NULL DEFAULT 0,version BIGINT UNSIGNED NOT NULL DEFAULT 0,reason_key VARCHAR(30) NULL,reason_my VARCHAR(1000) NULL,reason_ch VARCHAR(1000) NULL,private_note VARCHAR(1000) NULL,expires_at DATETIME(3) NULL,actor VARCHAR(100) NULL,updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),INDEX(active,expires_at)) ENGINE=InnoDB`,
 `CREATE TABLE IF NOT EXISTS support_chat_browser_blocks(browser_hash CHAR(64) PRIMARY KEY,conversation_id BIGINT UNSIGNED NOT NULL,INDEX(conversation_id)) ENGINE=InnoDB`,
 `CREATE TABLE IF NOT EXISTS support_moderation_operations(actor VARCHAR(100) NOT NULL,operation_id VARCHAR(80) NOT NULL,fingerprint CHAR(64) NOT NULL,response JSON NOT NULL,PRIMARY KEY(actor,operation_id)) ENGINE=InnoDB`,
 `CREATE TABLE IF NOT EXISTS support_moderation_audit(id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,conversation_id BIGINT UNSIGNED NOT NULL,actor VARCHAR(100) NOT NULL,action VARCHAR(30) NOT NULL,detail JSON NOT NULL,created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),INDEX(conversation_id,id)) ENGINE=InnoDB`,
 `CREATE TABLE IF NOT EXISTS support_chat_appeals(id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,conversation_id BIGINT UNSIGNED NOT NULL,policy_version BIGINT UNSIGNED NOT NULL,requester_key VARCHAR(80) NOT NULL,reason_key VARCHAR(20) NOT NULL,status VARCHAR(20) NOT NULL DEFAULT 'pending',reviewed_by VARCHAR(100) NULL,created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),reviewed_at DATETIME(3) NULL,UNIQUE KEY appeal_once(conversation_id,policy_version,requester_key),INDEX(status,conversation_id)) ENGINE=InnoDB`
 ])await db.query(sql);
}
export async function chatRestriction(db,{conversation,guestId,browserHash},lock=false){
 if(!conversation&&!guestId)return null;
 guestId=guestId||conversation?.guest_id;const hash=browserHash||conversation?.last_browser_hash;
 const[rows]=await db.query(`SELECT m.* FROM support_chat_moderation m WHERE (m.conversation_id=? ${guestId&&hash?'OR m.conversation_id=(SELECT b.conversation_id FROM support_chat_browser_blocks b WHERE b.browser_hash=?)':''}) AND ${active} ORDER BY (m.expires_at IS NULL) DESC,m.expires_at DESC LIMIT 1${lock?' FOR UPDATE':''}`,[conversation?.id||0,...(guestId&&hash?[hash]:[])]);return rows[0]||null;
}
export async function assertChatAllowed(db,args,lock=false){if(await chatRestriction(db,args,lock))fail('စာပို့ခွင့်ကို ကန့်သတ်ထားပါသည်။ ပြန်လည်စစ်ဆေးရန် တောင်းဆိုနိုင်ပါသည်။',403,'support_chat_restricted')}
const publicPolicy=r=>r?{active:true,source_id:Number(r.conversation_id),version:Number(r.version),my:r.reason_my,ch:r.reason_ch,expires_at:r.expires_at}:null;
export async function moderationView(db,args,staff=false){
 const r=await chatRestriction(db,args),key=args.requesterKey;
 if(!r&&!staff)return null;
 const source=r?.conversation_id||args.conversation?.id;if(!source)return null;
 const[[stored]]=r?[ [r] ]:await db.query('SELECT * FROM support_chat_moderation WHERE conversation_id=?',[source]);
 if(staff){const[history]=await db.query('SELECT id,actor,action,detail,created_at FROM support_moderation_audit WHERE conversation_id=? ORDER BY id DESC LIMIT 30',[source]);const[appeals]=await db.query("SELECT id,reason_key,status,created_at,reviewed_at FROM support_chat_appeals WHERE conversation_id=? ORDER BY id DESC LIMIT 20",[source]);return{...(publicPolicy(r)||{active:false,source_id:Number(source),version:Number(stored?.version||0)}),private_note:stored?.private_note||'',reason_key:stored?.reason_key,can_block_browser:!!args.conversation?.last_browser_hash,browser_blocked:!!(await db.query('SELECT 1 FROM support_chat_browser_blocks WHERE conversation_id=? LIMIT 1',[source]))[0].length,history,appeals}}
 const[[appeal]]=key?await db.query(`SELECT id,status,created_at FROM support_chat_appeals WHERE requester_key=? AND ((conversation_id=? AND policy_version=?) OR status='pending' OR created_at>DATE_SUB(UTC_TIMESTAMP(3),INTERVAL 24 HOUR)) ORDER BY id DESC LIMIT 1`,[key,source,r.version]):[[]];
 return{...publicPolicy(r),appeal:appeal||null};
}
export async function moderateChat(app,id,actor,body){
 id=Number(id);if(!Number.isSafeInteger(id)||id<1)fail('စကားဝိုင်း မတွေ့ပါ။',404);
 const {action,operation_id:nonce,expected_version:expected}=body||{};
 if(!['block','release','appeal-reject'].includes(action)||!/^[-\w]{12,80}$/.test(nonce||'')||!Number.isSafeInteger(expected)||expected<0)fail('လုပ်ဆောင်ချက်နှင့် နောက်ဆုံးအခြေအနေကို ပြန်စစ်ပေးပါ။');
 const fingerprint=createHash('sha256').update(JSON.stringify({id,...body})).digest('hex'),conn=await app.mysql.getConnection();let c,result;
 try{const[[old]]=await conn.query('SELECT fingerprint,response FROM support_moderation_operations WHERE actor=? AND operation_id=?',[actor,nonce]);if(old){if(old.fingerprint!==fingerprint)fail('လုပ်ဆောင်မှုအမှတ်ကို ပြန်သုံးမရပါ။',409);await conn.commit();return typeof old.response==='string'?JSON.parse(old.response):old.response}
 await conn.beginTransaction();
 const[[row]]=await conn.query('SELECT * FROM support_conversations WHERE id=? FOR UPDATE',[id]);if(!row)fail('စကားဝိုင်း မတွေ့ပါ။',404);c=row;
 const[[replay]]=await conn.query('SELECT fingerprint,response FROM support_moderation_operations WHERE actor=? AND operation_id=?',[actor,nonce]);if(replay){if(replay.fingerprint!==fingerprint)fail('လုပ်ဆောင်မှုအမှတ်ကို ပြန်သုံးမရပါ။',409);await conn.commit();return typeof replay.response==='string'?JSON.parse(replay.response):replay.response}
 await conn.query('INSERT IGNORE INTO support_chat_moderation(conversation_id) VALUES(?)',[id]);const[[prior]]=await conn.query('SELECT * FROM support_chat_moderation WHERE conversation_id=? FOR UPDATE',[id]);
 if(Number(prior.version)!==expected)fail('ကန့်သတ်ချက် ပြောင်းသွားပါပြီ။ နောက်ဆုံးအခြေအနေ ပြန်ဖတ်ပေးပါ။',409);
 const note=String(body.private_note||'').trim();if([...note].length>1000)fail('ဝန်ထမ်းမှတ်စုကို စာလုံးရေ 1000 အတွင်း ဖြည့်ပေးပါ။');
 let detail={note,previous_version:expected};
 if(action==='block'){
 const reasonKey=body.quick_block===true?'general':body.reason_key,duration=body.quick_block===true?'permanent':body.duration,reason=moderationReasons[reasonKey],hours={hour:1,day:24,week:168,permanent:0}[duration];if(!reason||hours===undefined||duration==='permanent'&&body.confirm_permanent!==true)fail('အကြောင်းရင်းနှင့် အချိန်ကာလကို ရွေးပေးပါ။ အမြဲပိတ်ရန် ထပ်မံအတည်ပြုပါ။');
 if(body.block_browser&&(!c.guest_id||!c.last_browser_hash))fail('ဤဧည့်သည်၏ browser ကို မတွေ့သေးပါ။');
 const expires=hours?new Date(Date.now()+hours*3600000):null;
 await conn.query('UPDATE support_chat_moderation SET active=1,version=version+1,reason_key=?,reason_my=?,reason_ch=?,private_note=?,expires_at=?,actor=?,updated_at=UTC_TIMESTAMP(3) WHERE conversation_id=?',[reasonKey,reason.my,reason.ch,note,expires,actor,id]);
 await conn.query('DELETE FROM support_chat_browser_blocks WHERE conversation_id=?',[id]);if(body.block_browser)await conn.query('INSERT INTO support_chat_browser_blocks(browser_hash,conversation_id) VALUES(?,?) ON DUPLICATE KEY UPDATE conversation_id=VALUES(conversation_id)',[c.last_browser_hash,id]);
 await conn.query("UPDATE support_conversations SET awaiting_reply_since=NULL,staff_read_id=GREATEST(staff_read_id,(SELECT COALESCE(MAX(id),0) FROM support_messages WHERE conversation_id=? AND author_role='user')) WHERE id=?",[id,id]);
 await conn.query("UPDATE support_push_delivery SET state='cancelled' WHERE conversation_id=? AND state IN ('pending','sending')",[id]);
 detail={...detail,reason_key:reasonKey,duration,block_browser:!!body.block_browser,expires_at:expires};
 }else{
 if(action==='release'){await conn.query('UPDATE support_chat_moderation SET active=0,version=version+1,private_note=?,actor=?,updated_at=UTC_TIMESTAMP(3) WHERE conversation_id=?',[note,actor,id]);await conn.query('DELETE FROM support_chat_browser_blocks WHERE conversation_id=?',[id])}
 const appealId=Number(body.appeal_id);if(action==='appeal-reject'&&(!Number.isSafeInteger(appealId)||appealId<1))fail('ပြန်လည်စစ်ဆေးရန် တောင်းဆိုချက်ကို ရွေးပေးပါ။');
 await conn.query(`UPDATE support_chat_appeals SET status=?,reviewed_by=?,reviewed_at=UTC_TIMESTAMP(3) WHERE conversation_id=? AND status='pending'${action==='appeal-reject'?' AND id=?':''}`,[action==='release'?'accepted':'rejected',actor,id,...(action==='appeal-reject'?[appealId]:[])]);
 }
 await conn.query('INSERT INTO support_moderation_audit(conversation_id,actor,action,detail) VALUES(?,?,?,?)',[id,actor,action,JSON.stringify(detail)]);result={ok:true,version:expected+(action==='appeal-reject'?0:1)};
 await conn.query('INSERT INTO support_moderation_operations(actor,operation_id,fingerprint,response) VALUES(?,?,?,?)',[actor,nonce,fingerprint,JSON.stringify(result)]);await conn.commit();
 }catch(e){await conn.rollback();throw e}finally{conn.release()}
 await app.supportChanged(c.user_id,id);return result;
}
export async function appealChat(app,args,body){
 if(!['chat_access','deposit','withdraw'].includes(body?.reason_key))fail('ပြန်လည်စစ်ဆေးလိုသည့် အကြောင်းအရာကို ရွေးပေးပါ။');
 if(Object.keys(body).some(k=>k!=='reason_key'))fail('ရွေးချယ်ထားသော အကြောင်းအရာသာ ပို့နိုင်ပါသည်။');
 const conn=await app.mysql.getConnection();let policy;
 try{await conn.beginTransaction();policy=await chatRestriction(conn,args,true);if(!policy)fail('လက်ရှိ စာပို့ခွင့် ကန့်သတ်ထားခြင်း မရှိပါ။',409);
 const[[old]]=await conn.query('SELECT id,status FROM support_chat_appeals WHERE requester_key=? AND (status=\'pending\' OR created_at>DATE_SUB(UTC_TIMESTAMP(3),INTERVAL 24 HOUR)) ORDER BY id DESC LIMIT 1',[args.requesterKey]);if(old){await conn.commit();return{ok:true,appeal:old}}
 await conn.query('INSERT INTO support_chat_appeals(conversation_id,policy_version,requester_key,reason_key) VALUES(?,?,?,?)',[policy.conversation_id,policy.version,args.requesterKey,body.reason_key]);await conn.commit();
 }catch(e){await conn.rollback();throw e}finally{conn.release()}
 await app.supportChanged(args.conversation?.user_id,Number(policy.conversation_id));return{ok:true};
}
