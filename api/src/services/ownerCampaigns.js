import {staffActionText,STAFF_ACTION_DEFAULTS} from './staffActionText.js';
import {USER_PUSH_BRANDING} from '../../../shared/pushBranding.js';
import {createHash} from 'node:crypto';
import {ownerUserScope,ownerInteger,ownerChoice,ownerRange} from './ownerAnalytics.js';
import {dateToDbStr} from '../lib/time.js';
import {enqueueUserPush} from './pushDelivery.js';
import {pageOf,pageResult,idOf} from './financeData.js';
import {campaignActions} from '../../../shared/ownerCampaigns.js';

const campaignTime=value=>dateToDbStr(value)+'.'+String(value.getUTCMilliseconds()).padStart(3,'0');
const fail=(detail,statusCode=400)=>{throw Object.assign(Error(detail),{statusCode})};
export const campaignDestinations=Object.keys(campaignActions);
const readJson=value=>typeof value==='string'?JSON.parse(value):value;
function text(value,max,required=true){if(typeof value!=='string'||value.trim().length>max||required&&!value.trim())fail('မြန်မာ/တရုတ်စာသားနှင့် အကြောင်းအရင်းကို သတ်မှတ်အရှည်အတွင်း ဖြည့်ပေးပါ။');return value.trim()}
function canonical(value){if(Array.isArray(value))return value.map(canonical);if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])]));return value}
export function campaignPayload(body,now=new Date()){
 const kind=ownerChoice(body.kind,['notification','bonus'],'notification'),key=body.client_request_id;
 if(typeof key!=='string'||!/^[-A-Za-z0-9]{16,64}$/.test(key))fail('မူလတောင်းဆိုချက်အမှတ်ကို ပြန်စစ်ပေးပါ။');
 const selection=body.selection;if(!selection||!['ids','filters'].includes(selection.mode))fail('လက်ခံမည့်ကစားသူများကို အရင်ရွေးပေးပါ။');
 let audience;
 if(selection.mode==='ids'){
  if(!Array.isArray(selection.ids)||!selection.ids.length||selection.ids.length>10000)fail('ကစားသူ 1–10,000 ယောက်အတွင်း ရွေးပေးပါ။');
  const ids=[...new Set(selection.ids.map(idOf))].sort((a,b)=>a-b);audience={mode:'ids',ids};
 }else{
  if(!selection.filters||typeof selection.filters!=='object'||Array.isArray(selection.filters))fail('စစ်ထုတ်မှုကို ပြန်ရွေးပေးပါ။');
  const allowed=new Set(['from','to','as_of','q','account_state','pending_type','alert_state','risk_type','agent','language','vip','activity','inactive_days','win_state','balance_min','balance_max','deposit_min','deposit_max','net_min','net_max','registered_from','registered_to','referrer_id','referral_level','funding']);
  const filters={};for(const[k,v]of Object.entries(selection.filters))if(allowed.has(k)){if(typeof v!=='string'&&typeof v!=='number')fail('စစ်ထုတ်မှုကို ပြန်ရွေးပေးပါ။');filters[k]=String(v)}audience={mode:'filters',filters:canonical(filters)};
 }
 const amount=kind==='bonus'?ownerInteger(body.amount,{min:1,max:Number.MAX_SAFE_INTEGER}):null;if(kind==='bonus'&&amount===null)fail('ပေးမည့်ဆုကြေးပမာဏကို ကိန်းပြည့်ဖြင့် ဖြည့်ပေးပါ။');
 const scheduled=body.scheduled_at?new Date(body.scheduled_at):null;
 if(body.scheduled_at&&(typeof body.scheduled_at!=='string'||!/(?:Z|[+-]\d{2}:\d{2})$/.test(body.scheduled_at)))fail('ပို့မည့်အချိန်ကို အချိန်ဇုန်နှင့်တကွ ပြန်ရွေးပေးပါ။');
 if(body.scheduled_at&&(!/^\d{4}-\d{2}-\d{2}/.test(body.scheduled_at)||!Number.isFinite(Date.parse(body.scheduled_at.slice(0,10)))||new Date(body.scheduled_at.slice(0,10)).toISOString().slice(0,10)!==body.scheduled_at.slice(0,10)))fail('ပို့မည့်ရက်ကို ပြန်စစ်ပေးပါ။');
 if(scheduled&&(!Number.isFinite(scheduled.getTime())||scheduled.getTime()<now.getTime()-60000||scheduled.getTime()>now.getTime()+366*86400000))fail('ပို့မည့်အချိန်ကို ယခုမှ 366 ရက်အတွင်း ရွေးပေးပါ။');
 const url=body.url||'';if(!campaignDestinations.includes(url))fail('အသိပေးစာမှ သွားမည့်နေရာကို ပြန်ရွေးပေးပါ။');
 const payload={kind,title_my:text(body.title_my,200),title_ch:text(body.title_ch,200),body_my:text(body.body_my,2000),body_ch:text(body.body_ch,2000),reason:staffActionText(body.reason,STAFF_ACTION_DEFAULTS['campaign_'+kind]),amount,url,scheduled_at:scheduled?.toISOString()||null};
 if(body.budget!==undefined&&body.budget!==''){if(kind!=='bonus')fail('ဆုကြေးပေးပို့မှုအတွက်သာ Budget သတ်မှတ်နိုင်ပါသည်။');payload.budget=ownerInteger(body.budget,{min:1,max:Number.MAX_SAFE_INTEGER})}
 if(body.cooldown_hours!==undefined&&body.cooldown_hours!=='')payload.cooldown_hours=ownerInteger(body.cooldown_hours,{min:0,max:8760});
 return {key,payload,selection:audience,fingerprint:createHash('sha256').update(JSON.stringify(canonical({payload,selection:audience}))).digest('hex')};
}
export async function ensureOwnerCampaigns(db){
 await db.query(`CREATE TABLE IF NOT EXISTS owner_campaigns(id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,creator_id BIGINT UNSIGNED NOT NULL,client_request_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,fingerprint CHAR(64) NOT NULL,kind VARCHAR(20) NOT NULL,payload JSON NOT NULL,selection JSON NOT NULL,state VARCHAR(20) NOT NULL DEFAULT 'draft',version INT UNSIGNED NOT NULL DEFAULT 1,target_count INT UNSIGNED NOT NULL DEFAULT 0,scheduled_at DATETIME(3) NULL,draft_expires_at DATETIME(3) NOT NULL,started_at DATETIME(3) NULL,completed_at DATETIME(3) NULL,cancel_reason VARCHAR(1000) NULL,created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),UNIQUE KEY owner_campaign_identity(creator_id,client_request_id),KEY owner_campaign_due(state,scheduled_at,id)) ENGINE=InnoDB`);
 await db.query(`CREATE TABLE IF NOT EXISTS owner_campaign_recipients(campaign_id BIGINT UNSIGNED NOT NULL,user_id BIGINT UNSIGNED NOT NULL,username VARCHAR(150) NOT NULL,state VARCHAR(20) NOT NULL DEFAULT 'pending',attempts INT UNSIGNED NOT NULL DEFAULT 0,last_error VARCHAR(100) NULL,notification_id BIGINT UNSIGNED NULL,bonus_id BIGINT UNSIGNED NULL,event_key VARCHAR(190) NULL,completed_at DATETIME(3) NULL,PRIMARY KEY(campaign_id,user_id),KEY owner_campaign_pending(campaign_id,state,user_id),KEY owner_campaign_user(user_id,campaign_id)) ENGINE=InnoDB`);
 const[[index]]=await db.query("SELECT COUNT(*) n FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='owner_campaign_recipients' AND INDEX_NAME='owner_campaign_bonus'");if(!Number(index.n))await db.query('ALTER TABLE owner_campaign_recipients ADD INDEX owner_campaign_bonus(bonus_id)');
 await db.query(`CREATE TABLE IF NOT EXISTS owner_notification_meta(notification_id BIGINT UNSIGNED PRIMARY KEY,campaign_id BIGINT UNSIGNED NULL,title_my VARCHAR(200) NULL,title_ch VARCHAR(200) NULL,action_url VARCHAR(255) NULL,KEY owner_notification_campaign(campaign_id,notification_id)) ENGINE=InnoDB`);
}
const audit=(conn,actor,action,id,detail)=>conn.query("INSERT INTO admin_audit_log(admin_id,action,target_type,target_id,detail) VALUES(?,?,'campaign',?,?)",[actor,action,String(id),JSON.stringify(detail)]);
export async function campaignPreview(app,actor,body){
 const n=campaignPayload(body),conn=await app.mysql.getConnection();let campaignId;
 try{
  await conn.beginTransaction();const[insert]=await conn.query(`INSERT INTO owner_campaigns(creator_id,client_request_id,fingerprint,kind,payload,selection,draft_expires_at) VALUES(?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id)`,[actor,n.key,n.fingerprint,n.payload.kind,JSON.stringify(n.payload),JSON.stringify(n.selection),campaignTime(new Date(Date.now()+15*60000))]);
  campaignId=Number(insert.insertId);const[[existing]]=await conn.query('SELECT * FROM owner_campaigns WHERE id=? FOR UPDATE',[campaignId]);
  if(existing.fingerprint!==n.fingerprint)fail('မူလတောင်းဆိုချက်နှင့် စာသား သို့မဟုတ် ပမာဏ မတူပါ။ မူလတောင်းဆိုချက်ကို အရင်ပြန်စစ်ပေးပါ။',409);
  if(Number(existing.target_count)>0||existing.state!=='draft'){await conn.commit();return campaignDetail(app,campaignId)}
  let users;
  if(n.selection.mode==='ids'){
   [users]=await conn.query("SELECT user_id,username FROM users WHERE role='user' AND user_id IN ("+n.selection.ids.map(()=>'?').join(',')+') ORDER BY user_id',n.selection.ids);
   if(users.length!==n.selection.ids.length)fail('ရွေးထားသောကစားသူအချို့ မရှိတော့ပါ။ စာရင်းကို ပြန်ရွေးပေးပါ။',409);
  }else{const scope=ownerUserScope(app,n.selection.filters);[users]=await conn.query(`SELECT u.user_id,u.username ${scope.sql} ORDER BY u.user_id LIMIT 10001`,scope.params)}
  if(!users.length)fail('ရွေးထားသောအုပ်စုတွင် ကစားသူမရှိပါ။ စစ်ထုတ်မှုကို ပြန်ရွေးပေးပါ။');if(users.length>10000)fail('တစ်ကြိမ်လျှင် ကစားသူ 10,000 အထိသာ ရွေးနိုင်ပါတယ်။ စစ်ထုတ်မှုကို ထပ်ရွေးပေးပါ။');
  if(n.payload.budget!=null&&BigInt(n.payload.amount)*BigInt(users.length)>BigInt(n.payload.budget))fail('ရွေးထားသောသူအားလုံးအတွက် ဆုကြေးသည် Budget ထက်ကျော်နေပါသည်။ ပမာဏ သို့မဟုတ် လက်ခံသူကို လျှော့ပေးပါ။');
  if(n.payload.amount!==null&&!Number.isSafeInteger(n.payload.amount*users.length))fail('စုစုပေါင်းဆုကြေးပမာဏ အလွန်များနေပါသည်။ ပမာဏ သို့မဟုတ် ကစားသူအရေအတွက် လျှော့ပေးပါ။');
  for(let start=0;start<users.length;start+=500){const batch=users.slice(start,start+500);await conn.query('INSERT INTO owner_campaign_recipients(campaign_id,user_id,username) VALUES '+batch.map(()=>'(?,?,?)').join(','),batch.flatMap(u=>[campaignId,u.user_id,u.username]))}
  await conn.query('UPDATE owner_campaigns SET target_count=? WHERE id=?',[users.length,campaignId]);await audit(conn,actor,'campaign_preview',campaignId,{kind:n.payload.kind,count:users.length,total_amount:n.payload.amount===null?null:n.payload.amount*users.length});await conn.commit();return campaignDetail(app,campaignId);
 }catch(error){await conn.rollback();throw error}finally{conn.release()}
}
function campaignShape(row){const payload=readJson(row.payload),selection=readJson(row.selection);return {...row,payload,selection:selection.mode==='ids'?{mode:'ids',count:Number(row.target_count)}:selection,target_count:Number(row.target_count),version:Number(row.version),total_amount:payload.amount===null?null:payload.amount*Number(row.target_count)}}
export async function campaignDetail(app,id,q={}){
 id=idOf(id);const[[row]]=await app.mysql.query('SELECT c.*,a.name creator_name FROM owner_campaigns c LEFT JOIN admin_users a ON a.id=c.creator_id WHERE c.id=?',[id]);if(!row)fail('ပို့ထားသောတောင်းဆိုချက် မတွေ့ပါ။',404);
 const{page,limit,offset}=pageOf(q),[[summary]]=await app.mysql.query(`SELECT COUNT(*) total,COALESCE(SUM(r.state='processed'),0) processed,COALESCE(SUM(r.state='pending'),0) pending,COALESCE(SUM(r.state='failed'),0) failed,COALESCE(SUM(r.state='skipped'),0) skipped,COALESCE(SUM(r.state='cancelled'),0) cancelled,COALESCE(SUM(n.is_seen=1),0) seen FROM owner_campaign_recipients r LEFT JOIN notifications n ON n.id=r.notification_id AND n.user_id=r.user_id WHERE r.campaign_id=?`,[id]);
 const[[claims]]=await app.mysql.query("SELECT COALESCE(SUM(b.amount),0) issued_amount,COALESCE(SUM(IF(b.status IN ('claimed','credited'),b.amount,0)),0) claimed_amount,COALESCE(SUM(b.status IN ('claimed','credited')),0) claimed_count,COALESCE(SUM(IF(b.status='pending',b.amount,0)),0) unclaimed_amount FROM owner_campaign_recipients r JOIN bonuses b ON b.id=r.bonus_id WHERE r.campaign_id=?",[id]);Object.assign(summary,claims);
 const[[outcomes]]=await app.mysql.query(`SELECT COUNT(*) delivered,SUM(r.completed_at<=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 7 DAY)) mature_7,SUM(r.completed_at<=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 30 DAY)) mature_30,SUM(EXISTS(SELECT 1 FROM owner_activity_daily a WHERE a.user_id=r.user_id AND a.first_seen_at>r.completed_at AND a.first_seen_at<DATE_ADD(r.completed_at,INTERVAL 7 DAY))) returned_7,SUM(EXISTS(SELECT 1 FROM owner_activity_daily a WHERE a.user_id=r.user_id AND a.first_seen_at>r.completed_at AND a.first_seen_at<DATE_ADD(r.completed_at,INTERVAL 30 DAY))) returned_30,SUM(EXISTS(SELECT 1 FROM recharge_requests d WHERE d.user_id=r.user_id AND d.status='completed' AND d.updated_at>=r.completed_at AND d.updated_at<DATE_ADD(r.completed_at,INTERVAL 7 DAY))) deposited_7 FROM owner_campaign_recipients r WHERE r.campaign_id=? AND r.state='processed'`,[id]);
 const[recipients]=await app.mysql.query(`SELECT r.*,n.is_seen,(SELECT COUNT(*) FROM push_delivery p WHERE p.event_key=r.event_key AND p.user_id=r.user_id) push_devices,(SELECT COUNT(*) FROM push_delivery p WHERE p.event_key=r.event_key AND p.user_id=r.user_id AND p.state='sent') push_accepted,(SELECT COUNT(*) FROM push_delivery p WHERE p.event_key=r.event_key AND p.user_id=r.user_id AND p.state IN ('failed','expired')) push_failed FROM owner_campaign_recipients r LEFT JOIN notifications n ON n.id=r.notification_id AND n.user_id=r.user_id WHERE r.campaign_id=? ORDER BY r.user_id LIMIT ? OFFSET ?`,[id,limit,offset]);
 return {outcomes, campaign:campaignShape(row),summary:Object.fromEntries(Object.entries(summary).map(([k,v])=>[k,Number(v||0)])),recipients:pageResult(recipients,summary.total,page,limit),automation_enabled:process.env.USER_AUTOMATION!=='off'};
}
export async function campaignList(app,q={}){
 const{page,limit,offset}=pageOf(q),where=['1=1'],params=[];
 const state=ownerChoice(q.state,['all','draft','scheduled','running','completed','partial','cancelled','expired'],'all'),kind=ownerChoice(q.kind,['all','notification','bonus'],'all');
 if(state!=='all'){where.push('c.state=?');params.push(state)}if(kind!=='all'){where.push('c.kind=?');params.push(kind)}
 if(q.from||q.to){const r=ownerRange(q);where.push('c.created_at>=? AND c.created_at<?');params.push(r.from,r.until)}
 if(q.q){where.push("(JSON_UNQUOTE(JSON_EXTRACT(c.payload,'$.title_my')) LIKE ? OR c.id=?)");params.push('%'+String(q.q).slice(0,100)+'%',/^\d+$/.test(q.q)?Number(q.q):0)}
 const[[{total}]]=await app.mysql.query('SELECT COUNT(*) total FROM owner_campaigns c WHERE '+where.join(' AND '),params);
 const[rows]=await app.mysql.query(`SELECT c.id,c.creator_id,c.kind,c.state,c.version,c.target_count,c.scheduled_at,c.created_at,c.completed_at,JSON_OBJECT('title_my',JSON_EXTRACT(c.payload,'$.title_my'),'title_ch',JSON_EXTRACT(c.payload,'$.title_ch'),'amount',JSON_EXTRACT(c.payload,'$.amount'),'scheduled_at',JSON_EXTRACT(c.payload,'$.scheduled_at')) payload,JSON_OBJECT('mode',JSON_EXTRACT(c.selection,'$.mode')) selection,a.name creator_name,(SELECT COUNT(*) FROM owner_campaign_recipients r WHERE r.campaign_id=c.id AND r.state='processed') processed,(SELECT COUNT(*) FROM owner_campaign_recipients r WHERE r.campaign_id=c.id AND r.state='failed') failed FROM owner_campaigns c LEFT JOIN admin_users a ON a.id=c.creator_id WHERE ${where.join(' AND ')} ORDER BY c.id DESC LIMIT ? OFFSET ?`,[...params,limit,offset]);return {...pageResult(rows.map(campaignShape),total,page,limit),automation_enabled:process.env.USER_AUTOMATION!=='off'};
}
export async function campaignAction(app,actor,id,action,body={}){
 id=idOf(id);const conn=await app.mysql.getConnection();
 try{await conn.beginTransaction();const[[row]]=await conn.query('SELECT * FROM owner_campaigns WHERE id=? FOR UPDATE',[id]);if(!row)fail('တောင်းဆိုချက် မတွေ့ပါ။',404);
  if(action==='start'){
   if(String(row.creator_id)!==String(actor)||body.client_request_id!==row.client_request_id)fail('မူကြမ်းဖန်တီးထားသော အကောင့်နှင့် တောင်းဆိုချက်ကို ပြန်စစ်ပေးပါ။',403);
   if(['scheduled','running','completed','partial'].includes(row.state)){await conn.commit();return campaignDetail(app,id)}
   if(row.state!=='draft'||new Date(row.draft_expires_at).getTime()<Date.now())fail('မူကြမ်းအချိန် ကုန်သွားပါပြီ။ လက်ခံသူစာရင်းကို အသစ်ပြန်စစ်ပေးပါ။',409);
   if(body.expected_version!==Number(row.version))fail('မူကြမ်း ပြောင်းလဲထားပါသည်။ ပြန်ဖတ်ပြီးမှ အတည်ပြုပေးပါ။',409);
   const payload=readJson(row.payload),at=payload.scheduled_at?new Date(payload.scheduled_at):new Date();
   if(payload.scheduled_at&&at.getTime()<Date.now())fail('သတ်မှတ်ထားသော ပို့ချိန် ကျော်သွားပါပြီ။ မူကြမ်းကို အချိန်အသစ်ဖြင့် ပြန်စစ်ပေးပါ။',409);
   await conn.query("UPDATE owner_campaigns SET state='scheduled',scheduled_at=?,version=version+1 WHERE id=?",[campaignTime(at),id]);await audit(conn,actor,'campaign_started',id,{count:row.target_count,amount:payload.amount,scheduled_at:at.toISOString()});
  }else if(action==='cancel'){
   const reason=staffActionText(body.reason,STAFF_ACTION_DEFAULTS.campaign_cancel);if(row.state==='cancelled'){await conn.commit();return campaignDetail(app,id)}
   if(!['draft','scheduled','running'].includes(row.state)||body.expected_version!==Number(row.version))fail('လက်ရှိအခြေအနေကို ပြန်ဖတ်ပေးပါ။ ပြီးဆုံးသွားသော ပို့ခြင်းကို ပြန်ပယ်ဖျက်မရပါ။',409);
   await conn.query("UPDATE owner_campaigns SET state='cancelled',cancel_reason=?,completed_at=UTC_TIMESTAMP(3),version=version+1 WHERE id=?",[reason,id]);await conn.query("UPDATE owner_campaign_recipients SET state='cancelled' WHERE campaign_id=? AND state IN ('pending','failed')",[id]);await audit(conn,actor,'campaign_cancelled',id,{reason});
  }else if(action==='retry'){
   if(!['partial','completed'].includes(row.state)||body.expected_version!==Number(row.version))fail('ပြန်ကြိုးစားမည့် စာရင်းအခြေအနေကို ပြန်စစ်ပေးပါ။',409);
   const[change]=await conn.query("UPDATE owner_campaign_recipients SET state='pending',attempts=0,last_error=NULL WHERE campaign_id=? AND state='failed'",[id]);if(!change.affectedRows)fail('ပြန်ပို့ရန် မအောင်မြင်သောစာရင်း မရှိပါ။',409);
   await conn.query("UPDATE owner_campaigns SET state='scheduled',scheduled_at=UTC_TIMESTAMP(3),completed_at=NULL,version=version+1 WHERE id=?",[id]);await audit(conn,actor,'campaign_retried',id,{count:change.affectedRows});
  }else if(action==='reschedule'){
   if(row.state!=='scheduled'||body.expected_version!==Number(row.version))fail('မစတင်ရသေးသော တောင်းဆိုချက်ကိုသာ အချိန်ပြောင်းနိုင်ပါသည်။',409);
   const at=new Date(body.scheduled_at);if(!Number.isFinite(at.getTime())||at.getTime()<Date.now()+30000||at.getTime()>Date.now()+366*86400000)fail('ပို့မည့်အချိန်ကို ပြန်ရွေးပေးပါ။');
   const payload=readJson(row.payload);payload.scheduled_at=at.toISOString();await conn.query('UPDATE owner_campaigns SET scheduled_at=?,payload=?,version=version+1 WHERE id=?',[campaignTime(at),JSON.stringify(payload),id]);await audit(conn,actor,'campaign_rescheduled',id,{scheduled_at:at.toISOString()});
  }else fail('လုပ်ဆောင်ချက် မမှန်ပါ။');
  await conn.commit();app.broadcastToAdmins?.('owner_campaign_updated',{campaign_id:id});return campaignDetail(app,id);
 }catch(error){await conn.rollback();throw error}finally{conn.release()}
}
async function deliverRecipient(app,conn,campaign,recipient){
 const payload=readJson(campaign.payload),[[user]]=await conn.query('SELECT user_id,language FROM users WHERE user_id=? AND role=\'user\' FOR UPDATE',[recipient.user_id]);
 if(!user){await conn.query("UPDATE owner_campaign_recipients SET state='skipped',last_error='account_missing',completed_at=UTC_TIMESTAMP(3) WHERE campaign_id=? AND user_id=?",[campaign.id,recipient.user_id]);return null}
 if(payload.cooldown_hours>0){const[[recent]]=await conn.query("SELECT r.campaign_id FROM owner_campaign_recipients r JOIN owner_campaigns c ON c.id=r.campaign_id WHERE r.user_id=? AND r.campaign_id<>? AND c.kind=? AND r.state='processed' AND r.completed_at>=DATE_SUB(UTC_TIMESTAMP(3),INTERVAL ? HOUR) LIMIT 1",[user.user_id,campaign.id,campaign.kind,payload.cooldown_hours]);if(recent){await conn.query("UPDATE owner_campaign_recipients SET state='skipped',last_error='cooldown',completed_at=UTC_TIMESTAMP(3) WHERE campaign_id=? AND user_id=?",[campaign.id,user.user_id]);return null}}
 const chinese=user.language==='ch';let bonusId=null;
 if(payload.kind==='bonus'){
  const[bonus]=await conn.query("INSERT INTO bonuses(user_id,amount,description,status,bonus_type,created_at) VALUES(?,?,?,'pending','admin',UTC_TIMESTAMP())",[user.user_id,payload.amount,chinese?payload.body_ch:payload.body_my]);bonusId=bonus.insertId;
 }
 const my=bonusId?`ဆုကြေး ${payload.amount.toLocaleString('en-US')} ကျပ် ရယူနိုင်ပါပြီ။ ${payload.body_my}`:payload.body_my,ch=bonusId?`您有 ${payload.amount.toLocaleString('en-US')} 缅元奖励可领取。${payload.body_ch}`:payload.body_ch;
 const[notice]=await conn.query('INSERT INTO notifications(user_id,type,notification,myanmar_notification,is_seen,created_at) VALUES(?,?,?,?,0,UTC_TIMESTAMP())',[user.user_id,bonusId?'bonus':'admin',ch,my]);
 const actionUrl=bonusId?'/notifications?tab=bonus':payload.url||null;
 await conn.query('INSERT INTO owner_notification_meta(notification_id,campaign_id,title_my,title_ch,action_url) VALUES(?,?,?,?,?)',[notice.insertId,campaign.id,payload.title_my,payload.title_ch,actionUrl]);
 const eventKey=bonusId?`bonus:${bonusId}`:`owner-campaign:${campaign.id}:${user.user_id}`;
 if(bonusId)await conn.query('INSERT IGNORE INTO reward_push_events(event_key) VALUES(?)',[eventKey]);
 await enqueueUserPush(conn,user.user_id,eventKey,{title:chinese?payload.title_ch:payload.title_my,body:chinese?ch:my,language:chinese?'ch':'my',...USER_PUSH_BRANDING,data:{type:bonusId?'bonus':'admin',url:bonusId?'/notifications?tab=bonus':`/notifications?tab=private&id=${notice.insertId}`,bonus_id:bonusId||undefined,notification_id:notice.insertId}});
 await conn.query("UPDATE owner_campaign_recipients SET state='processed',bonus_id=?,notification_id=?,event_key=?,completed_at=UTC_TIMESTAMP(3),last_error=NULL WHERE campaign_id=? AND user_id=?",[bonusId,notice.insertId,eventKey,campaign.id,user.user_id]);
 await audit(conn,campaign.creator_id,bonusId?'campaign_bonus_awarded':'campaign_notification_sent',campaign.id,{user_id:user.user_id,amount:payload.amount,bonus_id:bonusId,notification_id:notice.insertId});
 return {user_id:user.user_id,bonus_id:bonusId,notification_id:notice.insertId,notice:{id:notice.insertId,user_id:user.user_id,notification_type:'admin',message:ch,myanmar_message:my,chinese_message:ch,title_my:payload.title_my,title_ch:payload.title_ch,action_url:actionUrl,timestamp:new Date().toISOString()}};
}
export async function processOwnerCampaigns(app,{now=new Date(),limit=25}={}){
 if(app.operationsMaintenance)return {processed:0};
 await app.mysql.query("UPDATE owner_campaigns SET state='expired',version=version+1 WHERE state='draft' AND draft_expires_at<?",[campaignTime(now)]);
 const[ids]=await app.mysql.query("SELECT id FROM owner_campaigns WHERE state IN ('scheduled','running') AND scheduled_at<=? ORDER BY scheduled_at,id LIMIT 5",[campaignTime(now)]);let processed=0;
 for(const{id}of ids){for(let i=0;i<limit;i++){
  const conn=await app.mysql.getConnection();let recipient,event;
  try{await conn.beginTransaction();const[[campaign]]=await conn.query('SELECT * FROM owner_campaigns WHERE id=? FOR UPDATE',[id]);if(!['scheduled','running'].includes(campaign.state)||new Date(campaign.scheduled_at)>now){await conn.commit();break}
   const[[next]]=await conn.query("SELECT * FROM owner_campaign_recipients WHERE campaign_id=? AND state='pending' ORDER BY user_id LIMIT 1 FOR UPDATE",[id]);recipient=next;
   if(!recipient){const[[failed]]=await conn.query("SELECT COUNT(*) n FROM owner_campaign_recipients WHERE campaign_id=? AND state='failed'",[id]);await conn.query('UPDATE owner_campaigns SET state=?,completed_at=UTC_TIMESTAMP(3),version=version+1 WHERE id=?',[Number(failed.n)?'partial':'completed',id]);await conn.commit();app.broadcastToAdmins?.('owner_campaign_updated',{campaign_id:id});break}
   if(campaign.state==='scheduled')await conn.query("UPDATE owner_campaigns SET state='running',started_at=COALESCE(started_at,UTC_TIMESTAMP(3)),version=version+1 WHERE id=?",[id]);
   event=await deliverRecipient(app,conn,campaign,recipient);await conn.commit();processed++;
  }catch(error){await conn.rollback();if(recipient)await app.mysql.query("UPDATE owner_campaign_recipients SET attempts=attempts+1,state=IF(attempts>=5,'failed','pending'),last_error=? WHERE campaign_id=? AND user_id=? AND state='pending'",[String(error.code||'delivery_failed').slice(0,100),id,recipient.user_id]);app.log?.error({err:error,campaignId:id},'Owner campaign recipient deferred');break}
  finally{conn.release()}
  if(event)try{app.broadcastToUser?.(event.user_id,event.bonus_id?{type:'bonus_received',data:event}:{type:'private_notification',...event.notice})}catch(error){app.log?.warn({err:error},'Campaign receipt committed; websocket update unavailable')}
 }
  const conn=await app.mysql.getConnection();let finished=false;
  try{await conn.beginTransaction();const[[row]]=await conn.query('SELECT state FROM owner_campaigns WHERE id=? FOR UPDATE',[id]);if(['scheduled','running'].includes(row.state)){const[[counts]]=await conn.query("SELECT SUM(state='pending') pending,SUM(state='failed') failed FROM owner_campaign_recipients WHERE campaign_id=?",[id]);if(!Number(counts.pending)){await conn.query('UPDATE owner_campaigns SET state=?,completed_at=UTC_TIMESTAMP(3),version=version+1 WHERE id=?',[Number(counts.failed)?'partial':'completed',id]);finished=true}}await conn.commit()}catch(error){await conn.rollback();throw error}finally{conn.release()}
  if(finished)app.broadcastToAdmins?.('owner_campaign_updated',{campaign_id:id});
 }
 return {processed};
}
