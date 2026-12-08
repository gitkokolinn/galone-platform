import {useEffect,useRef} from 'react';
import {MoreVertical,RefreshCw,UserRoundMinus,CheckCircle2,MessageSquareText,Search} from 'lucide-react';
export default function ConversationActions({conversation,mine,busy,onAction,onRefresh,onReplies,onSearch,onModerate}){
 const ref=useRef(null);
 useEffect(()=>{const close=e=>{if(ref.current?.open&&!ref.current.contains(e.target))ref.current.open=false};document.addEventListener('pointerdown',close);return()=>document.removeEventListener('pointerdown',close)},[]);
 const run=fn=>{if(ref.current)ref.current.open=false;fn()};
 return <div className="cs-thread-actions">
  <details className="cs-action-menu" ref={ref} onKeyDown={e=>{if(e.key==='Escape'&&ref.current?.open){e.preventDefault();ref.current.open=false;ref.current.querySelector('summary')?.focus()}}}>
   <summary aria-label="စကားဝိုင်း လုပ်ဆောင်ချက်များ" title="စကားဝိုင်း လုပ်ဆောင်ချက်များ"><MoreVertical size={22}/></summary>
   <div className="cs-action-options" role="group" aria-label="စကားဝိုင်း လုပ်ဆောင်ချက်များ">{conversation&&!conversation.assigned_to&&<button className="cs-claim" type="button" disabled={busy} onClick={()=>run(()=>onAction('claim'))}>ကိုင်တွယ်မည်</button>}
    <button type="button" disabled={!conversation||busy} onClick={()=>run(onSearch)}><Search size={18}/>စကားဝိုင်းအတွင်း ရှာမည်</button>
    <button type="button" disabled={!conversation||busy} onClick={()=>run(onModerate)}>ပရိုဖိုင် / စာပို့ခွင့်</button>
    <button type="button" onClick={()=>run(onRefresh)}><RefreshCw size={18}/>စာများ ပြန်ဖတ်မည်</button>
    {conversation&&(!conversation.assigned_to||mine)&&<button type="button" disabled={busy} onClick={()=>run(onReplies)}><MessageSquareText size={18}/>အမြန်ပြန်စာများ</button>}
    {mine&&<><button type="button" className="cs-assignment-release" aria-label="ကိုင်တွယ်နေမှု ရပ်ရန်" disabled={busy} onClick={()=>run(()=>onAction('release'))}><UserRoundMinus size={18}/><span>ကိုင်တွယ်မှု လွှတ်မည်</span></button><button type="button" className="cs-resolve-action" disabled={busy||conversation.status==='resolved'} onClick={()=>run(()=>onAction('resolve'))}><CheckCircle2 size={18}/><span>ဖြေရှင်းပြီး</span></button></>}
   </div>
  </details>
 </div>;
}
