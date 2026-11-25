import {mmk,statusLabel} from '../src/lib/format';
import {playerHistoryTime} from '../src/lib/playerHistory';
export default function PlayerEventDetails({row,expanded=false}){
 const d=row.detail||{},fields=[['မှတ်တမ်းအမှတ်',row.event_id],['လုပ်ဆောင်ချိန်',playerHistoryTime(row.happened_at)],['အခြေအနေ',statusLabel(row.state)]];
 const add=(label,value)=>{if(value!==null&&value!==undefined&&value!=='')fields.push([label,value])};
 add('တောင်းဆိုချက် / လောင်းကြေးအမှတ်',row.entity_id);add('ပွဲစဉ်အမှတ်',row.round_id);add('ဆောင်ရွက်သူ',row.actor);add('အကောင့်အမည်',d.account_name);add('အကောင့်နံပါတ်',d.account_number);add('လက်ခံအကောင့်အမည်',d.recipient_name);add('လက်ခံအကောင့်နံပါတ်',d.recipient_phone);add('ငွေလွှဲမှတ်တမ်းအမှတ်',row.reference);
 if(d.original_amount!=null)add('မူလတောင်းဆိုပမာဏ',mmk(d.original_amount));
 for(const[key,label]of[['requested_at','တောင်းဆိုချိန်'],['processed_at','ဆောင်ရွက်ပြီးချိန်'],['placed_at','လောင်းကြေးတင်ချိန်'],['settled_at','ရလဒ်ထွက်ချိန်'],['cancelled_at','ပယ်ဖျက်ချိန်']])if(d[key])add(label,playerHistoryTime(d[key]));
 if(d.old_balance!=null)add('မူလလက်ကျန်',mmk(d.old_balance));if(d.new_balance!=null)add('ပြောင်းပြီးလက်ကျန်',mmk(d.new_balance));
 add('အကြောင်းရင်း',d.reason);add('စာအကြောင်းအရာ',d.message||d.description);add('အကောင့်အမည်အသစ်',d.username);
 const deviceLabel=['deposit','withdraw','commission'].includes(row.category)?'တောင်းဆိုသည့်စက်':row.category==='bet'?(row.action==='bet_cancelled'?'ပယ်ဖျက်သည့်စက်':'လောင်းကြေးတင်သည့်စက်'):row.action==='bonus_claimed'?'ဆုကြေးယူသည့်စက်':'အသုံးပြုခဲ့သည့်စက်';
 if(d.device_id)add(deviceLabel,`${d.os&&d.os!=='Unknown'?d.os:'စနစ် မသိရသေး'} · ${d.browser&&d.browser!=='Unknown'?d.browser:'Browser မသိရသေး'} · #${d.device_id}`);
 const content=<><dl>{fields.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>{!d.device_id&&['deposit','withdraw','bet','bonus','commission'].includes(row.category)&&<p className="ph-help">ဤလုပ်ဆောင်ချက်၏ စက်မှတ်တမ်း မရှိသေးပါ။</p>}{row.estimated_time&&<p className="ph-help">အချိန်အဟောင်း မစုံသဖြင့် သိမ်းထားသောမှတ်တမ်းအချိန်ဖြင့် ပြထားသည်။</p>}</>;
 return expanded?<section className="ph-event-details" aria-label="လုပ်ဆောင်မှုအသေးစိတ်">{content}</section>:<details className="ph-event-details"><summary>အသေးစိတ်ကြည့်မည်</summary>{content}</details>;
}
