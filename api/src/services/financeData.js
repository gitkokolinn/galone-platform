import {playerPresence} from './playerPresence.js';
import {depositReferenceMatches} from './depositReferences.js';
import {attachRiskAccounts} from './riskAccounts.js';
import {riskView,riskReviewKey} from './riskEvidence.js';
import {payoutView} from './payoutReceipts.js';
import {financeCanUnfreeze} from './accountFreeze.js';
import {financeCanReleaseReview} from './accountReview.js';
import {commissionGate,commissionGateText} from './commissionGate.js';
import {accountStates,pendingTypes,alertStates,userSorts,riskTypes,reviewStates,riskSorts} from '../../../shared/financeDirectory.js';
import {projectWithdrawalWallet} from './withdrawalWallet.js';
import {runtimeInfo} from './runtime.js';
import crypto from 'node:crypto';
import {financeFail} from './financeAuth.js';
export const TABLES={deposit:'recharge_requests',withdraw:'withdraw_requests',commission:'commission_withdraw_requests'};
export const actorOf=staff=>(staff.kind==='owner'?'admin#':'finance#')+staff.id;
export const operationTable=staff=>staff.kind==='owner'?'owner_finance_operations':'finance_operations';
export const idOf=value=>{const id=Number(value);if(!Number.isSafeInteger(id)||id<1)financeFail('အမှတ် မမှန်ပါ။');return id};
export const textOf=(value,max=1000)=>{if(typeof value!=='string'||!value.trim()||value.trim().length>max)financeFail('အကြောင်းအရာကို သတ်မှတ်ထားသော အရှည်အတွင်း ဖြည့်ပေးပါ။');return value.trim()};
export function kindOf(value){if(!Object.hasOwn(TABLES,value))financeFail('ငွေသွင်း၊ ငွေထုတ် သို့မဟုတ် မိတ်ဆက်ခထုတ်ကို ရွေးပေးပါ။');return value}
export const fingerprint=(type,r)=>crypto.createHash('sha256').update(JSON.stringify([type,String(r.id),String(r.user_id),String(r.amount),r.method,r.acc_name,r.acc_number,r.transaction_number??null,r.pending_edit_amount??null,...(type==='deposit'?[r.recipient_id??null,r.recipient_phone??null,r.recipient_name??null]:[])])).digest('hex');
export const digest=value=>crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
export async function auditFinance(db,staff,action,type,id,detail={}){if(staff.kind==='owner'){await db.query('INSERT INTO admin_audit_log(admin_id,action,target_type,target_id,detail) VALUES(?,?,?,?,?)',[staff.id,action,type,id,JSON.stringify(detail)]);return}await db.query('INSERT INTO finance_audit(staff_id,action,target_type,target_id,detail) VALUES(?,?,?,?,?)',[staff.id,action,type,id,JSON.stringify(detail)])}
export function pageOf(q={}){const page=Number(q.page||1),limit=Number(q.limit||25);if(!Number.isInteger(page)||page<1||page>10000||!Number.isInteger(limit)||limit<1||limit>100)financeFail('စာမျက်နှာ အမှတ် မမှန်ပါ။');return{page,limit,offset:(page-1)*limit}}
export function dateOf(s,end=false){if(!s)return null;if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(Date.parse(s+'T00:00:00Z'))||new Date(s+'T00:00:00Z').toISOString().slice(0,10)!==s)financeFail('ရက်စွဲ မမှန်ပါ။');return new Date(Date.parse(s+'T00:00:00+06:30')+(end?86400000:0))}
const like=q=>'%'+q.replace(/[\\%_]/g,'\\$&')+'%';
export function requestFilter(type,q={},actor){
 const w=['1=1'],p=[];
 if(q.status&&q.status!=='all'){if(!['pending','completed','cancelled'].includes(q.status))financeFail('အခြေအနေ မမှန်ပါ။');w.push('r.status=?');p.push(type==='commission'&&q.status==='cancelled'?'declined':q.status)}
 if(q.method&&q.method!=='all'){if(!['kpay','wave'].includes(q.method))financeFail('ငွေလွှဲနည်း မမှန်ပါ။');w.push('r.method=?');p.push(q.method)}
 const search=String(q.q||'').trim().slice(0,100);if(search){w.push('(u.username LIKE ? OR u.phone LIKE ? OR r.acc_number LIKE ? OR r.id=?'+(type==='deposit'?' OR r.transaction_number LIKE ?':' OR EXISTS(SELECT 1 FROM finance_transfer_receipts fr WHERE fr.request_id=r.id AND fr.request_type=? AND fr.reference LIKE ?) OR r.transfer_reference_last5 LIKE ?')+')');p.push(like(search),like(search),like(search),/^\d+$/.test(search)&&Number.isSafeInteger(Number(search))?Number(search):0);if(type==='deposit')p.push(like(search));else p.push(type,like(search),like(search))}
 if(q.user_id){w.push('r.user_id=?');p.push(idOf(q.user_id))}
 if(q.mine==='true'){w.push(type!=='deposit'?'r.claimed_by=?':'r.processing_by=?');p.push(actor)}
 if(q.alerts==='true')w.push("(EXISTS(SELECT 1 FROM fraud_alerts f WHERE f.user_id=r.user_id AND f.review_status='open') OR u.is_frozen='true' OR u.account_restricted=1 OR h.on_hold=1"+(type==='deposit'?' OR r.pending_edit_amount IS NOT NULL':'')+")");
 if(q.date_field&&!['created','completed'].includes(q.date_field))financeFail('ရက်စွဲအမျိုးအစား မမှန်ပါ။');const dateColumn=q.date_field==='completed'?'r.updated_at':'r.created_at';if(q.date_field==='completed')w.push("r.status='completed'");
 const from=dateOf(q.from),to=dateOf(q.to,true);if(from&&to&&from>=to)financeFail('စတင်ရက်နှင့် ဆုံးရက်ကို ပြန်စစ်ပေးပါ။');if(from){w.push(dateColumn+'>=?');p.push(from)}if(to){w.push(dateColumn+'<?');p.push(to)}
 return{where:w.join(' AND '),params:p};
}
export const pageResult=(data,total,page,limit)=>({data,total:Number(total),page,limit,total_pages:Math.max(1,Math.ceil(Number(total)/limit))});
export async function staffNames(db){const[rows]=await db.query("SELECT id,name FROM staff_accounts WHERE role IN ('finance_staff','live_staff')");const[owners]=await db.query('SELECT id,name FROM admin_users');return Object.fromEntries([...rows.map(r=>['finance#'+r.id,r.name]),...owners.map(r=>['admin#'+r.id,r.name])])}
function shapeRequest(type,row,names={}){const n={...row,type,status:type==='commission'&&row.status==='declined'?'cancelled':row.status,amount:Number(row.amount),balance:Number(row.balance||0),withdraw_hold:Number(row.withdraw_hold||0),open_alerts:Number(row.open_alerts||0),account_restricted:!!Number(row.account_restricted),can_release_account_review:financeCanReleaseReview(row),is_frozen:row.is_frozen==='true',on_hold:row.status==='pending'&&!!row.on_hold,processing_name:names[row.processing_by]||row.processing_by||null,claimed_name:names[row.claimed_by]||row.claimed_by||null};for(const k of ['original_amount','pending_edit_amount','bonus_amount'])if(k in n)n[k]=n[k]==null?null:Number(n[k]);return n}
export function requestSort(q={}){const field=q.date_field==='completed'?'r.updated_at':'r.created_at',order=q.status==='pending'&&q.date_field!=='completed'?'ASC':'DESC';return `${field} ${order},r.id ${order}`}
export async function listFinanceRequests(app,type,q={},actor){
 kindOf(type);const{page,limit,offset}=pageOf(q),f=requestFilter(type,q,actor),table=TABLES[type];
 const joins=`FROM ${table} r JOIN users u ON u.user_id=r.user_id LEFT JOIN finance_request_holds h ON h.request_type=? AND h.request_id=r.id`;
 const[[{total}]]=await app.mysql.query(`SELECT COUNT(*) AS total ${joins} WHERE ${f.where}`,[type,...f.params]);
 const extra=type==='deposit'?'r.transaction_number,r.original_amount,r.pending_edit_amount,r.bonus_amount,r.recipient_phone,r.recipient_name':'r.claimed_by,r.claimed_at,r.amount_verified_at,r.transfer_reference_last5'+(type==='withdraw'?',r.hold_state':'');
 const[rows]=await app.mysql.query(`SELECT r.id,r.user_id,r.amount,r.method,r.acc_name,r.acc_number,r.status,r.cancel_reason,r.processing_by,r.processing_at,r.completed_by,r.created_at,r.updated_at,${extra},u.username,u.phone,u.is_frozen,(u.access_ban IS NOT NULL) AS access_banned,u.account_restricted,h.on_hold,h.reason AS hold_reason,(SELECT COUNT(*) FROM fraud_alerts f WHERE f.user_id=r.user_id AND f.review_status='open') AS open_alerts ${joins} WHERE ${f.where} ORDER BY ${requestSort(q)} LIMIT ? OFFSET ?`,[type,...f.params,limit,offset]);
 const names=await staffNames(app.mysql);return pageResult(rows.map(r=>shapeRequest(type,r,names)),total,page,limit);
}
export async function financeSummary(app,staff){
 const start=new Date(Date.parse(new Date(Date.now()+390*60000).toISOString().slice(0,10)+'T00:00:00+06:30'));
 const totals={};
 for(const[type,table]of Object.entries(TABLES)){
  const[[r]]=await app.mysql.query(`SELECT COALESCE(MAX(id),0) AS latest_request_id,COALESCE(MAX(IF(status='pending',id,0)),0) AS latest_pending_id,SUM(status='pending') AS pending_count,COALESCE(SUM(IF(status='pending',amount,0)),0) AS pending_amount,SUM(status='completed' AND updated_at>=?) AS today_count,COALESCE(SUM(IF(status='completed' AND updated_at>=?,amount,0)),0) AS today_amount,SUM(status='pending' AND created_at<=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 MINUTE)) AS overdue FROM ${table}`,[start,start]);totals[type]=Object.fromEntries(Object.entries(r).map(([k,v])=>[k,Number(v||0)]));
 }
 const[[r]]=await app.mysql.query("SELECT COUNT(*) AS n,COALESCE(MAX(id),0) AS latest_open_alert_id FROM fraud_alerts WHERE review_status='open'");const[[mine]]=await app.mysql.query("SELECT COUNT(*) AS n FROM withdraw_requests WHERE status='pending' AND claimed_by=?",[actorOf(staff)]);const[[commissionMine]]=await app.mysql.query("SELECT COUNT(*) AS n FROM commission_withdraw_requests WHERE status='pending' AND claimed_by=?",[actorOf(staff)]);const[[holds]]=await app.mysql.query("SELECT COUNT(*) AS n FROM finance_request_holds h WHERE h.on_hold=1 AND ((h.request_type='deposit' AND EXISTS(SELECT 1 FROM recharge_requests r WHERE r.id=h.request_id AND r.status='pending')) OR (h.request_type='withdraw' AND EXISTS(SELECT 1 FROM withdraw_requests w WHERE w.id=h.request_id AND w.status='pending')) OR (h.request_type='commission' AND EXISTS(SELECT 1 FROM commission_withdraw_requests c WHERE c.id=h.request_id AND c.status='pending')))");
 return{...totals,open_alerts:Number(r.n),latest_open_alert_id:Number(r.latest_open_alert_id),my_withdrawals:Number(mine.n),my_commissions:Number(commissionMine.n),holds:Number(holds.n),day_start:start,server_time:new Date(),...runtimeInfo(),large_amount:500000,payment:await app.paymentState()};
}
export async function riskRows(db,userId){
 // One statement gives both groups the same snapshot when a review changes.
 // Active requirements stay uncapped; resolved history keeps its latest 30.
 const columns='id,user_id,event_type,risk_type,reason,flag,evidence,related_refs,related_user_ids,review_status,reviewed_by,reviewed_at,created_at,review_version,review_note,owner_required,material_evidence,snapshot_key';
 const[rows]=await db.query(`SELECT ${columns} FROM (
  SELECT ${columns} FROM fraud_alerts WHERE user_id=? AND review_status='open'
  UNION ALL
  (SELECT ${columns} FROM fraud_alerts WHERE user_id=? AND review_status<>'open' ORDER BY created_at DESC,id DESC LIMIT 30)
 ) AS risks ORDER BY (review_status='open') DESC,created_at DESC,id DESC`,[userId,userId]);
 return attachRiskAccounts(db,rows.map(riskView));
}
export async function requestDetail(app,type,id){
 kindOf(type);id=idOf(id);const[[r]]=await app.mysql.query(`SELECT r.*,u.username,u.phone,u.balance,u.commisionBalance AS commission_balance,u.withdraw_hold,u.vip_level,u.language,u.is_frozen,(u.access_ban IS NOT NULL) AS access_banned,u.freeze_reason,u.account_freeze_by,u.account_freeze_at,u.account_freeze_version,u.account_restricted,u.account_restriction_reason,u.account_restriction_by,u.account_restriction_at,u.account_review_version,u.turnover_required,u.turnover_done,u.created_at AS user_created_at,h.on_hold,h.reason AS hold_reason,h.review_class,h.actor_kind AS review_actor_kind,h.actual_amount,h.review_version FROM ${TABLES[type]} r JOIN users u ON u.user_id=r.user_id LEFT JOIN finance_request_holds h ON h.request_type=? AND h.request_id=r.id WHERE r.id=?`,[type,id]);
 if(!r)financeFail('ဒီတောင်းဆိုချက်ကို ရှာမတွေ့ပါ။',404);
 const[risks,audit,notes,names]=await Promise.all([riskRows(app.mysql,r.user_id),app.mysql.query('SELECT id,action,actor,detail,created_at FROM request_audit WHERE request_type=? AND request_id=? ORDER BY id DESC LIMIT 50',[type,id]),app.mysql.query("SELECT n.id,n.note,n.created_at,COALESCE(a.name,s.name) AS staff_name FROM finance_user_notes n LEFT JOIN staff_accounts s ON s.id=n.staff_id AND n.actor_kind='finance' LEFT JOIN admin_users a ON a.id=n.staff_id AND n.actor_kind='owner' WHERE n.user_id=? ORDER BY n.id DESC LIMIT 20",[r.user_id]),staffNames(app.mysql)]);
 const[[check]]=type!=='deposit'?await app.mysql.query('SELECT staff_id,actor_kind,verified_at,fingerprint FROM finance_withdraw_checks WHERE request_type=? AND request_id=?',[type,id]):[[null]];
 const[[receipt]]=type!=='deposit'?await app.mysql.query('SELECT reference,created_at FROM finance_transfer_receipts WHERE request_type=? AND request_id=?',[type,id]):[[null]];
 let eligibility=null;if(type==='commission'&&r.status==='pending'){const gate=await commissionGate(app,app.mysql,r.user_id,{checkPending:false,checkPayment:false});eligibility=gate?{ok:false,code:gate.code,message:commissionGateText(gate.code)}:r.is_frozen==='true'?{ok:false,code:'account_frozen',message:'အကောင့် ယာယီပိတ်ထားသဖြင့် မိတ်ဆက်ခထုတ် အတည်ပြုမရပါ။'}:Number(r.commission_balance)<Number(r.amount)?{ok:false,code:'insufficient_commission',message:'မိတ်ဆက်ခလက်ကျန် မလုံလောက်ပါ။ ပမာဏကို ပြန်စစ်ပေးပါ။'}:{ok:true};}
 const safe=shapeRequest(type,r,names);for(const k of ['tg_chat_id','tg_message_id','tg_base_text','reminder_3_at','reminder_5_at','reminder_10_at'])delete safe[k];
 return{risk_review_key:riskReviewKey(risks),reference_matches:type==='deposit'?await depositReferenceMatches(app.mysql,r):undefined,payout_receipt:await payoutView(app.mysql,type,id),request:safe,eligibility,risks,notes:notes[0],audit:audit[0].map(a=>({...a,actor_name:names[a.actor]||a.actor})),verification:check?{actor_kind:check.actor_kind,staff_id:check.staff_id,verified_at:check.verified_at,current:check.fingerprint===fingerprint(type,r)}:null,receipt:r.transfer_reference_last5?{reference:r.transfer_reference_last5,reference_last5:r.transfer_reference_last5,created_at:r.updated_at}:receipt||null,review_fingerprint:fingerprint(type,r),server_time:new Date()};
}
const optionOf=(value,options,fallback)=>{if(value==null||value==='')return fallback;if(typeof value!=='string'||!Object.hasOwn(options,value))financeFail('စစ်ထုတ်မှု ရွေးချယ်ချက် မမှန်ပါ။');return value};
const rangeOf=q=>{const from=dateOf(q.from),to=dateOf(q.to,true);if(from&&to&&from>=to)financeFail('စတင်ရက်နှင့် ဆုံးရက်ကို ပြန်စစ်ပေးပါ။');return{from,to}};
const balanceOf=value=>{if(value==null||value==='')return null;if(typeof value!=='string'||!/^\d+$/.test(value)||!Number.isSafeInteger(Number(value)))financeFail('လက်ကျန်ငွေပမာဏကို အပေါင်းကိန်းပြည့်ဖြင့် ဖြည့်ပေးပါ။');return Number(value)};
export function financeUserFilter(q={}){
 const w=["u.role='user'"],params=[],search=String(q.q||'').trim().slice(0,100);
 if(search){w.push('(u.username LIKE ? OR u.phone LIKE ? OR u.user_id=?)');params.push(like(search),like(search),/^\d+$/.test(search)&&Number.isSafeInteger(Number(search))?Number(search):0)}
 const account=optionOf(q.account_state,accountStates,'all'),pending=optionOf(q.pending_type,pendingTypes,'all'),alerts=optionOf(q.alert_state,alertStates,'all'),sort=optionOf(q.sort,userSorts,'newest'),risk=optionOf(q.risk_type,riskTypes,'all');
 if(account==='banned')w.push("u.access_ban IS NOT NULL");
 if(account==='normal')w.push("u.access_ban IS NULL AND COALESCE(u.is_frozen,'false')<>'true' AND COALESCE(u.account_restricted,0)=0");
 if(account==='restricted')w.push('u.account_restricted=1');if(account==='frozen'||q.frozen==='true')w.push("u.is_frozen='true'");
 const deposit="EXISTS(SELECT 1 FROM recharge_requests pd WHERE pd.user_id=u.user_id AND pd.status='pending')",withdraw="EXISTS(SELECT 1 FROM withdraw_requests pw WHERE pw.user_id=u.user_id AND pw.status='pending')",commission="EXISTS(SELECT 1 FROM commission_withdraw_requests pc WHERE pc.user_id=u.user_id AND pc.status='pending')";
 if(pending==='any')w.push('('+deposit+' OR '+withdraw+' OR '+commission+')');
 if(pending==='deposit')w.push(deposit);if(pending==='withdraw')w.push(withdraw);if(pending==='commission')w.push(commission);if(pending==='none')w.push('NOT '+deposit+' AND NOT '+withdraw+' AND NOT '+commission);
 if(alerts==='none'&&risk!=='all')financeFail('သတိပေးချက်အမျိုးအစား ရွေးထားပါက သတိပေးချက်ရှိသူများကို ရွေးပေးပါ။');
 if(alerts!=='all'||risk!=='all'){
  let predicate="fa.user_id=u.user_id AND fa.review_status='open'";
  if(risk==='other'){const known=Object.keys(riskTypes).filter(k=>!['all','other'].includes(k));predicate+=' AND (fa.risk_type IS NULL OR fa.risk_type NOT IN ('+known.map(()=>'?').join(',')+'))';params.push(...known)}
  else if(risk!=='all'){predicate+=' AND fa.risk_type=?';params.push(risk)}
  w.push((alerts==='none'?'NOT ':'')+'EXISTS(SELECT 1 FROM fraud_alerts fa WHERE '+predicate+')');
 }
 const{from,to}=rangeOf(q);if(from){w.push('u.created_at>=?');params.push(from)}if(to){w.push('u.created_at<?');params.push(to)}
 const min=balanceOf(q.balance_min),max=balanceOf(q.balance_max);if(min!==null&&max!==null&&min>max)financeFail('အနည်းဆုံးပမာဏသည် အများဆုံးပမာဏထက် မကျော်ရပါ။');if(min!==null){w.push('u.balance>=?');params.push(min)}if(max!==null){w.push('u.balance<=?');params.push(max)}
 const order={newest:'u.created_at DESC,u.user_id DESC',last_active:'last_active_at DESC,u.user_id DESC',balance_high:'u.balance DESC,u.user_id DESC',balance_low:'u.balance ASC,u.user_id ASC'}[sort];
 return{where:w.join(' AND '),params,order};
}
export async function listFinanceUsers(app,q={}){
 const{page,limit,offset}=pageOf(q),f=financeUserFilter(q);
 const[[{total}]]=await app.mysql.query(`SELECT COUNT(*) AS total FROM users u WHERE ${f.where}`,f.params);
 const[rows]=await app.mysql.query(`SELECT u.user_id,u.username,u.phone,u.balance,u.withdraw_hold,u.vip_level,u.is_frozen,(u.access_ban IS NOT NULL) AS access_banned,u.account_restricted,u.created_at,COALESCE((SELECT MAX(d.last_seen_at) FROM player_devices d WHERE d.user_id=u.user_id),u.created_at) AS last_active_at,(SELECT COUNT(*) FROM fraud_alerts f WHERE f.user_id=u.user_id AND f.review_status='open') AS open_alerts,(SELECT COUNT(*) FROM recharge_requests pd WHERE pd.user_id=u.user_id AND pd.status='pending') AS pending_deposits,(SELECT COUNT(*) FROM withdraw_requests pw WHERE pw.user_id=u.user_id AND pw.status='pending') AS pending_withdrawals,(SELECT COUNT(*) FROM commission_withdraw_requests pc WHERE pc.user_id=u.user_id AND pc.status='pending') AS pending_commissions FROM users u WHERE ${f.where} ORDER BY ${f.order} LIMIT ? OFFSET ?`,[...f.params,limit,offset]);
 return pageResult(rows.map(r=>({...r,balance:Number(r.balance),withdraw_hold:Number(r.withdraw_hold),account_restricted:!!Number(r.account_restricted),is_frozen:r.is_frozen==='true',open_alerts:Number(r.open_alerts),pending_deposits:Number(r.pending_deposits),pending_withdrawals:Number(r.pending_withdrawals),pending_commissions:Number(r.pending_commissions)})),total,page,limit);
}
export async function financeUser(app,id){
 id=idOf(id);const[[record]]=await app.mysql.query("SELECT u.user_id,u.username,u.phone,u.language,u.balance,u.withdraw_hold,u.vip_level,u.is_frozen,(u.access_ban IS NOT NULL) AS access_banned,u.freeze_reason,u.account_freeze_by,u.account_freeze_at,u.account_freeze_version,u.account_restricted,u.account_restriction_reason,u.account_restriction_by,u.account_restriction_at,u.account_review_version,u.turnover_required,u.turnover_done,u.created_at,w.user_id AS wallet_user_id,w.cleared_balance AS wallet_cleared,w.cycle AS wallet_cycle,w.requirement_open AS wallet_open,w.last_done AS wallet_done FROM users u LEFT JOIN withdrawal_wallets w ON w.user_id=u.user_id WHERE u.user_id=? AND u.role='user'",[id]);if(!record)financeFail('ကစားသူအကောင့်ကို ရှာမတွေ့ပါ။',404);
 const {wallet_user_id,wallet_cleared,wallet_cycle,wallet_open,wallet_done,...u}=record;
 const wallet=projectWithdrawalWallet(u,wallet_user_id?{cleared_balance:wallet_cleared,cycle:wallet_cycle,requirement_open:wallet_open,last_done:wallet_done}:null);

 const[deposits,withdrawals,risks,notes,notifications,bets]=await Promise.all([
  app.mysql.query('SELECT id,amount,method,status,created_at,updated_at FROM recharge_requests WHERE user_id=? ORDER BY id DESC LIMIT 20',[id]),
  app.mysql.query('SELECT id,amount,method,status,created_at,updated_at FROM withdraw_requests WHERE user_id=? ORDER BY id DESC LIMIT 20',[id]),riskRows(app.mysql,id),
  app.mysql.query("SELECT n.id,n.note,n.created_at,COALESCE(a.name,s.name) AS staff_name FROM finance_user_notes n LEFT JOIN staff_accounts s ON s.id=n.staff_id AND n.actor_kind='finance' LEFT JOIN admin_users a ON a.id=n.staff_id AND n.actor_kind='owner' WHERE n.user_id=? ORDER BY n.id DESC LIMIT 30",[id]),
  app.mysql.query("SELECT id,type,myanmar_notification,notification,is_seen,created_at FROM notifications WHERE user_id=? AND type IN ('finance_support','finance_freeze','finance_unfreeze') ORDER BY id DESC LIMIT 20",[id]),
  app.mysql.query("SELECT 'one' AS kind,id,play_id,amount,status,created_at FROM requestone WHERE user_id=? UNION ALL SELECT 'two',id,play_id,amount,status,created_at FROM requesttwo WHERE user_id=? ORDER BY created_at DESC LIMIT 20",[id,id]),
 ]);
 const[[sum]]=await app.mysql.query("SELECT (SELECT COALESCE(SUM(amount),0) FROM recharge_requests WHERE user_id=? AND status='completed') AS deposited,(SELECT COALESCE(SUM(amount),0) FROM withdraw_requests WHERE user_id=? AND status='completed') AS withdrawn,(SELECT COUNT(*) FROM recharge_requests WHERE user_id=?) AS deposits_total,(SELECT COUNT(*) FROM withdraw_requests WHERE user_id=?) AS withdrawals_total",[id,id,id,id]);
 return{presence:await playerPresence(app,id,{sensitive:false}),user:{...u,withdrawable_amount:wallet.cleared,withdrawal_restricted_amount:wallet.restricted,balance:Number(u.balance),withdraw_hold:Number(u.withdraw_hold),account_restricted:!!Number(u.account_restricted),can_release_account_review:financeCanReleaseReview(u),can_unfreeze:financeCanUnfreeze(u),account_freeze_version:Number(u.account_freeze_version||0),is_frozen:u.is_frozen==='true',turnover_remaining:Math.max(0,Number(u.turnover_required)-Number(u.turnover_done)),deposited:Number(sum.deposited),withdrawn:Number(sum.withdrawn),online:app.wsConnections?.has(String(id))||false},deposits_total:Number(sum.deposits_total),withdrawals_total:Number(sum.withdrawals_total),deposits:deposits[0],withdrawals:withdrawals[0],risks,notes:notes[0],notifications:notifications[0],bets:bets[0]};
}
export function financeRiskFilter(q={},staff){
 const status=optionOf(q.status,reviewStates,'open'),type=optionOf(q.risk_type,riskTypes,'all'),sort=optionOf(q.sort,riskSorts,'oldest'),w=['1=1'],params=[];
 if(status!=='all'){w.push('f.review_status=?');params.push(status)}
 const known=Object.keys(riskTypes).filter(k=>!['all','other'].includes(k));
 if(type==='other'){w.push('(f.risk_type IS NULL OR f.risk_type NOT IN ('+known.map(()=>'?').join(',')+'))');params.push(...known)}else if(type!=='all'){w.push('f.risk_type=?');params.push(type)}
 const search=String(q.q||'').trim().slice(0,100);if(search){w.push('(u.username LIKE ? OR u.phone LIKE ? OR f.id=? OR f.user_id=? OR f.related_refs LIKE ? OR f.reason LIKE ? OR f.flag LIKE ?)');const id=/^\d+$/.test(search)&&Number.isSafeInteger(Number(search))?Number(search):0;params.push(like(search),like(search),id,id,like(search),like(search),like(search))}
 const{from,to}=rangeOf(q);if(from){w.push('f.created_at>=?');params.push(from)}if(to){w.push('f.created_at<?');params.push(to)}
 if(q.reviewer&&q.reviewer!=='all'){let actor;if(q.reviewer==='mine'){if(!staff?.id)financeFail('ဝန်ထမ်းဝင်ခွင့် မရသေးပါ။',401);actor=actorOf(staff)}else if(typeof q.reviewer==='string'&&q.reviewer.startsWith('actor:')&&q.reviewer.length>6&&q.reviewer.length<=106)actor=q.reviewer.slice(6);else financeFail('စစ်ဆေးသူ ရွေးချယ်မှု မမှန်ပါ။');w.push('f.reviewed_by=?');params.push(actor)}
 const direction=sort==='oldest'?'ASC':'DESC';return{where:w.join(' AND '),params,order:`f.created_at ${direction},f.id ${direction}`};
}
export async function listFinanceRisks(app,q={},staff){
 const{page,limit,offset}=pageOf(q),f=financeRiskFilter(q,staff),joins='FROM fraud_alerts f LEFT JOIN users u ON u.user_id=f.user_id WHERE '+f.where;
 const[[{total}]]=await app.mysql.query('SELECT COUNT(*) AS total '+joins,f.params);
 const[rows]=await app.mysql.query('SELECT f.id,f.user_id,f.event_type,f.review_version,f.review_note,f.owner_required,f.material_evidence,f.snapshot_key,f.risk_type,f.reason,f.evidence,f.flag,f.related_refs,f.related_user_ids,f.review_status,f.reviewed_by,f.reviewed_at,f.created_at,u.username,u.phone,u.is_frozen '+joins+' ORDER BY '+f.order+' LIMIT ? OFFSET ?',[...f.params,limit,offset]);return pageResult(await attachRiskAccounts(app.mysql,rows.map(riskView)),total,page,limit);
}
export async function financeDirectoryOptions(app){
 const[names,rows]=await Promise.all([staffNames(app.mysql),app.mysql.query("SELECT DISTINCT reviewed_by FROM fraud_alerts WHERE reviewed_by IS NOT NULL AND reviewed_by<>'' ORDER BY reviewed_by LIMIT 200")]);
 const actors=new Set([...Object.keys(names),...rows[0].map(r=>r.reviewed_by)]);
 return{reviewers:[...actors].sort((a,b)=>a.localeCompare(b)).map(actor=>({value:'actor:'+actor,label:names[actor]?names[actor]+' · '+actor:actor}))};
}
export async function listFinanceAudit(app,q={},staff){
 const{page,limit,offset}=pageOf(q),w=['1=1'],p=[];
 if(q.mine==='true'){w.push('a.staff_id=?');p.push(staff.id)}
 const staffQuery=String(q.staff||'').trim().slice(0,100);if(staffQuery){w.push(/^\d+$/.test(staffQuery)?'a.staff_id=?':'s.name LIKE ?');p.push(/^\d+$/.test(staffQuery)?idOf(staffQuery):like(staffQuery))}
 if(q.action){if(!/^[a-z][a-z0-9_-]{0,60}$/.test(q.action))financeFail('လုပ်ဆောင်ချက်အမျိုးအစား မမှန်ပါ။');w.push('a.action=?');p.push(q.action)}
 if(q.target_type){if(!['deposit','withdraw','commission','user','risk','payment_service'].includes(q.target_type))financeFail('မှတ်တမ်းအမျိုးအစား မမှန်ပါ။');w.push('a.target_type=?');p.push(q.target_type)}
 if(q.target_id){w.push('a.target_id=?');p.push(idOf(q.target_id))}
 const from=dateOf(q.from),to=dateOf(q.to,true);if(from&&to&&from>=to)financeFail('ရက်အပိုင်းအခြားကို ပြန်စစ်ပေးပါ။');if(from){w.push('a.created_at>=?');p.push(from)}if(to){w.push('a.created_at<?');p.push(to)}
 const query=String(q.q||'').trim().slice(0,100);let searchJoins='';
 if(query){
  // Follow the typed target to its player without conflating payout/user IDs.
  searchJoins=` LEFT JOIN recharge_requests ad ON a.target_type='deposit' AND ad.id=a.target_id LEFT JOIN withdraw_requests aw ON a.target_type='withdraw' AND aw.id=a.target_id LEFT JOIN commission_withdraw_requests ac ON a.target_type='commission' AND ac.id=a.target_id LEFT JOIN fraud_alerts af ON a.target_type='risk' AND af.id=a.target_id LEFT JOIN users au ON au.user_id=CASE WHEN a.target_type='user' THEN a.target_id ELSE COALESCE(ad.user_id,aw.user_id,ac.user_id,af.user_id) END`;
  const terms=['s.name LIKE ?','a.detail LIKE ?','au.username LIKE ?','au.phone LIKE ?'];p.push(like(query),like(query),like(query),like(query));
  if(/^\d+$/.test(query)&&Number.isSafeInteger(Number(query))){terms.push('a.target_id=?');p.push(Number(query))}
  w.push('('+terms.join(' OR ')+')');
 }
 const joins='FROM finance_audit a LEFT JOIN staff_accounts s ON s.id=a.staff_id'+searchJoins+' WHERE '+w.join(' AND ');
 const[[{total}]]=await app.mysql.query('SELECT COUNT(*) AS total '+joins,p);const[rows]=await app.mysql.query('SELECT a.id,a.staff_id,a.action,a.target_type,a.target_id,a.detail,a.created_at,s.name AS staff_name '+joins+' ORDER BY a.id DESC LIMIT ? OFFSET ?',[...p,limit,offset]);return pageResult(rows,total,page,limit);
}
