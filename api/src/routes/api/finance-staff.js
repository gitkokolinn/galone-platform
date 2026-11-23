import {runtimeInfo} from '../../services/runtime.js';
import {ensureFinanceSchema} from '../../services/financeSchema.js';
import {registerFinanceAuth,financeFail} from '../../services/financeAuth.js';
import {TABLES,actorOf,kindOf,idOf,dateOf,requestFilter,auditFinance,financeSummary,listFinanceRequests,requestDetail,listFinanceUsers,financeUser,listFinanceRisks,listFinanceAudit} from '../../services/financeData.js';
import {mintReview,financeWalletAction,financeUserAction,financeRiskReview,notificationTemplates,rejectionReasons} from '../../services/financeControl.js';
export default async function financeStaffRoutes(app){
 await ensureFinanceSchema(app.mysql);const{secret}=await registerFinanceAuth(app);
 app.get('/config',async()=>({notifications:notificationTemplates,rejections:rejectionReasons,permissions:{approve_deposit:true,complete_withdraw:true,hold:true,notify:true,note:true,freeze:true,unfreeze:false,change_password:false,bonus:false,adjust_balance:false,manage_staff:false,payment_service:true},large_amount:500000,...runtimeInfo()}));
 app.get('/summary',async req=>financeSummary(app,req.financeStaff));
 app.get('/payment',async()=>app.paymentState());
 app.post('/payment',async req=>{
  const {service,mode}=req.body||{};
  if(!['deposit','withdraw'].includes(service)||!['open','closed','auto'].includes(mode))financeFail('ငွေသွင်း သို့မဟုတ် ငွေထုတ်နှင့် ဖွင့်/ပိတ် သတ်မှတ်ချက်ကို ရွေးပေးပါ။');
  const actor=actorOf(req.financeStaff),state=await app.setPaymentOverride(mode,actor,service);
  await auditFinance(app.mysql,req.financeStaff,'set_payment_service','payment_service',0,{service,mode,actor});
  return state;
 });

 app.get('/requests/:type',async req=>listFinanceRequests(app,kindOf(req.params.type),req.query,actorOf(req.financeStaff)));
 app.get('/requests/:type/:id',async req=>{const type=kindOf(req.params.type),r=await requestDetail(app,type,idOf(req.params.id));return{...r,review_token:mintReview(secret,req.financeStaff,type,r.request,r.review_fingerprint)}});
 app.post('/requests/:type/:id/:action',async req=>financeWalletAction(app,req.financeStaff,secret,kindOf(req.params.type),req.params.id,req.params.action,req.body));
 app.get('/users',async req=>listFinanceUsers(app,req.query));
 app.get('/users/:id',async req=>financeUser(app,req.params.id));
 app.post('/users/:id/:action',async req=>financeUserAction(app,req.financeStaff,req.params.id,req.params.action,req.body));
 app.get('/alerts',async req=>listFinanceRisks(app,req.query));
 app.post('/alerts/:id/review',async req=>financeRiskReview(app,req.financeStaff,req.params.id,req.body||{}));
 app.get('/audit',async req=>listFinanceAudit(app,req.query,req.financeStaff));
 app.get('/export/:type',async(req,reply)=>{
  const type=kindOf(req.params.type),today=new Date(Date.now()+390*60000).toISOString().slice(0,10),q={...req.query,from:req.query.from||today,to:req.query.to||today};
  const start=dateOf(q.from),end=dateOf(q.to,true);if(end-start>31*86400000)financeFail('ဒေါင်းလုဒ်အတွက် 31 ရက်အတွင်း ရက်အပိုင်းအခြားကို ရွေးပေးပါ။');
  const f=requestFilter(type,q,actorOf(req.financeStaff));const[rows]=await app.mysql.query(`SELECT r.id,u.username,u.phone,r.amount,r.method,r.acc_name,r.acc_number,r.status,r.created_at,r.completed_by FROM ${TABLES[type]} r JOIN users u ON u.user_id=r.user_id LEFT JOIN finance_request_holds h ON h.request_type=? AND h.request_id=r.id WHERE ${f.where} ORDER BY r.created_at DESC,r.id DESC LIMIT 2001`,[type,...f.params]);if(rows.length>2000)financeFail('စာရင်း 2000 ထက် များနေပါသည်။ ရက်အပိုင်းအခြားကို လျှော့ပြီး ထပ်ယူပေးပါ။');
  const cell=v=>{let s=String(v??'');if(/^[\s]*[=+\-@]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
  const time=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Yangon',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false,numberingSystem:'latn'});
  const csv=[['အမှတ်','ကစားသူ','ဖုန်း','ပမာဏ (ကျပ်)','ငွေလွှဲနည်း','အကောင့်အမည်','အကောင့်နံပါတ်','အခြေအနေ','တင်ချိန် (မြန်မာ)','ဆောင်ရွက်သူ'],...rows.map(r=>[r.id,r.username,r.phone,r.amount,r.method==='kpay'?'KPay':'Wave Money',r.acc_name,r.acc_number,({pending:'စောင့်ဆိုင်းဆဲ',completed:'အတည်ပြုပြီး',cancelled:'ပယ်ဖျက်ပြီး'})[r.status]||r.status,time.format(new Date(r.created_at)),r.completed_by])].map(row=>row.map(cell).join(',')).join('\r\n');
  await auditFinance(app.mysql,req.financeStaff,'export',type,0,{from:q.from,to:q.to,count:rows.length});reply.header('Content-Type','text/csv; charset=utf-8').header('Content-Disposition',`attachment; filename="galone-${type}-${today}.csv"`);return '\uFEFF'+csv;
 });
}
