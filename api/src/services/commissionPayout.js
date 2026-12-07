import {assertCancellationSafe,storeRejection} from './financeRejections.js';
import {assertPayoutWork} from './payoutWork.js';
import {requirePayoutReceipt,assertNotTransferred,payoutState} from './payoutReceipts.js';
import {financeFail} from './financeAuth.js';
import {financeHold} from './financeWalletPolicy.js';
import {commissionGate,commissionGateText} from './commissionGate.js';
import {notifyUser,prepareUserNotification,publishPreparedNotification} from './notify.js';
import {transferNotificationParams} from './withdrawTransfer.js';
import {sendCommissionWithdrawResultActivity} from './activityFeed.js';

// Every approval channel locks the same request and commission wallet. The
// normal wallet and its withdrawal hold are never debited or refunded here.
async function action(app,{id,actor,before,reason='',rejection,kind,checkClaim=true,requireVerified=false,transferReference,workHolder}){
 id=Number(id);if(!Number.isSafeInteger(id)||id<1)financeFail('တောင်းဆိုချက်အမှတ် မမှန်ပါ။');
 const conn=await app.mysql.getConnection();let row,userName='',reference,notice;
 try{
  await conn.beginTransaction();[[row]]=await conn.query('SELECT * FROM commission_withdraw_requests WHERE id=? FOR UPDATE',[id]);
  if(!row){await conn.rollback();return{ok:false,result:'not_found'}}
  if(row.status!=='pending'){await conn.rollback();return{ok:true,result:'already_processed',status:row.status==='declined'?'cancelled':row.status}}
  await assertPayoutWork(conn,'commission',id,workHolder);
  if(kind==='complete'){const hold=await financeHold(conn,'commission',id);if(hold){await conn.rollback();return hold}}
  if(before)await before(conn,row);
  if(checkClaim&&row.claimed_by&&row.claimed_by!==actor){await conn.rollback();return{ok:false,result:'claimed_by_other'}}
  if(kind==='claim'){
   const transfer=await payoutState(conn,'commission',id);if(transfer&&(transfer.handled_by||transfer.reported_by)!==actor)await assertNotTransferred(conn,'commission',id);
   await conn.query('UPDATE commission_withdraw_requests SET claimed_by=?,claimed_at=COALESCE(claimed_at,UTC_TIMESTAMP()),processing_by=COALESCE(processing_by,?),processing_at=COALESCE(processing_at,UTC_TIMESTAMP()) WHERE id=?',[actor,actor,id]);
  }else if(kind==='complete'){
   if(requireVerified&&!row.amount_verified_at)financeFail('လက်ခံသူနှင့် ပမာဏကို အရင်စစ်ပေးပါ။',409);
   const[[user]]=await conn.query('SELECT username,role,commisionBalance,is_frozen,access_ban FROM users WHERE user_id=? FOR UPDATE',[row.user_id]);
   if(!user||user.role!=='user')financeFail('ကစားသူအကောင့်ကို ရှာမတွေ့ပါ။',404);
   userName=user.username;
   if(user.access_ban)financeFail('အကောင့်အသုံးပြုခွင့် ကန့်သတ်ထားပါသည်။ Main admin စစ်ဆေးရန် လွှဲပေးပါ။',409);
   if(user.is_frozen==='true')financeFail('အကောင့်ကို ယာယီပိတ်ထားသဖြင့် မိတ်ဆက်ခထုတ် အတည်ပြုမရပါ။',409);
   const gate=await commissionGate(app,conn,row.user_id,{checkPending:false,checkPayment:false});if(gate)throw Object.assign(Error(commissionGateText(gate.code)),{statusCode:gate.status,code:gate.code});
   if(!Number.isSafeInteger(Number(row.amount))||Number(row.amount)<=0||Number(user.commisionBalance)<Number(row.amount))financeFail('မိတ်ဆက်ခလက်ကျန် မလုံလောက်ပါ။ ပမာဏကို ပြန်စစ်ပေးပါ။',409);
   await requirePayoutReceipt(conn,'commission',row);reference=null;
   await conn.query('UPDATE users SET commisionBalance=commisionBalance-? WHERE user_id=?',[row.amount,row.user_id]);
   await conn.query("UPDATE commission_withdraw_requests SET status='completed',completed_by=?,transfer_reference_last5=?,updated_at=UTC_TIMESTAMP() WHERE id=? AND status='pending'",[actor,reference,id]);
   notice=await prepareUserNotification(conn,row.user_id,'notif_commission_receipt',transferNotificationParams(row,reference),{type:'commission_withdraw',data:{request_id:id,has_payout_receipt:true}});
  }else{
   await assertNotTransferred(conn,'commission',id);await assertCancellationSafe(conn,'commission',id);await storeRejection(conn,'commission',row,rejection,actor);
   reason=String(reason||'').trim();if(!reason)financeFail('ပယ်ဖျက်အကြောင်းရင်း ရေးပေးပါ။');
   await conn.query("UPDATE commission_withdraw_requests SET status='declined',cancel_reason=?,completed_by=?,updated_at=UTC_TIMESTAMP() WHERE id=? AND status='pending'",[reason.slice(0,255),actor,id]);
   const[[player]]=await conn.query('SELECT username FROM users WHERE user_id=?',[row.user_id]);userName=player?.username||'';if(rejection)notice=await prepareUserNotification(conn,row.user_id,'notif_commission_reason',{request_id:id,reason_my:rejection.my,reason_ch:rejection.ch},{type:'commission_withdraw',data:{request_id:id,reason_code:rejection.key}});
  }
  if(kind!=='claim')await conn.query("UPDATE finance_request_holds SET on_hold=0,updated_at=UTC_TIMESTAMP(3) WHERE request_type='commission' AND request_id=?",[id]);
  await conn.query("INSERT INTO request_audit(request_type,request_id,action,actor,detail) VALUES('commission',?,?,?,?)",[id,kind==='claim'?'claim':kind==='complete'?'completed':'cancelled',actor,JSON.stringify({amount:Number(row.amount),...(reference?{transfer_reference_last5:reference}:{}),...(reason?{reason}:{})})]);
  await conn.commit();
 }catch(error){await conn.rollback().catch(()=>{});throw error}finally{conn.release()}
 const result=kind==='claim'?'claimed':kind==='complete'?'completed':'cancelled';
 try{
  if(kind==='claim')app.broadcastToAdmins?.('commission_withdraw_updated',{id,userId:row.user_id});
  else{
   const amount=Number(row.amount),status=kind==='complete'?'completed':'rejected';
   sendCommissionWithdrawResultActivity({username:userName,userId:row.user_id,requestId:id,amount,method:row.method,status:kind==='complete'?'approved':'cancelled',actor})
   app.broadcastToUser?.(row.user_id,{type:kind==='complete'?'commission_withdraw_approved':'commission_withdraw_rejected',data:{id,amount,status,...(reference?{transfer_reference_last5:reference}:{}),...(reason?{reason}:{})}});
   if(kind==='complete')await publishPreparedNotification(app,row.user_id,notice);
   else if(notice)await publishPreparedNotification(app,row.user_id,notice);
   else await notifyUser(app,row.user_id,'notif_commission_withdraw_rejected',{amount:amount.toLocaleString('en-US')},{type:'commission_withdraw',push:true,data:{request_id:id}});
   await app.emitAdminTx?.('commission_withdraw_resolved',{id,userId:row.user_id,amount,status});app.broadcastToAdmins?.('user_updated',{user_id:row.user_id});
  }
 }catch(error){app.log?.error(error,'Commission payout notification failed after commit')}
 return{ok:true,result,id,amount:Number(row.amount),user_id:row.user_id,...(reference?{transfer_reference_last5:reference}:{}),...(kind==='claim'?{claimed_by:actor}:{})};
}
export const claimCommission=(app,options)=>action(app,{...options,kind:'claim'});
export const completeCommission=(app,options)=>action(app,{...options,kind:'complete'});
export const cancelCommission=(app,options)=>action(app,{...options,kind:'cancel'});
