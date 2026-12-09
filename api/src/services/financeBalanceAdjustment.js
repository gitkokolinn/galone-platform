import {moneyCents,decimalMoney} from './adminManualActions.js';
import {financeCommand} from './financeControl.js';
import {idOf} from './financeData.js';
import {adjustmentReasonChinese} from '../../../shared/financeAdjustment.js';

// The operation receipt, wallet, transaction, notification and audit share one
// transaction. A rejected stale/insufficient-balance decision is durable too:
// it must not start succeeding later just because the wallet changes again.
export async function financeAdjustBalance(app,staff,userId,body={}){
 const id=idOf(userId),amount=moneyCents(body.amount),expected=moneyCents(body.expected_balance),reason=typeof body.reason==='string'?body.reason.trim():'';
 const invalid=detail=>({ok:false,action_rejected:true,status_code:400,detail,operation_id:body.operation_id});
 if(amount===null||amount===0n||amount%100n!==0n||!Number.isSafeInteger(Number(decimalMoney(amount))))return invalid('တိုး / နုတ်မည့်ပမာဏကို သုညမဟုတ်သော ကျပ်အပြည့် ကိန်းပြည့်ဖြင့် ထည့်ပေးပါ။');
 if(expected===null||expected<0n||expected%100n!==0n||!Number.isSafeInteger(Number(decimalMoney(expected))))return invalid('လက်ရှိလက်ကျန်ကို အသစ်ပြန်ဖတ်ပြီး စစ်ပေးပါ။');
 if(!reason||reason.length>1000)return invalid('လက်ကျန်ပြင်ဆင်ရသည့် အကြောင်းရင်းကို ရွေးပေးပါ။');
 const payload={amount:decimalMoney(amount),expected_balance:decimalMoney(expected),reason};
 const command=financeCommand(staff,body.operation_id,'adjust_balance','user',id,payload),conn=await app.mysql.getConnection();
 const identity={operation_id:body.operation_id,result:'adjust_balance',user_id:id,amount:Number(decimalMoney(amount)),expected_balance:Number(decimalMoney(expected)),reason};
 let result,messages;
 try{
  await conn.beginTransaction();
  const prior=await command.start(conn);
  if(prior){await conn.commit();return prior;}
  const reject=async(status_code,detail)=>{const outcome={...identity,ok:false,action_rejected:true,status_code,detail};await command.remember(conn,outcome);await conn.commit();return outcome;};
  const[[user]]=await conn.query("SELECT balance FROM users WHERE user_id=? AND role='user' FOR UPDATE",[id]);
  if(!user)return await reject(404,'ကစားသူအကောင့်ကို ရှာမတွေ့ပါ။');
  const current=moneyCents(user.balance);
  if(current===null)throw Error('Invalid stored balance');
  if(current!==expected)return await reject(409,'လက်ကျန်ငွေ ပြောင်းသွားပါပြီ။ နောက်ဆုံးလက်ကျန်ကို ပြန်စစ်ပြီးမှ ချိန်ညှိပေးပါ။');
  const next=current+amount;
  if(next<0n)return await reject(400,'လက်ကျန်ငွေထက် ပိုနုတ်၍ မရပါ။ ပမာဏကို ပြန်စစ်ပေးပါ။');
  if(next%100n!==0n||!Number.isSafeInteger(Number(decimalMoney(next))))return await reject(400,'ဒီလက်ကျန်ပမာဏကို အဓိကစီမံခန့်ခွဲသူထံ စစ်ဆေးရန် တင်ပြပေးပါ။');
  const oldBalance=Number(decimalMoney(current)),newBalance=Number(decimalMoney(next));
  await conn.query('UPDATE users SET balance=? WHERE user_id=?',[decimalMoney(next),id]);
  const[transaction]=await conn.query("INSERT INTO transactions(user_id,type,amount,turnover,created_at) VALUES(?,'admin_adjustment',?,0,NOW())",[id,payload.amount]);
  const value=Math.abs(identity.amount).toLocaleString('en-US'),adding=amount>0n;
  messages={my:`သင့်လက်ကျန်ငွေကို ${value} ကျပ် ${adding?'တိုးပေး':'နုတ်ယူ'}ပြီးပါပြီ။ လက်ကျန်ငွေ ${newBalance.toLocaleString('en-US')} ကျပ်။ အကြောင်းရင်း: ${reason}`,ch:`您的余额已${adding?'增加':'扣除'} ${value} 缅元，当前余额为 ${newBalance.toLocaleString('en-US')} 缅元。原因：${adjustmentReasonChinese(reason)}`};
  const[notification]=await conn.query("INSERT INTO notifications(user_id,type,notification,myanmar_notification,is_seen,created_at) VALUES(?,'admin_adjustment',?,?,0,NOW())",[id,messages.ch,messages.my]);
  result={...identity,ok:true,status_code:200,old_balance:oldBalance,new_balance:newBalance,transaction_id:transaction.insertId,notification_id:notification.insertId};
  await command.finish(conn,result,{...payload,amount:identity.amount,old_balance:oldBalance,new_balance:newBalance,transaction_id:transaction.insertId});
  await conn.commit();
 }catch(error){await conn.rollback().catch(()=>{});throw error;}finally{conn.release();}
 // Delivery failure cannot turn an already committed adjustment into another
 // wallet write. Replays return above and never emit another event.
 try{app.broadcastToUser?.(id,{type:'balance_update',data:{balance:result.new_balance}});app.broadcastToAdmins?.('finance_user_updated',{user_id:id});}catch(error){app.log?.error(error,'Committed finance adjustment event failed');}
 try{await app.sendPrivateNotification?.(id,messages,{id:result.notification_id,notification_type:'admin_adjustment'});}catch(error){app.log?.error(error,'Committed finance adjustment notification failed');}
 return{...result,duplicate:false};
}
