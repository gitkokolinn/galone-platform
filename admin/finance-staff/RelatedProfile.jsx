import useScrollLock from '../shared/useScrollLock';
import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,UserRound,History,RefreshCw} from 'lucide-react';
import PlayerOverview from './PlayerOverview';
import PlayerHistory from '../shared/PlayerHistory';
import './relatedAccounts.css';
// Read-only use of the same profile/history components. The warning, inspector
// and original profile remain mounted underneath, retaining their exact state.
export default function RelatedProfile({userId,finance,onClose,onFullProfile}){
 const ref=useRef(null),[data,setData]=useState(null),[error,setError]=useState(''),[attempt,setAttempt]=useState(0),[tab,setTab]=useState('overview');
 useEffect(()=>{ref.current?.showModal();return()=>ref.current?.close()},[]);
 useEffect(()=>{const abort=new AbortController();setError('');setData(null);void finance.request('/users/'+userId,{signal:abort.signal}).then(d=>{if(!abort.signal.aborted){if(Number(d?.user?.user_id)!==Number(userId))throw Error('အကောင့်အချက်အလက်ကို အတည်မပြုနိုင်သေးပါ။ ပြန်ဖတ်ပေးပါ။');setData(d)}}).catch(e=>{if(!abort.signal.aborted)setError(e.message)});return()=>abort.abort()},[userId,attempt,finance.request]);
 useScrollLock();
 const user=Number(data?.user?.user_id)===Number(userId)?data.user:null;return <dialog className="related-profile-dialog" ref={ref} aria-label="ဆက်စပ်အကောင့်အချက်အလက်" onCancel={e=>{e.preventDefault();e.stopPropagation();onClose()}}><header><div><span>ဆက်စပ်အကောင့်</span><h2>{user?.username||'#'+userId}</h2><p>အကောင့် #{userId}</p></div><button type="button" onClick={onClose}><ArrowLeft size={18}/>သတိပေးချက်သို့ ပြန်သွားမည်</button></header><div className="related-profile-body">{error&&<div role="alert" className="callout error">{error}<button type="button" onClick={()=>setAttempt(n=>n+1)}><RefreshCw size={17}/>ပြန်ဖတ်မည်</button></div>}{!data&&!error&&<p role="status">အကောင့်အချက်အလက် ဖတ်နေသည်…</p>}{user&&<><div className="related-profile-tabs" role="tablist" aria-label="ဆက်စပ်အကောင့် ကြည့်ရန်"><button type="button" role="tab" aria-selected={tab==='overview'} onClick={()=>setTab('overview')}><UserRound size={17}/>အချက်အလက်</button><button type="button" role="tab" aria-selected={tab==='history'} onClick={()=>setTab('history')}><History size={17}/>မှတ်တမ်း / အသုံးပြုစက်များ</button></div><div hidden={tab!=='overview'}><PlayerOverview user={user} readOnly/></div><div hidden={tab!=='history'}>{tab==='history'&&<PlayerHistory userId={userId} base={'/users/'+userId+'/history'} load={finance.request} view="finance"/>}</div>{onFullProfile&&<button type="button" className="primary related-full-profile" onClick={()=>{onClose();onFullProfile(userId)}}>အကောင့်လုပ်ဆောင်ချက်များ ဖွင့်မည်</button>}</>}</div></dialog>;
}
