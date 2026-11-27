import {useEffect,useRef,useState} from 'react';
import {useSelector} from 'react-redux';
import {useLocation,useSearchParams,Link} from 'react-router-dom';
import {selectCurrentAdmin} from '../features/auth/authSlice';
import './workspace.css';
export default function Money(){
 const actor=useSelector(selectCurrentAdmin),location=useLocation(),[search,setSearch]=useSearchParams(),frame=useRef(null),[attempt,setAttempt]=useState(0),[loaded,setLoaded]=useState(false);
 // Retain the initial URL for this frame lifetime: updates from within the
 // workflow must not reload its state or interrupt a confirmation dialog.
 const[initial,setInitial]=useState(()=>{const p=new URLSearchParams(search);if(!p.has('section'))p.set('section',location.pathname==='/alerts'?'alerts':'deposit');p.set('owner','1');return p.toString()});
 useEffect(()=>{function receive(e){if(e.origin!==window.location.origin||e.source!==frame.current?.contentWindow||e.data?.type!=='owner-finance-location'||typeof e.data.search!=='string'||e.data.search.length>4000)return;const p=new URLSearchParams(e.data.search);p.delete('owner');setSearch(p,{replace:true})}window.addEventListener('message',receive);return()=>window.removeEventListener('message',receive)},[setSearch]);
 if(actor?.role!=='super_admin')return <p>အဓိကစီမံခန့်ခွဲသူ ဝင်ခွင့်လိုအပ်ပါသည်။</p>;
 return <div className="ow-page" data-owner-money><div className="ow-page-heading"><p>ငွေသွင်း၊ ငွေထုတ်နှင့် မိတ်ဆက်ခထုတ်တောင်းဆိုချက်များကို စစ်ဆေးဆောင်ရွက်ပါ။</p><Link to="/audit" className="ow-button">လုပ်ဆောင်မှုမှတ်တမ်း</Link><button className="ow-button" onClick={()=>{setLoaded(false);const p=new URLSearchParams(search);p.set('owner','1');setInitial(p.toString());setAttempt(n=>n+1)}}>စာမျက်နှာ ပြန်ဖွင့်မည်</button></div>{!loaded&&<p role="status">ငွေစာရင်းစာမျက်နှာ ဖွင့်နေသည်…</p>}<iframe key={attempt} ref={frame} title="Main admin ငွေစာရင်းလုပ်ငန်းစဉ်" src={'/finance-staff/?'+initial} onLoad={()=>setLoaded(true)} className="ow-finance-frame"/></div>
}
