// Telegram presentation only. All approvals, holds and refunds stay in the API.
const LABEL={deposit:'ငွေသွင်း',withdraw:'ငွေထုတ်'};
// The standalone bot image also accepts native digits without losing zeroes.
export function parseTransferReference(text){const value=String(text??'').normalize('NFKC').trim().replace(/[၀-၉]/gu,c=>String(c.codePointAt(0)-0x1040)).replace(/[零〇一二两三四五六七八九]/gu,c=>String(c==='〇'?0:c==='两'?2:'零一二三四五六七八九'.indexOf(c)));return /^[0-9]{5}$/.test(value)?value:null;}
const METHOD={kpay:'KBZPay',kbzpay:'KBZPay',wave:'WavePay',wavepay:'WavePay',aya:'AYA Pay'};
const TTL=10*60*1000;
const clean=value=>String(value??'—').replace(/[\r\n\t]/g,' ').slice(0,120);
const ks=value=>`${Number(value||0).toLocaleString('en-US')} ကျပ်`;
export const WALLET_HELP={
 deposit:'📥 ငွေသွင်း စစ်ဆေးနည်း\n\n1။ တောင်းဆိုချက်ထဲက “ငွေဝင် စစ်မည်” ကို နှိပ်ပါ။\n2။ ငွေလက်ခံအကောင့်မှာ တကယ်ဝင်လာသည့် ပမာဏကို ပြန်ပို့ပါ။\n3။ ပမာဏကိုက်ညီပြီး အချက်အလက်မှန်မှ “ငွေထည့် အတည်ပြုမည်” နှိပ်ပါ။\n\n✏️ ပမာဏမှားလျှင် “ပမာဏပြင်မည်” ကို သုံးပါ။ ပြင်ရုံနှင့် ငွေမဝင်သေးပါ။\n↩️ ပယ်ချမည်ဆိုလျှင် အကြောင်းရင်း ထည့်ပေးပါ။\nℹ️ ယခင်နည်းအတိုင်း မူရင်းစာကို Reply လုပ်ပြီး +5000၊ edit 5000၊ reject အကြောင်းရင်း လည်း သုံးနိုင်ပါတယ်။',
 withdraw:'📤 ငွေထုတ် ဆောင်ရွက်နည်း\n\n1။ “ငွေထုတ် စစ်မည်” ကို နှိပ်ပြီး ပမာဏ၊ လက်ခံသူအမည်နှင့် နံပါတ်ကို စစ်ပါ။\n2။ တောင်းဆိုထားသည့် ပမာဏကို ပြန်ပို့ပါ။\n3။ ပြင်ပငွေလွှဲအက်ပ်မှာ တကယ်လွှဲပြီး အောင်မြင်ကြောင်း စစ်ပါ။\n4။ ငွေလွှဲပြေစာပါ လုပ်ငန်းစဉ်နံပါတ် နောက်ဆုံး 5 လုံးကို ပို့ပါ။\n5။ ထို့နောက်မှ “ငွေလွှဲပြီး အတည်ပြုမည်” ကို နှိပ်ပါ။\n\n⚠️ Bot က ဘဏ်/ငွေလွှဲအက်ပ်ထဲမှ ငွေကို အလိုအလျောက် မလွှဲပေးပါ။\n↩️ မဆောင်ရွက်နိုင်လျှင် အကြောင်းရင်းဖြင့် ပယ်ချနိုင်ပါတယ်။ ထိန်းထားသည့်ငွေကို ကစားသူထံ ပြန်အမ်းပါမယ်။\nℹ️ ယခင်နည်းအတိုင်း မူရင်းစာကို Reply လုပ်ပြီး -5000၊ reject အကြောင်းရင်း လည်း သုံးနိုင်ပါတယ်။'
};
export function walletResult(result){
 if(result?.staff_message)return result.staff_message;
 return ({not_found:'⚠️ တောင်းဆိုချက်ကို ရှာမတွေ့ပါ။ မူရင်းစာကို ပြန်စစ်ပေးပါ။',user_not_found:'⚠️ ကစားသူအကောင့်ကို ရှာမတွေ့ပါ။ တာဝန်ရှိသူကို အသိပေးပါ။',released:'↩️ သင်ကိုင်တွယ်နေမှုကို ရပ်လိုက်ပါပြီ။ တောင်းဆိုချက်ကို မပယ်ချထားပါ။ အခြား Admin က ဆက်ဆောင်ရွက်နိုင်ပါတယ်။',not_released:'ℹ️ ကိုင်တွယ်နေမှုကို ပြောင်းမထားပါ။ အခြား Admin ကိုင်ထားခြင်း သို့မဟုတ် ဆောင်ရွက်ပြီးသား ဖြစ်နိုင်ပါတယ်။',already_processed:'ℹ️ ဒီတောင်းဆိုချက်ကို ဆောင်ရွက်ပြီးသားပါ။ ထပ်မလုပ်ပါနှင့်။',claimed_by_other:'🔒 အခြား Admin က ဆောင်ရွက်နေပါတယ်။ မူရင်းစာရဲ့ အခြေအနေကို ပြန်စစ်ပါ။',invalid_amount:'⚠️ ပမာဏကို ဂဏန်းသီးသန့်ဖြင့် ပြန်ထည့်ပေးပါ။',reason_required:'⚠️ ပယ်ချရသည့် အကြောင်းရင်းကို ရေးပေးပါ။'})[result?.result]||'⚠️ ဆောင်ရွက်မှု မပြီးသေးပါ။ မူရင်းတောင်းဆိုချက်ရဲ့ အခြေအနေကို စစ်ပြီးမှ ထပ်လုပ်ပေးပါ။';
}
export function requestCard(type,r){
 const pending=r.status===undefined||r.status==='pending',label=LABEL[type];
 const lines=[`${label} #${r.id}`,`${type==='deposit'?'📥':'📤'} ${ks(r.amount)}`,`👤 ကစားသူအမှတ်: ${clean(r.user_id)}`,'',`💳 ငွေလွှဲနည်း: ${clean(METHOD[String(r.method).toLowerCase()]||r.method)}`,`အကောင့်အမည်: ${clean(r.acc_name)}`,`အကောင့်နံပါတ်: ${clean(r.acc_number)}`];
 if(type==='deposit')lines.push(`ငွေလွှဲမှတ်တမ်းနံပါတ်: ${clean(r.transaction_number)}`);
 if(r.pending_edit_amount!=null)lines.push(`✏️ ခွင့်ပြုရန် ပမာဏအသစ်: ${ks(r.pending_edit_amount)}`);
 if(r.claimed_by)lines.push(`🔒 ဆောင်ရွက်နေသူ: ${clean(r.claimed_by)}`);
 lines.push('',pending?'⏳ စစ်ဆေးရန် စောင့်နေပါတယ်။':r.status==='completed'?'✅ ဆောင်ရွက်ပြီးပါပြီ။':'↩️ ပယ်ချပြီးပါပြီ။');
 if(r.cancel_reason)lines.push(`အကြောင်းရင်း: ${clean(r.cancel_reason)}`);
 if(type==='withdraw'&&r.transfer_reference_last5)lines.push(`လုပ်ငန်းစဉ်နံပါတ် နောက်ဆုံး 5 လုံး: ${String(r.transfer_reference_last5).slice(0,5)}`);
 if(type==='deposit'&&r.status==='completed'&&Number(r.bonus_amount)>0)lines.push(`🎁 ဘောနပ်စ်: ${ks(r.bonus_amount)}`);
 if(pending)lines.push(type==='deposit'?'ငွေတကယ်ဝင်ပြီးမှ အတည်ပြုပေးပါ။':'လက်ခံသူအချက်အလက်စစ်ပြီး ငွေတကယ်လွှဲပြီးမှ အတည်ပြုပေးပါ။');
 const button=(text,action)=>({text,callback_data:`wallet:${action}:${type}:${r.id}`});
 const rows=pending?[[button(type==='deposit'?'🔎 ငွေဝင် စစ်မည်':'🔎 ငွေထုတ် စစ်မည်','review')],[...(type==='deposit'?[button('✏️ ပမာဏပြင်မည်','edit')]:[]),button('↩️ အကြောင်းရင်းဖြင့် ပယ်ချမည်','reject')]]:[];
 if(pending&&r.pending_edit_amount!=null)rows.push([button('✅ ပမာဏပြင်ခွင့်ပေးမည်','editok'),button('မပြင်ခွင့်ပြုပါ','editno')]);
 if(pending&&type==='withdraw'&&r.claimed_by)rows.push([button('↩️ ကျွန်ုပ် ကိုင်တွယ်နေမှုကို ရပ်မည်','abandon')]);
 rows.push([button('ℹ️ လက်ရှိအခြေအနေ','status')]);
 return{text:lines.join('\n'),reply_markup:{inline_keyboard:rows}};
}
export function parseAmount(value){
 const normalized=String(value).replace(/[၀-၉]/g,c=>String(c.charCodeAt(0)-0x1040)).replace(/,/g,'').trim();
 if(!/^[+-]?\d+$/.test(normalized))return null;
 const amount=Number(normalized);return Number.isSafeInteger(amount)&&Math.abs(amount)>0?Math.abs(amount):null;
}
export async function handleWalletUi({text='',callback,message,c,chat,user,isAdmin,state,api,send,tg,save,now=Date.now()}){
 const role=chat===c.groups.deposit?'deposit':chat===c.groups.withdraw?'withdraw':null;
 if(!c.ready||!role||!isAdmin)return false;
 if(text==='အသုံးပြုနည်း'||/^\/help(?:@galone_test_control_bot)?$/.test(text)){await send(chat,WALLET_HELP[role]);return true;}
 state.walletDrafts??={};state.walletInputs??={};
 for(const [key,d] of Object.entries(state.walletDrafts))if(now-d.createdAt>TTL)delete state.walletDrafts[key];
 for(const [key,d] of Object.entries(state.walletInputs))if(now-d.createdAt>TTL)delete state.walletInputs[key];
 const key=`${chat}:${user}`,match=/^wallet:(review|status|edit|reject|confirm|release|abandon|editok|editno):(deposit|withdraw):(\d+)$/.exec(callback?.data||'');
 const get=async(type,id)=>(await api(`/requests/${type}/${id}`)).request;
 const refresh=async(type,id)=>{const r=await get(type,id);if(String(r.tg_chat_id)===chat&&r.tg_message_id){const card=requestCard(type,r);await tg('editMessageText',{chat_id:chat,message_id:r.tg_message_id,...card})}return r;};
 const showResult=async result=>send(chat,walletResult(result));
 if(text==='မလုပ်တော့ပါ'||/^\/cancel(?:@galone_test_control_bot)?$/.test(text)){
  const active=state.walletInputs[key]||state.walletDrafts[key];
  if(active?.type==='withdraw')await showResult(await api(`/withdraw/${active.id}/release`,{actor:user}));
  delete state.walletInputs[key];delete state.walletDrafts[key];await save();
  await send(chat,'↩️ သင်လုပ်လက်စ အတည်ပြုမှုကို ရပ်လိုက်ပါပြီ။ တောင်းဆိုချက်ကို မပယ်ချထားပါ။');return true;
 }
 const prompt=async(type,id,intent)=>{const request=await get(type,id);if(request.status!=='pending'){await send(chat,requestCard(type,request).text);return;}
  if(type==='withdraw'){const claim=await api(`/withdraw/${id}/claim`,{actor:user});if(claim.result!=='claimed'){await showResult(claim);return;}await refresh(type,id);}
  const body=intent==='reject'?'ပယ်ချရသည့် အကြောင်းရင်းကို ဒီစာအား Reply လုပ်ပြီး ပို့ပေးပါ။':intent==='edit'?'ပြင်လိုသည့် ငွေသွင်းပမာဏကို ဒီစာအား Reply လုပ်ပြီး ပို့ပေးပါ။ အနည်းဆုံး 5,000 ကျပ် ဖြစ်ရပါမယ်။':type==='deposit'?'ငွေလက်ခံအကောင့်မှာ တကယ်ဝင်လာသည့် ပမာဏကို ဒီစာအား Reply လုပ်ပြီး ပို့ပေးပါ။':'တောင်းဆိုထားသည့် ငွေထုတ်ပမာဏကို ဒီစာအား Reply လုပ်ပြီး ပို့ပေးပါ။ လက်ခံသူအချက်အလက်ကိုပါ စစ်ဆေးပါ။';
  const active=state.walletInputs[key]||state.walletDrafts[key];
  if(active&&active.id!==id&&active.type==='withdraw')await api(`/withdraw/${active.id}/release`,{actor:user});
  delete state.walletDrafts[key];
  const p=await send(chat,`${LABEL[type]} #${id}\n${body}\n\nရပ်လိုပါက /cancel ပို့ပါ။`,{force_reply:true});state.walletInputs[key]={type,id,intent,messageId:p.message_id,createdAt:now};await save();};
 const confirm=async(type,id,action,amount,reason,transferReference)=>{const body=action==='reject'?`ပယ်ချရသည့် အကြောင်းရင်း: ${reason}\n${type==='withdraw'?'ထိန်းထားသည့်ငွေကို ကစားသူထံ ပြန်အမ်းပါမယ်။':'ကစားသူအကောင့်ထဲ ငွေမထည့်ပါ။'}`:type==='deposit'?`ငွေတကယ်ဝင်ပြီး အချက်အလက်မှန်ကြောင်း စစ်ပြီးပါပြီလား?\nအတည်ပြုပြီးမှ ကစားသူအကောင့်ထဲ ငွေထည့်ပါမယ်။`:`ပြင်ပငွေလွှဲအက်ပ်မှာ ငွေလွှဲအောင်မြင်ကြောင်း စစ်ပြီးပါပြီလား?\nလုပ်ငန်းစဉ်နံပါတ် နောက်ဆုံး 5 လုံး — ${transferReference}\nဒီခလုတ်က ငွေတကယ်လွှဲပေးသည့် ခလုတ် မဟုတ်ပါ။`;
  const posted=await send(chat,`${LABEL[type]} #${id}\n💰 ${ks(amount)}\n\n${body}`,{inline_keyboard:[[{text:action==='reject'?'↩️ ပယ်ချ အတည်ပြုမည်':type==='deposit'?'✅ ငွေထည့် အတည်ပြုမည်':'✅ ငွေလွှဲပြီး အတည်ပြုမည်',callback_data:`wallet:confirm:${type}:${id}`}],[{text:'မလုပ်တော့ပါ',callback_data:`wallet:release:${type}:${id}`}]]});
  state.walletDrafts[key]={type,id,action,amount,reason,transferReference,messageId:posted.message_id,createdAt:now};await save();};
 if(match){const[,action,type,id]=match;if(type!==role)return false;
  if(action==='abandon'){if(type!=='withdraw')return false;await showResult(await api(`/withdraw/${id}/release`,{actor:user}));for(const drafts of[state.walletInputs,state.walletDrafts])if(drafts[key]?.id===id)delete drafts[key];await save();await refresh(type,id);return true;}
  if(action==='status'){await send(chat,requestCard(type,await refresh(type,id)).text);return true;}
  if(['review','edit','reject'].includes(action)){if(action==='edit'&&type!=='deposit')return false;await prompt(type,id,action);return true;}
  if(['editok','editno'].includes(action)){if(type!=='deposit')return false;await showResult(await api(`/deposit/${id}/supervisor-approve`,{supervisor_telegram_id:user,telegram_admin_verified:true,deny:action==='editno'}));await refresh(type,id);return true;}
  const draft=state.walletDrafts[key];if(!draft||draft.type!==type||draft.id!==id||draft.messageId!==callback.message?.message_id)throw Error('ဒီခလုတ်က သင့်ရွေးချယ်မှု မဟုတ်ပါ သို့မဟုတ် သက်တမ်းကုန်ပါပြီ။ မူရင်းတောင်းဆိုချက်ကနေ ပြန်စစ်ပေးပါ။');
  if(action==='release'){if(type==='withdraw')await showResult(await api(`/withdraw/${id}/release`,{actor:user}));delete state.walletDrafts[key];await save();await tg('editMessageText',{chat_id:chat,message_id:draft.messageId,text:`${LABEL[type]} #${id}\n↩️ အတည်ပြုမှုကို ရပ်လိုက်ပါပြီ။ တောင်းဆိုချက်ကို မပယ်ချထားပါ။`,reply_markup:{inline_keyboard:[]}});await refresh(type,id);return true;}
  const current=await get(type,id);if(current.status!=='pending'){delete state.walletDrafts[key];await save();await send(chat,requestCard(type,current).text);return true;}
  if(Number(current.amount)!==draft.amount)throw Error('ပမာဏ ပြောင်းသွားပါပြီ။ မူရင်းတောင်းဆိုချက်ကနေ ပမာဏကို ပြန်စစ်ပေးပါ။');
  const endpoint=draft.action==='reject'?'cancel':type==='deposit'?'approve':'complete';
  const result=await api(`/${type}/${id}/${endpoint}`,{actor:user,...(draft.action==='reject'?{reason:draft.reason}:type==='deposit'?{amount:draft.amount}:{transfer_reference:draft.transferReference})});
  await showResult(result);
  if(['completed','cancelled','already_processed'].includes(result.result)){delete state.walletDrafts[key];await save();await tg('editMessageText',{chat_id:chat,message_id:draft.messageId,text:`${LABEL[type]} #${id}\n${walletResult(result)}`,reply_markup:{inline_keyboard:[]}});}
  await refresh(type,id);return true;
 }
 const input=state.walletInputs[key],reply=message?.reply_to_message;
 let type,id,intent,value=text;
 if(input&&input.messageId===reply?.message_id){({type,id,intent}=input)}else{
  const legacy=/^(ငွေသွင်း|ငွေထုတ်) #(\d+)/.exec(reply?.text||'');if(!legacy)return false;
  type=legacy[1]==='ငွေသွင်း'?'deposit':'withdraw';id=legacy[2];if(type!==role)return false;
  const current=await get(type,id);if(String(current.tg_chat_id)!==chat||Number(current.tg_message_id)!==reply.message_id)return false;
  if(/^(?:edit|ပြင်)\s+/i.test(text)){intent='edit';value=text.replace(/^(?:edit|ပြင်)\s+/i,'')}
  else if(/^(?:reject|ပယ်ချ)\s+/i.test(text)){intent='reject';value=text.replace(/^(?:reject|ပယ်ချ)\s+/i,'')}
  else if(type==='deposit'&&['approve-edit','deny-edit'].includes(text)){await showResult(await api(`/deposit/${id}/supervisor-approve`,{supervisor_telegram_id:user,telegram_admin_verified:true,deny:text==='deny-edit'}));await refresh(type,id);return true;}
  else if(type==='deposit'?/^\+/.test(text):/^-/.test(text))intent='review';
  else{await send(chat,WALLET_HELP[type]);return true;}
 }
 if(type!==role)return false;
 const current=await get(type,id);if(current.status!=='pending'){await send(chat,requestCard(type,current).text);return true;}
 if(intent==='reference'){const reference=parseTransferReference(value);if(!reference)throw Error('ပြေစာပါ လုပ်ငန်းစဉ်နံပါတ် နောက်ဆုံး 5 လုံးကို ထည့်ပေးပါ။ ဥပမာ 03127။');await confirm(type,id,'complete',Number(current.amount),undefined,reference);}
 else if(intent==='reject'){const reason=value.trim();if(reason.length<2||reason.length>255)throw Error('အကြောင်းရင်းကို စာလုံး 2 လုံးမှ 255 လုံးအတွင်း ရေးပေးပါ။');if(type==='withdraw'){const claim=await api(`/withdraw/${id}/claim`,{actor:user});if(claim.result!=='claimed'){await showResult(claim);return true;}}await confirm(type,id,'reject',Number(current.amount),reason);}
 else{const amount=parseAmount(value);if(amount===null||((type==='deposit'||intent==='edit')&&value.trim().startsWith('-')))throw Error('ပမာဏကို အပေါင်းဂဏန်းဖြင့် ထည့်ပေးပါ။ ဥပမာ 5000 သို့မဟုတ် 5000။');
  if(intent==='edit'){if(type!=='deposit')return false;await showResult(await api(`/deposit/${id}/edit`,{amount,actor:user}));await refresh(type,id);}
  else if(type==='deposit'){if(amount!==Number(current.amount)){await send(chat,`⚠️ ငွေသွင်း #${id} — ပမာဏ မကိုက်ပါ။\nတောင်းဆိုထားသည်: ${ks(current.amount)}\nသင်ထည့်ထားသည်: ${ks(amount)}\nငွေမထည့်ရသေးပါ။ ပမာဏကို ပြန်စစ်ပြီး အပေါ်က ပမာဏတောင်းထားသည့်စာကို Reply ထပ်ပို့ပါ။`);return true;}await confirm(type,id,'approve',amount);}
  else{const result=await api(`/withdraw/${id}/verify`,{amount,actor:user});if(result.result!=='amount_ok'){await showResult(result);return true;}const posted=await send(chat,`ငွေထုတ် #${id}\nပြင်ပအက်ပ်မှ ငွေလွှဲအောင်မြင်ပြီးမှ ပြေစာပါ လုပ်ငန်းစဉ်နံပါတ် နောက်ဆုံး 5 လုံးကို ဒီစာအား Reply လုပ်ပြီး ပို့ပေးပါ။ ဥပမာ 03127။\nငွေလွှဲပြီးသားဖြစ်လျှင် ထပ်မလွှဲပါနှင့်။`,{force_reply:true});state.walletInputs[key]={type,id,intent:'reference',messageId:posted.message_id,createdAt:now};await save();return true;}
 }
 delete state.walletInputs[key];await save();return true;
}
