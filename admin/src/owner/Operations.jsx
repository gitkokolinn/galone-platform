import {Link} from 'react-router-dom';
import {RefreshCw,Clock3,Gift,Bell,Languages} from 'lucide-react';
import {insightsApi} from './api';
import {ledgerTime} from '../lib/format';
import {number,today} from './model';
import QueryError from '../components/QueryError';
export default function Operations(){
 const result=insightsApi.useOwnerOperationsQuery(undefined,{pollingInterval:30000,skipPollingIfUnfocused:true,refetchOnMountOrArgChange:true}),data=result.currentData;
 return <div data-owner-operations><div className="ow-toolbar"><p className="ow-note">လက်ရှိလုပ်ငန်းအခြေအနေ · ရွေးထားသော စာရင်းရက်အပေါ် မမူတည်ပါ။</p><button className="ow-button" disabled={result.isFetching} onClick={result.refetch}><RefreshCw size={15}/>အခြေအနေ ပြန်ဖတ်မည်</button></div>
  {result.error&&<QueryError error={result.error} retry={result.refetch} busy={result.isFetching}/>} {!data&&result.isFetching&&<p role="status">လုပ်ငန်းအခြေအနေများ ဖတ်နေသည်…</p>}
  {data&&<>{data.maintenance&&<p className="ow-error" role="status">စနစ်ပြုပြင်ထိန်းသိမ်းမှုအတွက် အလိုအလျောက်လုပ်ငန်းများ ခေတ္တရပ်ထားပါသည်။</p>}<div className="owner-operation-cards">
   <section><h3><Gift size={17}/>နေ့စဉ် ရှုံးငွေဆုကြေး</h3><strong className={!data.cashback.enabled||data.cashback.failed?'ow-negative':''}>{!data.cashback.enabled?'အလိုအလျောက်တွက်ခြင်း ပိတ်ထားသည်':data.cashback.failed?'နောက်ဆုံးဆောင်ရွက်မှု မအောင်မြင်သေးပါ':data.cashback.running?'တွက်ချက်နေသည်…':data.cashback.due?'တွက်ချက်ရန် စောင့်ဆိုင်းနေသည်':'အချိန်အလိုက် ဖွင့်ထားသည်'}</strong>
    <p>နောက်ဆုံးတွက်ပေးရက် — {data.cashback.last_run?.for_date||'မှတ်တမ်း မရှိသေး'}</p><p>တွက်ပေးချိန် — {ledgerTime(data.cashback.last_run?.created_at)}</p><p>နောက်တွက်ရန် — {ledgerTime(data.cashback.next_at)}</p><Link className="ow-account-link" to={'/rewards?'+new URLSearchParams({kind:'cashback',from:data.cashback.last_run?.run_date||today(),to:data.cashback.last_run?.run_date||today()})}>ရှုံးငွေဆုကြေးမှတ်တမ်း</Link>
   </section>
   <section><h3><Clock3 size={17}/>အသိပေးစာနှင့် ဆုကြေးပေးပို့မှု</h3><strong className={!data.automation.enabled||data.automation.failed?'ow-negative':''}>{!data.automation.enabled?'အလိုအလျောက်ပေးပို့ခြင်း ပိတ်ထားသည်':data.automation.failed?'နောက်ဆုံးဆောင်ရွက်မှု မအောင်မြင်သေးပါ':data.automation.running?'ဆောင်ရွက်နေသည်…':'အလိုအလျောက်ပေးပို့ခြင်း ဖွင့်ထားသည်'}</strong><p>အချိန်သတ်မှတ်ထား — {number(data.automation.campaigns.scheduled)} ခု</p><p>ပေးပို့ရန်ကျန် — {number(data.automation.recipients.pending)} ယောက် · မအောင်မြင် — {number(data.automation.recipients.failed)} ယောက်</p><p>နောက်ဆုံးဆောင်ရွက်ပြီး — {ledgerTime(data.automation.last_success_at)}</p><Link className="ow-account-link" to={data.automation.campaigns.first_failed_id?'/campaigns/'+data.automation.campaigns.first_failed_id:'/campaigns'}>{data.automation.campaigns.first_failed_id?'မအောင်မြင်သော ပေးပို့မှုကြည့်ရန်':'ပေးပို့မှုစာရင်းကြည့်ရန်'}</Link></section>
   <section><h3><Bell size={17}/>ဖုန်းအသိပေးချက်</h3><strong>{data.push.configured?'ပေးပို့မှု ချိတ်ဆက်ထားသည်':'ပေးပို့မှု မချိတ်ဆက်ရသေးပါ'}</strong><p>ပို့ရန်ကျန် — {number(data.push.pending)} ခု</p><p>မအောင်မြင် — {number(data.push.failed)} ခု</p><p className="ow-note">ဖုန်းအသိပေးချက် မရသူလည်း App ထဲရှိ အသိပေးစာကို ဝင်ဖတ်နိုင်ပါသည်။</p></section>
   <section><h3><Languages size={17}/>ဖောက်သည်ဝန်ဆောင်မှု ဘာသာပြန်</h3><strong className={data.translation.read_error?'ow-negative':''}>{data.translation.checking?'ချိတ်ဆက်မှု စမ်းသပ်နေသည်…':data.translation.read_error?'သိမ်းထားသော ချိတ်ဆက်မှု ဖတ်မရသေးပါ':data.translation.enabled?'အလိုအလျောက်ဘာသာပြန် ဖွင့်ထားသည်':'အလိုအလျောက်ဘာသာပြန် ပိတ်ထားသည်'}</strong><p>နောက်ဆုံးစမ်းသပ်ချိန် — {ledgerTime(data.translation.tested_at)}</p><Link className="ow-account-link" to="/settings#support-translation">ဘာသာပြန်သတ်မှတ်ချက်</Link></section>
  </div><p className="ow-note">အခြေအနေဖတ်ချိန် — {ledgerTime(data.server_time)} · မြန်မာစံတော်ချိန်</p></>}
 </div>;
}
