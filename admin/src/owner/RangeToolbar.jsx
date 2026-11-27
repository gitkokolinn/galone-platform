import {useEffect,useState} from 'react';
import {CalendarDays,RefreshCw} from 'lucide-react';
import {today} from './model';
export default function RangeToolbar({filters,onChange,busy,onRefresh}){
 const[from,setFrom]=useState(filters.from),[to,setTo]=useState(filters.to),[error,setError]=useState(''),[manual,setManual]=useState(false);
 useEffect(()=>{setFrom(filters.from);setTo(filters.to);setError('')},[filters.from,filters.to]);
 const end=today(),shift=n=>new Date(Date.parse(end)-n*86400000).toISOString().slice(0,10);
 const ranges={today:[end,end],yesterday:[shift(1),shift(1)],week:[shift(6),end],month:[end.slice(0,8)+'01',end]};
 const period=Object.entries(ranges).find(([,r])=>r[0]===filters.from&&r[1]===filters.to)?.[0]||'custom';
 const apply=(start,finish)=>{if(!start||!finish||start>finish||finish>today()){setError('စတင်ရက်နှင့် ဆုံးရက်ကို ပြန်စစ်ပေးပါ။');return}setError('');onChange({from:start,to:finish});setManual(false)};
 return <section className="ow-range" aria-label="စာရင်းရက်ရွေးရန်">
  <div className="ow-period-control"><CalendarDays size={17} aria-hidden/><select aria-label="ရက်အပိုင်းအခြား" value={manual?'custom':period} onChange={e=>{if(e.target.value==='custom')setManual(true);else apply(...ranges[e.target.value])}}>{[['today','ယနေ့'],['yesterday','မနေ့က'],['week','နောက်ဆုံး 7 ရက်'],['month','ဒီလ'],['custom','စိတ်ကြိုက်ရက်']].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select><span className="ow-range-date-label">{filters.from===filters.to?filters.from:filters.from+' — '+filters.to}</span><small>မြန်မာစံတော်ချိန်</small></div>
  <button type="button" className="ow-button" aria-expanded={manual} onClick={()=>setManual(v=>!v)}>ရက်သတ်မှတ်ရန်</button>
  {onRefresh&&<button type="button" className="ow-icon-button" aria-label="စာရင်းပြန်ဖတ်ရန်" disabled={busy} onClick={onRefresh}><RefreshCw size={16}/></button>}
  <form className="ow-range-custom" hidden={!manual} onSubmit={e=>{e.preventDefault();apply(from,to)}}><label>စတင်ရက်<input type="date" required max={today()} value={from} onChange={e=>setFrom(e.target.value)}/></label><label>ဆုံးရက်<input type="date" required min={from} max={today()} value={to} onChange={e=>setTo(e.target.value)}/></label><button className="ow-primary" disabled={busy}>ကြည့်မည်</button><button className="ow-button" type="button" onClick={()=>{setManual(false);setError('')}}>ပိတ်မည်</button>{error&&<p role="alert" className="ow-error">{error}</p>}</form>
 </section>
}
