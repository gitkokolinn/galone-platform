import {handleTiltedVideo} from './tiltedVideo.mjs';
import {LIVE_MENU,handleRoundConfirm,roundSummary} from './roundUi.mjs';
import {GROUP_INFO,extraGroups} from './groupDirectory.mjs';
import {WALLET_HELP,requestCard,handleWalletUi} from './walletUi.mjs';
import {CONTROL_KEYBOARD,HELP_TEXT,handleResultUi,deliverEvents} from './controlUi.mjs';
import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
export const animals=new Set(['ကျား','ဆင်','ငါး','လိပ်','ကြက်','ပုဇွန်']);
export function config(env=process.env){
 const groups={control:env.TG_CONTROL_GROUP_ID,deposit:env.TG_DEPOSIT_GROUP_ID,withdraw:env.TG_WITHDRAW_GROUP_ID,admin:env.TG_ADMIN_GROUP_ID,...extraGroups(env)};
 const ready=Object.values(groups).every(v=>/^-\d+$/.test(v||''))&&new Set(Object.values(groups)).size===Object.keys(groups).length&&(env.STAFF_API_KEY||'').length>=32;
 return{launchAt:env.NOTIFICATIONS_SINCE||null,environment:env.GALONE_APP_MODE==='production'?'production':'testing',token:env.GALONE_TELEGRAM_BOT_TOKEN||'',groups,ready,dry:env.TG_ENABLE_SENDING!=='true',api:env.GALONE_TEST_API_URL||'https://player-preview-testing.up.railway.app/api/staff',key:env.STAFF_API_KEY||'',stateDir:env.BOT_STATE_DIR||'/tmp/galone-dedicated-test-bot',roundSeconds:Number(env.ROUND_BETTING_SECONDS||89)};
}
export function parseRound(text){
 const action={'ပွဲစတင်မည်':'restart','လောင်းကြေးပိတ်မည်':'close','ယနေ့ပွဲများ ပြီးဆုံးမည်':'finish','ပွဲပယ်ဖျက်မည်':'cancel','အံစောင်းပယ်ဖျက်မည်':'cancel','စတင်':'restart','ရပ်':'close','အလုံးစဆွဲမည်':'draw','ပြီးဆုံး':'finish','ပြန်လည်စတင်':'restart','ပြန်လည်စတင်မည်':'restart','ပယ်ဖျက်':'cancel','အံစောင်း':'cancel'}[text.trim()];
 if(action)return{action,...(action==='cancel'?{reason:['အံစောင်း','အံစောင်းပယ်ဖျက်မည်'].includes(text.trim())?'an_sao':'manual'}:{})};
 const results=text.trim().split(/[\s,၊]+/);return results.length===3&&results.every(a=>animals.has(a))?{action:'result',results}:null;
}
export async function handleReplayCommand({text,c,chat,user,isAdmin,api,send}){
 if(!c.ready||chat!==c.groups.control||!isAdmin)return false;
 if(text==='အံစောင်းဗီဒီယိုတင်မည်'||/^\/replay(?:@galone_test_control_bot)?(?:\s|$)/i.test(text)){const m=/^\/replay(?:@galone_test_control_bot)?\s+(\d+)\s+(https:\/\/\S+)$/i.exec(text);if(!m){await send(chat,'🎬 အံစောင်းဗီဒီယိုတင်ရန်\nလက်ရှိ အံစောင်းပွဲ၏ ဗီဒီယိုတောင်းစာကို Reply လုပ်ပြီး MP4 ဗီဒီယိုဖိုင် ပို့ပါ။ 20 MB / ၅ မိနစ်အတွင်း ဖြစ်ရပါမယ်။\nUser ဘက်မှာ ဗီဒီယိုပြပြီးမှ နောက်ပွဲ အလိုအလျောက်စပါမယ်။\nပွဲဟောင်းများအတွက်သာ /replay ပွဲစဉ်နံပါတ် YouTubeလင့်ခ် ကို သုံးနိုင်ပါတယ်။');return true}const result=await api('/replay',{drawing_id:Number(m[1]),url:m[2],actor:user});await send(chat,`🎬 ပွဲစဉ် #${result.drawing_id} အံစောင်းဗီဒီယို ချိတ်ပြီးပါပြီ။\nကစားသူများက ရလဒ်မှတ်တမ်းထဲက “ဗီဒီယိုပြန်ကြည့်မည်” ကို နှိပ်နိုင်ပါပြီ။`);return true;}
 return false;
}
export function parseLive(text){
 const value=text.trim();
 if(value==='YouTube Live ချိတ်မည်')return{action:'help'};
 if(value==='Live ရပ်မည်')return{action:'pause'};
 if(value==='Live ဖွင့်မည်')return{action:'resume'};
 if(value==='Live အခြေအနေ')return{action:'status'};
 const command=/^\/live(?:@galone_test_control_bot)?(?:\s+(.+))?$/i.exec(value);
 if(command)return command[1]?{action:'set',url:command[1].trim()}:{action:'help'};
 if(/^https:\/\/(?:www\.|m\.)?(?:youtube\.com|youtu\.be|youtube-nocookie\.com)\//i.test(value))return{action:'set',url:value};
 return null;
}
export async function handleLiveCommand({command,c,chat,user,isAdmin,api,send}){
 if(!allowed(c,chat,user,'control',isAdmin))return false;
 if(command.action==='help'){await send(chat,'YouTube Live လင့်ခ်ကို ဒီ Group ထဲ တိုက်ရိုက်ပို့ပါ။\nဥပမာ /live https://www.youtube.com/live/Hz1cNNgtLtM\nLive ရပ်/ဖွင့် ခလုတ်များဖြင့်လည်း ထိန်းနိုင်ပါသည်။');return true;}
 const result=command.action==='status'?await api('/live'):await api('/live',{...(command.action==='set'?{url:command.url,status:'resume'}:{status:command.action}),actor:String(user)});
 const state=result.status==='resume'?'ဖွင့်ထားပါသည်။':'ရပ်ထားပါသည်။';
 await send(chat,`📺 YouTube Live ${state}\n${result.video||'လင့်ခ် မထည့်ရသေးပါ။'}${command.action==='set'?'\nဝဘ်ဆိုက်မှာ လင့်ခ်အသစ် ပြောင်းပြီးပါပြီ။':''}`);
 return true;
}
export function allowed(c,chat,user,role,isAdmin=false){return c.ready&&String(chat)===c.groups[role]&&/^\d+$/.test(String(user))&&isAdmin===true;}
export async function groupAdmin(tg,chat,user){
 try{const member=await tg('getChatMember',{chat_id:chat,user_id:Number(user)});return ['creator','administrator'].includes(member?.status)&&member?.user?.is_bot!==true;}catch{return false;}
}
export async function start(c=config(),transport=fetch,{signal,onHealthy=()=>{}}={}){
 if(c.dry){console.log('DRY RUN: no Telegram requests or group messages. Configure four NEW group IDs and the backend secret before enabling.');return;}
 if(!c.token)throw Error('Set the NEW bot token in GALONE_TELEGRAM_BOT_TOKEN.');
 const api=async(path,body)=>{if(!c.ready)throw Error('Complete the dedicated testing configuration first.');const url=new URL(c.api);if(url.protocol!=='https:'&&!['localhost','127.0.0.1'].includes(url.hostname))throw Error('Staff API requires HTTPS.');const response=await transport(c.api+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-Staff-Key':c.key},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});const data=await response.json();if(!response.ok){const error=Error(response.status<500&&/[\u1000-\u109f]/.test(data.detail||'')?data.detail:'ချိတ်ဆက်မှု မအောင်မြင်ပါ။ လက်ရှိအခြေအနေကို စစ်ပြီးမှ ထပ်လုပ်ပေးပါ။');error.statusCode=response.status;throw error;}return data;};
 const upload=async(id,bytes,user)=>{
  const response=await transport(`${c.api}/replay-video/${id}`,{method:'POST',headers:{'Content-Type':'video/mp4','X-Staff-Key':c.key,'X-Staff-Actor':String(user)},body:bytes,signal:AbortSignal.timeout(120000)});
  const data=await response.json();if(!response.ok)throw Error(/[\u1000-\u109f]/.test(data.detail||'')?data.detail:'ဗီဒီယိုတင်မရပါ။ နောက်ပွဲကို ရပ်ထားဆဲပါ။ ဗီဒီယိုကို ပြန်ပို့ပေးပါ။');return data;
 };
 const tg=async(method,body)=>{const response=await transport(`https://api.telegram.org/bot${c.token}/${method}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(35000)});const data=await response.json();if(!data.ok){if(method==='editMessageText'&&/message is not modified/i.test(data.description||''))return true;throw Error(`Telegram ${method} failed (${response.status})`);}return data.result;};
 const send=(chat,text,keyboard)=>tg('sendMessage',{chat_id:chat,text,link_preview_options:{is_disabled:true},...(keyboard?{reply_markup:keyboard}:{})});
 await mkdir(c.stateDir,{recursive:true,mode:0o700});const stateFile=resolve(c.stateDir,'state.json');let state={offset:0,event:0,initialized:false,auto:false,rejections:{}};try{state={...state,...JSON.parse(await readFile(stateFile,'utf8'))};}catch(error){if(error.code!=='ENOENT')throw Error('Bot state ကို ဖတ်မရပါ။ အရင် state ကို ထိန်းထားပြီး တာဝန်ရှိသူ စစ်ဆေးပေးပါ။');}
 const save=async()=>{await writeFile(stateFile+'.tmp',JSON.stringify(state),{mode:0o600});await rename(stateFile+'.tmp',stateFile);};
 if(c.environment==='production'&&c.launchAt&&state.productionFence!==c.launchAt){const pending=await tg('getUpdates',{offset:-1,timeout:0,allowed_updates:['message','callback_query']});state.offset=Math.max(state.offset,(pending.at(-1)?.update_id??-1)+1);state.productionFence=c.launchAt;state.auto=false;await save()}
 if(!state.offset){const pending=await tg('getUpdates',{offset:-1,timeout:0,allowed_updates:['message','callback_query']});state.offset=(pending.at(-1)?.update_id??-1)+1;await save();}
 const commandGroupSignature=JSON.stringify(c.groups);
 if(state.commandUiVersion!==3||state.commandGroupSignature!==commandGroupSignature){
  for(const[role,chat]of Object.entries(c.groups)){
   const commands=[{command:'start',description:'အသုံးပြုရန် စတင်မည်'},{command:'help',description:'အသုံးပြုနည်း ကြည့်မည်'}];
   if(role==='control')commands.push({command:'live',description:'YouTube လင့်ခ် ချိတ်မည်'},{command:'replay',description:'အံစောင်းဗီဒီယို တင်မည်'});
   if(role==='deposit'||role==='withdraw')commands.push({command:'cancel',description:'သင်လုပ်လက်စကို ရပ်မည် (တောင်းဆိုချက် မပယ်ချပါ)'});
   if(GROUP_INFO[role])commands.push({command:'id',description:'ဒီ Group အမှတ် ကြည့်မည်'});
   await tg('setMyCommands',{scope:{type:'chat_administrators',chat_id:Number(chat)},commands});
  }
  state.commandUiVersion=3;state.commandGroupSignature=commandGroupSignature;await save();
 }
 const controlKeyboard=CONTROL_KEYBOARD;
 let lastPoll=0,connected=false;
 const round=async(command,user)=>{const{action,...body}=command;const response=await api('/round/'+action,{...body,actor:String(user)});if(['start','restart'].includes(action))state.auto=true;if(action==='finish')state.auto=false;lastPoll=0;return response;};
 const handle=async update=>{
  const callback=update.callback_query;const message=update.message||callback?.message;if(!message)return;
  const chat=String(message.chat.id),user=String((callback?.from||message.from)?.id||'');let text=String(update.message?.text||'').trim();
  if(/^\/(?:id|start)(?:@galone_test_control_bot)?$/.test(text)){
   if(!c.ready||!Object.values(c.groups).includes(chat)||!/^\d+$/.test(user))return;
   const admin=await groupAdmin(tg,chat,user);if(!admin)return;
   const role=Object.keys(c.groups).find(role=>c.groups[role]===chat);
   const welcome=role==='control'?'🎲 ဂလုံးဂလုံး — ပွဲထိန်းချုပ်ရေး\n\nပွဲစတင်ခြင်း၊ ရလဒ်ထည့်ခြင်းနှင့် Live ချိတ်ခြင်းတို့ကို ဒီ Group မှာ လုပ်နိုင်ပါတယ်။\nစလုပ်ရန် “အသုံးပြုနည်း” ကို နှိပ်ပါ။':role==='admin'?'🔔 ဂလုံးဂလုံး — Admin အသိပေးချက်\n\nပွဲဖွင့်/ပိတ်၊ ရလဒ်နှင့် ပယ်ဖျက်မှုများကို ဒီ Group မှာ အသိပေးပါမယ်။\nပွဲထိန်းချုပ်ရန် ပွဲထိန်းချုပ်ရေး Group ကို သုံးပါ။':WALLET_HELP[role];
   await send(chat,text.startsWith('/id')?`Group အမှတ်: ${chat}`:GROUP_INFO[role]||welcome,role==='control'?controlKeyboard:undefined);return;
  }
  if(!c.ready||!Object.values(c.groups).includes(chat)||!/^\d+$/.test(user))return;
  const isAdmin=await groupAdmin(tg,chat,user);if(!isAdmin)return;
  const role=Object.keys(c.groups).find(role=>c.groups[role]===chat);
  if(GROUP_INFO[role]){
   if(callback)await tg('answerCallbackQuery',{callback_query_id:callback.id,text:'ဒီ Group အတွက် ခလုတ် မဟုတ်ပါ။ /help ကို ကြည့်ပေးပါ။'});
   else if(/^\/help(?:@galone_test_control_bot)?$/.test(text))await send(chat,GROUP_INFO[role]);
   return;
  }
  if(await handleTiltedVideo({message,c,chat,user,isAdmin,api,tg,transport,upload,send}))return;
  if(allowed(c,chat,user,'control',isAdmin)&&callback?.data?.startsWith('live:')){text=({'live:help':'YouTube Live ချိတ်မည်','live:pause':'Live ရပ်မည်','live:resume':'Live ဖွင့်မည်','live:status':'Live အခြေအနေ','live:replay':'အံစောင်းဗီဒီယိုတင်မည်'})[callback.data]||'';await tg('answerCallbackQuery',{callback_query_id:callback.id});}
  const effectiveCallback=callback?.data?.startsWith('live:')?null:callback;
  if(await handleRoundConfirm({text,callback:effectiveCallback,c,chat,user,isAdmin,state,api,send,tg,round,save})){if(callback)await tg('answerCallbackQuery',{callback_query_id:callback.id});return;}
  if(callback&&await handleWalletUi({text,callback,message,c,chat,user,isAdmin,state,api,send,tg,save})){await tg('answerCallbackQuery',{callback_query_id:callback.id});return;}
  if(await handleResultUi({text,callback,c,chat,user,isAdmin,state,api,send,tg,round,save})){if(callback)await tg('answerCallbackQuery',{callback_query_id:callback.id});return;}
  if(effectiveCallback&&/^withdraw:(complete|release|cancel):/.test(callback.data||'')){await send(chat,'ℹ️ ဒီခလုတ်က ယခင်ပုံစံဖြစ်ပါတယ်။ မူရင်းငွေထုတ်စာကို Reply လုပ်ပြီး -ပမာဏ ပို့ကာ အတည်ပြုခလုတ်အသစ်ကို သုံးပေးပါ။');await tg('answerCallbackQuery',{callback_query_id:callback.id});return;}
  if(effectiveCallback){const action=/^(draw|restart):(\d+)$/.exec(callback.data||'');if((action||callback.data==='resume_game')&&allowed(c,chat,user,'control',isAdmin)){await round({action:action?.[1]==='draw'?'draw':'restart',...(action?{drawing_id:Number(action[2])}:(()=>{const id=callback.message.text?.match(/ပွဲစဉ်\s*#?(\d+)/)?.[1];if(!id)throw Error('ခလုတ်ဟောင်း ဖြစ်နေပါပြီ။ “ပွဲစတင်မည်” ကို နှိပ်ပေးပါ။');return{drawing_id:Number(id)}})())},user);} 

   await tg('answerCallbackQuery',{callback_query_id:callback.id});return;
  }
  if(chat===c.groups.admin&&/^\/help(?:@galone_test_control_bot)?$/.test(text)){await send(chat,'🔔 ဒီ Group က ပွဲအခြေအနေ အသိပေးချက်များကို ကြည့်ရန်ပါ။ ပွဲထိန်းချုပ်ရေး၊ ငွေသွင်းနှင့် ငွေထုတ်လုပ်ငန်းများကို သက်ဆိုင်ရာ Group မှာ လုပ်ပေးပါ။');return;}
  if(allowed(c,chat,user,'control',isAdmin)){
   if(text==='Live နှင့်ဗီဒီယို'){await send(chat,'📺 Live နှင့်ဗီဒီယို\n\nလုပ်လိုသည့်အရာကို ရွေးပါ။ Live ပြောင်းခြင်းက လောင်းကြေးဖွင့်/ပိတ်ခြင်းနှင့် သီးခြားဖြစ်ပါတယ်။',LIVE_MENU);return;}
   if(text==='အသုံးပြုနည်း'||/^\/help(?:@galone_test_control_bot)?$/.test(text)){await send(chat,HELP_TEXT,controlKeyboard);return;}
   if(text==='ပွဲအခြေအနေ'){const[{drawing:d},live]=await Promise.all([api('/snapshot'),api('/live')]);await send(chat,roundSummary(d,live),controlKeyboard);return;}
   if(await handleReplayCommand({text,c,chat,user,isAdmin,api,send}))return;
   const live=parseLive(text);if(live){await handleLiveCommand({command:live,c,chat,user,isAdmin,api,send});return;}const command=parseRound(text);if(command){await round(command,user);if(command.action==='finish')await send(chat,'🌙 ပွဲပြီးဆုံးရန် မှတ်ထားပါပြီ။\nလက်ရှိပွဲ မပြီးသေးရင် ရလဒ်အရင်ထည့်ပေးပါ။ ရလဒ်ပြပြီး ၁၀ စက္ကန့်ပြည့်မှ ယနေ့ပွဲများကို ပိတ်ပေးပါမယ်။',controlKeyboard);return;}}
  await handleWalletUi({text,callback,message,c,chat,user,isAdmin,state,api,send,tg,save});
 };
 while(!signal?.aborted){try{
  const updates=await tg('getUpdates',{offset:state.offset,timeout:2,allowed_updates:['message','callback_query']});
  for(const update of updates){try{await handle(update);}catch(error){const chat=update.message?.chat?.id||update.callback_query?.message?.chat?.id;if(Object.values(c.groups).includes(String(chat))){const safe=/[\u1000-\u109f]/.test(error.message)&&String(error.message).length<600?error.message:'⚠️ ချိတ်ဆက်မှု မအောင်မြင်ပါ။ ဆောင်ရွက်ပြီး/မပြီးကို “လက်ရှိအခြေအနေ” သို့မဟုတ် “ပွဲအခြေအနေ” မှာ စစ်ပြီးမှ ထပ်လုပ်ပေးပါ။';await send(chat,safe);if(update.callback_query)await tg('answerCallbackQuery',{callback_query_id:update.callback_query.id,text:'ဆောင်ရွက်မှု မပြီးသေးပါ။ Group ထဲက စာကို ကြည့်ပေးပါ။'}).catch(()=>{});}}state.offset=update.update_id+1;await save();}
  if(c.ready&&Date.now()-lastPoll>2500){lastPoll=Date.now();const{events}=await api('/events?after='+state.event);if(!state.initialized){let page=events;while(page.length){state.event=page.at(-1).id;if(page.length<50)break;page=(await api('/events?after='+state.event)).events;}state.initialized=true;}
   else {try{await deliverEvents({events,state,groups:c.groups,send,save});}catch{console.error('Staff notice delivery pending; saved recipients will not be sent the same notice again.');}}
   const requests=await api('/requests');state.requestDeliveries??={};state.cardVersions??={};const pendingKeys=new Set();
   for(const[type,items]of [['deposit',requests.deposits],['withdraw',requests.withdrawals]])for(const request of items){
    const key=`${type}:${request.id}`;pendingKeys.add(key);try{const card=requestCard(type,request);
    if(request.tg_message_id){
     if(state.cardVersions[key]!==1){const current=(await api(`/requests/${type}/${request.id}`)).request;await tg('editMessageText',{chat_id:c.groups[type],message_id:request.tg_message_id,...requestCard(type,current)});state.cardVersions[key]=1;await save();}
     delete state.requestDeliveries[key];continue;
    }
    let posted=state.requestDeliveries[key];
    if(!posted){posted=await send(c.groups[type],card.text,card.reply_markup);state.requestDeliveries[key]={message_id:posted.message_id};await save();}
    await api(`/requests/${type}/${request.id}/posted`,{chat_id:c.groups[type],message_id:posted.message_id});state.cardVersions[key]=1;delete state.requestDeliveries[key];await save();
    }catch{console.error(`Wallet notice pending: ${type} request ${request.id}; other requests will continue.`)}
   }
   for(const key of Object.keys(state.cardVersions))if(!pendingKeys.has(key)){try{const[type,id]=key.split(':');const current=(await api(`/requests/${type}/${id}`)).request;if(current.tg_message_id&&String(current.tg_chat_id)===c.groups[type])await tg('editMessageText',{chat_id:c.groups[type],message_id:current.tg_message_id,...requestCard(type,current)});delete state.cardVersions[key];await save();}catch{console.error('Completed wallet notice refresh pending; polling will continue.')} }

   if(state.auto){const{drawing:d}=await api('/snapshot');if(d?.game_paused||d?.operation==='break')state.auto=false;else if(d?.ended_at&&!d.tilted_video&&!d.closing_requested&&Date.now()-new Date(d.ended_at)>=10000&&!d.game_paused)await api('/round/start',{actor:'staff-bot-timer'});}
   await save();onHealthy(Date.now());if(!connected){connected=true;console.log('Staff bot connected to Telegram and its configured backend.');}
  }
 }catch{console.error('Staff bot connection failed; retrying without printing credentials.');await new Promise(resolve=>setTimeout(resolve,5000));}}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)start().catch(error=>{console.error(error.message);process.exitCode=1});
