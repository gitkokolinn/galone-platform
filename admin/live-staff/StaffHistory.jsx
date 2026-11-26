import {useCallback,useEffect,useId,useRef,useState} from 'react';
import {RefreshCw,Search,ChevronDown} from 'lucide-react';
import {ledgerTime} from '../src/lib/format';
import {staffRoundKinds,staffHistorySources,normalizeStaffRound} from '../../shared/staffHistory';
const empty=source=>({source,drawing_id:'',kind:'',from:'',to:''});
export default function StaffHistory({request,filters,onFiltersChange}){
 const[draft,setDraft]=useState(filters),[applied,setApplied]=useState(filters),[rows,setRows]=useState([]),[loading,setLoading]=useState(false),[error,setError]=useState(''),[validationError,setValidationError]=useState(''),[more,setMore]=useState(null);
 const initial=useRef(filters),read=useRef(0),flight=useRef(null),retry=useRef(null),tabs=useRef([]),id=useId();
 const load=useCallback(async(values,before=null,append=false)=>{
  const generation=++read.current;flight.current?.abort();const abort=new AbortController();flight.current=abort;
  retry.current={values,before,append};setLoading(true);setError('');
  const query=new URLSearchParams();for(const[key,value]of Object.entries(values))if(value)query.set(key,value);if(before)query.set('before',String(before));query.set('limit','25');
  try{
   const result=await request('/history?'+query,{signal:abort.signal});
   if(generation!==read.current||abort.signal.aborted)return;
   if(!Array.isArray(result.events)||typeof result.has_more!=='boolean'||result.has_more&&!Number.isSafeInteger(Number(result.next_before)))throw Error('မှတ်တမ်းအဖြေကို ဖတ်မရသေးပါ။ ပြန်ဖတ်ပေးပါ။');
   setRows(old=>{const all=append?[...old,...result.events]:result.events;return all.filter((event,i,list)=>list.findIndex(e=>e.id===event.id&&e.source===event.source)===i)});setMore(result.has_more?Number(result.next_before):null);
  }catch(reason){if(generation===read.current&&!abort.signal.aborted)setError(reason.status>=500?'မှတ်တမ်းကို ဖတ်မရသေးပါ။ ချိတ်ဆက်မှုကို စစ်ပြီး ပြန်ဖတ်ပေးပါ။':reason.message)}
  finally{if(generation===read.current){setLoading(false);flight.current=null}}
 },[request]);
 useEffect(()=>{void load(initial.current);return()=>{read.current++;flight.current?.abort()}},[load]);
 function apply(value){
  const next={...value,drawing_id:value.drawing_id.trim()};
  if(next.drawing_id&&(!/^\d+$/.test(next.drawing_id)||!Number.isSafeInteger(Number(next.drawing_id))||Number(next.drawing_id)<1)){setValidationError('ပွဲစဉ်နံပါတ်ကို မှန်ကန်စွာ ရိုက်ထည့်ပေးပါ။');return}
  if(next.from&&next.to&&next.from>next.to){setValidationError('စတင်ရက်နှင့် ဆုံးရက်ကို ပြန်စစ်ပေးပါ။');return}
  setValidationError('');
  setDraft(next);setApplied(next);onFiltersChange(next);setRows([]);setMore(null);void load(next);
 }
 const sources=Object.entries(staffHistorySources),change=(field,value)=>{setValidationError('');setDraft(old=>({...old,[field]:value}))};
 return <section className="activity staff-history" aria-label="လုပ်ဆောင်ချက်မှတ်တမ်း">
  <div className="history-heading"><p className="help">မြန်မာရက်စွဲနှင့်အချိန်ဖြင့် ပြထားပါသည်။</p><button className="quiet" disabled={loading} onClick={()=>void load(applied)} aria-label="မှတ်တမ်းပြန်ဖတ်မည်"><RefreshCw size={16}/>ပြန်ဖတ်မည်</button></div>
  <div className="history-source-tabs" role="tablist" aria-label="မှတ်တမ်းအုပ်စု">{sources.map(([source,label],index)=><button ref={el=>{tabs.current[index]=el}} type="button" role="tab" id={id+'-tab-'+source} aria-controls={id+'-panel'} aria-selected={applied.source===source} tabIndex={applied.source===source?0:-1} key={source} onClick={()=>apply({...draft,source,kind:''})} onKeyDown={event=>{let next;if(event.key==='ArrowRight')next=(index+1)%sources.length;else if(event.key==='ArrowLeft')next=(index+sources.length-1)%sources.length;else if(event.key==='Home')next=0;else if(event.key==='End')next=sources.length-1;else return;event.preventDefault();apply({...draft,source:sources[next][0],kind:''});tabs.current[next]?.focus()}}>{label}</button>)}</div>
  <div role="tabpanel" id={id+'-panel'} aria-labelledby={id+'-tab-'+applied.source}>
   <form className="history-filters" onSubmit={event=>{event.preventDefault();apply(draft)}}>
    <label htmlFor={id+'-round'}>ပွဲစဉ်နံပါတ်<input id={id+'-round'} inputMode="numeric" autoComplete="off" value={draft.drawing_id} onChange={event=>change('drawing_id',normalizeStaffRound(event.target.value))} placeholder="ဥပမာ 168"/></label>
    {applied.source==='round'?<label htmlFor={id+'-kind'}>လုပ်ဆောင်ချက်<select id={id+'-kind'} value={draft.kind} onChange={event=>change('kind',event.target.value)}><option value="">အမျိုးအစားအားလုံး</option>{Object.entries(staffRoundKinds).map(([kind,label])=><option key={kind} value={kind}>{label}</option>)}</select></label>:<p className="help history-source-help">{applied.source==='live'?'တိုက်ရိုက်သတ်မှတ်ချက် ပြင်ဆင်ခဲ့သောမှတ်တမ်းများ':'ကင်မရာနှင့် ဖိုင်မှ ပို့ခဲ့သောဗီဒီယိုမှတ်တမ်းများ'}</p>}
    <label htmlFor={id+'-from'}>စတင်ရက်<input id={id+'-from'} type="date" value={draft.from} onChange={event=>change('from',event.target.value)}/></label>
    <label htmlFor={id+'-to'}>ဆုံးရက်<input id={id+'-to'} type="date" value={draft.to} onChange={event=>change('to',event.target.value)}/></label>
    <div className="history-filter-actions"><button className="primary" type="submit"><Search size={16}/>စစ်ထုတ်မည်</button><button type="button" className="quiet" onClick={()=>apply(empty(applied.source))}>စစ်ထုတ်မှုဖျက်မည်</button></div>
   </form>
   <p className="history-scope" data-live-history-scope>{staffHistorySources[applied.source]}{applied.drawing_id?' · ပွဲ #'+applied.drawing_id:''}{applied.kind?' · '+staffRoundKinds[applied.kind]:''}{applied.from?' · '+applied.from+' မှ':''}{applied.to?' · '+applied.to+' အထိ':''} · {rows.length} ခု ပြထားသည်</p>
   {(validationError||error)&&<div className="history-error" role="alert"><span>{validationError||error}</span>{!validationError&&<button className="quiet" data-live-history-retry disabled={loading} onClick={()=>{const last=retry.current;void load(last?.values||applied,last?.before,last?.append)}}>ပြန်ဖတ်မည်</button>}</div>}
   {loading&&<p className="help" role="status">မှတ်တမ်း ဖတ်နေပါသည်…</p>}
   <ol aria-busy={loading}>{rows.map(event=>{const lines=String(event.message||'').split('\n').filter(Boolean);return <li key={event.source+':'+event.id} data-live-history-row={event.id}><span className={'event-dot '+event.kind}/><div><div className="history-row-meta"><strong>{event.drawing_id?'ပွဲ #'+event.drawing_id:'စနစ်လုပ်ဆောင်ချက်'}</strong><small>{ledgerTime(event.created_at)}</small></div><p>{lines[0]}</p>{lines.length>1&&<details><summary>အပြည့်အစုံဖတ်မည်</summary><p>{lines.slice(1).join('\n')}</p></details>}</div></li>})}</ol>
   {!loading&&!error&&!rows.length&&<p className="help">ရွေးထားသောအချက်များနှင့် ကိုက်ညီသောမှတ်တမ်း မရှိပါ။</p>}
   {more&&<button className="quiet history-more" disabled={loading} data-live-history-more onClick={()=>void load(applied,more,true)}><ChevronDown size={16}/>နောက်ထပ်မှတ်တမ်း ဖတ်မည်</button>}
  </div>
 </section>;
}
