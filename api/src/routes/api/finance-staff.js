import {completedDepositChoices} from '../../services/depositReferences.js';
import {financeAdjustBalance} from '../../services/financeBalanceAdjustment.js';
import {riskRelatedAccounts} from '../../services/riskAccounts.js';
import {riskDetail} from '../../services/risk.js';
import {accountAccessDetail,changeAccessBan} from '../../services/accountAccess.js';
import {payoutWorkHolder,payoutWorkView} from '../../services/payoutWork.js';
import {uploadPayoutReceipt,downloadPayoutReceipt,PAYOUT_IMAGE_LIMIT} from '../../services/payoutReceipts.js';
import crypto from 'node:crypto';
import {playerDevices} from '../../services/playerDevices.js';
import {playerHistory,exportPlayerHistory} from '../../services/playerHistory.js';
import {runtimeInfo} from '../../services/runtime.js';
import {ensureFinanceSchema} from '../../services/financeSchema.js';
import {registerFinanceAuth,financeFail} from '../../services/financeAuth.js';
import {TABLES,actorOf,operationTable,kindOf,idOf,dateOf,requestFilter,requestSort,auditFinance,financeSummary,listFinanceRequests,requestDetail,listFinanceUsers,financeUser,listFinanceRisks,listFinanceAudit,staffNames,financeDirectoryOptions} from '../../services/financeData.js';
import {mintReview,financeWalletAction,financeUserAction,financeRiskReview,notificationTemplates,rejectionReasons,rejectionReasonsByType} from '../../services/financeControl.js';
export default async function financeStaffRoutes(app,options={}){
 await ensureFinanceSchema(app.mysql);let secret;
 if(options.owner){
  secret=crypto.createHmac('sha256',process.env.ADMIN_JWT_SECRET).update('owner-finance-review-v1').digest('hex');
  app.addHook('onRequest',async(req,reply)=>{
   reply.header('Cache-Control','no-store');if(!/^Bearer \S+$/i.test(req.headers.authorization||''))return reply.code(401).send({detail:'စီမံခန့်ခွဲသူအကောင့်မှ ပြန်ဝင်ပေးပါ။'});await app.authenticateAdmin(req,reply);if(reply.sent)return;await app.requireSuperAdmin(req,reply);if(reply.sent)return;
   req.financeStaff={id:Number(req.currentAdmin.admin_id),name:req.currentAdmin.name,role:'super_admin',kind:'owner',csrf:req.headers.authorization,actor:'admin#'+req.currentAdmin.admin_id};
  });
  app.get('/session',async req=>({staff:{id:req.financeStaff.id,name:req.financeStaff.name,actor:actorOf(req.financeStaff),role:'super_admin'},csrf:'',...runtimeInfo()}));
 }else ({secret}=await registerFinanceAuth(app));
 app.addHook('preHandler',async req=>{if(req.financeStaff)req.financeStaff.workHolder=payoutWorkHolder(secret,req.financeStaff,req.headers['x-finance-work']);});
 app.get('/config',async()=>({notifications:notificationTemplates,rejections:rejectionReasons,rejections_by_type:rejectionReasonsByType,permissions:{access_ban:true,release_access_ban:'finance_origin',approve_deposit:true,complete_withdraw:true,complete_commission:true,hold:true,notify:true,note:true,freeze:true,unfreeze:'finance_origin',change_password:false,bonus:false,adjust_balance:true,manage_staff:false,payment_service:true,account_review:true,release_account_review:'finance_origin'},large_amount:500000,...runtimeInfo()}));
 app.get('/summary',async req=>financeSummary(app,req.financeStaff));
 app.get('/payment',async()=>app.paymentState());
 app.post('/payment',async req=>{
  const {service,mode,expected_revision}=req.body||{};
  if(!['deposit','withdraw'].includes(service)||!['open','closed','auto'].includes(mode))financeFail('ငွေသွင်း သို့မဟုတ် ငွေထုတ်နှင့် ဖွင့်/ပိတ် သတ်မှတ်ချက်ကို ရွေးပေးပါ။');
  if(!Number.isSafeInteger(expected_revision)||expected_revision<0)financeFail('လက်ရှိဝန်ဆောင်မှုအခြေအနေကို ပြန်ဖတ်ပြီးမှ ဖွင့်/ပိတ် ဆောင်ရွက်ပေးပါ။',409);
  const actor=actorOf(req.financeStaff),state=await app.setPaymentOverride(mode,actor,service,expected_revision);
  await auditFinance(app.mysql,req.financeStaff,'set_payment_service','payment_service',0,{service,mode,actor});
  return state;
 });

 app.get('/alerts/:id/related-accounts',async req=>riskRelatedAccounts(app.mysql,idOf(req.params.id),req.query));
 app.get('/alerts/:id',async req=>riskDetail(app.mysql,idOf(req.params.id)));
 app.get('/requests/:type',async req=>listFinanceRequests(app,kindOf(req.params.type),req.query,actorOf(req.financeStaff)));
 app.get('/requests/deposit/:id/related',req=>completedDepositChoices(app.mysql,req.params.id,req.query));
 app.get('/requests/:type/:id',async req=>{const type=kindOf(req.params.type),r=await requestDetail(app,type,idOf(req.params.id));return{...r,payout_work:await payoutWorkView(app.mysql,type,req.params.id,req.financeStaff.workHolder,r.request),review_token:mintReview(secret,req.financeStaff,type,r.request,r.review_fingerprint)}});
 app.post('/requests/:type/:id/receipt',{bodyLimit:PAYOUT_IMAGE_LIMIT+16384},req=>uploadPayoutReceipt(app,req,req.params.type,req.params.id));
 app.get('/requests/:type/:id/receipt',(req,reply)=>downloadPayoutReceipt(app,req,reply));
 app.post('/requests/:type/:id/:action',async req=>financeWalletAction(app,req.financeStaff,secret,kindOf(req.params.type),req.params.id,req.params.action,req.body));
 app.get('/operations/:operationId',async req=>{
  const id=req.params.operationId;if(!/^[-\w]{12,80}$/.test(id))financeFail('လုပ်ဆောင်ချက်အမှတ် မမှန်ပါ။');
  const[[row]]=await app.mysql.query(`SELECT action,target_type,target_id,response FROM ${operationTable(req.financeStaff)} WHERE staff_id=? AND operation_id=?`,[req.financeStaff.id,id]);
  return row?.response?{found:true,action:row.action,target_type:row.target_type,target_id:Number(row.target_id),user_id:Number(row.target_id),result:typeof row.response==='string'?JSON.parse(row.response):row.response}:{found:false};
 });
 app.get('/users',async req=>listFinanceUsers(app,req.query));
 app.get('/users/:id/history/export',async(req,reply)=>{const result=await exportPlayerHistory(app.mysql,req.params.id,req.query);await auditFinance(app.mysql,req.financeStaff,'export_history','user',Number(req.params.id),{count:result.count,view:req.query.view||'events',from:req.query.from||null,to:req.query.to||null});reply.header('Content-Type','text/csv; charset=utf-8');return result.csv});
 app.get('/users/:id/history/devices',async req=>playerDevices(app.mysql,req.params.id,req.query,false));
 app.get('/users/:id/history',async req=>playerHistory(app.mysql,req.params.id,req.query));
 app.get('/users/:id/history/daily',async req=>playerHistory(app.mysql,req.params.id,req.query,'daily'));
 app.get('/users/:id',async req=>financeUser(app,req.params.id));
 app.get('/users/:id/access',async req=>accountAccessDetail(app.mysql,idOf(req.params.id),{finance:!options.owner}));
 app.post('/users/:id/access',async req=>changeAccessBan(app,req));
 app.post('/users/:id/adjust-balance',async(req,reply)=>{const result=await financeAdjustBalance(app,req.financeStaff,req.params.id,req.body);return reply.code(result.status_code||200).send(result);});
 app.post('/users/:id/:action',async req=>financeUserAction(app,req.financeStaff,req.params.id,req.params.action,req.body));
 app.get('/alerts',async req=>listFinanceRisks(app,req.query,req.financeStaff));
 app.get('/directory-options',async()=>financeDirectoryOptions(app));
 app.post('/alerts/:id/review',async req=>financeRiskReview(app,req.financeStaff,req.params.id,req.body||{}));
 app.get('/audit',async req=>{
  if(!options.owner)return listFinanceAudit(app,req.query,req.financeStaff);
  const {pageOf,pageResult}=await import('../../services/financeData.js'),{page,limit,offset}=pageOf(req.query),w=["a.target_type IN ('deposit','withdraw','commission','user','risk','payment_service')"],p=[];
  if(req.query.mine==='true'){w.push('a.admin_id=?');p.push(req.financeStaff.id)}
  for(const k of ['action','target_type','target_id'])if(req.query[k]){w.push('a.'+k+'=?');p.push(req.query[k])}
  for(const[k,sign]of [['from','>='],['to','<']])if(req.query[k]){w.push('a.created_at'+sign+'?');p.push(dateOf(req.query[k],k==='to'))}
  if(req.query.q){w.push('(a.detail LIKE ? OR u.name LIKE ?)');p.push('%'+String(req.query.q).slice(0,100)+'%','%'+String(req.query.q).slice(0,100)+'%')}
  const joins=' FROM admin_audit_log a LEFT JOIN admin_users u ON u.id=a.admin_id WHERE '+w.join(' AND '),[[{total}]]=await app.mysql.query('SELECT COUNT(*) total'+joins,p),[rows]=await app.mysql.query('SELECT a.*,a.admin_id AS staff_id,u.name AS staff_name'+joins+' ORDER BY a.id DESC LIMIT ? OFFSET ?',[...p,limit,offset]);return pageResult(rows,total,page,limit);
 });
 app.get('/export/:type',async(req,reply)=>{
  const type=kindOf(req.params.type),today=new Date(Date.now()+390*60000).toISOString().slice(0,10),q={...req.query,from:req.query.from||today,to:req.query.to||today};
  const start=dateOf(q.from),end=dateOf(q.to,true);if(end-start>31*86400000)financeFail('ဒေါင်းလုဒ်အတွက် 31 ရက်အတွင်း ရက်အပိုင်းအခြားကို ရွေးပေးပါ။');
  const f=requestFilter(type,q,actorOf(req.financeStaff)),extra=type==='deposit'?'r.transaction_number AS transfer_reference,r.recipient_name,r.recipient_phone,r.bonus_amount':"COALESCE(r.transfer_reference_last5,fr.reference) AS transfer_reference,NULL AS recipient_name,NULL AS recipient_phone,0 AS bonus_amount";
  const[rows]=await app.mysql.query(`SELECT r.id,u.username,u.phone,r.amount,r.method,r.acc_name,r.acc_number,r.status,r.created_at,r.updated_at,r.completed_by,r.cancel_reason,${extra} FROM ${TABLES[type]} r JOIN users u ON u.user_id=r.user_id LEFT JOIN finance_request_holds h ON h.request_type=? AND h.request_id=r.id LEFT JOIN finance_transfer_receipts fr ON fr.request_type=? AND fr.request_id=r.id WHERE ${f.where} ORDER BY ${requestSort(q)} LIMIT 2001`,[type,type,...f.params]);if(rows.length>2000)financeFail('စာရင်း 2000 ထက် များနေပါသည်။ ရက်အပိုင်းအခြားကို လျှော့ပြီး ထပ်ယူပေးပါ။');
  const names=await staffNames(app.mysql);
  const cell=v=>{let s=String(v??'');if(/^[\s]*[=+\-@]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
  const time=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Yangon',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false,numberingSystem:'latn'});
  const csv=[['အမှတ်','ကစားသူ','ဖုန်း','ပမာဏ (ကျပ်)','ငွေလွှဲနည်း','အကောင့်အမည်','အကောင့်နံပါတ်','အခြေအနေ','တင်ချိန် (မြန်မာ)','ဆောင်ရွက်ချိန် (မြန်မာ)','ဆောင်ရွက်သူ','ငွေလွှဲမှတ်တမ်းအမှတ်','လက်ခံအကောင့်အမည်','လက်ခံအကောင့်နံပါတ်','သီးခြားဆုကြေး (ကျပ်)','ပယ်ဖျက်အကြောင်းရင်း'],...rows.map(r=>[r.id,r.username,r.phone,r.amount,r.method==='kpay'?'KPay':'Wave Money',r.acc_name,r.acc_number,({pending:'စောင့်ဆိုင်းဆဲ',completed:'အတည်ပြုပြီး',cancelled:'ပယ်ဖျက်ပြီး',declined:'ပယ်ဖျက်ပြီး'})[r.status]||r.status,time.format(new Date(r.created_at)),r.status==='pending'?'':time.format(new Date(r.updated_at)),names[r.completed_by]||r.completed_by,r.transfer_reference,r.recipient_name,r.recipient_phone,r.bonus_amount||0,r.cancel_reason])].map(row=>row.map(cell).join(',')).join('\r\n');
  await auditFinance(app.mysql,req.financeStaff,'export',type,0,{from:q.from,to:q.to,count:rows.length,date_field:q.date_field||'created',user_id:q.user_id||null,status:q.status||'all'});reply.header('Content-Type','text/csv; charset=utf-8').header('Content-Disposition',`attachment; filename="galone-${type}-${today}.csv"`);return '\uFEFF'+csv;
 });
}
