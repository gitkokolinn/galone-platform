import {LockKeyhole,LockKeyholeOpen,ShieldCheck,ArrowRight} from 'lucide-react';
import {when} from './ui';

export default function AccountReviewNotice({user,canAct=false,onRelease,onUser,owner=false,compact=false}){
 if(!user?.account_restricted)return null;
 const releasable=owner||user.can_release_account_review===true;
 const financeOrigin=/^finance#[1-9]\d*$/.test(user.account_restriction_by||'');
 const facts=<><p className="finance-review-reason">{user.account_restriction_reason||'အကြောင်းရင်း မဖော်ပြထားပါ။'}</p><div className="finance-review-meta"><span><ShieldCheck size={14}/>{financeOrigin?'ငွေစာရင်းဝန်ထမ်းက ကန့်သတ်ထားသည်':'အဓိကစီမံခန့်ခွဲသူ စစ်ဆေးရန်'}</span><time dateTime={user.account_restriction_at||undefined}>{when(user.account_restriction_at)}</time></div></>;
 return <section className="finance-review-card" aria-label="ငွေစာရင်းကန့်သတ်မှု" data-finance-account-review>
  <div className="finance-review-icon"><LockKeyhole size={21}/></div>
  <div className="finance-review-content"><h3>ငွေစာရင်းစစ်ရန် ယာယီကန့်သတ်ထားသည်</h3>
   {compact?<details className="finance-review-details"><summary>ကန့်သတ်ရသည့် အကြောင်းရင်းကြည့်မည်</summary>{facts}</details>:facts}
   {!compact&&<p className="finance-review-help">{user.is_frozen?'ကစားခြင်းနှင့် ငွေထုတ်ခြင်းကို ရပ်ထားပါတယ်။ အကောင့်ဝင်ခွင့်ကိုလည်း သီးခြားပိတ်ထားပါတယ်။':'ကစားခြင်းနှင့် ငွေထုတ်ခြင်းကို ရပ်ထားပါတယ်။ အကောင့်ဝင်ထားမှုနှင့် ဖောက်သည်ဝန်ဆောင်မှုကို ဆက်သုံးနိုင်ပါတယ်။'}</p>}
   {!releasable&&<p className="finance-review-owner">ဤကန့်သတ်ချက်ကို အဓိကစီမံခန့်ခွဲသူကသာ ပြန်ဖြေနိုင်ပါတယ်။</p>}
  </div>
  <div className="finance-review-controls">{releasable&&onRelease?<><button type="button" className="primary" disabled={!canAct} onClick={onRelease}><LockKeyholeOpen size={17}/>စစ်ဆေးပြီး ကန့်သတ်ချက်ဖြေမည်</button>{!compact&&<small>ငွေစာရင်းမှန်ကန်ကြောင်း စစ်ဆေးပြီးမှ ပြန်ဖြေပေးပါ။</small>}</>:onUser?<button type="button" onClick={()=>onUser(user.user_id)}>ကစားသူအချက်အလက် ကြည့်မည်<ArrowRight size={16}/></button>:null}</div>
 </section>;
}
