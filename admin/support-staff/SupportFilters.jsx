import {useEffect,useRef} from 'react';
import {ChevronDown,Check,X} from 'lucide-react';
export const supportFilters=[['open','လက်ရှိ','open_count'],['unread','မဖတ်ရသေး','unread_conversations'],['unanswered','မဖြေရသေး','unanswered_count'],['unassigned','မကိုင်ရသေး','unassigned_count'],['mine','မိမိကိုင်ထား','mine_count'],['resolved','ဖြေရှင်းပြီး','resolved_count'],['blocked','စာပို့ခွင့်ပိတ်ထား','blocked_count'],['appeals','ပြန်စစ်ရန်တောင်းဆိုမှု','appeals_count'],['muted','အသိပေးချက်ပိတ်ထား','muted_count'],['pinned','အပေါ်တင်ထား','pinned_count'],['follow_up','ပြန်ဖြေရန် မှတ်ထား','follow_up_count'],['account_review','ငွေစာရင်းကန့်သတ်ထား','account_review_count'],['account_banned','အကောင့်ပိတ်ထား','account_banned_count'],['all','အားလုံး','all_count']];
const count=value=>value==null?null:Math.max(0,Math.trunc(Number(value)||0));
function Counter({value}){const n=count(value);return n===null?null:<b className="cs-filter-count">{n>99?'99+':n.toLocaleString('en-US')}</b>}
export default function SupportFilters({filter,counts,onChange}){
 const menu=useRef(null),current=supportFilters.find(([key])=>key===filter)||supportFilters[0],extra=!['open','unread'].includes(filter);
 useEffect(()=>{const close=e=>{if(menu.current?.open&&!menu.current.contains(e.target))menu.current.open=false};document.addEventListener('pointerdown',close);return()=>document.removeEventListener('pointerdown',close)},[]);
 const choose=key=>{if(menu.current)menu.current.open=false;onChange(key)};
 return <div className="cs-filter-workspace"><div className="cs-filters" role="group" aria-label="စကားဝိုင်း အမျိုးအစား">
  {supportFilters.slice(0,2).map(([key,label,field])=><button type="button" key={key} data-support-filter={key} aria-pressed={filter===key} className={filter===key?'active':''} onClick={()=>choose(key)}><span>{label}</span><Counter value={counts?.[field]}/></button>)}
  <details className={'cs-filter-menu '+(extra?'active':'')} ref={menu} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();menu.current.open=false;menu.current.querySelector('summary')?.focus()}}}><summary aria-label="အခြားစကားဝိုင်းများ ရွေးရန်">အခြား<ChevronDown size={15}/></summary><div role="group" aria-label="အခြားစကားဝိုင်းစာရင်းများ">{supportFilters.slice(2).map(([key,label,field])=><button type="button" key={key} data-support-filter={key} aria-pressed={filter===key} onClick={()=>choose(key)}><span>{label}</span><Counter value={counts?.[field]}/>{filter===key&&<Check size={16}/>}</button>)}</div></details>
 </div>{extra&&<div className="cs-current-filter"><span>{current[1]}<Counter value={counts?.[current[2]]}/></span><button type="button" aria-label="လက်ရှိစာရင်း ပြန်ကြည့်ရန်" onClick={()=>choose('open')}><X size={15}/></button></div>}</div>;
}
