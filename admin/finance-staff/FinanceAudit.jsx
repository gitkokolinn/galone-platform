import {actionLabel} from '../src/lib/adminText';
import {auditLabels,money,when} from './ui';
function details(value){if(value&&typeof value==='object')return value;try{return JSON.parse(value||'{}')}catch{return {}}}
const intentLabels={approve:'ငွေသွင်း အတည်ပြုခဲ့သည်',complete:'ငွေထုတ် လွှဲပြီးကြောင်း အတည်ပြုခဲ့သည်',cancel:'တောင်းဆိုချက် ပယ်ဖျက်ခဲ့သည်',claim:'ကိုင်တွယ်ရန် သတ်မှတ်ခဲ့သည်'};
const targetLabels={deposit:'ငွေသွင်း',withdraw:'ငွေထုတ်',user:'ကစားသူ',risk:'သတိပေးချက်',payment_service:'ဝန်ဆောင်မှု'};
export default function FinanceAudit({entry,onRequest,onUser}){
 const d=details(entry.detail),type=entry.target_type||entry.request_type;
 const title=d.result==='already_processed'?'ပြီးဆုံးထားသော တောင်းဆိုချက်၏ ရလဒ်ကို ပြန်စစ်ခဲ့သည်':intentLabels[d.action||d.intent]||auditLabels[entry.action]||actionLabel(entry.action);
 const target=type&&Number(entry.target_id)>0?`${targetLabels[type]||'မှတ်တမ်း'} #${entry.target_id}`:targetLabels[type];
 const amount=d.amount??(typeof d.to==='number'?d.to:null);
 return <article className="finance-audit-event"><div><time>{when(entry.created_at)}</time><strong>{entry.staff_name||entry.actor_name||entry.actor||'ဝန်ထမ်း #'+entry.staff_id}</strong></div><h3>{title}</h3>{target&&(Number(entry.target_id)>0&&['deposit','withdraw'].includes(type)&&onRequest?<button className="text-button" onClick={()=>onRequest(type,Number(entry.target_id))}>{target}</button>:Number(entry.target_id)>0&&type==='user'&&onUser?<button className="text-button" onClick={()=>onUser(Number(entry.target_id))}>{target}</button>:<span>{target}</span>)}{amount!=null&&<p>ပမာဏ · <b>{money(amount)}</b>{typeof d.from==='number'&&<> · မူလပမာဏ {money(d.from)}</>}</p>}{d.final_status&&<p>နောက်ဆုံးအခြေအနေ · {({completed:'အတည်ပြုပြီး',cancelled:'ပယ်ဖျက်ပြီး'})[d.final_status]||d.final_status}</p>}{d.reason&&<p className="pre-wrap">အကြောင်းရင်း · {d.reason}</p>}{d.my&&<p className="pre-wrap">ပို့စာ · {d.my}</p>}{d.service&&<p>{targetLabels[d.service]}ဝန်ဆောင်မှု · {({open:'ဖွင့်ခဲ့သည်',closed:'ပိတ်ခဲ့သည်',auto:'အချိန်အလိုက် ပြန်ထားသည်'})[d.mode]}</p>}{d.from&&typeof d.from==='string'&&/^\d{4}-/.test(d.from)&&<p>ရက်အပိုင်းအခြား · {d.from} — {d.to} · {d.count} ခု</p>}{d.status&&<p>စစ်ဆေးမှု · {d.status==='reviewed'?'စစ်ဆေးပြီး':'မသက်ဆိုင်ကြောင်း သတ်မှတ်ပြီး'}</p>}</article>;
}
