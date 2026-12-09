import {emptyFinanceAttention,observeFinanceAttention,acknowledgeFinanceAttention} from './financeAttention';
import {restoreSession} from '../shared/restoreSession';
import {useAlerts} from '../shared/useAlerts';
import {useCallback,useEffect,useRef,useState} from 'react';

export const ownerMode=new URLSearchParams(location.search).get('owner')==='1';
const API=ownerMode?'/api/admin/finance':'/api/finance-staff';
const ownerToken=()=>{try{return JSON.parse(localStorage.getItem('golone_admin_auth')||'{}').token||''}catch{return ''}};
const TIMEOUT_TEXT='ဆာဗာအဖြေ ပြန်လာရန် ကြာနေပါတယ်။ ချိတ်ဆက်မှုကို စစ်ပြီး ပြန်ကြိုးစားပေးပါ။';
const NETWORK_TEXT='ဆာဗာနှင့် ချိတ်ဆက်မရသေးပါ။ အင်တာနက်ချိတ်ဆက်မှုကို စစ်ပြီး ပြန်ကြိုးစားပေးပါ။';
function workIdentity(){try{let id=sessionStorage.getItem('galone-finance-work-tab');if(!/^[a-f0-9-]{36}$/i.test(id||'')){id=crypto.randomUUID();sessionStorage.setItem('galone-finance-work-tab',id)}return id}catch{return crypto.randomUUID()}}

export function useFinance(){
 const workId=useRef(null);if(!workId.current)workId.current=workIdentity();
 const alerts=useAlerts(),sound=alerts.enabled;
 const[attention,setAttention]=useState({}),attentionState=useRef(emptyFinanceAttention());
 const[startupError,setStartupError]=useState(''),[sessionAttempt,setSessionAttempt]=useState(0);
 const[session,setSession]=useState(null),[ready,setReady]=useState(false),[summary,setSummary]=useState(null),[config,setConfig]=useState(null),[connected,setConnected]=useState(false),[notice,setNotice]=useState(null),[loggingOut,setLoggingOut]=useState(false),[logoutError,setLogoutError]=useState(''),[summaryError,setSummaryError]=useState(''),[configError,setConfigError]=useState(''),[refreshing,setRefreshing]=useState(false);
 const epoch=useRef(0),csrf=useRef(''),lastGood=useRef(0),polling=useRef(false),noticeTimer=useRef(null),mounted=useRef(true),logoutFlight=useRef(null);
 const tell=useCallback((text,error=false)=>{if(!mounted.current)return;setNotice({text,error});clearTimeout(noticeTimer.current);noticeTimer.current=setTimeout(()=>setNotice(null),error?8000:3500)},[]);
 const clearSession=useCallback(()=>{
  epoch.current++;csrf.current='';lastGood.current=0;attentionState.current=emptyFinanceAttention();logoutFlight.current=null;
  if(mounted.current)setAttention({});
  if(mounted.current){setSession(null);setConfig(null);setSummary(null);setConnected(false);setLoggingOut(false);setLogoutError('');setConfigError('');setSummaryError('');setRefreshing(false)}
 },[]);
 const request=useCallback(async(path,{method='GET',body,signal,format='json'}={})=>{
  const generation=epoch.current;
  // Caller cancellation and a finite deadline are independent. A poll tick
  // never cancels a read, but an abandoned path/session still can.
  const deadline=AbortSignal.timeout(body instanceof FormData?120000:format==='blob'?60000:12000),attempt=signal?AbortSignal.any([signal,deadline]):deadline;
  try{
   const response=await fetch(API+path,{method,credentials:'include',signal:attempt,headers:{'X-Finance-Work':workId.current,...(ownerMode?{Authorization:'Bearer '+ownerToken()}:{}),...(body&&!(body instanceof FormData)?{'Content-Type':'application/json'}:{}),...(method!=='GET'?{'X-Finance-CSRF':csrf.current}:{})},...(body?{body:body instanceof FormData?body:JSON.stringify(body)}:{})});
   let data;try{data=format==='blob'&&response.ok?await response.blob():format==='text'&&response.ok?await response.text():await response.json()}catch(error){if(attempt.aborted)throw error;throw Error('အချက်အလက် မရရှိပါ။ ခဏစောင့်ပြီး ပြန်ကြိုးစားပေးပါ။')}
   if(generation!==epoch.current)throw new DOMException('Stale session','AbortError');
   if(!response.ok){
    // An uncertain logout is checked against the canonical session endpoint.
    if(response.status===401&&path!=='/logout')clearSession();
    throw Object.assign(Error(data.detail||'လောလောဆယ် ဆောင်ရွက်မရပါ။'),{status:response.status,data});
   }
   return data;
  }catch(error){
   if(signal?.aborted||generation!==epoch.current||error?.status)throw error;
   if(deadline.aborted||error?.name==='TimeoutError')throw Error(TIMEOUT_TEXT);
   if(error?.name==='TypeError')throw Error(NETWORK_TEXT);
   throw error;
  }
 },[clearSession]);
 useEffect(()=>{
  mounted.current=true;setStartupError('');const abort=new AbortController();
  void restoreSession(signal=>request('/session',{signal}),{signal:abort.signal,maxRetryMs:30000,onRetry:()=>{if(!abort.signal.aborted)setStartupError('ဆာဗာနှင့် ချိတ်ဆက်မရသေးပါ။ ဝင်ထားသောအကောင့်ကို ဆက်ထိန်းထားပြီး အလိုအလျောက် ပြန်စစ်နေပါတယ်။')}}).then(d=>{if(abort.signal.aborted)return;if(d){csrf.current=d.csrf;if(!ownerMode)alerts.enable();setSession(d.staff)}setReady(true)});
  return()=>{mounted.current=false;epoch.current++;abort.abort();clearTimeout(noticeTimer.current)};
 },[request,sessionAttempt]);
 const refresh=useCallback(async()=>{
  if(polling.current)return;polling.current=true;const generation=epoch.current;setRefreshing(true);
  try{
   const data=await request('/summary');if(!mounted.current||generation!==epoch.current)return;
   setSummary(data);setSummaryError('');setConnected(true);lastGood.current=Date.now();
   const observed=observeFinanceAttention(attentionState.current,data);attentionState.current=observed.state;setAttention(observed.state.unseen);if(observed.arrivals.length&&!ownerMode)alerts.play();
  }catch(error){if(mounted.current&&generation===epoch.current){setConnected(false);setSummaryError(error.message)}}finally{polling.current=false;if(mounted.current&&generation===epoch.current)setRefreshing(false)}
 },[request,alerts.play]);
 const refreshConfig=useCallback(async(signal)=>{
  const generation=epoch.current;
  try{const value=await request('/config',{signal});if(mounted.current&&generation===epoch.current){setConfig(value);setConfigError('')}}
  catch(error){if(mounted.current&&generation===epoch.current&&!signal?.aborted)setConfigError(error.message)}
 },[request]);
 useEffect(()=>{
  if(!session)return;
  const abort=new AbortController();attentionState.current=emptyFinanceAttention();setAttention({});
  void refreshConfig(abort.signal);void refresh();const timer=setInterval(()=>void refresh(),5000);
  const reconnect=()=>{if(document.visibilityState==='visible'){void refresh();void refreshConfig(abort.signal)}};
  window.addEventListener('online',reconnect);window.addEventListener('focus',reconnect);
  return()=>{abort.abort();clearInterval(timer);window.removeEventListener('online',reconnect);window.removeEventListener('focus',reconnect)};
 },[session,request,refresh,refreshConfig]);
 async function login(values){
  epoch.current++;logoutFlight.current=null;setLoggingOut(false);setLogoutError('');
  const d=await request('/login',{method:'POST',body:values});csrf.current=d.csrf;if(!ownerMode)alerts.enable();setSession(d.staff);
 }
 async function logout(){
  if(logoutFlight.current)return false;
  const owner={},generation=epoch.current;logoutFlight.current=owner;setLoggingOut(true);setLogoutError('');
  try{
   await request('/logout',{method:'POST'});
   if(mounted.current&&generation===epoch.current){clearSession();return true}
   return false;
  }catch{
   if(!mounted.current||generation!==epoch.current)return false;
   let stillSignedIn=false;
   try{
    const canonical=await request('/session');
    if(!mounted.current||generation!==epoch.current)return false;
    if(canonical?.staff){stillSignedIn=true;if(canonical.csrf)csrf.current=canonical.csrf}
   }catch(error){
    if(error?.status===401)return true; // Canonical session refusal already cleared local state.
    if(!mounted.current||generation!==epoch.current)return false;
   }
   setLogoutError(stillSignedIn
    ?'အကောင့်မှ ထွက်မရသေးပါ။ လက်ရှိအကောင့် ဆက်ဝင်နေပါတယ်။ ချိတ်ဆက်မှုကို စစ်ပြီး ထပ်မံထွက်ပေးပါ။'
    :'အကောင့်မှ ထွက်ပြီးကြောင်း အတည်မပြုနိုင်သေးပါ။ ယခုစာမျက်နှာကို ဆက်ထားပါတယ်။ ချိတ်ဆက်မှုကို စစ်ပြီး ထပ်မံထွက်ပေးပါ။');
   return false;
  }finally{
   if(logoutFlight.current===owner){logoutFlight.current=null;if(mounted.current)setLoggingOut(false)}
  }
 }
 const acknowledgeAttention=useCallback((key,through)=>{const next=acknowledgeFinanceAttention(attentionState.current,key,through);attentionState.current=next;setAttention(next.unseen)},[]);
 return{attention,acknowledgeAttention,session,ready,startupError,retrySession:()=>setSessionAttempt(n=>n+1),summary,config,connected,notice,sound,alerts,tell,request,refresh,refreshConfig,refreshing,summaryError,configError,dismissNotice:()=>setNotice(null),login,logout,loggingOut,logoutError,canAct:!loggingOut&&connected&&Date.now()-lastGood.current<15000};
}

export function useResource(request,path,tick=0){
 const[data,setData]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[updatedAt,setUpdatedAt]=useState(null);
 const runner=useRef(null),version=useRef(0),previousTick=useRef(tick);
 useEffect(()=>{
  const generation=++version.current;let active=true,inflight=false,queued=false,abort;
  setData(null);setError('');setUpdatedAt(null);
  if(!path){setLoading(false);runner.current=null;return}
  const run=async()=>{
   if(!active)return;
   if(inflight){queued=true;return}
   inflight=true;abort=new AbortController();setLoading(true);
   try{
    const value=await request(path,{signal:abort.signal});
    if(active&&generation===version.current){setData({path,value});setUpdatedAt(new Date().toISOString());setError('')}
   }catch(failure){
    if(active&&generation===version.current&&!abort.signal.aborted&&failure.name!=='AbortError')setError(failure.message);
   }finally{
    inflight=false;
    if(active&&generation===version.current){
     setLoading(false);
     if(queued){queued=false;void run()}
    }
   }
  };
  runner.current=run;void run();
  return()=>{active=false;abort?.abort();if(runner.current===run)runner.current=null};
 },[request,path]);
 useEffect(()=>{
  if(previousTick.current===tick)return;
  previousTick.current=tick;void runner.current?.();
 },[tick]);
 const refresh=useCallback(()=>runner.current?.(),[]);
 return{data:data?.path===path?data.value:null,loading,error,refresh,updatedAt};
}
