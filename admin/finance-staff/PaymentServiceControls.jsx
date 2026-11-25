import {useCallback,useEffect,useId,useRef,useState} from 'react';
import {ArrowDownLeft,ArrowUpRight,CalendarClock,CheckCircle2,Clock3,LockKeyhole,RefreshCw,Settings2,ChevronUp} from 'lucide-react';
import {Modal,when} from './ui';
import './paymentServiceControls.css';

const SERVICES=[{key:'deposit',name:'ငွေသွင်း',Icon:ArrowDownLeft},{key:'withdraw',name:'ငွေထုတ်',Icon:ArrowUpRight}];
const MODES=[{key:'open',label:'ဖွင့်မည်'},{key:'closed',label:'ပိတ်မည်'},{key:'auto',label:'အချိန်အလိုက်'}];
const dateTime=value=>value&&Number.isFinite(Date.parse(value))?when(value):null;
function paymentState(data){
 if(!SERVICES.every(({key})=>typeof data?.services?.[key]?.open==='boolean'&&['AUTO','MANUAL'].includes(data.services[key].mode)))throw Error('payment_status_unavailable');
 return data;
}
const stateBoundary=state=>dateTime((state?.open?state.closes_at:state?.next_open_at)||state?.override_until);
const activeMode=state=>state?.mode==='AUTO'?'auto':state?.mode==='MANUAL'?(state.open?'open':'closed'):null;
const requestError=(error,fallback)=>typeof error?.message==='string'&&/[\u1000-\u109f]/.test(error.message)?error.message:fallback;

export default function PaymentServiceControls({finance,allowed,compact=false}){
 const [expanded,setExpanded]=useState(!compact);
 const titleId=useId(),[data,setData]=useState(null),[reading,setReading]=useState(true),[error,setError]=useState(''),[success,setSuccess]=useState(''),[confirmation,setConfirmation]=useState(null),[saving,setSaving]=useState(false);
 const live=useRef(true),generation=useRef(0),readBusy=useRef(false),saveBusy=useRef(false),readAbort=useRef(null),latest=useRef({revision:-1,time:-Infinity});
 const request=finance.request;
 const accept=useCallback(result=>{
  const revision=result.revision==null?-1:Number(result.revision),time=Date.parse(result.server_time),old=latest.current;
  if(Number.isFinite(revision)&&revision>=0&&old.revision>=0&&(revision<old.revision||revision===old.revision&&Number.isFinite(time)&&time<old.time))return false;
  latest.current={revision:Number.isFinite(revision)&&revision>=0?revision:old.revision,time:Number.isFinite(time)?time:old.time};setData(result);return true;
 },[]);
 const refresh=useCallback(async()=>{
  if(readBusy.current||saveBusy.current)return;
  const version=++generation.current,abort=new AbortController();readAbort.current=abort;readBusy.current=true;setReading(true);
  try{
   const result=paymentState(await request('/payment',{signal:AbortSignal.any([abort.signal,AbortSignal.timeout(12000)])}));
   if(live.current&&version===generation.current){if(!accept(result))throw Error('stale_payment_status');setError('')}
  }catch(failure){
   if(live.current&&version===generation.current&&!abort.signal.aborted)setError(requestError(failure,'ဝန်ဆောင်မှုအခြေအနေ ဖတ်မရသေးပါ။ ပြန်စစ်ပြီးမှ ဖွင့်/ပိတ် ဆောင်ရွက်ပေးပါ။'));
  }finally{
   if(live.current&&version===generation.current){readBusy.current=false;readAbort.current=null;setReading(false)}
  }
 },[request,accept]);
 useEffect(()=>{
  live.current=true;void refresh();
  const update=()=>{if(document.visibilityState==='visible')void refresh()},timer=setInterval(update,10000);
  window.addEventListener('focus',update);document.addEventListener('visibilitychange',update);
  return()=>{live.current=false;generation.current++;readAbort.current?.abort();readBusy.current=false;clearInterval(timer);window.removeEventListener('focus',update);document.removeEventListener('visibilitychange',update)};
 },[refresh]);
 useEffect(()=>{if(!success)return;const timer=setTimeout(()=>setSuccess(''),6000);return()=>clearTimeout(timer)},[success]);
 const known=!!data,canChange=allowed&&known&&!error&&!reading&&!saving;
 function ask(service,mode){if(canChange&&!saveBusy.current)setConfirmation({service,mode,expected_revision:Number(data.revision)})}
 async function confirm(){
  if(!confirmation||!canChange||saveBusy.current)return;
  const change=confirmation,service=SERVICES.find(s=>s.key===change.service),label=MODES.find(m=>m.key===change.mode)?.label;
  saveBusy.current=true;setSaving(true);setSuccess('');setError('');
  const version=++generation.current;readAbort.current?.abort();readAbort.current=null;readBusy.current=false;setReading(false);
  try{
   const result=paymentState(await request('/payment',{method:'POST',body:change}));
   if(live.current&&version===generation.current){if(!accept(result))throw Error('stale_payment_status');setConfirmation(null);setSuccess(`${service.name}ဝန်ဆောင်မှုကို ${change.mode==='auto'?'အချိန်ဇယားအတိုင်း ပြန်ထားပြီးပါပြီ':change.mode==='open'?'ဖွင့်ပြီးပါပြီ':'ပိတ်ပြီးပါပြီ'}။`);void finance.refresh()}
  }catch(failure){
   if(live.current&&version===generation.current){setConfirmation(null);setError(requestError(failure,`${service.name}ဝန်ဆောင်မှု ${label} လုပ်ဆောင်ချက် အောင်မြင်ကြောင်း အတည်မပြုနိုင်သေးပါ။ အခြေအနေကို ပြန်စစ်ပေးပါ။`))}
  }finally{saveBusy.current=false;if(live.current&&version===generation.current)setSaving(false)}
 }
 const service=confirmation&&SERVICES.find(s=>s.key===confirmation.service),mode=confirmation&&MODES.find(m=>m.key===confirmation.mode),confirmationLabel=mode?.key==='auto'?'အချိန်အလိုက် ပြန်ထားမည်':mode?.label;
 return <section className="finance-payment-controls" data-finance-payment-controls aria-labelledby={titleId}>
  <div className="fpc-heading"><div><h2 id={titleId}>ဝန်ဆောင်မှု ဖွင့် / ပိတ်</h2><p>တောင်းဆိုချက်အသစ်များအတွက်သာ ဖြစ်ပါတယ်။ တင်ထားပြီးသားစာရင်းများကို ဆက်လက်စစ်ဆေးနိုင်ပါတယ်။</p></div><button type="button" className="fpc-refresh" aria-label="ဝန်ဆောင်မှုအခြေအနေ ပြန်စစ်ရန်" disabled={reading||saving} aria-busy={reading} onClick={()=>void refresh()}><RefreshCw size={16}/><span>{reading?'စစ်ဆေးနေသည်…':'ပြန်စစ်မည်'}</span></button></div>
  {compact&&<div className="fpc-compact-status">{SERVICES.map(({key,name})=><span key={key} className={'fpc-state '+(data?.services?.[key]?(data.services[key].open?'open':'closed'):'unknown')}>{name} · {data?.services?.[key]?(data.services[key].open?'ဖွင့်ထားသည်':'ပိတ်ထားသည်'):'စစ်ဆေးနေသည်'}{data?.services?.[key]?.mode==='MANUAL'&&stateBoundary(data.services[key])&&<small className="fpc-override-boundary">{data.services[key].open?'ပြန်ပိတ်':'ပြန်ဖွင့်'} · {stateBoundary(data.services[key])}</small>}</span>)}<button type="button" data-finance-service-expand aria-expanded={expanded} aria-label={expanded?'အတိုချုပ်ပြမည်':'ဖွင့် / ပိတ် ပြောင်းရန်'} onClick={()=>setExpanded(!expanded)}>{expanded?<ChevronUp size={19} aria-hidden="true"/>:<Settings2 size={19} aria-hidden="true"/>}<span>{expanded?'အတိုချုပ်ပြမည်':'ဖွင့် / ပိတ် ပြောင်းရန်'}</span></button></div>}
  {error&&<div className="fpc-feedback error" role="alert"><LockKeyhole size={17}/><span>{error}</span><button type="button" disabled={reading||saving} onClick={()=>void refresh()}>ပြန်စစ်မည်</button></div>}
  {success&&!error&&<div className="fpc-feedback success" role="status"><CheckCircle2 size={17}/><span>{success}</span></div>}
  <div className="fpc-content" hidden={compact&&!expanded}><div className="fpc-grid">{SERVICES.map(({key,name,Icon})=>{
   const state=data?.services?.[key],active=activeMode(state),boundary=stateBoundary(state);
   return <article key={key} className="fpc-card" data-finance-payment-service={key} data-payment-open={state?String(state.open):'unknown'} data-payment-mode={state?.mode||'unknown'}>
    <div className="fpc-card-title"><span className="fpc-icon" aria-hidden="true"><Icon size={19}/></span><h3>{name}ဝန်ဆောင်မှု</h3><span className={'fpc-state '+(state?(state.open?'open':'closed'):'unknown')}><span aria-hidden="true"/>{state?(state.open?'ဖွင့်ထားသည်':'ပိတ်ထားသည်'):(reading?'စစ်ဆေးနေသည်':'အတည်မပြုရသေး')}</span></div>
    <div className="fpc-state-detail"><span><CalendarClock size={14} aria-hidden="true"/>{state?(state.mode==='AUTO'?'လက်ရှိ — အချိန်ဇယားအတိုင်း':state.open?'လက်ရှိ — ဝန်ထမ်းက ဖွင့်ထားသည်':'လက်ရှိ — ဝန်ထမ်းက ပိတ်ထားသည်'):'အခြေအနေ အတည်ပြုရန် လိုအပ်ပါသည်'}{error&&state?' · နောက်ဆုံးသိထားသော အခြေအနေ':''}</span><span><Clock3 size={14} aria-hidden="true"/>{boundary?`${state.open?'ပြန်ပိတ်ချိန်':'ပြန်ဖွင့်ချိန်'} · ${boundary}`:state?.mode==='MANUAL'?'အချိန်ဇယားသို့ ပြန်ရောက်မည့်အချိန်ကို ပြန်စစ်ပေးပါ။':'မြန်မာအချိန် · နေ့လယ် 11:30 — နောက်နေ့ ည 12:30'}</span></div>
    <div className="fpc-actions" role="group" aria-label={`${name}ဝန်ဆောင်မှု ဖွင့်ပိတ်ရန်`}>{MODES.map(({key:action,label})=><button key={action} type="button" data-finance-payment-action={action} aria-label={`${name}ဝန်ဆောင်မှု ${label}`} aria-pressed={active===action} disabled={!canChange||active===action} onClick={()=>ask(key,action)}>{label}{action==='auto'&&<small>အလိုအလျောက်</small>}</button>)}</div>
   </article>;
  })}</div>
  <p className="fpc-schedule"><Clock3 size={14} aria-hidden="true"/>အလိုအလျောက်အချိန်ဇယား · နေ့လယ် 11:30 — နောက်နေ့ ည 12:30 (မြန်မာစံတော်ချိန်)</p>
  {!allowed&&known&&!error&&<p className="fpc-note" role="status">ချိတ်ဆက်မှုနှင့် ဝင်ခွင့်ကို အတည်ပြုပြီးမှ ဖွင့်/ပိတ် ဆောင်ရွက်နိုင်ပါမယ်။</p>}
  </div>
  {confirmation&&<Modal title={`${service.name}ဝန်ဆောင်မှု ${confirmationLabel}`} busy={saving} onClose={()=>{if(!saveBusy.current)setConfirmation(null)}} footer={<><button type="button" disabled={saving} onClick={()=>setConfirmation(null)}>မလုပ်တော့ပါ</button><button type="button" className="primary" data-finance-payment-confirm disabled={!canChange||confirmation.expected_revision!==Number(data.revision)} onClick={()=>void confirm()}>{saving?'သိမ်းနေသည်…':`${service.name}ဝန်ဆောင်မှု ${confirmationLabel}`}</button></>}>{confirmation.expected_revision!==Number(data.revision)&&<p role="alert" className="fpc-feedback error">ဝန်ဆောင်မှုအခြေအနေ ပြောင်းသွားပါပြီ။ ပိတ်ပြီး နောက်ဆုံးအခြေအနေကို ပြန်စစ်ပေးပါ။</p>}<p className="fpc-confirm-service"><strong>{service.name}ဝန်ဆောင်မှုတစ်ခုတည်းကိုသာ ပြောင်းပါမယ်။</strong></p><p>{confirmation.mode==='auto'?'နေ့စဉ် နေ့လယ် 11:30 မှ နောက်နေ့ ည 12:30 အထိ မြန်မာစံတော်ချိန်အတိုင်း အလိုအလျောက် ဖွင့်/ပိတ်ပါမယ်။':confirmation.mode==='open'?'ယခုမှစ၍ တောင်းဆိုချက်အသစ်များကို လက်ခံပါမယ်။ လာမည့်သတ်မှတ်ပိတ်ချိန်တွင် အလိုအလျောက်အချိန်ဇယားသို့ ပြန်ရောက်ပါမယ်။':'ယခုမှစ၍ တောင်းဆိုချက်အသစ်များကို လက်မခံတော့ပါ။ လာမည့်သတ်မှတ်ဖွင့်ချိန်တွင် အလိုအလျောက် ပြန်ဖွင့်ပါမယ်။'}</p><p className="fpc-confirm-note">တင်ထားပြီးသား တောင်းဆိုချက်များနှင့် အခြားဝန်ဆောင်မှုကို မပြောင်းပါ။ စစ်ဆေးခြင်း၊ အတည်ပြုခြင်းတို့ကို ဆက်လုပ်နိုင်ပါတယ်။</p></Modal>}
 </section>;
}
