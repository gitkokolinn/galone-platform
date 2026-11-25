import {useEffect,useRef} from 'react';
import {UserRound,LogOut} from 'lucide-react';
export default function AccountMenu({finance}){
 const ref=useRef(null);
 useEffect(()=>{const close=e=>{const el=ref.current;if(!el?.open)return;if(e.type==='keydown'){if(e.key!=='Escape')return;el.open=false;el.querySelector('summary')?.focus()}else if(!el.contains(e.target))el.open=false};document.addEventListener('pointerdown',close);document.addEventListener('keydown',close);return()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',close)}},[]);
 return <details ref={ref} className="finance-account-menu"><summary aria-label="ဝန်ထမ်းအကောင့် ရွေးချယ်မှုများ"><UserRound size={19}/></summary><div><strong>{finance.session.name}</strong><p>ငွေစာရင်းဝန်ထမ်း</p><button type="button" disabled={finance.loggingOut} onClick={()=>void finance.logout()} aria-label="အကောင့်မှထွက်ရန်"><LogOut size={17}/>{finance.loggingOut?'ထွက်နေသည်…':'အကောင့်မှထွက်ရန်'}</button></div></details>;
}
