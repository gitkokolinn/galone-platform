import {STAFF_ACTION_REASONS} from '../../../shared/staffActionReasons';
import {useRef,useState} from 'react';
import {ShieldAlert} from 'lucide-react';
import ConfirmDialog from './ConfirmDialog';
import {useChangeAccountReviewMutation} from '../services/adminApi';
import {useToast} from '../lib/useToast';
export default function AccountReviewControl({user}){
 const[change,{isLoading}]=useChangeAccountReviewMutation(),[intent,setIntent]=useState(null),busy=useRef(false),toast=useToast();
 const review=user.accountReview||{active:false,version:0};
 function open(){setIntent({restricted:!review.active,expected_version:review.version,client_request_id:crypto.randomUUID()})}
 async function confirm(reason){
  if(busy.current||!intent)return;if(intent.restricted&&!reason?.trim()){toast.error('အကြောင်းရင်း ဖြည့်ပေးပါ။');return}
  const command={...intent,reason:intent.reason??reason?.trim()??''};setIntent(command);busy.current=true;
  try{await change({id:user.id,...command}).unwrap();setIntent(null);toast.success(intent.restricted?'ငွေစာရင်းစစ်ရန် ယာယီကန့်သတ်ပြီးပါပြီ။':'ကစားခြင်းနှင့် ငွေထုတ်ခြင်း ပြန်ဖွင့်ပြီးပါပြီ။')}
  catch(error){toast.error(error?.data?.detail||'အခြေအနေပြောင်းပြီး/မပြီး မသေချာသေးပါ။ အချက်အလက်ပြန်စစ်ပြီး မူလလုပ်ဆောင်ချက်ကိုသာ ပြန်ကြိုးစားပေးပါ။');throw error}
  finally{busy.current=false}
 }
 return <section className={"profile-review-card "+(review.active?"is-restricted":"")} data-account-review>
  <h3 className="flex gap-2 items-center font-medium"><ShieldAlert size={18}/>ငွေစာရင်းစစ်ဆေးရန် ယာယီကန့်သတ်မှု</h3>
  <p className="text-sm">{review.active?'ကစားခြင်းနှင့် ငွေထုတ်ခြင်းကို ယာယီတားထားပါသည်။':'လက်ရှိ ယာယီကန့်သတ်ထားခြင်း မရှိပါ။'} အကောင့်ဝင်ထားမှုနှင့် ဖောက်သည်ဝန်ဆောင်မှုကို ဆက်သုံးနိုင်ပါသည်။</p>
  {review.reason&&<p className="text-sm">နောက်ဆုံးအကြောင်းရင်း · {review.reason} · {review.actor}</p>}
  {review.active&&<p className="text-sm">မပြီးသေးသောလောင်းကြေး · {Number(user.withdrawalEligibility?.unsettled_bets||0)} ခု။ ငွေစာရင်းနှင့် မပြီးသေးသောလောင်းကြေးများကို စစ်ပြီး လိုအပ်သောလက်ကျန်ချိန်ညှိမှု ပြုလုပ်ပြီးမှ ပြန်ဖွင့်ပေးပါ။</p>}
  <button type="button" className="oc-button" disabled={isLoading} onClick={open}>{review.active?'စစ်ဆေးပြီး ပြန်ဖွင့်မည်':'ငွေစာရင်းစစ်ရန် ယာယီကန့်သတ်မည်'}</button>
  {intent&&<ConfirmDialog title={intent.restricted?'ကစားခြင်းနှင့် ငွေထုတ်ခြင်း ယာယီတားမည်':'စစ်ဆေးပြီး ကန့်သတ်မှု ဖြုတ်မည်'} body="ငွေကို အလိုအလျောက် ပေါင်း/နုတ်မည်မဟုတ်ပါ။ ဤလုပ်ဆောင်ချက်ကို အကြောင်းရင်းနှင့်အတူ မှတ်တမ်းသိမ်းပါမည်။" withReason={intent.restricted} reasonRequired={intent.restricted} reasonOptions={STAFF_ACTION_REASONS.restrict} reasonMaxLength={1000} reasonValue={intent.reason} reasonReadOnly={!!intent.reason} reasonLabel="ကန့်သတ်ရသည့် အကြောင်းရင်း" confirmLabel={isLoading?'ဆောင်ရွက်နေသည်…':'အတည်ပြုမည်'} onConfirm={confirm} onClose={()=>{if(!busy.current)setIntent(null)}}/>}
 </section>;
}
