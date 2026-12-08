const unavailable=()=>Error('အသိပေးချက် ချိတ်ဆက်ချိန် ကြာနေပါသည်။ ပြန်စမ်းပေးပါ။');
export function staffPushHint(supported,environment={}){
 const nav=globalThis.navigator;
 const {userAgent=nav?.userAgent||'',platform=nav?.platform||'',touchPoints=nav?.maxTouchPoints||0,secure=globalThis.isSecureContext!==false,standalone=!!nav?.standalone||!!globalThis.matchMedia?.('(display-mode: standalone)').matches,permission=globalThis.Notification?.permission}=environment;
 if(!secure)return 'နောက်ခံအသိပေးချက်အတွက် လုံခြုံသော HTTPS လင့်ခ်ဖြင့် စာမျက်နှာကို ပြန်ဖွင့်ပေးပါ။';
 if(supported)return permission==='denied'?'Browser ဆက်တင်တွင် အသိပေးချက်ကို Allow ရွေးပြီး ပြန်စမ်းပေးပါ။':'App မဖွင့်ထားချိန် စာအသစ်ကို အသိပေးရန်';
 const ios=/iPhone|iPad|iPod/i.test(userAgent)||platform==='MacIntel'&&touchPoints>1;
 if(ios)return standalone?'iOS / iPadOS နှင့် Safari ကို Update လုပ်ပြီး Home Screen ရှိ App မှ ပြန်ဖွင့်ပေးပါ။':'iPhone / iPad တွင် Safari မှ Home Screen သို့ ထည့်ပြီး ဖွင့်ပေးပါ။';
 return 'ဤ Browser တွင် နောက်ခံအသိပေးချက် မရနိုင်သေးပါ။ Browser ကို Update လုပ်ပါ သို့မဟုတ် နောက်ဆုံးဗားရှင်း Chrome / Edge ဖြင့် ပြန်ဖွင့်ပေးပါ။';
}
export function waitForStaffWorker(registration,signal){
 if(signal.aborted)return Promise.reject(unavailable());
 if(registration.active?.state==='activated')return Promise.resolve(registration);
 const worker=registration.installing||registration.waiting||registration.active;
 if(!worker)return Promise.reject(unavailable());
 return new Promise((resolve,reject)=>{
  const cleanup=()=>{worker.removeEventListener('statechange',changed);signal.removeEventListener('abort',aborted)},aborted=()=>{cleanup();reject(unavailable())},changed=()=>{if(worker.state==='activated'){cleanup();resolve(registration)}else if(worker.state==='redundant'){cleanup();reject(unavailable())}};
  worker.addEventListener('statechange',changed);signal.addEventListener('abort',aborted,{once:true});changed();
 });
}
export function staffPushError(error){
 if(error?.name==='NotAllowedError')return 'Browser ဆက်တင်တွင် အသိပေးချက်ကို ခွင့်ပြုပြီး ပြန်စမ်းပေးပါ။';
 return typeof error?.message==='string'&&/[\u1000-\u109f]/.test(error.message)?error.message:'အသိပေးချက် မချိတ်ဆက်နိုင်သေးပါ။ ခဏစောင့်ပြီး ပြန်စမ်းပေးပါ။';
}
