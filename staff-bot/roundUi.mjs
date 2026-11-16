export const LIVE_MENU={inline_keyboard:[[{text:'🔗 YouTube လင့်ခ် ချိတ်မည်',callback_data:'live:help'}],[{text:'⏸ Live ရပ်မည်',callback_data:'live:pause'},{text:'▶️ Live ပြန်ဖွင့်မည်',callback_data:'live:resume'}],[{text:'🎬 အံစောင်းဗီဒီယို တင်မည်',callback_data:'live:replay'}],[{text:'ℹ️ Live အခြေအနေ',callback_data:'live:status'}]]};
export function roundSummary(d,live){
 const state=d?.betting_state?.type;
 const status=!d?'ℹ️ ပွဲ မစရသေးပါ။':d.game_paused?'⏸️ ပွဲများကို ခဏရပ်ထားပါတယ်။':d.operation==='break'?'🌙 ယနေ့ပွဲများ ပိတ်ထားပါတယ်။':d.status==='cancelled'||state?.startsWith('cancelled')?'↩️ ဒီပွဲကို ပယ်ဖျက်ပြီးပါပြီ။':d.closing_requested?'🌙 နောက်ဆုံးပွဲပြီးရန် စောင့်နေပါတယ်။':d.resultOne&&d.resultOne!=='none'?'✅ ရလဒ် ထည့်ပြီးပါပြီ။':d.status==='active'?'🟢 လောင်းကြေး လက်ခံနေပါတယ်။':d.draw_started_at?'🎲 အလုံးဆွဲနေပါတယ်။ ရလဒ်ထည့်ရန် စောင့်နေပါတယ်။':'🔒 လောင်းကြေး ပိတ်ထားပါတယ်။ အဆင်သင့်ဖြစ်မှ အလုံးစဆွဲပေးပါ။';
 return `ℹ️ ${d?`ပွဲစဉ် #${d.id}`:'လက်ရှိပွဲအခြေအနေ'}\n${status}\n\n📺 Live: ${live.status==='resume'?'ဖွင့်ထားပါတယ်။':'ရပ်ထားပါတယ်။'}\n${live.video||'YouTube လင့်ခ် မထည့်ရသေးပါ။'}\n\nLive ဖွင့်ထားခြင်းနှင့် လောင်းကြေးဖွင့်ထားခြင်းက သီးခြားဖြစ်ပါတယ်။`;
}
// A destructive round action is bound to the exact round, actor and prompt.
export async function handleRoundConfirm({text,callback,c,chat,user,isAdmin,state,api,send,tg,round,save,now=Date.now()}){
 if(!c.ready||chat!==c.groups.control||!isAdmin)return false;
 const intents={'ပွဲပယ်ဖျက်မည်':{action:'cancel',reason:'manual'},'ပယ်ဖျက်':{action:'cancel',reason:'manual'},'အံစောင်းပယ်ဖျက်မည်':{action:'cancel',reason:'an_sao'},'အံစောင်း':{action:'cancel',reason:'an_sao'},'ယနေ့ပွဲများ ပြီးဆုံးမည်':{action:'finish'},'ပြီးဆုံး':{action:'finish'}};
 const match=/^round:(confirm|dismiss):(\d+)$/.exec(callback?.data||'');
 if(!intents[text]&&!match)return false;
 state.roundDrafts??={};
 if(intents[text]){
  const{drawing}=await api('/snapshot');if(!drawing)throw Error('လက်ရှိပွဲ မရှိသေးပါ။ “ပွဲအခြေအနေ” ကို စစ်ပေးပါ။');
  const intent=intents[text],finish=intent.action==='finish';
  const details=finish?'🌙 ယနေ့ပွဲများကို ပိတ်ရန် မှတ်ထားပါမယ်။\nလက်ရှိပွဲရဲ့ ရလဒ်ကို ပြပြီးမှ ပိတ်ပါမယ်။':`${intent.reason==='an_sao'?'⚠️ အံစောင်းကြောင့် ပယ်ဖျက်မည်':'↩️ ပုံမှန်အကြောင်းရင်းဖြင့် ပယ်ဖျက်မည်'}\nဒီပွဲရဲ့ လောင်းကြေးတွေကို ပြန်အမ်းပါမယ်။`;
  const sent=await send(chat,`ပွဲစဉ် #${drawing.id}\n${details}\n\nသေချာမှ အတည်ပြုပေးပါ။`,{inline_keyboard:[[{text:finish?'🌙 နေ့ပိတ် အတည်ပြုမည်':'↩️ ပွဲပယ်ဖျက် အတည်ပြုမည်',callback_data:`round:confirm:${drawing.id}`}],[{text:'မလုပ်တော့ပါ',callback_data:`round:dismiss:${drawing.id}`}]]});
  state.roundDrafts[user]={...intent,drawingId:drawing.id,messageId:sent.message_id,createdAt:now};await save();return true;
 }
 const[,action,id]=match,draft=state.roundDrafts[user];
 if(!draft||String(draft.drawingId)!==id||draft.messageId!==callback.message?.message_id||now-draft.createdAt>300000)throw Error('ဒီအတည်ပြုခလုတ်ကို သုံးမရတော့ပါ။ လက်ရှိပွဲအတွက် ခလုတ်အသစ်ကို နှိပ်ပေးပါ။');
 if(action==='confirm')await round({action:draft.action,...(draft.reason?{reason:draft.reason}:{}),drawing_id:draft.drawingId},user);
 delete state.roundDrafts[user];await save();
 await tg('editMessageText',{chat_id:chat,message_id:draft.messageId,text:action==='dismiss'?'↩️ ဆောင်ရွက်မှုကို ရပ်လိုက်ပါပြီ။ ပွဲကို မပြောင်းထားပါ။':draft.action==='finish'?'🌙 ယနေ့ပွဲများ ပိတ်ရန် မှတ်ထားပါပြီ။ လက်ရှိပွဲ မပြီးသေးလျှင် ရလဒ်ကို ဆက်ထည့်ပေးပါ။':`↩️ ပွဲစဉ် #${id} ကို ပယ်ဖျက်ပြီးပါပြီ။ လောင်းကြေး ပြန်အမ်းမှုကို ပွဲအသိပေးစာမှာ ကြည့်နိုင်ပါတယ်။`,reply_markup:{inline_keyboard:[]}});return true;
}
