import {CalendarDays} from 'lucide-react';
import {number} from './model';
export default function OutcomeEmpty({data,filters,onChange,onReset,busy}){
 const context=data.outcome_context,period=filters.from===filters.to?filters.from:filters.from+' — '+filters.to,latest=context?.latest_day,otherDay=latest&&(latest<filters.from||latest>filters.to),hasBounds=filters.net_min!==undefined||filters.net_max!==undefined;
 return <div className="ow-outcome-empty" data-owner-outcome-empty><strong>{context?.bettors===0?'ဒီရက်အတွင်း နိုင်ရှုံးတွက်ရန် ကစားမှု မရှိသေးပါ။':'ကိုက်ညီသော ကစားသူ မတွေ့ပါ။'}</strong>
  {context&&<><p><b>{period}</b> · မြန်မာစံတော်ချိန်</p>{context.bettors===0?<p>ရွေးထားသောရက်အတွင်း ရလဒ်ပြီးဆုံးသည့် လောင်းကြေး မရှိသေးသဖြင့် နိုင်သူ/ရှုံးသူစာရင်း မပြနိုင်သေးပါ။</p>:<><p>ဒီကာလတစ်ခုလုံးတွင် နိုင်သူ {number(context.winners)} ယောက်၊ ရှုံးသူ {number(context.losers)} ယောက်၊ အရင်းကျေသူ {number(context.even)} ယောက် ရှိပါသည်။</p><p>လက်ရှိပမာဏနှင့် အခြားစစ်ထုတ်မှုများကို ပြန်စစ်ပေးပါ။</p></>}</>}
  <div className="ow-empty-actions">{otherDay&&<button className="ow-primary" disabled={busy} onClick={()=>onChange({from:latest,to:latest})}><CalendarDays size={16}/>နောက်ဆုံးကစားထားသောရက် {latest} ကြည့်မည်</button>}{!!context?.bettors&&hasBounds&&<button className="ow-button" disabled={busy} onClick={()=>onChange({net_min:null,net_max:null})}>နိုင်ရှုံးပမာဏ မကန့်သတ်ဘဲ ကြည့်မည်</button>}<button className="ow-button" disabled={busy} onClick={onReset}>ကစားသူအားလုံး ကြည့်မည်</button></div>
 </div>;
}
