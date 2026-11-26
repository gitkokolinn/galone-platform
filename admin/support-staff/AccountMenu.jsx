import {useEffect,useRef} from 'react';
import {CircleUserRound,ChevronDown,LogOut,LoaderCircle} from 'lucide-react';

export default function AccountMenu({support}){
 const menu=useRef(null);
 useEffect(()=>{
  const close=e=>{if(menu.current?.open&&!menu.current.contains(e.target))menu.current.open=false};
  document.addEventListener('pointerdown',close);
  return()=>document.removeEventListener('pointerdown',close);
 },[]);
 return <details ref={menu} className="cs-account-menu" onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();menu.current.open=false;menu.current.querySelector('summary')?.focus()}}}>
  <summary aria-label="ဝန်ထမ်းအကောင့်"><CircleUserRound size={23} aria-hidden="true"/><ChevronDown size={12} aria-hidden="true"/></summary>
  <section className="cs-account-popover" aria-label="ဝန်ထမ်းအကောင့် လုပ်ဆောင်ချက်များ"><strong>{support.session.name}</strong><small>စကားပြော ဝန်ထမ်း</small>
   <button type="button" data-support-logout aria-label={support.loggingOut?'အကောင့်ထွက်နေသည်':'အကောင့်ထွက်ရန်'} aria-busy={support.loggingOut} disabled={support.loggingOut} onClick={support.logout}>{support.loggingOut?<LoaderCircle className="cs-spinning" size={18}/>:<LogOut size={18}/>}<span>{support.loggingOut?'အကောင့်ထွက်နေသည်…':'အကောင့်ထွက်မည်'}</span></button>
  </section>
 </details>;
}
