import {useEffect,useState} from 'react';
import {Bookmark,RefreshCw} from 'lucide-react';
export default function SavedShortcuts({support,query,language,onUse}){
 const[state,setState]=useState({needle:null,rows:null,error:''}),[attempt,setAttempt]=useState(0),needle=query.slice(1).toLowerCase();
 useEffect(()=>{
  const abort=new AbortController(),timer=setTimeout(()=>{
   const params=new URLSearchParams({shortcut_prefix:needle,page_size:'6'});
   support.request('/saved-messages?'+params,{signal:abort.signal}).then(data=>{if(!abort.signal.aborted)setState({needle,rows:data.messages,error:''})}).catch(error=>{if(!abort.signal.aborted)setState({needle,rows:null,error:error.message})});
  },150);
  return()=>{clearTimeout(timer);abort.abort()};
 },[support.session.id,support.request,needle,attempt]);
 const current=state.needle===needle,rows=current?state.rows:null,error=current?state.error:'',matches=rows?.filter(row=>row.shortcut&&row.shortcut.toLowerCase().startsWith(needle)).slice(0,6);
 return <section className="cs-saved-shortcuts" aria-label="အတိုကောက် ပြန်စာများ"><strong><Bookmark size={16}/>သိမ်းထားသော အမြန်ပြန်စာ</strong>{error?<p role="alert">{error}<button type="button" onClick={()=>setAttempt(n=>n+1)}><RefreshCw size={16}/>ပြန်ဖတ်မည်</button></p>:!rows?<p role="status">အမြန်ပြန်စာ ဖတ်နေသည်…</p>:!matches.length?<p>ကိုက်ညီသော အတိုကောက် မရှိပါ။</p>:matches.map(row=><button type="button" key={row.id} onClick={()=>{onUse(row);void support.request('/saved-messages/'+row.id+'/use',{method:'POST',body:{operation_id:crypto.randomUUID()}}).catch(()=>{})}}><b>/{row.shortcut}</b><span>{row.title}</span><small>{language==='ch'?(row.body_ch||row.body_my):(row.body_my||row.body_ch)}</small></button>)}</section>;
}
