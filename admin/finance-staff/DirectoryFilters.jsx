import {useState} from 'react';
import {X,SlidersHorizontal,RotateCcw,ChevronDown} from 'lucide-react';
import {accountStates,pendingTypes,alertStates,userSorts,riskTypes,reviewStates,riskSorts} from '../../shared/financeDirectory.js';
import {directorySummary,todayMMT} from './financeModel';
import {useResource} from './useFinance';
import {Callout} from './ui';
import './directory.css';

const Options=({values})=>Object.entries(values).map(([value,label])=><option key={value} value={value}>{label}</option>);
export function DirectoryStatus({filters,update}){
 const users=filters.tab==='users';
 return <label className="finance-filter-label">{users?'အကောင့်အခြေအနေ':'စစ်ဆေးမှုအခြေအနေ'}<select value={users?filters.accountState:filters.status} onChange={e=>update(users?{accountState:e.target.value}:{status:e.target.value,...(e.target.value==='open'?{reviewer:'all'}:{})})}><Options values={users?accountStates:reviewStates}/></select></label>;
}
function PlayerFilters({filters,update,onReset,onClose,children}){
 const [moreOpen,setMoreOpen]=useState(()=>!!(filters.from||filters.to||filters.balanceMin!==''||filters.balanceMax!==''||filters.sort!=='newest'));
 const showRisk=filters.alertState==='open'||filters.riskType!=='all';
 return <>
  <div className={'fd-filter-grid fd-primary-filters'+(showRisk?' fd-with-risk':'')}>
   <DirectoryStatus filters={filters} update={update}/>
   <label>စောင့်ဆိုင်းတောင်းဆိုချက်<select value={filters.pendingType} onChange={e=>update({pendingType:e.target.value})}><Options values={pendingTypes}/></select></label>
   <label>စစ်ဆေးရန် သတိပေးချက်<select value={filters.alertState} onChange={e=>update({alertState:e.target.value,...(e.target.value!=='open'?{riskType:'all'}:{})})}><Options values={alertStates}/></select></label>
   {showRisk&&<label className="fd-risk-choice">သတိပေးချက်အမျိုးအစား<select aria-label="သတိပေးချက်အမျိုးအစား" value={filters.riskType} onChange={e=>update({riskType:e.target.value})}><Options values={riskTypes}/></select><small>မစစ်ဆေးရသေးသော အချက်များသာ</small></label>}
  </div>
  <details className="fd-extra-filters" open={moreOpen} onToggle={e=>setMoreOpen(e.currentTarget.open)}>
   <summary>အသေးစိတ် စစ်ထုတ်ရန်<ChevronDown size={17} aria-hidden="true"/></summary>
   <div className="fd-filter-grid fd-extra-grid">{children}</div>
  </details>
  <div className="fd-filter-actions"><button type="button" className="fd-show-all" onClick={()=>{setMoreOpen(false);onReset()}} title="စစ်ထုတ်မှုများကို ဖယ်ပြီး ကစားသူအားလုံး ကြည့်မည်"><RotateCcw size={16} aria-hidden="true"/>ကစားသူအားလုံး</button><button type="button" className="fd-filter-done" onClick={onClose}>ပြီးပြီ</button></div>
 </>;
}
export default function DirectoryFilters({filters,update,advanced,finance,tick,error,onReset,onClearQuery,onClose}){
 const users=filters.tab==='users',options=useResource(finance.request,!users&&advanced?'/directory-options':null,tick),reviewers=options.data?.reviewers||[],chips=directorySummary(filters,reviewers);
 const preset=days=>{if(!days)return update({from:'',to:''});const to=todayMMT(),from=new Date(Date.parse(to+'T00:00:00Z')-(days-1)*86400000).toISOString().slice(0,10);update({from,to})};
 const extraFields=<>
  <label>အစီအစဉ်<select value={filters.sort} onChange={e=>update({sort:e.target.value})}><Options values={users?userSorts:riskSorts}/></select></label>
  {users&&<div className="fd-balance-range"><label>အနည်းဆုံး လက်ကျန်ငွေ<input inputMode="numeric" value={filters.balanceMin} placeholder="0" onChange={e=>update({balanceMin:e.target.value})}/></label><label>အများဆုံး လက်ကျန်ငွေ<input inputMode="numeric" value={filters.balanceMax} placeholder="အကန့်အသတ်မရှိ" onChange={e=>update({balanceMax:e.target.value})}/></label></div>}
  <fieldset className="fd-date-range"><legend>{users?'အကောင့်ဖွင့်သည့်ရက်':'သတိပေးချက် တွေ့ရှိသည့်ရက်'} · မြန်မာစံတော်ချိန်</legend><div className="fd-date-presets">{[[0,'ရက်အားလုံး'],[1,'ယနေ့'],[7,'နောက်ဆုံး 7 ရက်']].map(([days,label])=><button type="button" key={days} onClick={()=>preset(days)}>{label}</button>)}</div><div><label>စတင်ရက်<input type="date" value={filters.from} onChange={e=>update({from:e.target.value})}/></label><label>ဆုံးရက်<input type="date" value={filters.to} onChange={e=>update({to:e.target.value})}/></label></div></fieldset>
 </>;
 return <>
  {advanced&&<div className={'finance-directory-filters'+(users?' fd-user-filter-menu':'')} id="finance-directory-filters" data-directory-filters data-user-directory-filter-menu={users||undefined} onKeyDown={e=>{if(users&&e.key==='Escape'&&!e.nativeEvent.isComposing){e.preventDefault();onClose?.()}}}>
   <div className="fd-filter-heading"><SlidersHorizontal size={17}/><strong>{users?'ကစားသူများကို စစ်ထုတ်ရန်':'သတိပေးချက်များကို စစ်ထုတ်ရန်'}</strong>{!users&&<span>ရွေးထားသော အချက်အားလုံးနှင့် ကိုက်ညီသူများကို ပြပါမည်။</span>}{users&&<button type="button" className="fd-filter-close" aria-label="စစ်ထုတ်မှုများ ပိတ်ရန်" onClick={onClose}><X size={18}/></button>}</div>
   {users?<PlayerFilters filters={filters} update={update} onReset={onReset} onClose={onClose}>{extraFields}</PlayerFilters>:<div className="fd-filter-grid">
    <label>သတိပေးချက်အမျိုးအစား<select value={filters.riskType} onChange={e=>update({riskType:e.target.value})}><Options values={riskTypes}/></select></label><label>စစ်ဆေးသူ<select aria-label="စစ်ဆေးသူ" value={filters.reviewer} disabled={filters.status==='open'} onChange={e=>update({reviewer:e.target.value})}><option value="all">အားလုံး</option><option value="mine">မိမိစစ်ဆေးထားသော စာရင်းသာ</option>{filters.reviewer.startsWith('actor:')&&!reviewers.some(r=>r.value===filters.reviewer)&&<option value={filters.reviewer}>{filters.reviewer.slice(6)}</option>}{reviewers.map(r=><option key={r.value} value={r.value}>{r.label}</option>)}</select><small>{filters.status==='open'?'စစ်ဆေးသူရွေးရန် “စစ်ဆေးပြီး”၊ “ပယ်ထား” သို့မဟုတ် “အားလုံး” ကို ရွေးပါ။':options.loading&&!options.data?'စစ်ဆေးသူစာရင်း ဖတ်နေသည်…':'စစ်ဆေးပြီး သို့မဟုတ် ပယ်ထားသော အချက်များအတွက်'}</small></label>
    {extraFields}
   </div>}
   {!users&&options.error&&<Callout kind="error"><span>စစ်ဆေးသူစာရင်း ဖတ်မရသေးပါ။</span><button onClick={options.refresh}>ပြန်ဖတ်မည်</button></Callout>}
   {!users&&<p className="fd-filter-note">ရက်မရွေးထားလျှင် ရက်ဟောင်းများအပါအဝင် စာရင်းအားလုံးကို စစ်ထုတ်ပေးပါတယ်။</p>}
  </div>}
  {error&&<div className="fd-filter-error" role="alert">{error}</div>}
  {chips.length>0&&<div className="fd-active-filters" aria-label="ရွေးထားသော စစ်ထုတ်မှုများ">{chips.map(item=><button key={item.key} type="button" aria-label={`${item.label} စစ်ထုတ်မှု ဖယ်ရန်`} onClick={()=>{update(item.patch);if(item.key==='query')onClearQuery()}}><span>{item.label} · <strong>{item.value}</strong></span><X size={14}/></button>)}{(!users||!advanced)&&<button className="fd-clear-all" type="button" onClick={onReset}>အားလုံး ဖယ်ရှားမည်</button>}</div>}
 </>;
}
