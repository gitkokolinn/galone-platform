import {REVIEW_MESSAGE} from './accountReview.js';
// Commission is credited at placement for compatibility with existing balances.
// Keep it non-withdrawable until every contributing active round has settled.
export async function commissionGate(app,db,userId,{checkPending=true,checkPayment=true}={}){
 const[[review]]=await db.query('SELECT account_restricted,access_ban FROM users WHERE user_id=?',[userId]);if(review?.access_ban)return{code:'account_banned',status:403};if(Number(review?.account_restricted))return{code:'account_review',status:403};
 if(checkPayment){const payment=await app.paymentState(db,'withdraw');if(!payment.open)return{code:'payment_closed',status:403};}
 if(checkPending){const[[pending]]=await db.query("SELECT id FROM commission_withdraw_requests WHERE user_id=? AND status='pending' LIMIT 1",[userId]);if(pending)return{code:'commission_pending_exists',status:400};}
 const[[row]]=await db.query(`SELECT COUNT(*) n FROM (
  SELECT b.id FROM requestone b JOIN users u ON u.user_id=b.user_id LEFT JOIN users parent ON parent.user_id=u.inviter_id LEFT JOIN drawing d ON d.id=b.play_id
  WHERE (u.inviter_id=? OR parent.inviter_id=?) AND b.status IN ('pending','true','false') AND (b.status='pending' OR d.id IS NULL OR d.status<>'closed' OR d.resultOne IN ('none','refund') OR d.resultTwo IN ('none','refund') OR d.resultThree IN ('none','refund'))
  UNION ALL
  SELECT b.id FROM requesttwo b JOIN users u ON u.user_id=b.user_id LEFT JOIN users parent ON parent.user_id=u.inviter_id LEFT JOIN drawing d ON d.id=b.play_id
  WHERE (u.inviter_id=? OR parent.inviter_id=?) AND b.status IN ('pending','true','false') AND (b.status='pending' OR d.id IS NULL OR d.status<>'closed' OR d.resultOne IN ('none','refund') OR d.resultTwo IN ('none','refund') OR d.resultThree IN ('none','refund'))
 ) active_commission`,[userId,userId,userId,userId]);
 if(Number(row.n)>0)return{code:'commission_unsettled',status:409};return null;
}
export function commissionGateText(code,lang='my'){
 if(code==='account_banned')return lang==='ch'?'账户使用权限已受限，请联系客服。':'အကောင့်အသုံးပြုခွင့် ကန့်သတ်ထားပါသည်။ ဖောက်သည်ဝန်ဆောင်မှုကို ဆက်သွယ်ပေးပါ။';
 if(code==='account_review')return REVIEW_MESSAGE[lang]||REVIEW_MESSAGE.my;
 if(code==='commission_unsettled')return lang==='ch'?'邀请玩家的相关局尚未结算，请在结果确认后再申请领取邀请佣金。':'သင်မိတ်ဆက်ထားသူများ ကစားနေသည့် ပွဲအချို့ မပြီးသေးပါ။ ရလဒ်အတည်ပြုပြီးမှ မိတ်ဆက်ခ ထုတ်ယူနိုင်ပါမယ်။';
 return lang==='ch'?'暂时无法提交，请稍后重试。':'လောလောဆယ် တောင်းဆို၍ မရသေးပါ။ ခဏနေရင် ပြန်စမ်းပေးပါ။';
}
