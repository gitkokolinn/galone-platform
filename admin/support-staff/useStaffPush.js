import {useEffect,useRef,useState} from 'react';
import {waitForStaffWorker,staffPushError,staffPushHint} from './pushRegistration';
const available=()=>typeof Notification!=='undefined'&&'serviceWorker'in navigator&&'PushManager'in window;
const bytes=value=>{const raw=atob(value.replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(raw,c=>c.charCodeAt(0))};
const bounded=(promise,signal)=>new Promise((resolve,reject)=>{const abort=()=>reject(Error('ချိတ်ဆက်ချိန် ကြာနေပါသည်။ ပြန်စမ်းပေးပါ။'));if(signal.aborted)return abort();signal.addEventListener('abort',abort,{once:true});Promise.resolve(promise).then(resolve,reject).finally(()=>signal.removeEventListener('abort',abort))});
export default function useStaffPush(support){
 const preference='support:push-enabled:'+support.session.id;
 const[state,setState]=useState({enabled:false,busy:false,error:'',configured:false}),alive=useRef(true),busy=useRef(false),config=useRef(null);
 useEffect(()=>{
  alive.current=true;let cancelled=false;
  if(available())void support.request('/notifications').then(async settings=>{
   if(cancelled)return;config.current=settings;const deadline=AbortSignal.timeout(12000),registration=await bounded(navigator.serviceWorker.getRegistration('/support-staff/'),deadline),subscription=await bounded(registration?.pushManager.getSubscription(),deadline);
   if(cancelled)return;let opted=false;try{opted=localStorage.getItem(preference)==='true'}catch{}
   if(subscription&&Notification.permission==='granted'&&settings.configured&&opted)await support.request('/notifications/subscribe',{method:'POST',body:{endpoint:subscription.endpoint,subscription_keys:subscription.toJSON().keys}});
   if(!cancelled&&!busy.current)setState({enabled:!!settings.configured&&!!subscription&&Notification.permission==='granted'&&opted,busy:false,error:'',configured:!!settings.configured});
  }).catch(()=>{if(!cancelled&&!busy.current)setState(p=>({...p,error:'အသိပေးချက် အခြေအနေကို မဖတ်ရသေးပါ။ ပြန်စမ်းနိုင်ပါသည်။'}))});
  return()=>{cancelled=true;alive.current=false};
 },[support.request,support.session.id,preference]);

 async function toggle(){
  if(busy.current||!available())return;busy.current=true;setState(p=>({...p,busy:true,error:''}));
  try{
   if(state.enabled){const deadline=AbortSignal.timeout(12000),registration=await bounded(navigator.serviceWorker.getRegistration('/support-staff/'),deadline),subscription=await bounded(registration?.pushManager.getSubscription(),deadline);if(!alive.current)return;if(subscription){await support.request('/notifications/unsubscribe',{method:'POST',body:{endpoint:subscription.endpoint},signal:deadline});await bounded(subscription.unsubscribe(),deadline)}try{localStorage.setItem(preference,'false')}catch{}if(alive.current)setState(p=>({...p,enabled:false}));return}
   // Ask within the user's click before awaiting network calls (mobile Safari).
   const permission=Notification.permission==='default'?await Notification.requestPermission():Notification.permission;
   if(!alive.current)return;if(permission!=='granted')throw Error('Browser ဆက်တင်တွင် အသိပေးချက်ကို ခွင့်ပြုပြီး ပြန်စမ်းပေးပါ။');
   const settings=config.current?.configured?config.current:await support.request('/notifications');config.current=settings;if(!alive.current)return;
   if(!settings.configured||!settings.public_key)throw Error('အသိပေးချက် ဝန်ဆောင်မှု မချိတ်ဆက်ရသေးပါ။ စီမံခန့်ခွဲသူကို ဆက်သွယ်ပေးပါ။');
   const deadline=AbortSignal.timeout(12000),registration=await bounded(navigator.serviceWorker.register('/support-staff/support-sw.js',{scope:'/support-staff/'}),deadline);
   await waitForStaffWorker(registration,deadline);
   const subscription=await bounded(registration.pushManager.getSubscription(),deadline)||await bounded(registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes(settings.public_key)}),deadline);
   if(!alive.current||deadline.aborted)return;await support.request('/notifications/subscribe',{method:'POST',body:{endpoint:subscription.endpoint,subscription_keys:subscription.toJSON().keys},signal:deadline});
   try{localStorage.setItem(preference,'true')}catch{}if(alive.current)setState({enabled:true,busy:false,error:'',configured:true});
  }catch(error){if(alive.current)setState(p=>({...p,error:staffPushError(error)}))}
  finally{busy.current=false;if(alive.current)setState(p=>({...p,busy:false}))}
 }
 return{...state,supported:available(),hint:staffPushHint(available()),toggle};
}
