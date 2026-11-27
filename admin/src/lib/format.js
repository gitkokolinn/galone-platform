export function mmk(n){return Number(n||0).toLocaleString('en-US')+' ကျပ်'}
export function compactMmk(n){return mmk(n)}
export function timeAgo(iso){const m=Math.max(0,Math.floor((Date.now()-new Date(iso).getTime())/60000));return m<1?'ယခုလေးတင်':m<60?`${m} မိနစ်အကြာက`:m<1440?`${Math.floor(m/60)} နာရီအကြာက`:`${Math.floor(m/1440)} ရက်အကြာက`}
const fmt=(iso,options)=>iso?new Intl.DateTimeFormat('my-MM',{timeZone:'Asia/Yangon',...options,numberingSystem:'latn'}).format(new Date(iso)):'—';
export const dateShort=iso=>fmt(iso,{year:'numeric',month:'short',day:'numeric'});
export const dateTime=iso=>fmt(iso,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',hour12:false});
export const mmtTime=dateTime;
export const mmtInput=v=>v?v.replace('T',' '):undefined;
export const statusLabel=v=>({pending:'စောင့်ဆိုင်းဆဲ',completed:'အတည်ပြုပြီး',approved:'အတည်ပြုပြီး',paid:'ပေးပြီး',won:'နိုင်',true:'နိုင်',false:'ရှုံး',refund:'ပြန်အမ်းပြီး',lost:'ရှုံး',active:'လက်ရှိဖွင့်ထား',claimed:'ရယူပြီး',credited:'လက်ကျန်ထဲထည့်ပြီး',reviewed:'စစ်ဆေးပြီး',open:'ဖွင့်ထား',betting:'လောင်းကြေးလက်ခံဆဲ',failed:'မအောင်မြင်',rejected:'ပယ်ဖျက်ပြီး',cancelled:'ပယ်ဖျက်ပြီး',declined:'ပယ်ဖျက်ပြီး',scheduled:'အချိန်သတ်မှတ်ထား',draft:'မူကြမ်း',dismissed:'မသက်ဆိုင်',ended:'ပြီးဆုံး',replaced:'အစားထိုးပြီး',overridden:'စာတန်းအသစ်ဖြင့် ပယ်ဖျက်ထား',frozen:'ယာယီပိတ်ထား',closed:'ပိတ်ထား',kpay:'KPay',wave:'Wave Money',normal:'ပုံမှန်'})[String(v).toLowerCase()]||'—';

// Full, unambiguous Myanmar-time ledger timestamps; never locale-dependent digits.
export const ledgerTime=iso=>{const d=new Date(iso);if(!iso||!Number.isFinite(d.getTime()))return '—';const p=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Yangon',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false,numberingSystem:'latn'}).formatToParts(d),v=k=>p.find(a=>a.type===k)?.value;return `${v('year')}/${v('month')}/${v('day')} ${v('hour')}:${v('minute')}`};
