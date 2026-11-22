const MAX_BYTES=20*1024*1024;
async function boundedBytes(response){
 if(!response.ok)throw Error('ဗီဒီယိုဖိုင်ကို ယူမရပါ။ ပြန်ပို့ပေးပါ။');
 const length=Number(response.headers.get('content-length')||0);if(length>MAX_BYTES)throw Error('ဗီဒီယိုကို 20 MB အတွင်း ပို့ပေးပါ။');
 const reader=response.body?.getReader();if(!reader)throw Error('ဗီဒီယိုဖိုင် မရပါ။ ပြန်ပို့ပေးပါ။');
 const chunks=[];let size=0;
 try{while(true){const{done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BYTES){await reader.cancel();throw Error('ဗီဒီယိုကို 20 MB အတွင်း ပို့ပေးပါ။')}chunks.push(Buffer.from(value))}}finally{reader.releaseLock()}
 return Buffer.concat(chunks,size);
}
export async function handleTiltedVideo({message,c,chat,user,isAdmin,api,tg,transport,upload,send}){
 const video=message?.video||message?.video_note||message?.document;
 if(!video||!c.ready||chat!==c.groups.control||!isAdmin)return false;
 const mp4=video.mime_type==='video/mp4'||(!video.mime_type&&(message.video||message.video_note||/\.mp4$/i.test(video.file_name||'')));
 if(!mp4||!video.file_id){await send(chat,'🎬 အံစောင်းဗီဒီယိုကို MP4 ဗီဒီယိုအဖြစ် ပို့ပေးပါ။');return true;}
 if(Number(video.file_size)>MAX_BYTES){await send(chat,'🎬 ဗီဒီယိုကို 20 MB အတွင်း ချုံ့ပြီး ပြန်ပို့ပေးပါ။');return true;}
 const snapshot=await api('/snapshot');
 if(snapshot.environment!==(c.environment||'testing')||snapshot.real_money!==((c.environment||'testing')==='production'))throw Error('စနစ်ချိတ်ဆက်မှု မကိုက်ညီပါ။ တာဝန်ခံထံ အကြောင်းကြားပေးပါ။');
 const{drawing}=snapshot;
 const explicit=/^\/(?:clip|replay)(?:@galone_test_control_bot)?\s+(\d+)\s*$/.exec(message.caption||'');
 const replied=/အံစောင်းဗီဒီယို ပွဲစဉ် #(\d+)/.exec(message.reply_to_message?.text||'');
 const id=Number(explicit?.[1]||replied?.[1]||drawing?.id);
 if(!drawing||drawing.id!==id||(drawing.cancel_reason!=='an_sao'&&drawing.result_pending_reason!=='an_sao')||drawing.tilted_video?.status!=='waiting'){
  await send(chat,'ℹ️ လက်ရှိ အံစောင်းဗီဒီယိုတောင်းထားသော ပွဲမရှိပါ သို့မဟုတ် ဒီဗီဒီယိုက ပွဲဟောင်းအတွက် ဖြစ်နေပါတယ်။');return true;
 }
 if(message.date&&new Date(drawing.result_received_at||drawing.ended_at).getTime()>message.date*1000+1000){await send(chat,'ℹ️ ပွဲဟောင်းက ဗီဒီယိုဖြစ်နိုင်ပါတယ်။ လက်ရှိ အံစောင်းဗီဒီယိုတောင်းထားတဲ့စာကို Reply လုပ်ပြီး ပြန်ပို့ပေးပါ။');return true;}
 const file=await tg('getFile',{file_id:video.file_id}),path=file?.file_path;
 if(!path||!/^[a-zA-Z0-9_./-]+$/.test(path)||path.startsWith('/')||path.split('/').some(p=>p==='..'||p==='.'))throw Error('ဗီဒီယိုဖိုင်လမ်းကြောင်း မမှန်ပါ။ ပြန်ပို့ပေးပါ။');
 if(Number(file.file_size)>MAX_BYTES)throw Error('ဗီဒီယိုကို 20 MB အတွင်း ပို့ပေးပါ။');
 const response=await transport(`https://api.telegram.org/file/bot${c.token}/${path}`,{signal:AbortSignal.timeout(120000)});
 const bytes=await boundedBytes(response),result=await upload(id,bytes,user);
 await send(chat,`✅ ပွဲစဉ် #${id} အံစောင်းဗီဒီယို တင်ပြီးပါပြီ။\n${result.evidence?.status==='queued'?'📺 User ဘက်က Live ကြည့်ချိန်ပြည့်လျှင် ဗီဒီယိုကို အလိုအလျောက် ပြပေးပါမယ်။':'📺 User ဘက်မှာ ဗီဒီယိုပြနေပါတယ်။'}\n⏳ ဗီဒီယိုပြချိန်ပြီးမှ နောက်ပွဲ အလိုအလျောက်စပါမယ်။${result.duplicate?'\nဒီဗီဒီယိုကို ထပ်မတင်ထားပါ။':''}`);
 return true;
}
