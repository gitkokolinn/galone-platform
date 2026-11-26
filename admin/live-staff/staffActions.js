import {youtubeWatchLink} from './youtubeLink.js';

export function confirmationVerb(action, extra={}) {
 return ({close:'လောင်းကြေးပိတ်မည်',draw:'အလုံးစဆွဲမည်',result:'ရလဒ်ပို့မည်',restart:'ပွဲအသစ်စမည်',start:'ပွဲအသစ်စမည်',finish:'ဒီနေ့ပွဲများ ရပ်မည်',upload:'ဒီဗီဒီယိုကို ပို့မည်',logout:'အကောင့်မှ ထွက်မည်'})[action] || (action==='cancel' ? extra.reason==='an_sao'?'အံစောင်းအဖြစ် ပို့မည်':'ဒီပွဲကို ပယ်ဖျက်မည်' : 'အတည်ပြုမည်');
}
export function confirmationHelp(action){
 return ({close:'ဒီပွဲအတွက် လောင်းကြေးအသစ် လက်မခံတော့ပါ။ အလုံးစဆွဲရန် ဆက်လုပ်နိုင်ပါမယ်။',draw:'ဒီပွဲ၏ အလုံးစဆွဲချိန်ကို မှတ်တမ်းတင်မည်။',result:'ထွက်လာသည့် အကောင် 3 ကောင်နှင့် အစဉ်ကို ပြန်စစ်ပြီး ပို့ပေးပါ။',restart:'ပွဲအသစ်စပြီး လောင်းကြေး ပြန်လက်ခံမည်။',start:'ပွဲအသစ်စပြီး လောင်းကြေး ပြန်လက်ခံမည်။',logout:'ဒီစက်မှာ ဝင်ထားသော ဝန်ထမ်းအကောင့်မှ ထွက်မည်။ ပွဲစဉ်နှင့် တိုက်ရိုက်ထုတ်လွှင့်မှုက ဆက်လည်နေပါမယ်။'})[action]||'ပွဲစဉ်နံပါတ်နှင့် လုပ်ဆောင်ချက်ကို ပြန်စစ်ပြီး အတည်ပြုပေးပါ။';
}
export function actionSuccess(path, body={}, response={}) {
 const round=body.drawing_id?`ပွဲစဉ် #${body.drawing_id} — `:'';
 if(path==='/live'&&response.unchanged)return 'လက်ရှိသတ်မှတ်ချက်အတိုင်း အသုံးပြုနေပါသည်။';
 if(path==='/live'&&body.url&&body.status==='resume')return 'လင့်ခ်သိမ်းပြီး တိုက်ရိုက်ဖွင့်ရန် သတ်မှတ်ပြီးပါပြီ။';
 if(path==='/live')return body.status==='pause'?'တိုက်ရိုက်ကို ရပ်ထားပါပြီ။':body.status==='resume'?'တိုက်ရိုက် ပြန်ဖွင့်ရန် သတ်မှတ်ပြီးပါပြီ။':'တိုက်ရိုက်လင့်ခ်ကို သိမ်းပြီးပါပြီ။';
 if(path==='/round/restart'||path==='/round/start')return 'ပွဲအသစ် စတင်ပြီးပါပြီ။';
 if(path==='/round/close')return round+'လောင်းကြေးပိတ်ပြီးပါပြီ။';
 if(path==='/round/draw')return round+'အလုံးစဆွဲချိန် မှတ်တမ်းတင်ပြီးပါပြီ။';
 if(path==='/round/result')return round+(response.pending?'ရလဒ်သိမ်းပြီးပါပြီ။ ကြည့်ချိန်ပြည့်မှ ကြေညာပါမယ်။':'ရလဒ်ကြေညာပြီးပါပြီ။');
 if(path==='/round/cancel')return round+(response.pending?'အံစောင်းဖြစ်ကြောင်း သိမ်းပြီးပါပြီ။ ကြည့်ချိန်ပြည့်မှ ကြေညာပါမယ်။':'ပယ်ဖျက်ပြီးပါပြီ။');
 if(path==='/round/finish')return 'ဒီနေ့ပွဲများ ရပ်ရန် သတ်မှတ်ပြီးပါပြီ။';
 if(path==='/video')return round+'ဗီဒီယိုကို လက်ခံသိမ်းဆည်းပြီးပါပြီ။';
 return 'ဆောင်ရွက်ပြီးပါပြီ။';
}
// A private pending result contains no values in /state. It cannot prove that
// this exact selection was saved; only a matching published result can.
export function actionConfirmed(path, body, state) {
 const d=state?.drawing;
 if(path==='/live')return (!body.url||youtubeWatchLink(body.url)===youtubeWatchLink(state?.live?.video))&&(!body.status||body.status===state?.live?.video_status);
 if(!d)return false;
 if(path==='/round/start'||path==='/round/restart')return Number(d.id)>Number(body.drawing_id);
 if(Number(d.id)!==Number(body.drawing_id))return false;
 if(path==='/round/close')return d.status==='closed';
 if(path==='/round/draw')return !!d.draw_started_at;
 if(path==='/round/result')return [d.resultOne,d.resultTwo,d.resultThree].every((v,i)=>v===body.results?.[i]);
 if(path==='/round/cancel')return d.cancel_reason===body.reason||(body.reason==='an_sao'&&d.result_pending_reason==='an_sao'&&!!d.result_publish_at);
 if(path==='/round/finish')return !!d.closing_requested||d.operation==='break';
 if(path==='/video')return ['queued','showing','complete'].includes(d.tilted_video?.status);
 return false;
}
export const uncertainAction = error => !error?.status || error.status===408 || error.status>=500;
