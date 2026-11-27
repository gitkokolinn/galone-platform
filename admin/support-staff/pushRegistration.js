const unavailable=()=>Error('အသိပေးချက် ချိတ်ဆက်ချိန် ကြာနေပါသည်။ ပြန်စမ်းပေးပါ။');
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
