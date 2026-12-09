import {useEffect,useState} from 'react';
import {outcomeDraft,outcomePatch} from '../../../shared/ownerOutcome';
import {winNames} from './model';
export default function OutcomeFilter({filters,onApply,onDirtyChange,onDraftChange,hideApply=false}){
 const source=JSON.stringify([filters.win_state||'all',filters.net_min??'',filters.net_max??'']);
 const[draft,setDraft]=useState(()=>outcomeDraft(filters)),[error,setError]=useState('');
 useEffect(()=>{setDraft(outcomeDraft(filters));setError('')},[source]);
 const dirty=JSON.stringify(draft)!==JSON.stringify(outcomeDraft(filters));
 useEffect(()=>{onDirtyChange?.(dirty);return()=>onDirtyChange?.(false)},[dirty,onDirtyChange]);
 useEffect(()=>{onDraftChange?.(draft)},[draft,onDraftChange]);
 const change=patch=>{setDraft(v=>({...v,...patch}));setError('')};
 function apply(){try{onApply(outcomePatch(draft));setError('')}catch(e){setError(e.message)}}
 return <section className="ow-outcome-filter" data-owner-outcome-filter><div className="ow-outcome-fields"><label>အနိုင်အရှုံး<select aria-label="အနိုင်အရှုံး" value={draft.state} onChange={e=>change({state:e.target.value,min:'',max:''})}>{Object.entries(winNames).map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></label>{['won','lost'].includes(draft.state)&&<><label>{draft.state==='lost'?'ရှုံးငွေ အနည်းဆုံး':'နိုင်ငွေ အနည်းဆုံး'}<input aria-label={draft.state==='lost'?'ရှုံးငွေ အနည်းဆုံး':'နိုင်ငွေ အနည်းဆုံး'} inputMode="numeric" placeholder="ဥပမာ 10,000" value={draft.min} onChange={e=>change({min:e.target.value})}/></label><label>{draft.state==='lost'?'ရှုံးငွေ အများဆုံး':'နိုင်ငွေ အများဆုံး'}<input aria-label={draft.state==='lost'?'ရှုံးငွေ အများဆုံး':'နိုင်ငွေ အများဆုံး'} inputMode="numeric" placeholder="မကန့်သတ်လျှင် ချန်ထားပါ" value={draft.max} onChange={e=>change({max:e.target.value})}/></label></>}{!hideApply&&<button className="ow-primary" type="button" disabled={!dirty} onClick={apply}>နိုင်ရှုံးပမာဏဖြင့် စစ်မည်</button>}</div><small>ရွေးထားသောရက်အတွင်း ပွဲပြီးဆုံးပြီးနောက် အသားတင်နိုင်ငွေ / ရှုံးငွေကို တွက်ပါသည်။ ပမာဏကို အနုတ်လက္ခဏာမပါဘဲ ဖြည့်ပါ။</small>{error&&<p className="ow-error" role="alert">{error}</p>}{!hideApply&&dirty&&!error&&<p className="ow-note">မသုံးရသေးသော စစ်ထုတ်မှုရှိပါသည်။ “နိုင်ရှုံးပမာဏဖြင့် စစ်မည်” ကို နှိပ်ပေးပါ။</p>}</section>;
}
