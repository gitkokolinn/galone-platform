import {useEffect,useState} from 'react';
import {CalendarDays,RefreshCw} from 'lucide-react';
import {today} from './model';
export default function RangeToolbar({filters,onChange,busy,onRefresh}){
 const[from,setFrom]=useState(filters.from),[to,setTo]=useState(filters.to),[error,setError]=useState('');
 useEffect(()=>{setFrom(filters.from);setTo(filters.to);setError('')},[filters.from,filters.to]);
 const apply=(start,end)=>{if(!start||!end||start>end||end>today()){setError('စတင်ရက်နှင့် ဆုံးရက်ကို ပြန်စစ်ပေးပါ။');return}setError('');onChange({from:start,to:end})};
 const preset=kind=>{const end=today(),shift=n=>new Date(Date.parse(end)-n*86400000).toISOString().slice(0,10);if(kind==='yesterday')return apply(shift(1),shift(1));apply(kind==='month'?end.slice(0,8)+'01':kind==='week'?shift(6):end,end)};
 return <section className="ow-range" aria-label="စာရင်းရက်ရွေးရန်"><div className="ow-presets"><CalendarDays size={17} aria-hidden="true"/>{[['today','ယနေ့'],['yesterday','မနေ့က'],['week','နောက်ဆုံး 7 ရက်'],['month','ဒီလ']].map(([key,label])=><button type="button" key={key} onClick={()=>preset(key)}>{label}</button>)}<small>မြန်မာစံတော်ချိန်</small></div><form onSubmit={e=>{e.preventDefault();apply(from,to)}}><label>စတင်ရက်<input type="date" required max={today()} value={from} onChange={e=>setFrom(e.target.value)}/></label><span aria-hidden="true">—</span><label>ဆုံးရက်<input type="date" required min={from} max={today()} value={to} onChange={e=>setTo(e.target.value)}/></label><button className="ow-primary" disabled={busy}>ကြည့်မည်</button>{onRefresh&&<button type="button" className="ow-button" aria-label="စာရင်းပြန်ဖတ်ရန်" disabled={busy} onClick={onRefresh}><RefreshCw size={16}/><span>ပြန်ဖတ်မည်</span></button>}</form>{error&&<p className="ow-error" role="alert">{error}</p>}</section>;
}
