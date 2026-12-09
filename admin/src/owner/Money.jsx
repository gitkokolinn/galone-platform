import FinancialExceptions from './FinancialExceptions';
import {useEffect,useRef,useState} from 'react';
import {useSelector} from 'react-redux';
import {useLocation,useSearchParams,useNavigate,Link,Navigate} from 'react-router-dom';
import {selectCurrentAdmin} from '../features/auth/authSlice';
import {ownerMoneySections,ownerSectionDestination,ownerUserDestination} from '../../../shared/ownerFinanceNavigation';
import ActionMenu from '../components/ActionMenu';
import './workspace.css';
export default function Money(){
 const actor=useSelector(selectCurrentAdmin),location=useLocation(),navigate=useNavigate(),[search,setSearch]=useSearchParams(),frame=useRef(null),[attempt,setAttempt]=useState(0),[loaded,setLoaded]=useState(false),alertView=location.pathname==='/alerts';
 const legacy=!alertView&&['users','audit','alerts'].includes(search.get('section'))?ownerSectionDestination(search.get('section'),search):null;
 const makeInitial=()=>{const p=new URLSearchParams(search);p.set('section',alertView?'alerts':ownerMoneySections.includes(p.get('section'))?p.get('section'):'deposit');p.set('owner','1');p.set('owner_view',alertView?'alerts':'money');return p.toString()};
 const[initial,setInitial]=useState(makeInitial);
 useEffect(()=>{
  function receive(e){
   if(e.origin!==window.location.origin||e.source!==frame.current?.contentWindow)return;
   const data=e.data;if(!data||typeof data!=='object')return;
   if(data.type==='owner-finance-open-user'){
    const destination=ownerUserDestination(data.userId);if(!destination)return;
    const back=new URLSearchParams(search),request=data.request;
    if(request&&ownerMoneySections.includes(request.type)&&Number.isSafeInteger(Number(request.id))&&Number(request.id)>0){back.set('review_type',request.type);back.set('review_id',String(request.id))}
    navigate(destination,{state:{ownerReturn:location.pathname+(back.size?'?'+back:'')}});return;
   }
   if(data.type==='owner-finance-destination'){
    const destination=ownerSectionDestination(data.section,typeof data.search==='string'?data.search.slice(0,4000):'');if(destination)navigate(destination);return;
   }
   if(data.type!=='owner-finance-location'||typeof data.search!=='string'||data.search.length>4000)return;
   const p=new URLSearchParams(data.search);p.delete('owner');p.delete('owner_view');
   if(alertView?p.get('section')!=='alerts':!ownerMoneySections.includes(p.get('section')))return;
   setSearch(p,{replace:true});
  }
  window.addEventListener('message',receive);return()=>window.removeEventListener('message',receive);
 },[setSearch,navigate,search,location.pathname,alertView]);
 if(actor?.role!=='super_admin')return <p>အဓိကစီမံခန့်ခွဲသူ ဝင်ခွင့်လိုအပ်ပါသည်။</p>;
 if(legacy)return <Navigate replace to={legacy}/>;
 return <div className="ow-page" data-owner-money data-owner-finance-view={alertView?'alerts':'money'}>{alertView&&<FinancialExceptions/>}<div className="ow-embed-tools"><ActionMenu label="စာမျက်နှာရွေးချယ်မှုများ">{!alertView&&<Link to="/settings#deposit-receivers">ငွေလက်ခံအကောင့် သတ်မှတ်ရန်</Link>}<button type="button" onClick={()=>{setLoaded(false);setInitial(makeInitial());setAttempt(n=>n+1)}}>စာမျက်နှာ ပြန်ဖွင့်မည်</button></ActionMenu></div>{!loaded&&<p role="status">စာမျက်နှာ ဖွင့်နေသည်…</p>}<iframe key={attempt} ref={frame} title={alertView?'Main admin သတိပေးချက်များ':'Main admin ငွေစာရင်းလုပ်ငန်းစဉ်'} src={'/finance-staff/?'+initial} onLoad={()=>setLoaded(true)} className="ow-finance-frame"/></div>
}
