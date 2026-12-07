import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {axiosClient} from '../services/axiosClient';
import QueryError from '../components/QueryError';
import {ledgerTime} from '../lib/format';
import './welcomeProtection.css';
const outcomes={all:'အားလုံး',allow:'ခွင့်ပြုပြီး',challenge:'လုံခြုံရေး ထပ်စစ်ခိုင်း',deny:'ဆုကြေးထပ်ယူခွင့် မပြု',cooldown:'ယာယီစောင့်ခိုင်း'};
const reasons={same_account_reward:'အကောင့်သစ်ဆုကြေး ရရှိပြီးသားအကောင့်',signed_browser_reward:'ဆုကြေးရရှိပြီးသား browser မှတ်တမ်း',missing_hints:'Browser အချက်အလက် မပြည့်စုံ',network_velocity:'အင်တာနက်ချိတ်ဆက်မှုတစ်ခုမှ အကောင့်ဖွင့်မှုများ',similar_browser_network:'အင်တာနက်နှင့် browser လက္ခဏာ ဆင်တူမှု',request_velocity:'အချိန်တိုအတွင်း တောင်းဆိုမှုများ',verification_required:'လုံခြုံရေးကုဒ် ထည့်ရန်လိုအပ်'};
export default function WelcomeProtectionLog(){
 const[open,setOpen]=useState(false),[outcome,setOutcome]=useState('all'),[page,setPage]=useState(1),[tick,setTick]=useState(0),[data,setData]=useState(null),[error,setError]=useState(null);
 useEffect(()=>{if(!open)return;const controller=new AbortController();setData(null);setError(null);axiosClient.get('/admin/welcome-protection',{params:{outcome,page},signal:controller.signal}).then(r=>setData(r.data)).catch(e=>{if(!controller.signal.aborted)setError(e)});return()=>controller.abort()},[open,outcome,page,tick]);
 return <details className="welcome-guard-log" data-welcome-protection-log onToggle={e=>setOpen(e.currentTarget.open)}><summary>လက်ဆောင်ငွေ အလိုအလျောက်စစ်ဆေးမှု မှတ်တမ်း</summary>
  {open&&<><p className="ow-note">IP သို့မဟုတ် ဖုန်းလက္ခဏာ ဆင်တူရုံဖြင့် bonus မပိတ်ပါ။ လုံခြုံရေးကုဒ်ဖြင့် ဆက်လုပ်နိုင်ပြီး ပြန်လည်စစ်ဆေးရန် တောင်းဆိုသည့်အမှုကိုသာ ဝန်ထမ်းက စစ်ပေးရန်လိုပါသည်။</p><div className="ow-toolbar"><label>ဆုံးဖြတ်ချက်<select value={outcome} onChange={e=>{setOutcome(e.target.value);setPage(1)}}>{Object.entries(outcomes).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><button className="ow-button" onClick={()=>setTick(t=>t+1)}>ပြန်ဖတ်မည်</button></div>
   {error?<QueryError error={error} retry={()=>setTick(t=>t+1)}/>:!data?<p role="status">မှတ်တမ်း ဖတ်နေပါသည်…</p>:<><div className="ow-table-wrap"><table className="ow-table"><thead><tr><th>အချိန်</th><th>ကစားသူ</th><th>လုပ်ဆောင်မှု</th><th>ဆုံးဖြတ်ချက် / အကြောင်းရင်း</th><th>ဆက်စပ်အကောင့်</th></tr></thead><tbody>{data.data.map(r=><tr key={r.id}><td>{ledgerTime(r.created_at)}</td><td>{r.user_id?<Link to={'/users/'+r.user_id}>{r.username||'#'+r.user_id}</Link>:'အကောင့်မဖွင့်ရသေး'}</td><td>{r.purpose==='register'?'အကောင့်ဖွင့်ခြင်း':'လက်ဆောင်ငွေ ရယူခြင်း'}</td><td><strong>{outcomes[r.outcome]||r.outcome}</strong>{r.reasons.map(key=><div key={key}>{reasons[key]||'စည်းမျဉ်းအရ စစ်ဆေးခြင်း'}</div>)}</td><td>{r.related_users.length?r.related_users.map(id=><Link key={id} to={'/users/'+id} className="ow-account-link">#{id} </Link>):'—'}</td></tr>)}</tbody></table>{!data.data.length&&<p className="ow-note">ကိုက်ညီသော မှတ်တမ်း မရှိသေးပါ။</p>}</div><div className="ow-toolbar"><button className="ow-button" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>ရှေ့စာမျက်နှာ</button><span>{page} / {data.total_pages} · {data.total} ခု</span><button className="ow-button" disabled={page>=data.total_pages} onClick={()=>setPage(p=>p+1)}>နောက်စာမျက်နှာ</button></div></>}
  </>}
 </details>;
}
