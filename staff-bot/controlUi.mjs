export const CONTROL_KEYBOARD={keyboard:[['ပွဲစတင်မည်','လောင်းကြေးပိတ်မည်'],['အလုံးစဆွဲမည်','ရလဒ်ထည့်မည်'],['အံစောင်းပယ်ဖျက်မည်','ပွဲပယ်ဖျက်မည်'],['Live နှင့်ဗီဒီယို','ယနေ့ပွဲများ ပြီးဆုံးမည်'],['ပွဲအခြေအနေ','အသုံးပြုနည်း']],resize_keyboard:true,input_field_placeholder:'အောက်က ခလုတ်များမှ ရွေးနိုင်ပါတယ်'};
export const HELP_TEXT=`📖 ပွဲထိန်းချုပ်ရန်\n\n1️⃣ “ပွဲစတင်မည်” — ပွဲအသစ်နဲ့ Live ပြန်ဖွင့်ပါမယ်။\n2️⃣ အချိန်ပြည့်ရင် လောင်းကြေး အလိုအလျောက်ပိတ်ပြီး စာရောက်ပါမယ်။ စောပိတ်ချင်ရင် “လောင်းကြေးပိတ်မည်” နှိပ်ပါ။\n3️⃣ တကယ်စဆွဲချိန် “အလုံးစဆွဲမည်” နှိပ်ပါ။\n4️⃣ “ရလဒ်ထည့်မည်” နှိပ်ပြီး အကောင် 3 ကောင်ကို အစဉ်လိုက်ရွေး၊ ပြန်စစ်ပြီး အတည်ပြုပါ။ အကောင်တူ ထပ်ရွေးလို့ရပါတယ်။\n⏱️ ကစားသူဘက်မှာ ရလဒ် 10 စက္ကန့် ပြပါမယ်။\n\n⚠️ အံစောင်းနဲ့ ပုံမှန်ပယ်ဖျက်မှုကို သီးခြားရွေးပါ။ လောင်းကြေးပြန်အမ်းပါမယ်။\n🌙 “ယနေ့ပွဲများ ပြီးဆုံးမည်” — နောက်ဆုံးရလဒ် ပြပြီးမှ ပိတ်ပါမယ်။\n🎬 အံစောင်းဖြစ်ရင် ဗီဒီယိုတောင်းစာကို Reply လုပ်ပြီး MP4 ဗီဒီယိုဖိုင် ပို့ပါ။ User ဘက်မှာ ပြပြီးမှ နောက်ပွဲ စပါမယ်။\n📺 “Live နှင့်ဗီဒီယို” မှာ Live ဖွင့်/ပိတ်နှင့် အံစောင်းဗီဒီယိုတင်နည်း ရှိပါတယ်။ YouTube လင့်ခ်ကို တိုက်ရိုက်လည်း ပို့နိုင်ပါတယ်။\nℹ️ “ပွဲအခြေအနေ” မှာ ပွဲနဲ့ Live နှစ်ခုလုံး ကြည့်နိုင်ပါတယ်။`;
const CHOICES=['ကျား','ဆင်','ငါး','လိပ်','ကြက်','ပုဇွန်'];const EMOJI=['🐯','🐘','🐟','🐢','🐓','🦐'];
function draftView(draft){
 const count=draft.animals.length;
 const text=`🎲 ပွဲစဉ် #${draft.drawingId} — ရလဒ်ရွေးရန်\n${[0,1,2].map(i=>`${i+1}. ${draft.animals[i]?`${EMOJI[CHOICES.indexOf(draft.animals[i])]} ${draft.animals[i]}`:'မရွေးရသေးပါ'}`).join('\n')}\n\n${count<3?`${count+1} ခုမြောက် အကောင်ကို ရွေးပေးပါ။ အကောင်တူ ထပ်ရွေးလို့ရပါတယ်။`:'✅ အစဉ်မှန်မမှန် ပြန်စစ်ပြီး အတည်ပြုပေးပါ။'}`;
 const rows=count<3?[0,2,4].map(i=>[i,i+1].map(index=>({text:`${EMOJI[index]} ${CHOICES[index]}`,callback_data:`result:pick:${draft.drawingId}:${index}`}))):[[{text:'✅ အတည်ပြုမည်',callback_data:`result:confirm:${draft.drawingId}`},{text:'↩️ ပြန်ရွေးမည်',callback_data:`result:reset:${draft.drawingId}`}]];
 if(count>0&&count<3)rows.push([{text:'↩️ နောက်ဆုံးတစ်ကောင် ပြန်ရွေးမည်',callback_data:`result:undo:${draft.drawingId}`}]);
 rows.push([{text:'မထည့်တော့ပါ',callback_data:`result:cancel:${draft.drawingId}`}]);return{text,reply_markup:{inline_keyboard:rows}};
}
export async function handleResultUi({text,callback,c,chat,user,isAdmin,state,api,send,tg,round,save}){
 if(!c.ready||chat!==c.groups.control||!isAdmin)return false;
 const match=/^result:(pick|confirm|reset|undo|cancel):(\d+)(?::([0-5]))?$/.exec(callback?.data||'');
 if(text!=='ရလဒ်ထည့်မည်'&&!match)return false;
 state.resultDrafts??={};
 if(text==='ရလဒ်ထည့်မည်'){
  const{drawing}=await api('/snapshot');if(!drawing||drawing.status!=='closed'||drawing.resultOne!=='none'||drawing.result_publish_at||drawing.game_paused)throw Error('လောင်းကြေးပိတ်ပြီး ရလဒ်မထည့်ရသေးတဲ့ ပွဲမှာသာ ရလဒ်ရွေးနိုင်ပါတယ်။');
  const draft={drawingId:drawing.id,animals:[],createdAt:Date.now()};const view=draftView(draft);const message=await send(chat,view.text,view.reply_markup);draft.messageId=message.message_id;state.resultDrafts[user]=draft;await save();return true;
 }
 const[,action,id,index]=match,draft=state.resultDrafts[user];
 if(!draft||String(draft.drawingId)!==id||draft.messageId!==callback.message?.message_id||!draft.createdAt||Date.now()-draft.createdAt>600000)throw Error('ဒီရွေးချယ်မှုက သင့်အတွက် မဟုတ်ပါ သို့မဟုတ် သက်တမ်းကုန်ပါပြီ။ “ရလဒ်ထည့်မည်” ကို ပြန်နှိပ်ပေးပါ။');
 if(action==='cancel'){delete state.resultDrafts[user];await save();await tg('editMessageText',{chat_id:chat,message_id:draft.messageId,text:'ရလဒ်ရွေးချယ်မှုကို ရပ်လိုက်ပါပြီ။ ပွဲကို ပယ်ဖျက်ထားခြင်း မဟုတ်ပါ။'});return true;}
 const{drawing}=await api('/snapshot');if(drawing?.id!==draft.drawingId||drawing.status!=='closed'||drawing.resultOne!=='none'||drawing.result_publish_at||drawing.game_paused)throw Error('ဒီပွဲကို ထိန်းချုပ်ပြီးဖြစ်ပါပြီ။ လက်ရှိပွဲအခြေအနေကို ပြန်စစ်ပေးပါ။');
 if((action==='reset'&&draft.animals.length===0)||(action==='pick'&&draft.animals.length>=3))return true;
 if(action==='reset')draft.animals=[];
 if(action==='undo')draft.animals.pop();
 if(action==='pick'&&draft.animals.length<3&&index!==undefined)draft.animals.push(CHOICES[Number(index)]);
 if(action==='confirm'){
  if(draft.animals.length!==3)throw Error('အကောင် 3 ကောင် ရွေးပေးပါ။');
  await round({action:'result',results:draft.animals,drawing_id:draft.drawingId},user);delete state.resultDrafts[user];await save();
  await tg('editMessageText',{chat_id:chat,message_id:draft.messageId,text:`✅ ပွဲစဉ် #${draft.drawingId} ရလဒ် အတည်ပြုပြီးပါပြီ။\n${draft.animals.join(' · ')}`});return true;
 }
 await save();await tg('editMessageText',{chat_id:chat,message_id:draft.messageId,...draftView(draft)});return true;
}
export async function deliverEvents({events,state,groups,send,save}){
 state.deliveries??={};
 for(const event of events){
  const delivered=state.deliveries[event.id]??={};
  for(const role of ['control','admin']){
   if(delivered[role])continue;
   const callback=event.kind==='betting_closed'?`draw:${event.drawing_id}`:`restart:${event.drawing_id}`;
   const keyboard=role==='control'&&event.kind==='an_sao'?{force_reply:true}:role==='control'&&event.action_label?{inline_keyboard:[[{text:event.action_label,callback_data:callback}]]}:undefined;
   const posted=await send(groups[role],event.message,keyboard);delivered[role]=posted.message_id||true;await save();console.log(`STAFF_NOTICE id=${event.id} kind=${event.kind} group=${role}`);
  }
  state.event=event.id;delete state.deliveries[event.id];await save();
 }
}
