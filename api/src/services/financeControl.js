import {setAccountFreeze,financeCanUnfreeze} from './accountFreeze.js';
import {commissionGate,commissionGateText} from './commissionGate.js';
import {claimCommission,completeCommission,cancelCommission} from './commissionPayout.js';
import {setAccountReview,publishAccountReview,financeCanReleaseReview} from './accountReview.js';
import {refreshRequestMessage} from './requestMessages.js';
import crypto from 'node:crypto';
import {financeFail,equal} from './financeAuth.js';
import {TABLES,actorOf,operationTable,idOf,textOf,fingerprint,digest,auditFinance,kindOf} from './financeData.js';
import {approveDeposit,cancelDeposit,claimWithdraw,completeWithdraw,cancelWithdraw} from './money.js';
import {financeHold} from './financeWalletPolicy.js';
import {reportPayout,requirePayoutReceipt,payoutState,assertNotTransferred} from './payoutReceipts.js';
import {reviewRisk} from './risk.js';
export const notificationTemplates={
 transaction:{label:'ငွေလွှဲမှတ်တမ်း ပြန်စစ်ရန်',my:'ငွေလွှဲမှတ်တမ်းအမှတ်နှင့် ပမာဏကို ပြန်စစ်ပြီး ဝန်ဆောင်မှုအဖွဲ့ကို ဆက်သွယ်ပေးပါ။',ch:'请核对转账流水号与金额，并联系客服协助核实。'},
 account:{label:'လက်ခံအကောင့် ပြန်စစ်ရန်',my:'ငွေလက်ခံမည့် အကောင့်အမည်နှင့် နံပါတ်ကို ပြန်စစ်ပြီး ဝန်ဆောင်မှုအဖွဲ့ကို ဆက်သွယ်ပေးပါ။',ch:'请核对收款账户姓名与账号，并联系客服协助处理。'},
 review:{label:'ထပ်မံစစ်ဆေးနေကြောင်း',my:'သင့်တောင်းဆိုချက်ကို ထပ်မံစစ်ဆေးနေပါသည်။ အချက်အလက်ထပ်လိုပါက ဝန်ဆောင်မှုအဖွဲ့မှ အသိပေးပါမည်။',ch:'您的申请正在进一步核查。如需补充资料，客服会通知您。'},
 contact:{label:'ဝန်ဆောင်မှုအဖွဲ့ထံ ဆက်သွယ်ရန်',my:'သင့်အကောင့်အချက်အလက်ကို အတည်ပြုရန် ဝန်ဆောင်မှုအဖွဲ့ကို ဆက်သွယ်ပေးပါ။',ch:'请联系客服核实您的账户资料。'},
};
import {rejectionFor} from './financeRejections.js';
export {rejectionReasons,rejectionReasonsByType} from './financeRejections.js';
export function mintReview(secret,staff,type,row,reviewFingerprint=fingerprint(type,row)){const body=Buffer.from(JSON.stringify({staff:staff.id,session:digest(staff.csrf),type,id:Number(row.id),fingerprint:reviewFingerprint,exp:Date.now()+10*60000})).toString('base64url');return body+'.'+crypto.createHmac('sha256',secret).update(body).digest('hex')}
function checkReview(secret,staff,type,row,token){
 if(typeof token!=='string'||token.length>2048)financeFail('တောင်းဆိုချက်အသေးစိတ်ကို ပြန်ဖွင့်ပြီး စစ်ပေးပါ။',409);const[body,sig,...rest]=token.split('.');if(rest.length||!equal(sig,crypto.createHmac('sha256',secret).update(body||'').digest('hex')))financeFail('စစ်ဆေးထားသောအချက်အလက် မမှန်ပါ။ ပြန်ဖွင့်စစ်ပေးပါ။',409);
 let v;try{v=JSON.parse(Buffer.from(body,'base64url').toString())}catch{financeFail('စစ်ဆေးမှုအချက်အလက် မမှန်ပါ။',409)}
 if(v.staff!==staff.id||v.session!==digest(staff.csrf)||v.type!==type||v.id!==Number(row.id)||!Number.isFinite(v.exp)||v.exp<Date.now()||v.fingerprint!==fingerprint(type,row))financeFail('အချက်အလက် ပြောင်းသွားပါပြီ သို့မဟုတ် စစ်ဆေးချိန်ကုန်သွားပါပြီ။ အသစ်ပြန်စစ်ပေးပါ။',409);
}
export async function financeOperation(app,staff,operationId,action,type,id,payload,fn){
 if(typeof operationId!=='string'||!/^[-\w]{12,80}$/.test(operationId))financeFail('လုပ်ဆောင်ချက် အမှတ်မမှန်ပါ။ စာမျက်နှာကို ပြန်ဖွင့်ပေးပါ။');
 const table=operationTable(staff),hash=digest(payload),conn=await app.mysql.getConnection();
 try{
  await conn.beginTransaction();
  try{await conn.query(`INSERT INTO ${table}(staff_id,operation_id,action,target_type,target_id,request_hash) VALUES(?,?,?,?,?,?)`,[staff.id,operationId,action,type,id,hash])}catch(e){if(e.code!=='ER_DUP_ENTRY')throw e;await conn.rollback();const[[old]]=await conn.query(`SELECT action,target_type,target_id,request_hash,response FROM ${table} WHERE staff_id=? AND operation_id=?`,[staff.id,operationId]);if(!old||old.action!==action||old.target_type!==type||Number(old.target_id)!==id||old.request_hash!==hash)financeFail('လုပ်ဆောင်ချက်အမှတ်ကို မတူသောအချက်အလက်ဖြင့် ပြန်သုံးမရပါ။',409);let response=old.response;if(typeof response==='string')response=JSON.parse(response);return{...response,duplicate:true}}
  const result=await fn(conn);await auditFinance(conn,staff,action,type,id,payload);await conn.query(`UPDATE ${table} SET response=? WHERE staff_id=? AND operation_id=?`,[JSON.stringify(result),staff.id,operationId]);await conn.commit();return{...result,duplicate:false};
 }catch(e){await conn.rollback().catch(()=>{});throw e}finally{conn.release()}
}
async function lockedRequest(conn,type,id){const[[r]]=await conn.query(`SELECT * FROM ${TABLES[type]} WHERE id=? FOR UPDATE`,[id]);if(!r)financeFail('တောင်းဆိုချက်ကို ရှာမတွေ့ပါ။',404);if(r.status!=='pending')financeFail('ဒီတောင်းဆိုချက်ကို ဆောင်ရွက်ပြီးပါပြီ။ စာရင်းအသစ်ကို ပြန်စစ်ပေးပါ။',409);return r}
function reviewGuard(app,staff,secret,type,body,{frozen=true,hold=true,risk=false,claim=false,verification=false,receipt=false}={}){
 return async(conn,r)=>{
  checkReview(secret,staff,type,r,body.review_token);
  if(!Number.isSafeInteger(Number(r.amount))||Number(r.amount)<1)financeFail('ဒီပမာဏကို Main Admin စစ်ဆေးရန် လွှဲပေးပါ။',409);
  if(hold){const h=await financeHold(conn,type,r.id);if(h)financeFail(h.staff_message,409)}
  const[[u]]=await conn.query("SELECT user_id,role,is_frozen,language,access_ban,account_restricted,commisionBalance FROM users WHERE user_id=? FOR UPDATE",[r.user_id]);if(!u||u.role!=='user')financeFail('ကစားသူအကောင့်ကို ရှာမတွေ့ပါ။',404);
  if(frozen&&u.access_ban)financeFail('အကောင့်အသုံးပြုခွင့် ကန့်သတ်ထားပါသည်။ Main admin စစ်ဆေးပြီးမှ ဆက်လုပ်ပေးပါ။',409);
  if(frozen&&u.is_frozen==='true')financeFail('ကစားသူအကောင့်ကို ယာယီပိတ်ထားပါသည်။ Main Admin စစ်ဆေးပြီးမှ ဆက်လုပ်ပေးပါ။',409);
  if(type!=='deposit'&&frozen&&Number(u.account_restricted))financeFail('ငွေစာရင်းစစ်ဆေးရန် ယာယီကန့်သတ်ထားပါသည်။ အဓိကစီမံခန့်ခွဲသူ စစ်ဆေးရန် လွှဲပေးပါ။',409);
  if(type==='commission'&&frozen){if(Number(u.commisionBalance)<Number(r.amount))financeFail('မိတ်ဆက်ခလက်ကျန် မလုံလောက်ပါ။ ပမာဏကို ပြန်စစ်ပေးပါ။',409);const gate=await commissionGate(app,conn,r.user_id,{checkPending:false,checkPayment:false});if(gate)financeFail(commissionGateText(gate.code),gate.status);}
  if(claim&&r.claimed_by!==actorOf(staff))financeFail('ဒီငွေထုတ်ကို ကိုယ်တိုင်ကိုင်တွယ်ထားမှ ဆက်လုပ်နိုင်ပါသည်။',409);
  if(risk){const[[a]]=await conn.query("SELECT COUNT(*) AS n FROM fraud_alerts WHERE user_id=? AND review_status='open'",[r.user_id]);if(a.n&&body.risk_checked!==true)financeFail('ကစားသူ၏ သတိပေးချက်များကို စစ်ဆေးပြီးကြောင်း အမှန်ခြစ်ပေးပါ။')}
  const reported=type==='deposit'?null:await payoutState(conn,type,r.id);
  if(verification&&!reported){const[[v]]=await conn.query('SELECT * FROM finance_withdraw_checks WHERE request_type=? AND request_id=? FOR UPDATE',[type,r.id]);if(!v||Number(v.staff_id)!==staff.id||v.actor_kind!==(staff.kind==='owner'?'owner':'finance')||v.fingerprint!==fingerprint(type,r)||Date.now()-new Date(v.verified_at).getTime()>15*60000||!r.amount_verified_at)financeFail('လက်ခံသူနှင့် ပမာဏကို ကိုယ်တိုင် ထပ်စစ်ပေးပါ။',409)}
  if(receipt){if(body.bank_checked!==true)financeFail('ငွေလွှဲပြီးကြောင်း အမှန်ခြစ်ပေးပါ။');await requirePayoutReceipt(conn,type,r)}
  await auditFinance(conn,staff,'wallet_review',type,r.id,{fingerprint:fingerprint(type,r),intent:body.action});
 };
}
export async function financeWalletAction(app,staff,secret,type,id,action,body={}){
 kindOf(type);id=idOf(id);body={...body,action};const actor=actorOf(staff);let result;
 if(type!=='deposit'&&action==='takeover-transfer'){
  if(staff.kind!=='owner')financeFail('ငွေလွှဲပြီးသားတောင်းဆိုချက်ကို Main admin ကသာ လွှဲယူနိုင်ပါသည်။',403);
  const reason=textOf(body.reason);if(body.bank_checked!==true||!Number.isSafeInteger(body.expected_version))financeFail('မူလငွေလွှဲနှင့် ပြေစာအခြေအနေကို ပြန်စစ်ပေးပါ။');
  return financeOperation(app,staff,body.operation_id,action,type,id,{reason,version:body.expected_version},async conn=>{
   const r=await lockedRequest(conn,type,id);checkReview(secret,staff,type,r,body.review_token);const state=await payoutState(conn,type,id);if(!state||Number(state.version)!==body.expected_version||state.fingerprint!==fingerprint(type,r))financeFail('တောင်းဆိုချက် ပြောင်းသွားပါပြီ။ အသစ်ပြန်ဖတ်ပေးပါ။',409);
   await conn.query('UPDATE payout_transfer_states SET handled_by=?,version=version+1 WHERE request_type=? AND request_id=?',[actor,type,id]);await conn.query(`UPDATE ${TABLES[type]} SET claimed_by=?,claimed_at=UTC_TIMESTAMP() WHERE id=?`,[actor,id]);await conn.query('INSERT INTO request_audit(request_type,request_id,action,actor,detail) VALUES(?,?,?,?,?)',[type,id,action,actor,JSON.stringify({previous_handler:state.handled_by||state.reported_by,original_transfer_actor:state.reported_by,reason})]);return{ok:true,result:'transfer_taken_over'};
  });
 }
 if(type!=='deposit'&&action==='report-transfer'){
  if(body.bank_checked!==true)financeFail('ငွေလွှဲပြီးကြောင်း အရင်စစ်ပေးပါ။');
  return financeOperation(app,staff,body.operation_id,action,type,id,{},async conn=>{const r=await lockedRequest(conn,type,id);await reviewGuard(app,staff,secret,type,body,{risk:true,claim:true,verification:true})(conn,r);return reportPayout(conn,type,r,actor)});
 }
 if(action==='hold'||action==='release-hold'){
  const reason=textOf(body.reason);return financeOperation(app,staff,body.operation_id,action,type,id,{reason},async conn=>{const r=await lockedRequest(conn,type,id);checkReview(secret,staff,type,r,body.review_token);await conn.query('INSERT INTO finance_request_holds(request_type,request_id,on_hold,reason,staff_id,actor_kind,updated_at) VALUES(?,?,?,?,?,?,UTC_TIMESTAMP(3)) ON DUPLICATE KEY UPDATE on_hold=VALUES(on_hold),reason=VALUES(reason),staff_id=VALUES(staff_id),actor_kind=VALUES(actor_kind),updated_at=VALUES(updated_at)',[type,id,action==='hold'?1:0,reason,staff.id,staff.kind==='owner'?'owner':'finance']);if(type!=='deposit'){await conn.query(`UPDATE ${TABLES[type]} SET amount_verified_at=NULL WHERE id=?`,[id]);await conn.query('DELETE FROM finance_withdraw_checks WHERE request_type=? AND request_id=?',[type,id])}await conn.query('INSERT INTO request_audit(request_type,request_id,action,actor,detail) VALUES(?,?,?,?,?)',[type,id,action==='hold'?'finance_hold':'finance_release_hold',actor,JSON.stringify({reason})]);return{ok:true,result:action}});
 }
 if(type!=='deposit'&&action==='release'){
  const result=await financeOperation(app,staff,body.operation_id,action,type,id,{},async conn=>{
   const r=await lockedRequest(conn,type,id);checkReview(secret,staff,type,r,body.review_token);
   await assertNotTransferred(conn,type,id);
   if(r.claimed_by!==actor)financeFail('မိမိကိုင်တွယ်ထားသော ငွေထုတ်ကိုသာ ပြန်လွှတ်နိုင်ပါတယ်။',409);
   await conn.query(`UPDATE ${TABLES[type]} SET claimed_by=NULL,claimed_at=NULL,amount_verified_at=NULL WHERE id=?`,[id]);
   await conn.query('DELETE FROM finance_withdraw_checks WHERE request_type=? AND request_id=?',[type,id]);
   await conn.query("INSERT INTO request_audit(request_type,request_id,action,actor,detail) VALUES(?,?,'finance_release',?,?)",[type,id,actor,JSON.stringify({previous_claim:r.claimed_by})]);
   return{ok:true,result:'released',id};
  });
  if(type==='withdraw'&&!result.duplicate)refreshRequestMessage(app,'withdraw',id).catch(()=>{});app.broadcastToAdmins?.(type==='commission'?'commission_withdraw_updated':'withdraw_updated',{id});return result;
 }
 if(type!=='deposit'&&action==='verify'){
  const amount=Number(body.amount);if(!Number.isSafeInteger(amount)||amount<=0)financeFail('ပမာဏကို ကျပ်အပြည့်ဖြင့် ထည့်ပေးပါ။');
  return financeOperation(app,staff,body.operation_id,action,type,id,{amount},async conn=>{const r=await lockedRequest(conn,type,id);await reviewGuard(app,staff,secret,type,body,{risk:true,claim:true})(conn,r);if(amount!==Number(r.amount))financeFail('ထည့်ထားသောပမာဏနှင့် တောင်းဆိုချက်ပမာဏ မတူပါ။ ပြန်စစ်ပေးပါ။',409);await conn.query(`UPDATE ${TABLES[type]} SET amount_verified_at=UTC_TIMESTAMP() WHERE id=?`,[id]);await conn.query('INSERT INTO finance_withdraw_checks(request_type,request_id,staff_id,fingerprint,actor_kind,verified_at) VALUES(?,?,?,?,?,UTC_TIMESTAMP(3)) ON DUPLICATE KEY UPDATE staff_id=VALUES(staff_id),fingerprint=VALUES(fingerprint),actor_kind=VALUES(actor_kind),verified_at=VALUES(verified_at)',[type,id,staff.id,fingerprint(type,r),staff.kind==='owner'?'owner':'finance']);await conn.query("INSERT INTO request_audit(request_type,request_id,action,actor,detail) VALUES(?,?,'finance_verified',?,?)",[type,id,actor,JSON.stringify({amount})]);return{ok:true,result:'amount_ok'}});
 }
 if(type==='deposit'&&action==='approve'){
  const amount=Number(body.amount);if(!Number.isSafeInteger(amount)||amount<5000||body.bank_checked!==true)financeFail('လက်ခံငွေစစ်ပြီးကြောင်း အမှန်ခြစ်ပြီး ပမာဏကို ထည့်ပေးပါ။');
  result=await approveDeposit(app,{id,actor,replyAmount:amount,before:reviewGuard(app,staff,secret,type,body,{risk:true})});
 }else if(type!=='deposit'&&action==='claim')result=await (type==='commission'?claimCommission:claimWithdraw)(app,{id,actor,before:reviewGuard(app,staff,secret,type,body,{frozen:false,hold:false})});
 else if(type!=='deposit'&&action==='complete')result=await (type==='commission'?completeCommission:completeWithdraw)(app,{id,actor,requireVerified:true,transferReference:body.transfer_reference,before:reviewGuard(app,staff,secret,type,body,{risk:true,claim:true,verification:true,receipt:true})});
 else if(action==='cancel'){
  let reasons=rejectionFor(type,body.reason_key);if(body.reason_key==='custom')reasons={my:textOf(body.reason_my,255),ch:textOf(body.reason_ch,255)};if(!reasons)financeFail('ပယ်ဖျက်ရသည့် အကြောင်းရင်းကို ရွေးပေးပါ။');
  const[[u]]=await app.mysql.query(`SELECT u.language FROM ${TABLES[type]} r JOIN users u ON u.user_id=r.user_id WHERE r.id=?`,[id]);const reason=u?.language==='ch'?reasons.ch:reasons.my;
  const guard=reviewGuard(app,staff,secret,type,body,{frozen:false,hold:false});result=type==='deposit'?await cancelDeposit(app,{id,actor,reason,reasonKey:body.reason_key,before:guard}):await (type==='commission'?cancelCommission:cancelWithdraw)(app,{id,actor,reason,before:guard});
 }else financeFail('ဒီလုပ်ဆောင်ချက်ကို ငွေစာရင်းဝန်ထမ်းက ဆောင်ရွက်ခွင့်မရှိပါ။',403);
 await auditFinance(app.mysql,staff,'wallet_result',type,id,{action,result:result.result,final_status:result.status||(['completed','cancelled'].includes(result.result)?result.result:undefined),amount:result.amount,transfer_reference_last5:result.transfer_reference_last5||null,reason_key:body.reason_key||null});
 if(!['completed','cancelled','claimed','already_processed'].includes(result.result))financeFail(({on_hold:result.staff_message,supervisor_required:'ပမာဏပြင်ဆင်မှုကို Main Admin အတည်ပြုရန် စောင့်နေပါသည်။',claimed_by_other:'ဒီငွေထုတ်ကို အခြားဝန်ထမ်းက ကိုင်တွယ်နေပါသည်။',amount_mismatch:'တောင်းဆိုထားသော ပမာဏနှင့် မတူပါ။ အသစ်ပြန်စစ်ပေးပါ။',not_verified:'လက်ခံသူနှင့် ပမာဏကို အရင်စစ်ပေးပါ။',account_review:'ငွေစာရင်းစစ်ဆေးရန် ယာယီကန့်သတ်ထားပါသည်။',account_frozen:'အကောင့်ကို ယာယီပိတ်ထားပါသည်။',not_found:'ဒီတောင်းဆိုချက်ကို ရှာမတွေ့ပါ။'})[result.result]||'ဒီတောင်းဆိုချက်ကို ဆောင်ရွက်မရပါ။ အသေးစိတ် ပြန်စစ်ပေးပါ။',result.result==='not_found'?404:409);
 return result;
}
export async function financeUserAction(app,staff,id,action,body={}){
 id=idOf(id);if(!['note','notify','freeze','unfreeze','escalate','restrict','unrestrict'].includes(action))financeFail('ဒီလုပ်ဆောင်ချက်ကို Main Admin ကသာ ဆောင်ရွက်နိုင်ပါသည်။',403);
 let payload;if(['note','freeze','unfreeze','escalate','restrict','unrestrict'].includes(action))payload={reason:textOf(body.reason,action==='note'?1500:1000)};
 else {const template=Object.hasOwn(notificationTemplates,body.template)?notificationTemplates[body.template]:null;payload={my:template?.my||textOf(body.message_my,1500),ch:template?.ch||textOf(body.message_ch,1500),template:template?body.template:'custom'}};
 if(['unrestrict','unfreeze'].includes(action)){
  if(!Number.isSafeInteger(body.expected_version)||body.expected_version<0)financeFail('နောက်ဆုံးကန့်သတ်မှုအချက်အလက်ကို ပြန်ဖတ်ပြီး စစ်ဆေးပေးပါ။',409);
  payload.expected_version=body.expected_version;
 }
 const result=await financeOperation(app,staff,body.operation_id,action,'user',id,payload,async conn=>{
  const[[u]]=await conn.query("SELECT user_id,is_frozen,account_freeze_by,account_freeze_version,account_restricted,account_restriction_by,account_review_version FROM users WHERE user_id=? AND role='user' FOR UPDATE",[id]);if(!u)financeFail('ကစားသူအကောင့်ကို ရှာမတွေ့ပါ။',404);
  let notification,accountReview,accountFreeze;
  if(['restrict','unrestrict'].includes(action)&&Number(u.account_restricted)&&staff.kind!=='owner'&&!financeCanReleaseReview(u))financeFail('အဓိကစီမံခန့်ခွဲသူ ချမှတ်ထားသော ကန့်သတ်ချက်ဖြစ်ပါသည်။ အဓိကစီမံခန့်ခွဲသူကသာ ပြောင်းလဲနိုင်ပါသည်။',403);
  if(action==='restrict'){accountReview=await setAccountReview(conn,id,true,payload.reason,actorOf(staff));await conn.query('INSERT INTO finance_user_notes(user_id,staff_id,actor_kind,note) VALUES(?,?,?,?)',[id,staff.id,staff.kind==='owner'?'owner':'finance','ငွေစာရင်း ယာယီကန့်သတ်: '+payload.reason])}
  if(action==='unrestrict'){
   if(!Number(u.account_restricted)||staff.kind!=='owner'&&!financeCanReleaseReview(u))financeFail('ဒီအကောင့်မှာ ဖြေလွှတ်ရန် ငွေစာရင်းကန့်သတ်ချက် မရှိတော့ပါ။ နောက်ဆုံးအချက်အလက်ကို ပြန်ဖတ်ပေးပါ။',409);
   accountReview=await setAccountReview(conn,id,false,payload.reason,actorOf(staff),payload.expected_version);
   await conn.query('INSERT INTO finance_user_notes(user_id,staff_id,actor_kind,note) VALUES(?,?,?,?)',[id,staff.id,staff.kind==='owner'?'owner':'finance','ငွေစာရင်း ကန့်သတ်ချက်ဖြေလွှတ်: '+payload.reason]);
  }
  if(action==='note')await conn.query('INSERT INTO finance_user_notes(user_id,staff_id,actor_kind,note) VALUES(?,?,?,?)',[id,staff.id,staff.kind==='owner'?'owner':'finance',payload.reason]);
  if(action==='freeze'){
   if(u.is_frozen==='true')financeFail('ဒီအကောင့်ကို ပိတ်ထားပြီးပါပြီ။ Main Admin စစ်ဆေးရန် လွှဲပေးပါ။',409);
   accountFreeze=await setAccountFreeze(conn,id,true,payload.reason,actorOf(staff));
   await conn.query('INSERT INTO finance_user_notes(user_id,staff_id,actor_kind,note) VALUES(?,?,?,?)',[id,staff.id,staff.kind==='owner'?'owner':'finance','အကောင့်ယာယီပိတ်: '+payload.reason]);
   const[insert]=await conn.query("INSERT INTO notifications(user_id,type,notification,myanmar_notification,is_seen) VALUES(?,'finance_freeze',?,?,0)",[id,'您的账户暂时受到限制，请联系客服核查。','သင့်အကောင့်ကို ယာယီပိတ်ထားပါသည်။ အသေးစိတ်အတွက် ဝန်ဆောင်မှုအဖွဲ့ကို ဆက်သွယ်ပေးပါ။']);notification=insert.insertId;
  }
  if(action==='unfreeze'){
   if(u.is_frozen!=='true')financeFail('အကောင့်ဝင်ခွင့်ကို ပြန်ဖွင့်ထားပြီးပါပြီ။ နောက်ဆုံးအချက်အလက်ကို ပြန်ဖတ်ပေးပါ။',409);
   if(staff.kind!=='owner'&&!financeCanUnfreeze(u))financeFail('ငွေစာရင်းဝန်ထမ်း ချမှတ်ထားသော အကောင့်ပိတ်မှုကိုသာ ပြန်ဖွင့်နိုင်ပါသည်။ အဓိကစီမံခန့်ခွဲသူထံ တင်ပြပေးပါ။',403);
   accountFreeze=await setAccountFreeze(conn,id,false,payload.reason,actorOf(staff),payload.expected_version);
   await conn.query('INSERT INTO finance_user_notes(user_id,staff_id,actor_kind,note) VALUES(?,?,?,?)',[id,staff.id,staff.kind==='owner'?'owner':'finance','အကောင့်ဝင်ခွင့် ပြန်ဖွင့်: '+payload.reason]);
   const[insert]=await conn.query("INSERT INTO notifications(user_id,type,notification,myanmar_notification,is_seen) VALUES(?,'finance_unfreeze',?,?,0)",[id,'您的账户已恢复登录，请重新登录。','သင့်အကောင့်ဝင်ခွင့်ကို ပြန်ဖွင့်ပေးပြီးပါပြီ။ အကောင့်ပြန်ဝင်ပေးပါ။']);notification=insert.insertId;
  }
  if(action==='notify'){const[insert]=await conn.query("INSERT INTO notifications(user_id,type,notification,myanmar_notification,is_seen) VALUES(?,'finance_support',?,?,0)",[id,payload.ch,payload.my]);notification=insert.insertId}
  if(action==='escalate'){
   const event='finance:'+staff.id+':'+body.operation_id;await conn.query("INSERT INTO fraud_alerts(user_id,event_type,flag,event_key,risk_type,reason,evidence,related_refs,review_status) VALUES(?,'other',?,?,'irregular_request',?,?,?,'open')",[id,'ငွေစာရင်းမှ ထပ်မံစစ်ဆေးရန် လွှဲထားသည်',event,payload.reason,'ငွေစာရင်းဝန်ထမ်းက စစ်ဆေးရန် တင်ထားသည့်အချက်ဖြစ်သည်။ အတည်မပြုရသေးပါ။','finance staff #'+staff.id]);
  }
  return{ok:true,result:action,user_id:id,notification_id:notification||null,...(accountFreeze?{account_freeze:accountFreeze.after,previous_account_freeze:accountFreeze.before}:{}),...(accountReview?{account_review:accountReview.after,previous_account_review:accountReview.before}:{})};
 });
 if(!result.duplicate){
  if(action==='restrict'||action==='unrestrict')publishAccountReview(app,id,result.account_review);
  if(action==='notify')await app.sendPrivateNotification?.(id,{my:payload.my,ch:payload.ch},{id:result.notification_id,notification_type:'finance_support'});
  if(action==='unfreeze')await app.sendPrivateNotification?.(id,{my:'သင့်အကောင့်ဝင်ခွင့်ကို ပြန်ဖွင့်ပေးပြီးပါပြီ။ အကောင့်ပြန်ဝင်ပေးပါ။',ch:'您的账户已恢复登录，请重新登录。'},{id:result.notification_id,notification_type:'finance_unfreeze'});
  if(['freeze','unfreeze'].includes(action)){const sockets=app.wsConnections?.get(String(id));if(sockets)for(const socket of sockets){try{socket.send(JSON.stringify({type:'force_logout',reason:action==='freeze'?'account_frozen':'session_revoked'}));socket.close()}catch{}}app.wsConnections?.delete(String(id))}
  app.broadcastToAdmins?.('finance_user_updated',{user_id:id});
 }
 return result;
}
export async function financeRiskReview(app,staff,id,body){id=idOf(id);if(!['reviewed','dismissed'].includes(body.status))financeFail('စစ်ဆေးမှုအခြေအနေကို ရွေးပေးပါ။');const r=await reviewRisk(app,id,body.status,actorOf(staff));if(!r.ok)financeFail('သတိပေးချက်ကို ရှာမတွေ့ပါ။',404);await auditFinance(app.mysql,staff,'risk_review','risk',id,{status:r.review_status||body.status});return r}
