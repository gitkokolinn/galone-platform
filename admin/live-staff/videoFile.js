export const MAX_STAFF_VIDEO_BYTES=20*1024*1024;

function videoMetadata(file,signal){
 return new Promise((resolve,reject)=>{
  const video=document.createElement('video'),url=URL.createObjectURL(file);
  let settled=false;
  const finish=(error,value)=>{
   if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener('abort',aborted);
   video.onloadedmetadata=null;video.onerror=null;video.removeAttribute('src');video.load();URL.revokeObjectURL(url);
   error?reject(error):resolve(value);
  };
  const aborted=()=>finish(new DOMException('Cancelled','AbortError'));
  const timer=setTimeout(()=>finish(Error('ဗီဒီယိုဖတ်ရန် ကြာနေပါတယ်။ အခြား MP4 ဗီဒီယိုကို ရွေးပေးပါ။')),8000);
  video.onloadedmetadata=()=>finish(null,{duration:video.duration,width:video.videoWidth,height:video.videoHeight});
  video.onerror=()=>finish(Error('ဒီဖိုင်ကို ဗီဒီယိုအဖြစ် ဖတ်မရပါ။ MP4 (H.264) ဗီဒီယိုကို ရွေးပေးပါ။'));
  signal?.addEventListener('abort',aborted,{once:true});if(signal?.aborted){aborted();return}
  video.preload='metadata';video.muted=true;video.playsInline=true;video.src=url;video.load();
 });
}

// A usability check only: the server still verifies bytes, codec and duration.
export async function validateStaffVideo(file,{signal,probe=videoMetadata}={}){
 if(!file||!Number.isFinite(file.size)||file.size<=0)throw Error('ဖိုင်အလွတ် မပို့နိုင်ပါ။ ဗီဒီယိုဖိုင်ကို ပြန်ရွေးပေးပါ။');
 if(file.size>MAX_STAFF_VIDEO_BYTES)throw Error('ဗီဒီယိုသည် 20 MB ထက် မကြီးရပါ။ ပိုတိုသော ဗီဒီယိုကို ရွေးပေးပါ။');
 if(!/\.mp4$/i.test(file.name||'')||!['','video/mp4','application/mp4','application/octet-stream'].includes((file.type||'').split(';')[0].toLowerCase()))throw Error('MP4 ဗီဒီယိုဖိုင်ကိုသာ ရွေးပေးပါ။');
 if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
 const metadata=await probe(file,signal);
 if(!Number.isFinite(metadata.duration)||metadata.duration<=0||!(metadata.width>0&&metadata.height>0))throw Error('ဗီဒီယိုအချက်အလက် မမှန်ပါ။ အခြား MP4 ဗီဒီယိုကို ရွေးပေးပါ။');
 if(metadata.duration>300)throw Error('ဗီဒီယိုသည် 5 မိနစ်ထက် မရှည်ရပါ။ ပိုတိုသော ဗီဒီယိုကို ရွေးပေးပါ။');
 return metadata;
}
