import { useEffect, useState } from 'react'
import { axiosClient } from '../services/axiosClient'
import { useDispatch, useSelector } from 'react-redux'
import { adminApi } from '../services/adminApi'
const ANIMALS=['ကျား','ဆင်','ငါး','လိပ်','ကြက်','ပုဇွန်']
export default function TestRoundControls({current}){
 const dispatch=useDispatch();const role=useSelector(state=>state.auth.admin?.role)
 const[results,setResults]=useState(['ကျား','ဆင်','ငါး']);const[reason,setReason]=useState('manual');const[busy,setBusy]=useState(false);const[message,setMessage]=useState('');const[staff,setStaff]=useState({events:[],control:{}})
 useEffect(()=>{if(role!=='super_admin')return;let active=true;const load=()=>axiosClient.get('/testing/staff-events').then(response=>{if(active)setStaff(response.data)}).catch(()=>{});load();const timer=setInterval(load,3000);return()=>{active=false;clearInterval(timer)}},[role])
 if(role!=='super_admin')return null
 async function run(action){if(busy)return;setBusy(true);setMessage('');try{
  const endpoint=['restart','finish'].includes(action)?`/testing/${action}`:action==='new'?'/testing/drawings/new':`/testing/drawings/${current.id}/${action}`
  await axiosClient.post(endpoint,action==='settle'?{results}:action==='cancel'?{reason}:{})
  dispatch(adminApi.util.invalidateTags(['Dashboard','Drawing','DrawingBets','UserList']));setStaff((await axiosClient.get('/testing/staff-events')).data);setMessage("ပွဲ အခြေအနေ ပြောင်းပြီးပါပြီ။")
 }catch(error){setMessage(error.response?.data?.detail||error.message)}finally{setBusy(false)}}
 const unfinished=current?.resultOne==='none';const paused=staff.control.mode==='paused';const closing=staff.control.mode==='closing'
 return <section className="rounded-xl border border-amber-600 p-4 flex flex-col gap-3" aria-label="ပွဲထိန်းချုပ်ရန်">
  <p>ပွဲထိန်းချုပ်ရန်</p>
  <div className="flex flex-wrap gap-3">
   <button disabled={busy||unfinished||paused||closing} onClick={()=>run('new')}>ပွဲအသစ်ဖွင့်</button>
   <button disabled={busy||!unfinished||current?.status!=='active'} onClick={()=>run('close')}>လောင်းကြေးပိတ်</button>
   <button disabled={busy||!unfinished||current?.status!=='closed'} onClick={()=>run('start-draw')}>အလုံးစဆွဲမည်</button>
   <button disabled={busy||closing} onClick={()=>run('finish')}>ပြီးဆုံး</button>
   <button disabled={busy||unfinished||closing} onClick={()=>run('restart')}>ပြန်လည်စတင်</button>
  </div>
  <div className="flex flex-wrap gap-3">
   <select aria-label="ပယ်ဖျက်ရသည့် အကြောင်းအရင်း" value={reason} onChange={event=>setReason(event.target.value)} className="bg-slate-900 p-2"><option value="manual">ပုံမှန်ပယ်ဖျက်</option><option value="an_sao">အံစောင်းပယ်ဖျက်</option></select>
   <button disabled={busy||!unfinished} onClick={()=>run('cancel')}>ပွဲဖျက် / ငွေပြန်ပေး</button>
  </div>
  <div className="flex flex-wrap gap-3">{results.map((animal,index)=><select key={index} aria-label={`Result ${index+1}`} value={animal} onChange={event=>setResults(previous=>previous.map((value,j)=>index===j?event.target.value:value))} className="bg-slate-900 p-2">{ANIMALS.map(value=><option key={value}>{value}</option>)}</select>)}<button disabled={busy||!unfinished||current?.status==='active'} onClick={()=>run('settle')}>ရလဒ်ထုတ် / ဆုငွေပေး</button></div>
  <p role="status">{message}</p>
  
 </section>
}
