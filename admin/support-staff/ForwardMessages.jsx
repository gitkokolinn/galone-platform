import useOverlayBack from './useOverlayBack';
import {useEffect,useRef,useState} from 'react';
import {Search,Forward,X,Check} from 'lucide-react';
import {supportDisplayName} from './viewHelpers';
export default function ForwardMessages({support,messages=[],saved,onClose}){
 const dialog=useRef(null),live=useRef(true),key='support:forward:'+support.session.id;
 const [q,setQ]=useState(''),[targets,setTargets]=useState([]),[page,setPage]=useState(1),[attempt,setAttempt]=useState(0);
 const [search,setSearch]=useState({query:null,page:0,rows:[],more:false,loading:true,error:''});
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),[completion,setCompletion]=useState(null),[storageWarning,setStorageWarning]=useState(false);
 const [plan,setPlan]=useState(()=>{try{const stored=JSON.parse(sessionStorage.getItem(key));if(Array.isArray(stored)&&stored.length&&stored.length<=500&&stored.every(i=>Number.isSafeInteger(i.target)&&i.target>0&&typeof i.body?.text==='string'&&/^[-\w]{12,80}$/.test(i.body.client_id||'')))return stored}catch{}return null});
 const query=q.trim(),current=search.query===query,searchReady=current&&search.page===page&&!search.loading&&!search.error;
 useOverlayBack(onClose,{busy});
 useEffect(()=>{live.current=true;dialog.current?.showModal();return()=>{live.current=false}},[]);
 useEffect(()=>{
  if(plan||completion)return;
  const controller=new AbortController();
  setSearch(previous=>({query,page:previous.query===query?previous.page:0,rows:previous.query===query?previous.rows:[],more:false,loading:true,error:''}));
  const timer=setTimeout(async()=>{
   try{
    const data=await support.request('/conversations?filter=all&q='+encodeURIComponent(query)+'&page='+page,{signal:controller.signal});
    if(live.current&&!controller.signal.aborted)setSearch(previous=>({query,page,rows:page===1?data.data:[...new Map([...(previous.query===query?previous.rows:[]),...data.data].map(row=>[row.id,row])).values()],more:data.page<data.total_pages,loading:false,error:''}));
   }catch(e){if(live.current&&!controller.signal.aborted)setSearch(previous=>({...previous,query,loading:false,error:e.message}))}
  },250);
  return()=>{clearTimeout(timer);controller.abort()};
 },[query,page,plan,completion,attempt,support.request]);
 function persist(next){setPlan(next);try{if(next)sessionStorage.setItem(key,JSON.stringify(next));else sessionStorage.removeItem(key);setStorageWarning(false)}catch{setStorageWarning(true)}}
 const toggle=row=>{if(searchReady)setTargets(previous=>previous.some(r=>r.id===row.id)?previous.filter(r=>r.id!==row.id):previous.length<10?[...previous,row]:previous)};
 async function send(){
  if(busy||!plan&&(!targets.length||!searchReady))return;
  let jobs=plan;
  if(!jobs){jobs=targets.flatMap(target=>(saved?[{body:target.language==='ch'?(saved.body_ch||saved.body_my):(saved.body_my||saved.body_ch)}]:messages).map(message=>({target:target.id,name:supportDisplayName(target),done:false,body:{text:message.body,client_id:crypto.randomUUID(),...(saved?{saved_id:saved.id,saved_version:saved.version,saved_language:target.language==='ch'?'ch':'my'}:{forward_from_id:message.id,forward_version:message.version||1})}})));persist(jobs)}
  setBusy(true);setError('');
  try{
   for(let i=0;i<jobs.length;i++){
    if(jobs[i].done)continue;
    const job=jobs[i],receipt=await support.request(`/conversations/${job.target}/receipts/${job.body.client_id}`);
    if(!receipt.found)await support.request(`/conversations/${job.target}/messages`,{method:'POST',body:job.body});
    jobs=jobs.map((row,index)=>index===i?{...row,done:true}:row);
    if(live.current)persist(jobs);
   }
   if(live.current){setCompletion({jobs,stopped:false});persist(null)}support.invalidate();
  }catch(e){if(live.current)setError(e.message+' ပို့ပြီးသောစာများကို ထပ်မပို့ပါ။ ကျန်စာများကို ဆက်ပို့နိုင်ပါတယ်။')}
  finally{if(live.current)setBusy(false)}
 }
 function stop(){setCompletion({jobs:plan,stopped:true});persist(null);setError('')}
 const noSource=!saved&&!messages.length,count=plan?.filter(item=>item.done).length||0,finished=completion?.jobs.filter(item=>item.done).length||0;
 return <dialog className="cs-workspace-dialog" ref={dialog} aria-labelledby="cs-forward-title" onCancel={event=>{event.preventDefault();if(!busy)onClose()}}>
  <header><Forward size={22}/><h2 id="cs-forward-title">စာရွေးပို့ရန်</h2><button type="button" className="cs-icon" disabled={busy} aria-label="ရွေးပို့ခြင်း ပိတ်ရန်" onClick={onClose}><X size={22}/></button></header>
  <div className="cs-workspace-body">
   {error&&<p className="cs-error" role="alert">{error}</p>}
   {storageWarning&&<p role="status">ဤ browser မှာ ကျန်စာရင်းကို သိမ်းမရသေးပါ။ ဆက်ပို့မှု မပြီးမီ Refresh မလုပ်ပါနှင့်။</p>}
   {completion?<><p role="status" data-forward-result={completion.stopped?'stopped':'complete'}>{completion.stopped?`စာ ${finished} စောင် ပို့ပြီး၊ ကျန် ${completion.jobs.length-finished} စောင် ဆက်မပို့တော့ပါ။`:<> <Check size={20}/>ရွေးထားသော စကားဝိုင်းများသို့ ပို့ပြီးပါပြီ။</>}</p>{completion.stopped&&completion.jobs.map(job=><p key={job.body.client_id}>{job.done?'✓':'−'} {job.name} · {job.done?'ပို့ပြီး':'ဆက်မပို့တော့ပါ'}</p>)}</>
   :!plan&&noSource?<p>ဆက်ပို့ရန် ကျန်သောစာ မရှိပါ။ စကားဝိုင်းထဲမှ စာကို ဖိပြီး ရွေးပို့မည်ကို ရွေးနိုင်ပါသည်။</p>
   :plan?<><p>ပို့ပြီး {count} / {plan.length}</p>{plan.map(job=><p key={job.body.client_id}>{job.done?'✓':'◷'} {job.name} · {job.body.text.slice(0,70)||'ပုံ / ဖိုင်'}</p>)}<button type="button" className="cs-primary" disabled={busy} onClick={()=>void send()}>{busy?'ပို့နေသည်…':'ကျန်စာများ ဆက်ပို့မည်'}</button>{!busy&&<button type="button" onClick={stop}>ကျန်စာများ မပို့တော့ပါ</button>}</>
   :<>
    <section className="cs-forward-preview"><strong>ပို့မည့်အကြောင်းအရာ</strong>{saved?<p>{saved.title}</p>:messages.map(message=><p key={message.id}>{message.body||message.attachment?.name||'ပုံ / ဖိုင်'}</p>)}</section>
    <div className="cs-saved-search"><Search size={18}/><input aria-label="လက်ခံမည့် စကားဝိုင်းရှာရန်" placeholder="အမည် / ကစားသူအမှတ်" value={q} onChange={event=>{setQ(event.target.value);setPage(1)}}/></div>
    <p>လက်ခံမည့် စကားဝိုင်း {targets.length} / 10</p>
    {!!targets.length&&<div className="cs-forward-targets" aria-label="ရွေးထားသော လက်ခံသူများ">{targets.map(target=><button type="button" key={target.id} aria-label={supportDisplayName(target)+' ကို ရွေးထားမှုမှ ဖယ်ရန်'} onClick={()=>setTargets(previous=>previous.filter(row=>row.id!==target.id))}>{supportDisplayName(target)} <X size={15}/></button>)}</div>}
    {!current||search.loading||search.page!==page&&!search.error?<p role="status">စကားဝိုင်းများ ရှာနေသည်…</p>:null}
    {current&&search.error&&<p className="cs-error" role="alert">{search.error} <button type="button" onClick={()=>setAttempt(n=>n+1)}>ပြန်ရှာမည်</button></p>}
    {current&&search.rows.map(row=><label className="cs-recipient" key={row.id}><input type="checkbox" disabled={!searchReady||!!row.assigned_to&&row.assigned_to!==support.session.id||targets.length>=10&&!targets.some(target=>target.id===row.id)} checked={targets.some(target=>target.id===row.id)} onChange={()=>toggle(row)}/><span><strong>{supportDisplayName(row)}</strong><small>{row.is_guest?'ဧည့်သည်':'#'+row.user_id} · {row.language==='ch'?'တရုတ်':'မြန်မာ'}{row.assigned_to&&row.assigned_to!==support.session.id?' · အခြားဝန်ထမ်း ကိုင်တွယ်နေသည်':''}</small></span></label>)}
    {searchReady&&!search.rows.length&&<p>ကိုက်ညီသော စကားဝိုင်း မတွေ့ပါ။</p>}
    {searchReady&&search.more&&<button type="button" onClick={()=>setPage(n=>n+1)}>နောက်ထပ် စကားဝိုင်းများ</button>}
    <footer className="cs-forward-footer"><small>ရွေးထားသောလက်ခံသူနှင့် စာသားကို စစ်ပြီးမှ ပို့ပါ။</small><button type="button" className="cs-primary" disabled={!targets.length||busy||!searchReady} onClick={()=>void send()}><Forward size={18}/>{targets.length} နေရာသို့ ပို့မည်</button></footer>
   </>}
  </div>
 </dialog>;
}
