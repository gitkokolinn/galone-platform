import useOverlayBack from './useOverlayBack';
import {useCallback,useEffect,useRef,useState} from 'react';
import {Search,X,RefreshCw} from 'lucide-react';
import Attachment from './Attachment';import {when} from './viewHelpers';
export default function ThreadSearch({id,support,onClose,onSelect}){
 const[value,setValue]=useState(''),[query,setQuery]=useState(''),[state,setState]=useState({messages:[],total:0,has_more:false,next_before:null,loading:false,error:''}),input=useRef(null),controller=useRef(null),sequence=useRef(0),busy=useRef(false);
 useOverlayBack(onClose);
 useEffect(()=>{input.current?.focus()},[]);
 const load=useCallback(async(before=null)=>{
  if(!query||busy.current)return;busy.current=true;const gen=++sequence.current,abort=new AbortController();controller.current=abort;
  setState(p=>({...p,...(!before?{messages:[],total:0,has_more:false}:{}),loading:true,error:''}));
  try{const data=await support.request(`/conversations/${id}/search?q=${encodeURIComponent(query)}`+(before?'&before='+before:''),{signal:abort.signal});if(gen!==sequence.current)return;if(!Array.isArray(data.messages))throw Error('ရှာဖွေမှုအဖြေ မမှန်ပါ။ ပြန်စမ်းပေးပါ။');setState(p=>({...data,messages:before?[...new Map([...p.messages,...data.messages].map(m=>[m.id,m])).values()]:data.messages,loading:false,error:''}))}
  catch(error){if(gen===sequence.current&&!abort.signal.aborted)setState(p=>({...p,loading:false,error:error.message||'ရှာဖွေ၍မရသေးပါ။ ပြန်စမ်းပေးပါ။'}))}
  finally{if(gen===sequence.current)busy.current=false}
 },[query,id,support.request]);
 useEffect(()=>{setState({messages:[],total:0,has_more:false,next_before:null,loading:false,error:''});void load();return()=>{sequence.current++;busy.current=false;controller.current?.abort()}},[load]);
 return <section className="cs-thread-search" aria-label="စကားဝိုင်းအတွင်း ရှာရန်" onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();onClose()}}}>
  <form onSubmit={e=>{e.preventDefault();const next=value.trim();if(next===query)void load();else setQuery(next)}}><label className="cs-sr-only" htmlFor="cs-search-message">စာသား သို့မဟုတ် ဖိုင်အမည်</label><input ref={input} id="cs-search-message" value={value} maxLength={100} placeholder="စာသား / ဖိုင်အမည် ရှာရန်" onChange={e=>setValue(e.target.value)}/><button type="submit" aria-label="စာရှာမည်" disabled={!value.trim()||state.loading}><Search size={19}/></button><button type="button" aria-label="စာရှာခြင်း ပိတ်ရန်" onClick={onClose}><X size={21}/></button></form>
  <div className="cs-search-results" aria-busy={state.loading}>{!query?<p className="cs-search-help">ဤစကားဝိုင်းရှိ မူရင်းစာသားနှင့် ဖိုင်အမည်များကို ရှာနိုင်ပါသည်။</p>:<><p className="cs-search-help" role="status">{state.loading&&!state.messages.length?'ရှာနေသည်…':state.error?'ရှာဖွေမှု မပြီးသေးပါ':state.total.toLocaleString('en-US')+' ခု တွေ့သည်'}</p>{state.error&&<div role="alert" className="cs-search-error"><p>{state.error}</p><button type="button" disabled={state.loading} onClick={()=>void load()}><RefreshCw size={16}/>ပြန်ရှာမည်</button></div>}{state.messages.map(message=><article key={message.id} data-support-search-result={message.id}><button type="button" className="cs-search-jump" aria-label={'မူလစာ ကြည့်ရန် '+message.id} onClick={()=>onSelect(message.id)}><header><strong>{message.author_role==='user'?'ကစားသူ':'ဝန်ထမ်း'}</strong><time dateTime={message.created_at}>{when(message.created_at,true)} · {when(message.created_at)}</time></header>{message.body&&<p>{highlight(message.body,query)}</p>}<small>မူလစကားဝိုင်းတွင် ကြည့်မည် →</small></button>{message.attachment&&<Attachment file={message.attachment}/>}</article>)}{state.has_more&&<button className="cs-search-more" type="button" disabled={state.loading} onClick={()=>void load(state.next_before)}>{state.loading?'ဖတ်နေသည်…':'နောက်ထပ် ရလဒ်များ'}</button>}</>}</div>
 </section>;
}

function highlight(text,query){if(!query)return text;const lower=text.toLocaleLowerCase(),needle=query.toLocaleLowerCase(),parts=[];let from=0,at;while((at=lower.indexOf(needle,from))!==-1){parts.push(text.slice(from,at),<mark key={at}>{text.slice(at,at+query.length)}</mark>);from=at+query.length}parts.push(text.slice(from));return parts}
