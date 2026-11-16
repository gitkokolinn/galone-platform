import {restoreSession} from '../shared/restoreSession';
import {useAlerts} from '../shared/useAlerts';
import {useCallback,useEffect,useRef,useState} from 'react';
const API='/api/finance-staff';
export function useFinance(){
 const alerts=useAlerts();const sound=alerts.enabled;
 const[session,setSession]=useState(null),[ready,setReady]=useState(false),[summary,setSummary]=useState(null),[config,setConfig]=useState(null),[connected,setConnected]=useState(false),[notice,setNotice]=useState(null);
 const epoch=useRef(0),csrf=useRef(''),lastGood=useRef(0),audio=useRef(null),initialCounts=useRef(null),polling=useRef(false),noticeTimer=useRef(null),mounted=useRef(true);
 const tell=useCallback((text,error=false)=>{if(!mounted.current)return;setNotice({text,error});clearTimeout(noticeTimer.current);noticeTimer.current=setTimeout(()=>setNotice(null),error?8000:3500)},[]);
 const request=useCallback(async(path,{method='GET',body,signal}={})=>{const generation=epoch.current;const response=await fetch(API+path,{method,credentials:'include',signal:signal||AbortSignal.timeout(12000),headers:{...(body?{'Content-Type':'application/json'}:{}),...(method!=='GET'?{'X-Finance-CSRF':csrf.current}:{})},...(body?{body:JSON.stringify(body)}:{})});let data;try{data=await response.json()}catch{throw Error('အချက်အလက် မရရှိပါ။ စာမျက်နှာကို ပြန်ဖွင့်ပေးပါ။')}if(generation!==epoch.current)throw new DOMException('Stale session','AbortError');if(!response.ok){if(response.status===401){epoch.current++;csrf.current='';setSession(null);setSummary(null);setConfig(null);setConnected(false)}throw Object.assign(Error(data.detail||'လောလောဆယ် ဆောင်ရွက်မရပါ။'),{status:response.status})}return data},[]);
 useEffect(()=>{mounted.current=true;const abort=new AbortController();void restoreSession(signal=>request('/session',{signal}),{signal:abort.signal}).then(d=>{if(abort.signal.aborted)return;if(d){csrf.current=d.csrf;alerts.enable();setSession(d.staff)}setReady(true)});return()=>{mounted.current=false;abort.abort();clearTimeout(noticeTimer.current);audio.current?.pause()}},[request]);
 const refresh=useCallback(async()=>{if(polling.current)return;polling.current=true;const generation=epoch.current;try{const data=await request('/summary');if(!mounted.current||generation!==epoch.current)return;setSummary(data);setConnected(true);lastGood.current=Date.now();const counts=[data.deposit.pending_count,data.withdraw.pending_count];if(initialCounts.current&&counts.some((n,i)=>n>initialCounts.current[i]))alerts.play();initialCounts.current=counts}catch{if(mounted.current&&generation===epoch.current)setConnected(false)}finally{polling.current=false}},[request,sound]);
 useEffect(()=>{if(!session)return;initialCounts.current=null;void request('/config').then(setConfig).catch(e=>tell(e.message,true));void refresh();const timer=setInterval(()=>void refresh(),5000);return()=>clearInterval(timer)},[session,request,refresh,tell]);
 async function login(values){epoch.current++;const d=await request('/login',{method:'POST',body:values});csrf.current=d.csrf;alerts.enable();setSession(d.staff)}
 async function logout(){epoch.current++;try{await request('/logout',{method:'POST'})}finally{csrf.current='';setSession(null);setConfig(null);setSummary(null);setConnected(false);initialCounts.current=null;audio.current?.pause()}}

 return{session,ready,summary,config,connected,notice,sound,alerts,tell,request,refresh,login,logout,canAct:connected&&Date.now()-lastGood.current<15000};
}
export function useResource(request,path,tick=0){
 const[data,setData]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),previousPath=useRef(null);
 useEffect(()=>{let active=true;const abort=new AbortController();if(previousPath.current!==path){setData(null);previousPath.current=path}setLoading(true);setError('');request(path,{signal:abort.signal}).then(d=>{if(active)setData({path,value:d})}).catch(e=>{if(active&&e.name!=='AbortError')setError(e.message)}).finally(()=>{if(active)setLoading(false)});return()=>{active=false;abort.abort()}},[request,path,tick]);
 return{data:data?.path===path?data.value:null,loading,error};
}
