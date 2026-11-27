import {Link} from 'react-router-dom';
import {useSelector} from 'react-redux';
import Disclosure from '../components/Disclosure';
import SupportTranslationSetup from '../components/SupportTranslationSetup';
import DepositReceivers from '../components/DepositReceivers';
import LiveSettings from '../owner/LiveSettings';
export default function Settings(){
 const role=useSelector(s=>s.auth.admin?.role);
 return <div className="ow-page" data-owner-settings><p className="ow-note">ပြင်ဆင်လိုသောအပိုင်းကို ဖွင့်ပြီး သုံးပါ။ ပိတ်ပြီး ပြန်ဖွင့်လျှင် ဖြည့်ထားသော အချက်အလက်များ ဆက်ရှိနေပါမည်။</p>
  {role==='super_admin'&&<>
   <Disclosure id="translation-settings" anchor="support-translation" title="ဖောက်သည်ဝန်ဆောင်မှု ဘာသာပြန်" hint="Gemini ချိတ်ဆက်မှုနှင့် အလိုအလျောက်ဘာသာပြန်"><SupportTranslationSetup/></Disclosure>
   <Disclosure id="deposit-receivers" title="ငွေလက်ခံအကောင့်နှင့် အချိန်ဇယား" hint="KPay / Wave Money အကောင့်များ စီမံရန်"><DepositReceivers/></Disclosure>
  </>}
  {role!=='super_admin'&&<Disclosure title="တိုက်ရိုက်ဗီဒီယို"><LiveSettings/></Disclosure>}
  <Disclosure id="related-settings" title="အခြားစီမံမှုသို့ သွားရန်" hint="တိုက်ရိုက်ဗီဒီယို၊ ဝန်ထမ်းနှင့် ကြေညာချက်"><div className="ow-tabs"><Link className="ow-button" to="/drawings#live-settings">တိုက်ရိုက်ဗီဒီယို</Link><Link className="ow-button" to="/announcements">ကြေညာချက်နှင့် ပြေးစာတန်း</Link>{role==='super_admin'&&<Link className="ow-button" to="/staff">ဝန်ထမ်းများ</Link>}</div></Disclosure>
 </div>
}
