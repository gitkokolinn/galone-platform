import {useEffect,useState} from 'react';
import {MapPin,Monitor,RefreshCw} from 'lucide-react';
import {PRESENCE_FRESHNESS} from '../../shared/playerPresence.js';
import './playerPresence.css';
const time=value=>value?new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Yangon',dateStyle:'medium',timeStyle:'short',hour12:false}).format(new Date(value)):'မသိရသေးပါ';
export function presenceAgo(value,now=Date.now()){
 const age=value?Math.max(0,now-new Date(value).getTime()):NaN;if(!Number.isFinite(age))return 'မသိရသေးပါ';
 const mins=Math.floor(age/60000);return mins<1?'ယခုပင်':mins<60?mins+' မိနစ်အကြာ':mins<1440?Math.floor(mins/60)+' နာရီအကြာ':Math.floor(mins/1440)+' ရက်အကြာ';
}
const place=d=>d?.location?.state==='ready'?[d.location.city,d.location.country].filter(Boolean).join('၊ '):'တည်နေရာ မသိရသေးပါ';
const pages={play:'ကစားပွဲ',deposit:'ငွေသွင်း',withdraw:'ငွေထုတ်',profile:'ကိုယ်ရေးအချက်အလက်',support:'ဖောက်သည်ဝန်ဆောင်မှု',account:'အကောင့်',other:'ဝဘ်အက်ပ်'};
export default function PlayerPresence({userId,value,load,base,error:parentError,onDevices}){
 const[stored,setStored]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[attempt,setAttempt]=useState(0),[now,setNow]=useState(Date.now());
 useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),10000);return()=>clearInterval(timer)},[]);
 useEffect(()=>{if(!load||!base)return;let alive=true,inflight=false,abort;setStored(null);setError('');
  const refresh=async()=>{if(inflight||!alive)return;inflight=true;abort=new AbortController();setBusy(true);try{const d=await load(base,{signal:abort.signal});if(!d||!Array.isArray(d.devices))throw Error('အသုံးပြုမှုအခြေအနေ ဖတ်မရသေးပါ။');if(alive){setStored({id:String(userId),value:d});setError('')}}catch(e){if(alive&&!abort.signal.aborted)setError(e.message||'အသုံးပြုမှုအခြေအနေ ဖတ်မရသေးပါ။')}finally{inflight=false;if(alive)setBusy(false)}};
  void refresh();const timer=setInterval(()=>{if(document.visibilityState==='visible')void refresh()},15000);const resume=()=>{if(document.visibilityState==='visible')void refresh()};document.addEventListener('visibilitychange',resume);
  return()=>{alive=false;abort?.abort();clearInterval(timer);document.removeEventListener('visibilitychange',resume)};
 },[userId,base,load,attempt]);
 const data=value||(stored?.id===String(userId)?stored.value:null),failure=parentError||error,fresh=data?.as_of&&now-new Date(data.as_of).getTime()<=PRESENCE_FRESHNESS;
 const state=failure?'error':data?.state==='active'&&!fresh?'stale':data?.state||'unknown',devices=data?.devices||[],device=devices.find(d=>d.active&&state==='active')||devices.find(d=>d.last_active_at)||devices[0];
 return <section className={'player-presence presence-'+state} data-player-presence aria-label="ကစားသူ အသုံးပြုမှုအခြေအနေ">
  <div className="presence-top"><span className="presence-badge"><i/>{({active:'ယခုအသုံးပြုနေသည်',inactive:'နောက်ဆုံးအသုံးပြုမှု',stale:'ချိတ်ဆက်မှု ပြန်စစ်ရန်',error:'အခြေအနေ ဖတ်မရသေးပါ',unknown:busy?'အခြေအနေ စစ်နေသည်…':'အသုံးပြုချိန် မသိရသေးပါ'})[state]}</span>{data?.last_active_at&&<time title={time(data.last_active_at)+' (မြန်မာ)'} dateTime={data.last_active_at}>{presenceAgo(data.last_active_at,now)}</time>}{load&&<button type="button" disabled={busy} onClick={()=>setAttempt(n=>n+1)} aria-label="အသုံးပြုမှုအခြေအနေ ပြန်ဖတ်မည်"><RefreshCw size={14}/></button>}</div>
  {device&&<div className="presence-summary"><span><Monitor size={14}/>{device.os==='Unknown'?'စနစ် မသိရသေး':device.os} · {device.browser==='Unknown'?'Browser မသိရသေး':device.browser}{state==='active'&&device.page?' · '+pages[device.page]:''}</span><span><MapPin size={14}/>{place(device)} <small>IP အရ ခန့်မှန်း</small></span></div>}
  {(devices.length>0||data?.last_active_at)&&<details><summary>အသုံးပြုမှု အသေးစိတ်{devices.filter(d=>d.active).length>1?' · လက်ရှိ '+devices.filter(d=>d.active).length+' browser':''}</summary><p>နောက်ဆုံးအသုံးပြုချိန် — {time(data?.last_active_at)} (မြန်မာ)</p><p>{state==='active'?'လက်ရှိ':'နောက်ဆုံး'}ချိတ်ဆက်ခဲ့သော IP အရ တည်နေရာကို ခန့်မှန်းပြထားပါသည်။ VPN နှင့် မိုဘိုင်းကွန်ရက်ကြောင့် မြို့အမည် ကွာနိုင်ပါသည်။</p>{devices.map(d=><div className="presence-device" key={d.id}><b>{d.os} · {d.browser} · #{d.id}</b><span>{d.active&&state==='active'?'ယခုအသုံးပြုနေသည်':d.last_active_at?'နောက်ဆုံး — '+time(d.last_active_at):'အသုံးပြုချိန် မသိရသေးပါ'}</span><span>{place(d)} · IP အရ ခန့်မှန်း</span>{d.ip&&<span>IP — {d.ip}</span>}</div>)}{onDevices&&<button type="button" onClick={onDevices}>စက်နှင့် လုပ်ဆောင်မှုမှတ်တမ်း ကြည့်မည်</button>}</details>}
  {failure&&<p className="presence-error">အဟောင်းကို လက်ရှိအသုံးပြုနေသည်ဟု မယူဆပါနှင့်။ ချိတ်ဆက်မှုပြန်ကောင်းလျှင် ပြန်စစ်ပေးပါ။</p>}
 </section>;
}
