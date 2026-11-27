import {useEffect,useRef,useState} from 'react';
import {useDispatch,useSelector} from 'react-redux';
import {Play,LockKeyhole,Dices,Flag,RotateCcw,Ban,CheckCircle2,RefreshCw} from 'lucide-react';
import {axiosClient} from '../services/axiosClient';
import {adminApi} from '../services/adminApi';
import ConfirmDialog from './ConfirmDialog';
const ANIMALS=['ကျား','ဆင်','ငါး','လိပ်','ကြက်','ပုဇွန်'];
const actions={new:['ပွဲအသစ်ဖွင့်',Play],close:['လောင်းကြေးပိတ်',LockKeyhole],'start-draw':['အလုံးစဆွဲမည်',Dices],finish:['ပြီးဆုံး',Flag],restart:['ပြန်လည်စတင်',RotateCcw],cancel:['ပွဲဖျက် / ငွေပြန်ပေး',Ban],settle:['ရလဒ်ထုတ် / ဆုငွေပေး',CheckCircle2]};
export default function TestRoundControls({current}){
 const dispatch=useDispatch(),role=useSelector(state=>state.auth.admin?.role),flight=useRef(false);
 const[results,setResults]=useState(['ကျား','ဆင်','ငါး']),[reason,setReason]=useState('manual'),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[staff,setStaff]=useState(null),[readError,setReadError]=useState(false),[confirm,setConfirm]=useState(null),[uncertain,setUncertain]=useState(false);
 const context=JSON.stringify([current?.id,current?.status,current?.resultOne,current?.draw_started_at]);
 useEffect(()=>{if(!flight.current)setConfirm(null)},[context]);
 useEffect(()=>{if(role!=='super_admin')return;let active=true,inFlight=false;const load=async()=>{if(inFlight)return;inFlight=true;try{const response=await axiosClient.get('/testing/staff-events');if(active){setStaff(response.data);setReadError(false)}}catch{if(active)setReadError(true)}finally{inFlight=false}};void load();const timer=setInterval(load,3000);return()=>{active=false;clearInterval(timer)}},[role]);
 if(role!=='super_admin')return null;
 const unfinished=current?.resultOne==='none',paused=staff?.control?.mode==='paused',closing=staff?.control?.mode==='closing';
 const disabled=action=>busy||uncertain||!staff||readError||(action==='new'?unfinished||paused||closing:action==='close'?!unfinished||current?.status!=='active':action==='start-draw'?!unfinished||current?.status!=='closed':action==='finish'?closing:action==='restart'?unfinished||closing:action==='cancel'?!unfinished:!unfinished||current?.status==='active');
 async function refresh(){if(flight.current)return;flight.current=true;setBusy(true);try{const[dashboard,events]=await Promise.all([axiosClient.get('/admin/dashboard'),axiosClient.get('/testing/staff-events')]);await dispatch(adminApi.util.upsertQueryData('getDashboard',undefined,dashboard.data));dispatch(adminApi.util.invalidateTags(['Drawing','DrawingBets']));setStaff(events.data);setReadError(false);setUncertain(false);setMessage('လက်ရှိပွဲအခြေအနေကို ပြန်ဖတ်ပြီးပါပြီ။ ဆက်မလုပ်မီ ရလဒ်နှင့် အခြေအနေကို စစ်ပေးပါ။')}catch(error){setReadError(true);setMessage(error.message)}finally{flight.current=false;setBusy(false)}}
 async function run(){if(flight.current||!confirm)return;const intent=confirm;if(intent.context!==context){setConfirm(null);return}flight.current=true;setBusy(true);setMessage('');try{
  const endpoint=['restart','finish'].includes(intent.action)?`/testing/${intent.action}`:intent.action==='new'?'/testing/drawings/new':`/testing/drawings/${intent.roundId}/${intent.action}`;
  await axiosClient.post(endpoint,intent.action==='settle'?{results:intent.results}:intent.action==='cancel'?{reason:intent.reason}:{});
  dispatch(adminApi.util.invalidateTags(['Dashboard','Drawing','DrawingBets','UserList']));setMessage('ပွဲအခြေအနေ ပြောင်းပြီးပါပြီ။');setConfirm(null);
 }catch(error){setMessage(error.response?.data?.detail||error.message);if(!error.response||error.response.status>=500){setUncertain(true);setConfirm(null)}throw error}finally{flight.current=false;setBusy(false)}}
 function choose(action){if(disabled(action))return;setMessage('');setConfirm({action,roundId:current?.id,context,results:[...results],reason})}
 function button(action){const[label,Icon]=actions[action];return <button type="button" className={action==='cancel'?'oc-button owner-round-danger':action==='settle'?'oc-primary':'oc-button'} key={action} disabled={disabled(action)} onClick={()=>choose(action)}><Icon size={16}/>{label}</button>}
 return <section className="owner-round-controls" aria-label="ပွဲထိန်းချုပ်ရန်">
  <p className="ow-note">{current?.id?`ပွဲစဉ် #${current.id} · `:''}လုပ်ဆောင်ချက်နှင့် ရလဒ်ကို ပြန်စစ်ပြီးမှ အတည်ပြုပါ။</p>
  <div className="ow-tabs">{['new','close','start-draw','finish','restart'].map(button)}</div>
  <div className="owner-round-row"><label>ပယ်ဖျက်ရသည့် အကြောင်းအရင်း<select disabled={busy} value={reason} onChange={e=>setReason(e.target.value)}><option value="manual">ပုံမှန်ပယ်ဖျက်</option><option value="an_sao">အံစောင်းပယ်ဖျက်</option></select></label>{button('cancel')}</div>
  <div className="owner-round-row">{results.map((animal,index)=><label key={index}>ရလဒ် {index+1}<select disabled={busy} value={animal} onChange={e=>setResults(previous=>previous.map((value,j)=>index===j?e.target.value:value))}>{ANIMALS.map(value=><option key={value}>{value}</option>)}</select></label>)}{button('settle')}</div>
  {(readError||uncertain)&&<p className="ow-error" role="alert">{uncertain?'ဆောင်ရွက်ပြီး/မပြီး အတည်မပြုနိုင်သေးပါ။ ထပ်မပို့မီ လက်ရှိပွဲအခြေအနေကို ပြန်စစ်ပေးပါ။':'ပွဲထိန်းချုပ်မှုအခြေအနေ ဖတ်မရသေးပါ။ ပြန်ဖတ်ပြီးမှ ဆက်လုပ်နိုင်ပါမည်။'}<button className="oc-button" disabled={busy} onClick={()=>void refresh()}><RefreshCw size={16}/>ပွဲအခြေအနေ ပြန်စစ်မည်</button></p>}
  {message&&!confirm&&!uncertain&&!readError&&<p className={uncertain?'ow-error':'ow-note'} role="status">{message}</p>}
  {confirm&&<ConfirmDialog title={actions[confirm.action][0]+' — အတည်ပြုမလား။'} body={<>{confirm.roundId?`ပွဲစဉ် #${confirm.roundId}။ `:''}{confirm.action==='settle'?`ရလဒ် — ${confirm.results.join('၊ ')}။ ဤရလဒ်အတိုင်း အနိုင်အရှုံးနှင့် ဆုငွေတွက်ပေးပါမည်။`:confirm.action==='cancel'?`${confirm.reason==='an_sao'?'အံစောင်း':'ပုံမှန်'} ပယ်ဖျက်ပြီး ဤပွဲ၏ လောင်းကြေးများကို ပြန်အမ်းပါမည်။`:'ရွေးထားသော လုပ်ဆောင်ချက်ကို ပွဲစဉ်တွင် အသုံးပြုပါမည်။'}{message&&<span className="ow-error" role="alert">{message}</span>}</>} tone={['cancel','settle','finish'].includes(confirm.action)?'coral':'jade'} onConfirm={run} onClose={()=>setConfirm(null)}/>}
 </section>;
}
