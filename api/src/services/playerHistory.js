import {historyLabels} from './playerHistoryText.js';
import {idOf,dateOf,staffNames} from './financeData.js';
import {financeFail} from './financeAuth.js';
export function historyQuery(q={}){
 const category=q.category||'all',state=q.state||'all',method=q.method||'all';
 if(!['all','account','deposit','withdraw','bet','bonus','commission','staff'].includes(category)||!['all','pending','completed','cancelled','won','lost','refund','claimed','failed'].includes(state)||!['all','kpay','wave'].includes(method))financeFail('စစ်ထုတ်ထားသော အမျိုးအစားကို ပြန်စစ်ပေးပါ။');
 const from=dateOf(q.from),to=dateOf(q.to,true);if(from&&to&&from>=to)financeFail('စတင်ရက်နှင့် ဆုံးရက်ကို ပြန်စစ်ပေးပါ။');
 const page=Number(q.page||1),limit=Number(q.limit||25);if(!Number.isSafeInteger(page)||page<1||page>100000||![10,25,50].includes(limit))financeFail('စာမျက်နှာအမှတ်ကို ပြန်စစ်ပေးပါ။');
 const asOf=q.as_of?new Date(q.as_of):new Date();if(!Number.isFinite(asOf.getTime())||asOf.getTime()>Date.now()+60000)financeFail('မှတ်တမ်းအချိန် မမှန်ပါ။');
 return {category,state,method,from,to,page,limit,asOf,query:String(q.q||'').trim().slice(0,100),roundId:q.round_id?idOf(q.round_id):null,deviceId:q.device_id?idOf(q.device_id):null};
}
function sources(userId){
 const parts=[],params=[],textColumns=new Set(['event_id','category','action','entity_type','state','method','reference','actor']);
 // Restored tables can have different collations. Normalize text without
 // converting timestamps, amounts or JSON details to strings.
 const columns=['event_id','category','action','entity_id','entity_type','happened_at','amount','returned','net','state','method','round_id','reference','actor','estimated_time','detail'];
 const add=sql=>{parts.push(`SELECT ${columns.map(column=>textColumns.has(column)?`CONVERT(h.${column} USING utf8mb4) COLLATE utf8mb4_unicode_ci ${column}`:`h.${column}`).join(',')} FROM (${sql}) h`);params.push(userId)};
 add(`SELECT CONCAT('account:',u.user_id,':registered') event_id,'account' category,'registered' action,u.user_id entity_id,'user' entity_type,u.created_at happened_at,NULL amount,NULL returned,NULL net,'completed' state,NULL method,NULL round_id,NULL reference,NULL actor,0 estimated_time,JSON_OBJECT('device_id',d.id,'os',d.os,'browser',d.browser,'kind',d.kind) detail FROM users u LEFT JOIN player_security_events s ON s.id=(SELECT MIN(id) FROM player_security_events WHERE user_id=u.user_id AND action='registered') LEFT JOIN player_devices d ON d.id=s.device_id WHERE u.user_id=?`);
 for(const[kind,table]of[['deposit','recharge_requests'],['withdraw','withdraw_requests'],['commission','commission_withdraw_requests']]){
  const reference=kind==='deposit'?'r.transaction_number':'COALESCE(r.transfer_reference_last5,t.reference)',actor='r.completed_by';
  const joins=`LEFT JOIN player_request_devices l ON l.entity_type='${kind}' AND l.entity_id=r.id AND l.user_id=r.user_id LEFT JOIN player_devices pd ON pd.id=l.device_id ${kind!=='deposit'?`LEFT JOIN finance_transfer_receipts t ON t.request_id=r.id AND t.request_type='${kind}'`:''}`;
  const detail=`JSON_OBJECT('device_id',l.device_id,'os',pd.os,'browser',pd.browser,'kind',pd.kind,'original_amount',${kind==='deposit'?'r.original_amount':'r.amount'},'recipient_name',${kind==='deposit'?'r.recipient_name':'NULL'},'recipient_phone',${kind==='deposit'?'r.recipient_phone':'NULL'},'account_name',r.acc_name,'account_number',r.acc_number,'requested_at',r.created_at,'processed_at',r.updated_at, 'reason',r.cancel_reason)`;
  for(const stage of ['requested','completed','cancelled']){
   const time=stage==='requested'?'r.created_at':'COALESCE(r.updated_at,r.created_at)',state=kind==='commission'?"CASE WHEN r.status IN ('declined','rejected') THEN 'cancelled' ELSE r.status END":'r.status';
   add(`SELECT CONCAT('${kind}:',r.id,':${stage}') event_id,'${kind}' category,'${kind}_${stage}' action,r.id entity_id,'${kind}' entity_type,${time} happened_at,r.amount,NULL returned,NULL net,${state} state,r.method,NULL round_id,${reference} reference,${stage==='requested'?'NULL':actor} actor,${stage==='requested'?'0':'r.updated_at IS NULL'} estimated_time,${detail} detail FROM ${table} r ${joins} WHERE r.user_id=? ${stage==='requested'?'':kind==='commission'&&stage==='cancelled'?"AND r.status IN ('cancelled','declined','rejected')":`AND r.status='${stage}'`}`);
  }
 }
 for(const[kind,table]of[['one','requestone'],['two','requesttwo']]){
  const settled="b.status IN ('true','false','won','lost')",refund="b.status IN ('refund','refunded','cancelled')";
  const state=`CASE WHEN b.status IN ('true','won') THEN 'won' WHEN b.status IN ('false','lost') THEN 'lost' WHEN ${refund} THEN 'refund' ELSE 'pending' END`;
  const detail=`JSON_OBJECT('device_id',l.device_id,'os',pd.os,'browser',pd.browser,'kind',pd.kind,'animals',CONCAT_WS(' / ',b.resultOne,${kind==='two'?'b.resultTwo':'NULL'}),'placed_at',b.created_at,'settled_at',d.ended_at)`;
  add(`SELECT CONCAT('bet:${kind}:',b.id,':placed') event_id,'bet' category,'bet_placed' action,b.id entity_id,'bet_${kind}' entity_type,b.created_at happened_at,b.amount,NULL returned,NULL net,${state} state,NULL method,b.play_id round_id,NULL reference,NULL actor,0 estimated_time,${detail} detail FROM ${table} b LEFT JOIN drawing d ON d.id=b.play_id LEFT JOIN player_request_devices l ON l.entity_type='bet_${kind}' AND l.entity_id=b.id AND l.user_id=b.user_id LEFT JOIN player_devices pd ON pd.id=l.device_id WHERE b.user_id=?`);
  add(`SELECT CONCAT('bet:${kind}:',b.id,':result') event_id,'bet' category,CASE WHEN ${refund} THEN 'bet_refund' ELSE 'bet_settled' END action,b.id entity_id,'bet_${kind}' entity_type,COALESCE(d.ended_at,b.created_at) happened_at,b.amount,CASE WHEN ${refund} THEN b.amount ELSE b.commision END returned,CASE WHEN ${settled} THEN b.commision-b.amount ELSE NULL END net,${state} state,NULL method,b.play_id round_id,NULL reference,NULL actor,d.ended_at IS NULL estimated_time,${detail} detail FROM ${table} b LEFT JOIN drawing d ON d.id=b.play_id LEFT JOIN player_request_devices l ON l.entity_type='bet_${kind}' AND l.entity_id=b.id AND l.user_id=b.user_id LEFT JOIN player_devices pd ON pd.id=l.device_id WHERE b.user_id=? AND (${settled} OR ${refund})`);
 }
 for(const stage of ['awarded','claimed'])add(`SELECT CONCAT('bonus:',b.id,':${stage}') event_id,'bonus' category,'bonus_${stage}' action,b.id entity_id,'bonus' entity_type,${stage==='claimed'?'COALESCE(b.claimed_at,b.created_at)':'b.created_at'} happened_at,b.amount,NULL returned,NULL net,b.status state,NULL method,NULL round_id,NULL reference,NULL actor,${stage==='claimed'?'b.claimed_at IS NULL':'0'} estimated_time,JSON_OBJECT('description',b.description,'bonus_type',b.bonus_type,'device_id',${stage==='claimed'?'l.device_id':'NULL'},'os',${stage==='claimed'?'pd.os':'NULL'},'browser',${stage==='claimed'?'pd.browser':'NULL'},'kind',${stage==='claimed'?'pd.kind':'NULL'}) detail FROM bonuses b LEFT JOIN player_request_devices l ON l.entity_type='bonus' AND l.entity_id=b.id AND l.user_id=b.user_id LEFT JOIN player_devices pd ON pd.id=l.device_id WHERE b.user_id=? ${stage==='claimed'?"AND b.status IN ('claimed','credited')":''}`);
 add(`SELECT CONCAT('security:',s.id) event_id,'account' category,s.action action,s.id entity_id,'security' entity_type,s.occurred_at happened_at,NULL amount,NULL returned,NULL net,CASE WHEN s.action='login_failed' THEN 'failed' ELSE 'completed' END state,NULL method,NULL round_id,NULL reference,NULL actor,0 estimated_time,JSON_OBJECT('device_id',s.device_id,'os',d.os,'browser',d.browser,'kind',d.kind) detail FROM player_security_events s LEFT JOIN player_devices d ON d.id=s.device_id WHERE s.user_id=? AND s.action<>'registered'`);
 for(const stage of ['placed','cancelled'])add(`SELECT CONCAT('bet:',b.bet_type,':',b.bet_id,':${stage}') event_id,'bet' category,'${stage==='placed'?'bet_placed':'bet_cancelled'}' action,b.bet_id entity_id,CONCAT('bet_',b.bet_type) entity_type,${stage==='placed'?'b.placed_at':'b.cancelled_at'} happened_at,b.amount,${stage==='placed'?'NULL':'b.amount'} returned,NULL net,'refund' state,NULL method,b.play_id round_id,NULL reference,NULL actor,0 estimated_time,JSON_OBJECT('animals',b.animals,'placed_at',b.placed_at,'cancelled_at',b.cancelled_at,'device_id',${stage==='placed'?'b.placed_device_id':'b.cancelled_device_id'},'os',d.os,'browser',d.browser,'kind',d.kind) detail FROM player_cancelled_bets b LEFT JOIN player_devices d ON d.id=${stage==='placed'?'b.placed_device_id':'b.cancelled_device_id'} WHERE b.user_id=?`);
 add(`SELECT CONCAT('admin:',a.id) event_id,'staff' category,CONCAT('admin_',a.action) action,a.id entity_id,'admin_action' entity_type,a.created_at happened_at,CAST(JSON_UNQUOTE(JSON_EXTRACT(a.detail,'$.amount')) AS DECIMAL(18,2)) amount,NULL returned,NULL net,'completed' state,NULL method,NULL round_id,NULL reference,CONCAT(COALESCE(u.name,'စီမံသူ'),' (#',a.admin_id,')') actor,0 estimated_time,JSON_OBJECT('reason',JSON_EXTRACT(a.detail,'$.reason'),'old_balance',JSON_EXTRACT(a.detail,'$.old_balance'),'new_balance',JSON_EXTRACT(a.detail,'$.new_balance'),'username',JSON_EXTRACT(a.detail,'$.username'),'message',JSON_EXTRACT(a.detail,'$.message'),'title',JSON_EXTRACT(a.detail,'$.title')) detail FROM admin_audit_log a LEFT JOIN admin_users u ON u.id=a.admin_id WHERE a.target_type='user' AND a.target_id=CONVERT(? USING utf8mb4) COLLATE utf8mb4_unicode_ci AND a.action IN ('adjust_balance','send_bonus','freeze_user','unfreeze_user','force_logout','update_user','restrict_account_review','release_account_review','send_notification','export_user_history','user_account_updated')`);
 add(`SELECT CONCAT('staff:',a.id) event_id,'staff' category,CONCAT('staff_',a.action) action,a.id entity_id,'staff_action' entity_type,a.created_at happened_at,CAST(JSON_UNQUOTE(JSON_EXTRACT(a.detail,'$.amount')) AS DECIMAL(18,2)) amount,NULL returned,NULL net,'completed' state,NULL method,NULL round_id,NULL reference,CONCAT(COALESCE(u.name,'ဝန်ထမ်း'),' (#',a.staff_id,')') actor,0 estimated_time,JSON_OBJECT('reason',JSON_EXTRACT(a.detail,'$.reason'),'old_balance',JSON_EXTRACT(a.detail,'$.old_balance'),'new_balance',JSON_EXTRACT(a.detail,'$.new_balance'),'message',JSON_EXTRACT(a.detail,'$.my')) detail FROM finance_audit a LEFT JOIN staff_accounts u ON u.id=a.staff_id WHERE a.target_type='user' AND a.target_id=? AND a.action IN ('restrict','unrestrict','freeze','unfreeze','note','notify','escalate','export_history','adjust_balance')`);
 return {sql:parts.join(' UNION ALL '),params};
}
function filtered(userId,q){
 const source=sources(userId),w=['e.happened_at<=?'],params=[...source.params,q.asOf];
 if(q.from){w.push('e.happened_at>=?');params.push(q.from)}if(q.to){w.push('e.happened_at<?');params.push(q.to)}
 if(q.category!=='all'){w.push('e.category=?');params.push(q.category)}if(q.state!=='all'){w.push('e.state=?');params.push(q.state)}if(q.method!=='all'){w.push('e.method=?');params.push(q.method)}
 if(q.roundId){w.push('e.round_id=?');params.push(q.roundId)}
 if(q.deviceId){w.push("JSON_UNQUOTE(JSON_EXTRACT(e.detail,'$.device_id'))=?");params.push(String(q.deviceId))}
 if(q.query){w.push('(e.reference LIKE ? OR e.actor LIKE ? OR CAST(e.detail AS CHAR) LIKE ? OR e.entity_id=? OR e.round_id=?)');const like='%'+q.query.replace(/[\\%_]/g,'\\$&')+'%';params.push(like,like,like,/^\d+$/.test(q.query)?Number(q.query):0,/^\d+$/.test(q.query)?Number(q.query):0)}
 return {sql:`FROM (${source.sql}) e WHERE ${w.join(' AND ')}`,params};
}
const totals=`COUNT(*) activities,
 COALESCE(SUM(CASE WHEN action='deposit_completed' THEN amount ELSE 0 END),0) deposited,
 COALESCE(SUM(CASE WHEN action='withdraw_completed' THEN amount ELSE 0 END),0) withdrawn,
 COALESCE(SUM(CASE WHEN action='commission_completed' THEN amount ELSE 0 END),0) commission_withdrawn,
 COALESCE(SUM(CASE WHEN action='bet_settled' THEN amount ELSE 0 END),0) stake,
 COALESCE(SUM(CASE WHEN action='bet_settled' THEN returned ELSE 0 END),0) returned,
 COALESCE(SUM(CASE WHEN action='bet_settled' THEN net ELSE 0 END),0) net,
 COALESCE(SUM(CASE WHEN action IN ('bet_refund','bet_cancelled') THEN amount ELSE 0 END),0) refunded,
 COALESCE(SUM(CASE WHEN action='bonus_claimed' THEN amount ELSE 0 END),0) bonus,
 COALESCE(SUM(CASE WHEN action IN ('admin_adjust_balance','staff_adjust_balance') THEN amount ELSE 0 END),0) adjusted,
 COUNT(DISTINCT CASE WHEN action='bet_settled' THEN round_id END) settled_rounds`;
const numberFields=new Set(['entity_id','amount','returned','net','round_id','activities','deposited','withdrawn','commission_withdrawn','stake','refunded','bonus','settled_rounds','adjusted']);
const numeric=row=>Object.fromEntries(Object.entries(row).map(([key,value])=>[key,value!=null&&numberFields.has(key)?Number(value):value]));
function shape(row){let detail=row.detail;try{if(typeof detail==='string')detail=JSON.parse(detail)}catch{detail={}}if(detail&&typeof detail==='object')for(const key of ['requested_at','processed_at','placed_at','settled_at','cancelled_at'])if(detail[key]){const value=String(detail[key]),date=new Date(/(?:Z|[+-]\d{2}:\d{2})$/.test(value)?value:value.replace(' ','T')+'Z');detail[key]=Number.isFinite(date.getTime())?date.toISOString():null}return {...numeric(row),title:historyLabels[row.action]||row.action,happened_at:new Date(row.happened_at).toISOString(),estimated_time:!!Number(row.estimated_time),detail:detail||{}}}
async function withActors(db,rows){if(!rows.some(row=>/^finance#\d+$/.test(row.actor||'')))return rows;const names=await staffNames(db);return rows.map(row=>({...row,actor_reference:row.actor,actor:names[row.actor]?`${names[row.actor]} (${row.actor})`:row.actor}))}
export async function playerHistory(db,userId,raw={},mode='events'){
 const id=idOf(userId),q=historyQuery(raw),[[user]]=await db.query("SELECT user_id,created_at,(SELECT started_at FROM player_history_meta WHERE id=1) tracking_started_at FROM users WHERE user_id=? AND role='user'",[id]);if(!user)financeFail('ကစားသူအကောင့် မတွေ့ပါ။',404);
 const f=filtered(id,q),[[summary]]=await db.query(`SELECT ${totals} ${f.sql}`,f.params),range={from:raw.from||null,to:raw.to||null,timezone:'Asia/Yangon',as_of:q.asOf.toISOString(),profit_basis:'settled_at'};
 let data,total;
 if(mode==='daily'){
  const group="DATE_FORMAT(DATE_ADD(e.happened_at,INTERVAL 390 MINUTE),'%Y-%m-%d')";
  const[[count]]=await db.query(`SELECT COUNT(DISTINCT ${group}) total ${f.sql}`,f.params);total=Number(count.total);
  const[rows]=await db.query(`SELECT ${group} day,${totals} ${f.sql} GROUP BY day ORDER BY day DESC LIMIT ? OFFSET ?`,[...f.params,q.limit,(q.page-1)*q.limit]);data=rows.map(numeric);
 }else{
  total=Number(summary.activities);const[rows]=await db.query(`SELECT e.* ${f.sql} ORDER BY e.happened_at DESC,e.event_id DESC LIMIT ? OFFSET ?`,[...f.params,q.limit,(q.page-1)*q.limit]);data=await withActors(db,rows.map(shape));
 }
 return {user_id:id,registered_at:user.created_at,tracking_started_at:user.tracking_started_at,range,summary:numeric(summary),data,total,page:q.page,limit:q.limit,total_pages:Math.max(1,Math.ceil(total/q.limit))};
}

export const historyCsvCell=value=>{let text=String(value??'');if(!(typeof value==='number'&&Number.isFinite(value))&&/^[\s]*[=+\-@]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"'};
const csvTime=value=>{const d=new Date(value);if(!value||!Number.isFinite(d.getTime()))return '';return new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Yangon',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false,numberingSystem:'latn'}).format(d)};
export async function exportPlayerHistory(db,userId,raw={}){
 const id=idOf(userId),q=historyQuery(raw),[[user]]=await db.query("SELECT user_id FROM users WHERE user_id=? AND role='user'",[id]);if(!user)financeFail('ကစားသူအကောင့် မတွေ့ပါ။',404);
 if(raw.view&&!['events','daily'].includes(raw.view))financeFail('ကြည့်ရှုပုံကို ပြန်စစ်ပေးပါ။');const f=filtered(id,q);let rows,head,body;
 if(raw.view==='daily'){
  [rows]=await db.query(`SELECT DATE_FORMAT(DATE_ADD(e.happened_at,INTERVAL 390 MINUTE),'%Y-%m-%d') day,${totals} ${f.sql} GROUP BY day ORDER BY day DESC LIMIT 2001`,f.params);
  head=['နေ့ရက် (မြန်မာ)','လက်ကျန်ချိန်ညှိမှု','ငွေသွင်းပြီး','ငွေထုတ်ပြီး','ကစားပြီး လောင်းကြေး','ပွဲရလဒ်မှ ပြန်ရငွေ','အသားတင်နိုင်ရှုံး','ရရှိပြီး ဆုကြေး','ပြန်အမ်းလောင်းကြေး','မိတ်ဆက်ခ ထုတ်ပေးပြီး'];body=rows.map(r=>[r.day,r.adjusted,r.deposited,r.withdrawn,r.stake,r.returned,r.net,r.bonus,r.refunded,r.commission_withdrawn]);
 }else{
  [rows]=await db.query(`SELECT e.* ${f.sql} ORDER BY e.happened_at DESC,e.event_id DESC LIMIT 2001`,f.params);
  head=['မှတ်တမ်းအမှတ်','အချိန် (မြန်မာ)','လုပ်ဆောင်ချက်','အမျိုးအစား','ပမာဏ','ပွဲရလဒ်မှ ပြန်ရငွေ','အသားတင်နိုင်ရှုံး','အခြေအနေ','ငွေလွှဲနည်း','ပွဲစဉ်','ငွေလွှဲမှတ်တမ်းအမှတ်','ဆောင်ရွက်သူ','အကောင့်အမည်','အကောင့်နံပါတ်'];
  body=(await withActors(db,rows.map(shape))).map(r=>{return [r.event_id,csvTime(r.happened_at),r.title,({account:'အကောင့်',deposit:'ငွေသွင်း',withdraw:'ငွေထုတ်',bet:'ကစားမှု',bonus:'ဆုကြေး',commission:'မိတ်ဆက်ခ',staff:'ဝန်ထမ်း'})[r.category],r.amount,r.returned,r.net,({pending:'စောင့်ဆိုင်းဆဲ',completed:'အတည်ပြုပြီး',cancelled:'ပယ်ဖျက်ပြီး',won:'နိုင်',lost:'ရှုံး',refund:'ပြန်အမ်းပြီး',claimed:'ရယူပြီး',credited:'လက်ကျန်ထဲထည့်ပြီး',failed:'မအောင်မြင်'})[r.state]||r.state,r.method,r.round_id,r.reference,r.actor,r.detail.account_name,r.detail.account_number]});
 }
 if(rows.length>2000)financeFail('မှတ်တမ်း 2,000 ထက်များနေပါသည်။ ရက် သို့မဟုတ် အမျိုးအစားကို စစ်ထုတ်ပြီး ပြန်ယူပေးပါ။');
 return {csv:'\uFEFF'+[head,...body].map(row=>row.map(historyCsvCell).join(',')).join('\r\n'),count:rows.length};
}
