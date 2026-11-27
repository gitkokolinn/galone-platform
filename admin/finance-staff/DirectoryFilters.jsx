import {X,SlidersHorizontal,Users,AlertTriangle,Clock3,ShieldAlert,LockKeyhole,Check} from 'lucide-react';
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
export default function DirectoryFilters({filters,update,advanced,finance,tick,error,onReset,onClearQuery}){
 const users=filters.tab==='users',options=useResource(finance.request,!users&&advanced?'/directory-options':null,tick),reviewers=options.data?.reviewers||[],chips=directorySummary(filters,reviewers);
 const preset=days=>{if(!days)return update({from:'',to:''});const to=todayMMT(),from=new Date(Date.parse(to+'T00:00:00Z')-(days-1)*86400000).toISOString().slice(0,10);update({from,to})};
 const quick=[
  {key:'alerts',label:'သတိပေးချက်ရှိသူများ',Icon:AlertTriangle,active:filters.alertState==='open',patch:filters.alertState==='open'?{alertState:'all',riskType:'all'}:{alertState:'open'}},
  {key:'pending',label:'စောင့်ဆိုင်းတောင်းဆိုချက်ရှိသူများ',Icon:Clock3,active:filters.pendingType==='any',patch:{pendingType:filters.pendingType==='any'?'all':'any'}},
  {key:'restricted',label:'ငွေစာရင်း ကန့်သတ်ထားသူများ',Icon:ShieldAlert,active:filters.accountState==='restricted',patch:{accountState:filters.accountState==='restricted'?'all':'restricted'}},
  {key:'frozen',label:'အကောင့်ဝင်ခွင့် ပိတ်ထားသူများ',Icon:LockKeyhole,active:filters.accountState==='frozen',patch:{accountState:filters.accountState==='frozen'?'all':'frozen'}}
 ];
 return <>
  {users&&<section className="fd-user-quick-filters" data-user-quick-filters aria-label="ကစားသူ အမြန်စစ်ထုတ်မှု">
   <div className="fd-quick-options"><button type="button" aria-pressed={chips.length===0} onClick={onReset}><Users size={16} aria-hidden="true"/><span>ကစားသူအားလုံး</span><Check className="fd-quick-check" size={14} aria-hidden="true"/></button>{quick.map(({key,label,Icon,active,patch})=><button type="button" key={key} className={key==='alerts'?'fd-quick-alert':''} aria-pressed={active} onClick={()=>update(patch)}><Icon size={16} aria-hidden="true"/><span>{label}</span><Check className="fd-quick-check" size={14} aria-hidden="true"/></button>)}</div>
   <p>အချက်များကို တွဲရွေးနိုင်ပါတယ်။ မစစ်ဆေးရသေးသော သတိပေးချက်များကိုသာ ပြပါမည်။</p>
  </section>}
  {advanced&&<div className="finance-directory-filters" id="finance-directory-filters" data-directory-filters>
   <div className="fd-filter-heading"><SlidersHorizontal size={17}/><strong>{users?'ကစားသူများကို စစ်ထုတ်ရန်':'သတိပေးချက်များကို စစ်ထုတ်ရန်'}</strong><span>ရွေးထားသော အချက်အားလုံးနှင့် ကိုက်ညီသူများကို ပြပါမည်။</span></div>
   <div className="fd-filter-grid">
    {users?<><label>စောင့်ဆိုင်းတောင်းဆိုချက်<select value={filters.pendingType} onChange={e=>update({pendingType:e.target.value})}><Options values={pendingTypes}/></select></label><label>စစ်ဆေးရန် သတိပေးချက်<select value={filters.alertState} onChange={e=>update({alertState:e.target.value,...(e.target.value!=='open'?{riskType:'all'}:{})})}><Options values={alertStates}/></select></label><label>သတိပေးချက်အမျိုးအစား<select value={filters.riskType} onChange={e=>update({riskType:e.target.value,...(e.target.value!=='all'?{alertState:'open'}:{})})}><Options values={riskTypes}/></select></label></>:<><label>သတိပေးချက်အမျိုးအစား<select value={filters.riskType} onChange={e=>update({riskType:e.target.value})}><Options values={riskTypes}/></select></label><label>စစ်ဆေးသူ<select aria-label="စစ်ဆေးသူ" value={filters.reviewer} disabled={filters.status==='open'} onChange={e=>update({reviewer:e.target.value})}><option value="all">အားလုံး</option><option value="mine">မိမိစစ်ဆေးထားသော စာရင်းသာ</option>{filters.reviewer.startsWith('actor:')&&!reviewers.some(r=>r.value===filters.reviewer)&&<option value={filters.reviewer}>{filters.reviewer.slice(6)}</option>}{reviewers.map(r=><option key={r.value} value={r.value}>{r.label}</option>)}</select><small>{filters.status==='open'?'စစ်ဆေးသူရွေးရန် “စစ်ဆေးပြီး”၊ “ပယ်ထား” သို့မဟုတ် “အားလုံး” ကို ရွေးပါ။':options.loading&&!options.data?'စစ်ဆေးသူစာရင်း ဖတ်နေသည်…':'စစ်ဆေးပြီး သို့မဟုတ် ပယ်ထားသော အချက်များအတွက်'}</small></label></>}
    <label>အစီအစဉ်<select value={filters.sort} onChange={e=>update({sort:e.target.value})}><Options values={users?userSorts:riskSorts}/></select></label>
    {users&&<div className="fd-balance-range"><label>အနည်းဆုံး လက်ကျန်ငွေ<input inputMode="numeric" value={filters.balanceMin} placeholder="0" onChange={e=>update({balanceMin:e.target.value})}/></label><label>အများဆုံး လက်ကျန်ငွေ<input inputMode="numeric" value={filters.balanceMax} placeholder="အကန့်အသတ်မရှိ" onChange={e=>update({balanceMax:e.target.value})}/></label></div>}
    <fieldset className="fd-date-range"><legend>{users?'အကောင့်ဖွင့်သည့်ရက်':'သတိပေးချက် တွေ့ရှိသည့်ရက်'} · မြန်မာစံတော်ချိန်</legend><div className="fd-date-presets">{[[0,'ရက်အားလုံး'],[1,'ယနေ့'],[7,'နောက်ဆုံး 7 ရက်']].map(([days,label])=><button type="button" key={days} onClick={()=>preset(days)}>{label}</button>)}</div><div><label>စတင်ရက်<input type="date" value={filters.from} onChange={e=>update({from:e.target.value})}/></label><label>ဆုံးရက်<input type="date" value={filters.to} onChange={e=>update({to:e.target.value})}/></label></div></fieldset>
   </div>
   {!users&&options.error&&<Callout kind="error"><span>စစ်ဆေးသူစာရင်း ဖတ်မရသေးပါ။</span><button onClick={options.refresh}>ပြန်ဖတ်မည်</button></Callout>}
   <p className="fd-filter-note">{users?'လက်ကျန်ငွေကို ဒသမမပါသော ကျပ်ပမာဏဖြင့် စစ်ထုတ်နိုင်ပါတယ်။':'ရက်မရွေးထားလျှင် ရက်ဟောင်းများအပါအဝင် စာရင်းအားလုံးကို စစ်ထုတ်ပေးပါတယ်။'}</p>
  </div>}
  {error&&<div className="fd-filter-error" role="alert">{error}</div>}
  {chips.length>0&&<div className="fd-active-filters" aria-label="ရွေးထားသော စစ်ထုတ်မှုများ">{chips.map(item=><button key={item.key} type="button" aria-label={`${item.label} စစ်ထုတ်မှု ဖယ်ရန်`} onClick={()=>{update(item.patch);if(item.key==='query')onClearQuery()}}><span>{item.label} · <strong>{item.value}</strong></span><X size={14}/></button>)}<button className="fd-clear-all" type="button" onClick={onReset}>အားလုံး ဖယ်ရှားမည်</button></div>}
 </>;
}
