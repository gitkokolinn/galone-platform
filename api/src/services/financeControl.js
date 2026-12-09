import {canCancelUnreceivedDeposit} from '../../../shared/financeReview.js';
import {staffActionText,STAFF_ACTION_DEFAULTS} from './staffActionText.js';
import {riskMaterialKey,riskReviewKey} from './riskEvidence.js';
import {assertPayoutWork,startPayoutWork,releasePayoutWork,workState} from './payoutWork.js';
import {prepareUserNotification,publishPreparedNotification} from './notify.js';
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
export function financeCommand(staff,operationId,action,type,id,payload){
 if(typeof operationId!=='string'||!/^[-\w]{12,80}$/.test(operationId))financeFail('လုပ်ဆောင်ချက် အမှတ်မမှန်ပါ။ စာမျက်နှာကို ပြန်ဖွင့်ပေးပါ။');
 const table=operationTable(staff),hash=digest(payload);
 const remember=async(conn,result)=>conn.query(`UPDATE ${table} SET response=? WHERE staff_id=? AND operation_id=?`,[JSON.stringify(result),staff.id,operationId]);
 return{
  async start(conn){
   try{await conn.query(`INSERT INTO ${table}(staff_id,operation_id,action,target_type,target_id,request_hash) VALUES(?,?,?,?,?,?)`,[staff.id,operationId,action,type,id,hash]);return null}
   catch(e){if(e.code!=='ER_DUP_ENTRY')throw e;const[[old]]=await conn.query(`SELECT action,target_type,target_id,request_hash,response FROM ${table} WHERE staff_id=? AND operation_id=? FOR SHARE`,[staff.id,operationId]);if(!old||old.action!==action||old.target_type!==type||Number(old.target_id)!==id||old.request_hash!==hash)financeFail('လုပ်ဆောင်ချက်အမှတ်ကို မတူသောအချက်အလက်ဖြင့် ပြန်သုံးမရပါ။',409);let response=old.response;if(typeof response==='string')response=JSON.parse(response);if(!response)financeFail('မူလလုပ်ဆောင်ချက်၏ အဖြေကို ပြန်စစ်ပေးပါ။',409);return{...response,duplicate:true}}
  },
  remember,
  async finish(conn,result,detail=payload){await auditFinance(conn,staff,action,type,id,detail);await remember(conn,result)}
 };
}
export async function financeOperation(app,staff,operationId,action,type,id,payload,fn){
 const command=financeCommand(staff,operationId,action,type,id,payload),conn=await app.mysql.getConnection();
 try{await conn.beginTransaction();const prior=await command.start(conn);if(prior){await conn.commit();return prior}const result=await fn(conn);await command.finish(conn,result);await conn.commit();return{...result,duplicate:false}}
 catch(e){await conn.rollback().catch(()=>{});throw e}finally{conn.release()}
}
async function lockedRequest(conn,type,id){const[[r]]=await conn.query(`SELECT * FROM ${TABLES[type]} WHERE id=? FOR UPDATE`,[id]);if(!r)financeFail('တောင်းဆိုချက်ကို ရှာမတွေ့ပါ။',404);if(r.status!=='pending')financeFail('ဒီတောင်းဆိုချက်ကို ဆောင်ရွက်ပြီးပါပြီ။ စာရင်းအသစ်ကို ပြန်စစ်ပေးပါ။',409);return r}
function reviewGuard(app,staff,secret,type,body,{frozen=true,hold=true,risk=false,claim=false,verification=false,receipt=false}={}){
 return async(conn,r)=>{
  if(type!=='deposit')await assertPayoutWork(conn,type,r.id,staff.workHolder,r);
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
  const work=type==='deposit'?null:await workState(conn,type,r.id);if(work&&work.fingerprint!==fingerprint(type,r))financeFail('လက်ခံသူ သို့မဟုတ် ပမာဏ ပြောင်းသွားပါပြီ။ Main admin စစ်ဆေးရန် လွှဲပေးပါ။',409);
  if(verification&&!reported){const[[v]]=await conn.query('SELECT * FROM finance_withdraw_checks WHERE request_type=? AND request_id=? FOR UPDATE',[type,r.id]);if(!v||Number(v.staff_id)!==staff.id||v.actor_kind!==(staff.kind==='owner'?'owner':'finance')||v.fingerprint!==fingerprint(type,r)||!work&&Date.now()-new Date(v.verified_at).getTime()>15*60000||!r.amount_verified_at)financeFail('လက်ခံသူနှင့် ပမာဏကို ကိုယ်တိုင် ထပ်စစ်ပေးပါ။',409)}
  if(receipt){if(body.bank_checked!==true)financeFail('ငွေလွှဲပြီးကြောင်း အမှန်ခြစ်ပေးပါ။');await requirePayoutReceipt(conn,type,r)}
  await auditFinance(conn,staff,'wallet_review',type,r.id,{fingerprint:fingerprint(type,r),intent:body.action});
 };
}
export async function financeWalletAction(app,staff,secret,type,id,action,body={}){
 kindOf(type);id=idOf(id);body={...body,action};const actor=actorOf(staff);let result;
 if(action==='cancel-unreceived'){
  if(type!=='deposit'||body.bank_checked!==true||!Number.isSafeInteger(body.expected_review_version)||body.expected_review_version<0)financeFail('ငွေလက်ခံရရှိခြင်း မရှိကြောင်း ဘဏ်မှတ်တမ်းစစ်ပြီး အတည်ပြုပေးပါ။');
  const choice=rejectionFor('deposit','no_transfer_confirmed'),command=financeCommand(staff,body.operation_id,action,type,id,{bank_checked:true,review_version:body.expected_review_version,reason_key:'no_transfer_confirmed'});
  const rejection={...choice,key:'no_transfer_confirmed',private_note:null};
  const before=async(conn,row)=>{
   await reviewGuard(app,staff,secret,type,body,{frozen:false,hold:false})(conn,row);
   const[[hold]]=await conn.query("SELECT * FROM finance_request_holds WHERE request_type='deposit' AND request_id=? FOR UPDATE",[id]);
   if(!canCancelUnreceivedDeposit({...row,type,review_class:hold?.review_class,review_actor_kind:hold?.actor_kind,actual_amount:hold?.actual_amount}))financeFail('ဤတောင်းဆိုချက်ကို Main admin စစ်ဆေးပြီးမှ ဆက်လုပ်နိုင်ပါသည်။ နောက်ဆုံးအခြေအနေကို ပြန်ဖတ်ပေးပါ။',409);
   if(Number(hold.review_version)!==body.expected_review_version)financeFail('စစ်ဆေးမှု ပြောင်းသွားပါပြီ။ နောက်ဆုံးအခြေအနေကို ပြန်ဖတ်ပေးပါ။',409);
   const[[amountEdit]]=await conn.query("SELECT id FROM request_amount_edits WHERE request_id=? AND status='pending_supervisor' LIMIT 1 FOR UPDATE",[id]);if(amountEdit)financeFail('ပမာဏပြင်ဆင်မှုကို Main admin စစ်ဆေးရန် ကျန်နေပါသည်။',409);
   await conn.query("UPDATE finance_request_holds SET on_hold=0,review_class=NULL,review_version=review_version+1,reason=?,updated_at=UTC_TIMESTAMP(3) WHERE request_type='deposit' AND request_id=?",[choice.label,id]);
   await conn.query('INSERT INTO request_audit(request_type,request_id,action,actor,detail) VALUES(?,?,?,?,?)',[type,id,action,actor,JSON.stringify({bank_checked:true,previous_review_class:hold.review_class,previous_review_version:Number(hold.review_version),operation_id:body.operation_id})]);
  };
  const[[player]]=await app.mysql.query('SELECT u.language FROM recharge_requests r JOIN users u ON u.user_id=r.user_id WHERE r.id=?',[id]);
  return cancelDeposit(app,{id,actor,reason:player?.language==='ch'?choice.ch:choice.my,reasonKey:'no_transfer_confirmed',rejection,before,operation:command});
 }
 if(type!=='deposit'&&action==='prepare'){
  return financeOperation(app,staff,body.operation_id,action,type,id,{holder:staff.workHolder||null},async conn=>{
   const r=await lockedRequest(conn,type,id);await reviewGuard(app,staff,secret,type,body,{risk:true})(conn,r);
   if(Number(r.amount)>=500000&&Number(body.amount)!==Number(r.amount))financeFail('ပမာဏကြီးသဖြင့် တောင်းဆိုပမာဏကို ပြန်ရိုက်စစ်ပေးပါ။',400);
   if(r.claimed_by&&r.claimed_by!==actor)financeFail('အခြားဝန်ထမ်း ကိုင်တွယ်ထားပါသည်။ ထပ်မလွှဲပါနှင့်။',409);
   const state=await payoutState(conn,type,id);if(state&&(state.handled_by||state.reported_by)!==actor)financeFail('မူလငွေလွှဲကို Main admin ထံ စစ်ဆေးခိုင်းပါ။',409);
   await startPayoutWork(conn,type,r,staff,fingerprint(type,r));
   await conn.query(`UPDATE ${TABLES[type]} SET claimed_by=?,claimed_at=COALESCE(claimed_at,UTC_TIMESTAMP()),amount_verified_at=UTC_TIMESTAMP() WHERE id=?`,[actor,id]);
   await conn.query('INSERT INTO finance_withdraw_checks(request_type,request_id,staff_id,fingerprint,actor_kind,verified_at) VALUES(?,?,?,?,?,UTC_TIMESTAMP(3)) ON DUPLICATE KEY UPDATE staff_id=VALUES(staff_id),fingerprint=VALUES(fingerprint),actor_kind=VALUES(actor_kind),verified_at=VALUES(verified_at)',[type,id,staff.id,fingerprint(type,r),staff.kind==='owner'?'owner':'finance']);
   return{ok:true,result:state?'receipt_ready':'prepared'};
  });
 }
 if(type!=='deposit'&&action==='recover-work'){
  if(staff.kind!=='owner')financeFail('စက်ပြောင်း ဆက်ဆောင်ရွက်ရန် Main admin ကသာ အတည်ပြုနိုင်ပါသည်။',403);
  const reason=staffActionText(body.reason,STAFF_ACTION_DEFAULTS[action]);if(!staff.workHolder||body.bank_checked!==true||!['sent','not_sent'].includes(body.decision)||!Number.isSafeInteger(body.expected_work_version))financeFail('မူလငွေလွှဲအခြေအနေကို စစ်ပြီး ဆုံးဖြတ်ချက် ရွေးပေးပါ။');
  return financeOperation(app,staff,body.operation_id,action,type,id,{reason,decision:body.decision,version:body.expected_work_version,holder:staff.workHolder},async conn=>{
   const r=await lockedRequest(conn,type,id);checkReview(secret,staff,type,r,body.review_token);const storedWork=await workState(conn,type,id),work=storedWork||(r.claimed_by?{actor:r.claimed_by,version:0}:null);
   if(!work||Number(work.version)!==body.expected_work_version)financeFail('စက်ကိုင်တွယ်မှု ပြောင်းသွားပါပြီ။ နောက်ဆုံးအခြေအနေကို ပြန်ဖတ်ပေးပါ။',409);
   const state=await payoutState(conn,type,id);
   if(body.decision==='not_sent'){
    await assertNotTransferred(conn,type,id);await conn.query('DELETE FROM finance_payout_work WHERE request_type=? AND request_id=?',[type,id]);
    await conn.query(`UPDATE ${TABLES[type]} SET claimed_by=NULL,claimed_at=NULL,amount_verified_at=NULL WHERE id=?`,[id]);await conn.query('DELETE FROM finance_withdraw_checks WHERE request_type=? AND request_id=?',[type,id]);
   }else{
    if(!state)await reportPayout(conn,type,r,work.actor);
    await conn.query('UPDATE payout_transfer_states SET handled_by=?,version=version+1 WHERE request_type=? AND request_id=?',[actor,type,id]);
    if(storedWork)await conn.query('UPDATE finance_payout_work SET holder_hash=?,actor=?,version=version+1 WHERE request_type=? AND request_id=?',[staff.workHolder,actor,type,id]);else await conn.query('INSERT INTO finance_payout_work(request_type,request_id,holder_hash,actor,fingerprint) VALUES(?,?,?,?,?)',[type,id,staff.workHolder,actor,fingerprint(type,r)]);
    await conn.query(`UPDATE ${TABLES[type]} SET claimed_by=? WHERE id=?`,[actor,id]);
   }
   return{ok:true,result:body.decision==='sent'?'receipt_ready':'work_released'};
  });
 }
 if(type!=='deposit'&&action==='takeover-transfer'){
  if(staff.kind!=='owner')financeFail('ငွေလွှဲပြီးသားတောင်းဆိုချက်ကို Main admin ကသာ လွှဲယူနိုင်ပါသည်။',403);
  const reason=staffActionText(body.reason,STAFF_ACTION_DEFAULTS[action]);if(body.bank_checked!==true||!Number.isSafeInteger(body.expected_version))financeFail('မူလငွေလွှဲနှင့် ပြေစာအခြေအနေကို ပြန်စစ်ပေးပါ။');
  return financeOperation(app,staff,body.operation_id,action,type,id,{reason,version:body.expected_version},async conn=>{
   const r=await lockedRequest(conn,type,id);checkReview(secret,staff,type,r,body.review_token);const state=await payoutState(conn,type,id);if(!state||Number(state.version)!==body.expected_version||state.fingerprint!==fingerprint(type,r))financeFail('တောင်းဆိုချက် ပြောင်းသွားပါပြီ။ အသစ်ပြန်ဖတ်ပေးပါ။',409);
   const work=await workState(conn,type,id);if(work){if(!staff.workHolder)financeFail('ဤစက်အတွက် လုပ်ဆောင်မှုအမှတ် မရသေးပါ။',400);await conn.query('UPDATE finance_payout_work SET holder_hash=?,actor=?,version=version+1 WHERE request_type=? AND request_id=?',[staff.workHolder,actor,type,id]);}
   await conn.query('UPDATE payout_transfer_states SET handled_by=?,version=version+1 WHERE request_type=? AND request_id=?',[actor,type,id]);await conn.query(`UPDATE ${TABLES[type]} SET claimed_by=?,claimed_at=UTC_TIMESTAMP() WHERE id=?`,[actor,id]);await conn.query('INSERT INTO request_audit(request_type,request_id,action,actor,detail) VALUES(?,?,?,?,?)',[type,id,action,actor,JSON.stringify({previous_handler:state.handled_by||state.reported_by,original_transfer_actor:state.reported_by,reason})]);return{ok:true,result:'transfer_taken_over'};
  });
 }
 if(type!=='deposit'&&action==='report-transfer'){
  if(body.bank_checked!==true)financeFail('ငွေလွှဲပြီးကြောင်း အရင်စစ်ပေးပါ။');
  return financeOperation(app,staff,body.operation_id,action,type,id,{holder:staff.workHolder||null},async conn=>{const r=await lockedRequest(conn,type,id);await reviewGuard(app,staff,secret,type,body,{frozen:false,hold:false,claim:true,verification:true})(conn,r);return reportPayout(conn,type,r,actor)});
 }
 if(action==='review'||action==='resolve-review'){
  const choice=action==='review'?rejectionFor(type,body.reason_key):null,reason=staffActionText(body.reason||body.private_note,choice?.label||STAFF_ACTION_DEFAULTS[action]);
  if(action==='review'&&choice?.mode!=='review')financeFail('စစ်ဆေးရန် အကြောင်းအရာကို ရွေးပေးပါ။');
  if(action==='resolve-review'&&staff.kind!=='owner')financeFail('ငွေလွှဲအခြေအနေကို Main admin ကသာ အတည်ပြုနိုင်ပါသည်။',403);
  const actual=choice?.actual_amount?Number(body.actual_amount):null;if(choice?.actual_amount&&(!Number.isSafeInteger(actual)||actual<1))financeFail('တကယ်လက်ခံရရှိသည့် ပမာဏကို ကျပ်အပြည့်ဖြင့် ဖြည့်ပေးပါ။');
  if(!Number.isSafeInteger(body.expected_review_version)||body.expected_review_version<0)financeFail('နောက်ဆုံးစစ်ဆေးမှု အခြေအနေကို ပြန်ဖတ်ပေးပါ။',409);
  let notice,uid;
  const result=await financeOperation(app,staff,body.operation_id,action,type,id,{reason,reason_key:body.reason_key||null,actual,decision:body.decision||null,bank_checked:body.bank_checked===true,expected_review_version:body.expected_review_version},async conn=>{
   const r=await lockedRequest(conn,type,id);if(type!=='deposit'&&action==='review')await assertPayoutWork(conn,type,id,staff.workHolder,r);checkReview(secret,staff,type,r,body.review_token);uid=r.user_id;
   const[[h]]=await conn.query('SELECT * FROM finance_request_holds WHERE request_type=? AND request_id=? FOR UPDATE',[type,id]);if(Number(h?.review_version||0)!==body.expected_review_version)financeFail('စစ်ဆေးမှု ပြောင်းသွားပါပြီ။ နောက်ဆုံးအခြေအနေကို ပြန်ဖတ်ပေးပါ။',409);
   if(action==='review'){
    if(h?.review_class||Number(h?.actual_amount)>0)financeFail('ဤတောင်းဆိုချက်ကို Main admin စစ်ဆေးနေပါသည်။ အကြောင်းအရာအသစ်ဖြင့် အစားထိုး၍မရပါ။',409);
    if(type!=='deposit')await assertNotTransferred(conn,type,id);if(actual===Number(r.amount))financeFail('လက်ခံငွေနှင့် တောင်းဆိုငွေ ပမာဏတူနေပါသည်။ ပြန်စစ်ပေးပါ။');
    const category=type==='deposit'?(actual?'deposit_received':'deposit_unconfirmed'):'payout_uncertain';
    await conn.query('INSERT INTO finance_request_holds(request_type,request_id,on_hold,reason,staff_id,actor_kind,review_class,actual_amount,review_version,updated_at) VALUES(?,?,1,?,?,?,?,?,1,UTC_TIMESTAMP(3)) ON DUPLICATE KEY UPDATE on_hold=1,reason=VALUES(reason),staff_id=VALUES(staff_id),actor_kind=VALUES(actor_kind),review_class=VALUES(review_class),actual_amount=VALUES(actual_amount),review_version=review_version+1,updated_at=UTC_TIMESTAMP(3)',[type,id,choice.label+(reason===choice.label?'':' · '+reason),staff.id,staff.kind==='owner'?'owner':'finance',category,actual]);
    if(actual>=5000){await conn.query("UPDATE request_amount_edits SET status='superseded' WHERE request_id=? AND status='pending_supervisor'",[id]);await conn.query('UPDATE recharge_requests SET pending_edit_amount=? WHERE id=?',[actual,id]);await conn.query("INSERT INTO request_amount_edits(request_id,original_amount,old_amount,new_amount,reason,edited_by,needs_supervisor,status,created_at) VALUES(?,?,?,?,?,?,1,'pending_supervisor',UTC_TIMESTAMP())",[id,r.original_amount??r.amount,r.amount,actual,reason.slice(0,255),actor])}
    notice=await prepareUserNotification(conn,r.user_id,'notif_request_review',{request_id:id,reason_my:choice.my,reason_ch:choice.ch},{type:type==='deposit'?'recharge':type==='commission'?'commission_withdraw':'withdraw',data:{request_id:id,review_pending:true}});
   }else{
    if(!h?.review_class||body.bank_checked!==true)financeFail('ငွေပေးချေဝန်ဆောင်မှု၏ မှတ်တမ်းကို စစ်ဆေးပြီး အတည်ပြုပေးပါ။');
    if(h.review_class==='deposit_received'){
     if(body.decision==='refund_handled'){await conn.query('UPDATE finance_request_holds SET actual_amount=NULL WHERE request_type=? AND request_id=?',[type,id]);await conn.query('UPDATE recharge_requests SET pending_edit_amount=NULL WHERE id=?',[id]);await conn.query("UPDATE request_amount_edits SET status='denied',supervisor_approved_by=?,supervisor_approved_at=UTC_TIMESTAMP() WHERE request_id=? AND status='pending_supervisor'",[actor,id])}else{
     if(body.decision!=='correct_amount'||Number(h.actual_amount)<5000)financeFail('တကယ်လက်ခံငွေကို ပမာဏပြင်ဆင်မှုဖြင့် စစ်ဆေးပေးပါ။ 5,000 ကျပ်အောက်ဖြစ်ပါက ငွေပြန်လွှဲဖြေရှင်းမှုကို သီးခြားစစ်ဆေးရန် လိုပါသည်။',409);
     if(r.pending_edit_amount!=null&&Number(r.pending_edit_amount)!==Number(h.actual_amount))financeFail('ပမာဏပြင်ဆင်မှု ပြောင်းသွားပါပြီ။ အရင်ပြန်စစ်ပေးပါ။',409);
     await conn.query('UPDATE recharge_requests SET amount=?,pending_edit_amount=NULL WHERE id=?',[h.actual_amount,id]);await conn.query("UPDATE request_amount_edits SET status='applied',supervisor_approved_by=?,supervisor_approved_at=UTC_TIMESTAMP() WHERE request_id=? AND status='pending_supervisor'",[actor,id]);}
    }else if(h.review_class==='payout_uncertain'){
     if(!['not_sent','sent'].includes(body.decision))financeFail('ငွေလွှဲပြီး / မလွှဲရသေးကို အတည်ပြုပေးပါ။');
     const work=await workState(conn,type,id);
     if(body.decision==='sent'){if(!staff.workHolder)financeFail('ဤစက်အတွက် လုပ်ဆောင်မှုအမှတ် မရသေးပါ။');await reportPayout(conn,type,r,work?.actor||r.claimed_by||actor);await conn.query('UPDATE payout_transfer_states SET handled_by=?,version=version+1 WHERE request_type=? AND request_id=?',[actor,type,id]);if(work)await conn.query('UPDATE finance_payout_work SET holder_hash=?,actor=?,version=version+1 WHERE request_type=? AND request_id=?',[staff.workHolder,actor,type,id]);else await conn.query('INSERT INTO finance_payout_work(request_type,request_id,holder_hash,actor,fingerprint) VALUES(?,?,?,?,?)',[type,id,staff.workHolder,actor,fingerprint(type,r)]);await conn.query(`UPDATE ${TABLES[type]} SET claimed_by=?,claimed_at=UTC_TIMESTAMP() WHERE id=?`,[actor,id])}
     else{await assertNotTransferred(conn,type,id);await conn.query('DELETE FROM finance_payout_work WHERE request_type=? AND request_id=?',[type,id]);await conn.query('DELETE FROM finance_withdraw_checks WHERE request_type=? AND request_id=?',[type,id]);await conn.query(`UPDATE ${TABLES[type]} SET claimed_by=NULL,claimed_at=NULL,amount_verified_at=NULL WHERE id=?`,[id])}
    }else if(body.decision!=='not_received')financeFail('ငွေလက်ခံမရရှိကြောင်း သေချာစစ်ဆေးပြီးမှ အတည်ပြုပေးပါ။');
    await conn.query('UPDATE finance_request_holds SET on_hold=0,review_class=NULL,review_version=review_version+1,reason=?,updated_at=UTC_TIMESTAMP(3) WHERE request_type=? AND request_id=?',[reason,type,id]);
   }
   await conn.query('INSERT INTO request_audit(request_type,request_id,action,actor,detail) VALUES(?,?,?,?,?)',[type,id,action,actor,JSON.stringify({reason,reason_key:body.reason_key,actual_amount:actual,decision:body.decision})]);return{ok:true,result:action};
  });
  if(notice)await publishPreparedNotification(app,uid,notice);app.broadcastToAdmins?.(type==='deposit'?'recharge_updated':type==='commission'?'commission_withdraw_updated':'withdraw_updated',{id});return result;
 }
 if(action==='hold'||action==='release-hold'){
  const reason=staffActionText(body.reason,STAFF_ACTION_DEFAULTS[action]);return financeOperation(app,staff,body.operation_id,action,type,id,{reason},async conn=>{const r=await lockedRequest(conn,type,id);if(type!=='deposit'){await assertPayoutWork(conn,type,id,staff.workHolder,r);await assertNotTransferred(conn,type,id)}checkReview(secret,staff,type,r,body.review_token);const[[protectedReview]]=await conn.query('SELECT review_class FROM finance_request_holds WHERE request_type=? AND request_id=? FOR UPDATE',[type,id]);if(protectedReview?.review_class)financeFail('ဤစစ်ဆေးမှုကို Main admin အတည်ပြုပြီးမှ ဖြေလွှတ်နိုင်ပါသည်။',409);await conn.query('INSERT INTO finance_request_holds(request_type,request_id,on_hold,reason,staff_id,actor_kind,updated_at) VALUES(?,?,?,?,?,?,UTC_TIMESTAMP(3)) ON DUPLICATE KEY UPDATE on_hold=VALUES(on_hold),reason=VALUES(reason),staff_id=VALUES(staff_id),actor_kind=VALUES(actor_kind),updated_at=VALUES(updated_at)',[type,id,action==='hold'?1:0,reason,staff.id,staff.kind==='owner'?'owner':'finance']);if(type!=='deposit'){await conn.query(`UPDATE ${TABLES[type]} SET amount_verified_at=NULL WHERE id=?`,[id]);await conn.query('DELETE FROM finance_withdraw_checks WHERE request_type=? AND request_id=?',[type,id])}await conn.query('INSERT INTO request_audit(request_type,request_id,action,actor,detail) VALUES(?,?,?,?,?)',[type,id,action==='hold'?'finance_hold':'finance_release_hold',actor,JSON.stringify({reason})]);return{ok:true,result:action}});
 }
 if(type!=='deposit'&&action==='release'){
  const result=await financeOperation(app,staff,body.operation_id,action,type,id,{},async conn=>{
   const r=await lockedRequest(conn,type,id);checkReview(secret,staff,type,r,body.review_token);
   await assertNotTransferred(conn,type,id);const work=await assertPayoutWork(conn,type,id,staff.workHolder,r);if(work&&body.bank_checked!==true)financeFail('ဘဏ်မှတ်တမ်း စစ်ပြီး ငွေမလွှဲရသေးကြောင်း အတည်ပြုပေးပါ။');
   if(r.claimed_by!==actor)financeFail('မိမိကိုင်တွယ်ထားသော ငွေထုတ်ကိုသာ ပြန်လွှတ်နိုင်ပါတယ်။',409);
   await conn.query(`UPDATE ${TABLES[type]} SET claimed_by=NULL,claimed_at=NULL,amount_verified_at=NULL WHERE id=?`,[id]);
   await releasePayoutWork(conn,type,id,staff.workHolder);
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
  const before=async(conn,r)=>{
   if(body.risk_review_key!==undefined){const[risks]=await conn.query("SELECT * FROM fraud_alerts WHERE user_id=? AND review_status='open' FOR SHARE",[r.user_id]);if(riskReviewKey(risks)!==body.risk_review_key)financeFail('သတိပေးချက် ပြောင်းသွားပါပြီ။ နောက်ဆုံးအချက်အလက်ကို ပြန်ဖတ်ပြီး စစ်ဆေးပေးပါ။',409)}
   await reviewGuard(app,staff,secret,type,body,{risk:true})(conn,r);
  };
  result=await approveDeposit(app,{id,actor,replyAmount:amount,before,operation:body.operation_id?financeCommand(staff,body.operation_id,'approve',type,id,{amount,bank_checked:true,risk_checked:body.risk_checked===true,risk_review_key:body.risk_review_key||null}):undefined});
 }else if(type!=='deposit'&&action==='claim')result=await (type==='commission'?claimCommission:claimWithdraw)(app,{id,actor,workHolder:staff.workHolder,before:async(conn,r)=>{await reviewGuard(app,staff,secret,type,body,{frozen:false,hold:false})(conn,r);await startPayoutWork(conn,type,r,staff,fingerprint(type,r));}});
 else if(type!=='deposit'&&action==='complete')result=await (type==='commission'?completeCommission:completeWithdraw)(app,{id,actor,workHolder:staff.workHolder,requireVerified:true,transferReference:body.transfer_reference,before:reviewGuard(app,staff,secret,type,body,{risk:true,claim:true,verification:true,receipt:true})});
 else if(action==='cancel'){
  let reasons=rejectionFor(type,body.reason_key);if(body.reason_key==='custom')reasons={my:textOf(body.reason_my,255),ch:textOf(body.reason_ch,255)};if(!reasons)financeFail('ပယ်ဖျက်ရသည့် အကြောင်းရင်းကို ရွေးပေးပါ။');
  if(reasons.mode==='review')financeFail('ဤအခြေအနေကို ပယ်ဖျက်၍မရပါ။ စစ်ဆေးရန် လွှဲပေးပါ။',409);
  if(type!=='deposit'&&body.bank_checked!==true)financeFail('ငွေမလွှဲရသေးကြောင်း မှတ်တမ်းစစ်ပြီး အတည်ပြုပေးပါ။');
  const note=body.private_note?textOf(body.private_note,1000):null;const related=body.reason_key==='duplicate'?idOf(body.related_request_id):null;
  const rejection={my:reasons.my,ch:reasons.ch,key:body.reason_key,private_note:note,related_request_id:related};
  const[[u]]=await app.mysql.query(`SELECT u.language FROM ${TABLES[type]} r JOIN users u ON u.user_id=r.user_id WHERE r.id=?`,[id]);const reason=u?.language==='ch'?reasons.ch:reasons.my;
  const baseGuard=reviewGuard(app,staff,secret,type,body,{frozen:false,hold:false});const guard=async(conn,r)=>{await baseGuard(conn,r);if(related){if(related===id)financeFail('မူလတောင်းဆိုချက်အမှတ်ကို ပြန်စစ်ပေးပါ။');const[[other]]=await conn.query(`SELECT user_id,status FROM ${TABLES[type]} WHERE id=?`,[related]);if(!other||String(other.user_id)!==String(r.user_id)||other.status!=='completed')financeFail('ဤကစားသူ၏ အတည်ပြုပြီး မူလတောင်းဆိုချက်အမှတ်ကို ဖြည့်ပေးပါ။',409)}};result=type==='deposit'?await cancelDeposit(app,{id,actor,reason,rejection,reasonKey:body.reason_key,before:guard}):await (type==='commission'?cancelCommission:cancelWithdraw)(app,{id,actor,reason,rejection,workHolder:staff.workHolder,before:guard});
 }else financeFail('ဒီလုပ်ဆောင်ချက်ကို ငွေစာရင်းဝန်ထမ်းက ဆောင်ရွက်ခွင့်မရှိပါ။',403);
 await auditFinance(app.mysql,staff,'wallet_result',type,id,{action,result:result.result,final_status:result.status||(['completed','cancelled'].includes(result.result)?result.result:undefined),amount:result.amount,transfer_reference_last5:result.transfer_reference_last5||null,reason_key:body.reason_key||null});
 if(!['completed','cancelled','claimed','already_processed'].includes(result.result))financeFail(({on_hold:result.staff_message,supervisor_required:'ပမာဏပြင်ဆင်မှုကို Main Admin အတည်ပြုရန် စောင့်နေပါသည်။',claimed_by_other:'ဒီငွေထုတ်ကို အခြားဝန်ထမ်းက ကိုင်တွယ်နေပါသည်။',amount_mismatch:'တောင်းဆိုထားသော ပမာဏနှင့် မတူပါ။ အသစ်ပြန်စစ်ပေးပါ။',not_verified:'လက်ခံသူနှင့် ပမာဏကို အရင်စစ်ပေးပါ။',account_review:'ငွေစာရင်းစစ်ဆေးရန် ယာယီကန့်သတ်ထားပါသည်။',account_frozen:'အကောင့်ကို ယာယီပိတ်ထားပါသည်။',not_found:'ဒီတောင်းဆိုချက်ကို ရှာမတွေ့ပါ။'})[result.result]||'ဒီတောင်းဆိုချက်ကို ဆောင်ရွက်မရပါ။ အသေးစိတ် ပြန်စစ်ပေးပါ။',result.result==='not_found'?404:409);
 return result;
}
export async function financeUserAction(app,staff,id,action,body={}){
 id=idOf(id);if(!['note','notify','freeze','unfreeze','escalate','restrict','unrestrict'].includes(action))financeFail('ဒီလုပ်ဆောင်ချက်ကို Main Admin ကသာ ဆောင်ရွက်နိုင်ပါသည်။',403);
 let payload;if(['note','freeze','unfreeze','escalate','restrict','unrestrict'].includes(action))payload={reason:action==='note'?textOf(body.reason,1500):staffActionText(body.reason,STAFF_ACTION_DEFAULTS[action])};
 else {const template=Object.hasOwn(notificationTemplates,body.template)?notificationTemplates[body.template]:null;payload={my:template?.my||textOf(body.message_my,1500),ch:template?.ch||textOf(body.message_ch,1500),template:template?body.template:'custom'}};
 if(['unrestrict','unfreeze'].includes(action)){
  if(!Number.isSafeInteger(body.expected_version)||body.expected_version<0)financeFail('နောက်ဆုံးကန့်သတ်မှုအချက်အလက်ကို ပြန်ဖတ်ပြီး စစ်ဆေးပေးပါ။',409);
  payload.expected_version=body.expected_version;
 }
 const result=await financeOperation(app,staff,body.operation_id,action,'user',id,payload,async conn=>{
  const[[u]]=await conn.query("SELECT user_id,is_frozen,account_freeze_by,account_freeze_version,account_restricted,account_restriction_by,account_review_version FROM users WHERE user_id=? AND role='user' FOR UPDATE",[id]);if(!u)financeFail('ကစားသူအကောင့်ကို ရှာမတွေ့ပါ။',404);
  let notification,accountReview,accountFreeze,warningCreated;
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
   const event='finance:'+staff.id+':'+body.operation_id,refs='finance staff #'+staff.id,key=riskMaterialKey({user_id:id,risk_type:'irregular_request'},{reason:payload.reason,actor:actorOf(staff)});const[[legacy]]=await conn.query("SELECT id FROM fraud_alerts WHERE user_id=? AND risk_type='irregular_request' AND reason=? AND related_refs=? AND snapshot_key IS NULL LIMIT 1 FOR UPDATE",[id,payload.reason,refs]);if(legacy)await conn.query('UPDATE IGNORE fraud_alerts SET snapshot_key=? WHERE id=?',[key,legacy.id]);const[created]=await conn.query("INSERT IGNORE INTO fraud_alerts(user_id,event_type,flag,event_key,risk_type,reason,evidence,related_refs,review_status,owner_required,snapshot_key) VALUES(?,'other',?,?,'irregular_request',?,?,?,'open',1,?)",[id,'ငွေစာရင်းမှ ထပ်မံစစ်ဆေးရန် လွှဲထားသည်',event,payload.reason,'ငွေစာရင်းဝန်ထမ်းက စစ်ဆေးရန် တင်ထားသည့်အချက်ဖြစ်သည်။ အတည်မပြုရသေးပါ။',refs,key]);warningCreated=!!created.affectedRows;
  }
  return{ok:true,result:action,user_id:id,notification_id:notification||null,...(action==='escalate'?{warning_created:warningCreated}:{}),...(accountFreeze?{account_freeze:accountFreeze.after,previous_account_freeze:accountFreeze.before}:{}),...(accountReview?{account_review:accountReview.after,previous_account_review:accountReview.before}:{})};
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
export async function financeRiskReview(app,staff,id,body){id=idOf(id);const r=await reviewRisk(app,id,body.status,actorOf(staff),{expected_version:body.expected_version,expected_fingerprint:body.expected_fingerprint,note:body.note,owner:staff.kind==='owner'});if(!r.ok)financeFail('သတိပေးချက်ကို ရှာမတွေ့ပါ။',404);return r}
