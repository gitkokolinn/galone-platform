import {normalizePhoneInput} from '../../../shared/accountIdentity.js';
import {receiverSchedulesOverlap} from '../../../shared/depositReceiverSchedule.js';
export const receiverMethods={kpay:'KPay (KBZPay)',wave:'WavePay'};
export const mmtWall=value=>new Date(new Date(value).getTime()+390*60000).toISOString().slice(0,16);
export const newReceiverAccount=method=>({method,phone:'',name:'',is_active:true,is_default:false});
export const newReceiverSchedule=accountId=>({account_id:String(accountId||''),kind:'daily',start_time:'11:30',end_time:'17:30',starts_at:mmtWall(new Date()),ends_at:mmtWall(Date.now()+3600000),is_active:true});
export function receiverAccountBody(form){
 const phone=normalizePhoneInput(form.phone),name=String(form.name||'').trim();
 if(!Object.hasOwn(receiverMethods,form.method))throw Error('KPay သို့မဟုတ် WavePay ကို ရွေးပေးပါ။');
 if(!/^(?:09\d{7,10}|\+?959\d{7,10})$/.test(phone))throw Error('ငွေလက်ခံဖုန်းနံပါတ်ကို 09 သို့မဟုတ် +959 ဖြင့် မှန်ကန်စွာ ဖြည့်ပေးပါ။');
 if(!name||Array.from(name).length>100)throw Error('အကောင့်ပိုင်ရှင်အမည်ကို စာလုံး 100 အတွင်း ဖြည့်ပေးပါ။');
 return {...(form.id?{id:form.id}:{}),method:form.method,phone,name,is_active:!!form.is_active,is_default:!!form.is_default};
}
function utc(value){
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(value)))throw Error('ရက်စွဲနှင့် အချိန်ကို ပြည့်စုံစွာ ဖြည့်ပေးပါ။');
 const d=new Date(value+':00+06:30');if(Number(value.slice(0,4))<1000||!Number.isFinite(+d)||mmtWall(d)!==value)throw Error('ရက်စွဲနှင့် အချိန်ကို ပြန်စစ်ပေးပါ။');return d.toISOString();
}
export function receiverScheduleBody(form,method,accounts,schedules,now=new Date()){
 const account=accounts.find(a=>Number(a.id)===Number(form.account_id)&&a.method===method);
 if(!account)throw Error(receiverMethods[method]+' ငွေလက်ခံအကောင့်ကို ရွေးပေးပါ။');
 if(form.is_active&&!account.is_active)throw Error('အသုံးပြုနိုင်သော ငွေလက်ခံအကောင့်ကို ရွေးပေးပါ။');
 const body={...(form.id?{id:form.id}:{}),account_id:Number(account.id),kind:form.kind,is_active:!!form.is_active};
 if(form.kind==='daily'){
  if(![form.start_time,form.end_time].every(v=>/^([01]\d|2[0-3]):[0-5]\d$/.test(v)))throw Error('စတင်ချိန်နှင့် ပြီးဆုံးချိန်ကို ရွေးပေးပါ။');
  if(form.start_time===form.end_time)throw Error('စတင်ချိန်နှင့် ပြီးဆုံးချိန်ကို မတူအောင် ရွေးပေးပါ။');
  Object.assign(body,{start_time:form.start_time,end_time:form.end_time});
 }else if(form.kind==='dated'){
  Object.assign(body,{starts_at:utc(form.starts_at),ends_at:utc(form.ends_at)});
  if(body.ends_at<=body.starts_at)throw Error('ပြီးဆုံးချိန်ကို စတင်ချိန်ထက် နောက်ကျအောင် ရွေးပေးပါ။');
  if(body.is_active&&new Date(body.ends_at)<=now)throw Error('ပြီးဆုံးချိန်ကို အနာဂတ်အချိန် ရွေးပေးပါ။');
 }else throw Error('နေ့စဉ် သို့မဟုတ် ရက်သတ်မှတ်၍ သုံးမည်ကို ရွေးပေးပါ။');
 const conflict=body.is_active&&schedules.find(s=>s.method===method&&s.is_active&&Number(s.id)!==Number(body.id)&&(s.kind==='daily'||new Date(s.ends_at)>now)&&receiverSchedulesOverlap(body,s));
 if(conflict)throw Error(`${receiverMethods[method]} ${conflict.phone} အတွက် အချိန်ဇယားနှင့် ထပ်နေပါသည်။ အချိန်ကို ပြန်ရွေးပေးပါ။`);
 return body;
}
export function receiverCommandMatch(path,body,data){
 return data[path].find(row=>Object.entries(body).every(([k,v])=>k==='id'?Number(row.id)===Number(v):['starts_at','ends_at'].includes(k)?+new Date(row[k])===+new Date(v):typeof v==='boolean'?!!row[k]===v:String(row[k])===String(v)));
}
export const receiverScheduleTime=s=>s.kind==='daily'?`နေ့စဉ် ${s.start_time} — ${s.end_time}${s.start_time>s.end_time?' (နောက်နေ့)':''}`:`${mmtWall(s.starts_at).replace('T',' ')} — ${mmtWall(s.ends_at).replace('T',' ')}`;
