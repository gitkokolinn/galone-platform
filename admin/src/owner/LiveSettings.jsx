import {useEffect,useState} from 'react';
import {useSelector} from 'react-redux';
import {useGetSettingsQuery,useUpdateSettingsMutation} from '../services/adminApi';
import QueryError from '../components/QueryError';
import {useToast} from '../lib/useToast';
export default function LiveSettings(){
 const role=useSelector(s=>s.auth.admin?.role),result=useGetSettingsQuery(),[form,setForm]=useState(null),[save,{isLoading:saving}]=useUpdateSettingsMutation(),toast=useToast();
 useEffect(()=>{if(result.data)setForm({video:result.data.video||'',video_status:result.data.video_status||'pause'})},[result.data]);
 const changed=form&&Object.keys(form).filter(k=>String(form[k])!==String(result.data?.[k]|| (k==='video_status'?'pause':'')));
 async function submit(e){e.preventDefault();if(!changed?.length)return;try{await save(Object.fromEntries(changed.map(k=>[k,form[k]]))).unwrap();toast.success('တိုက်ရိုက်ဗီဒီယို သတ်မှတ်ချက် သိမ်းပြီးပါပြီ။')}catch(error){toast.error(error,'သိမ်းမရသေးပါ။')}}
 return <div className="settings-group" data-owner-live-settings>{result.error&&<QueryError error={result.error} retry={result.refetch} busy={result.isFetching}/>} {result.isLoading&&<p role="status">သတ်မှတ်ချက် ဖတ်နေသည်…</p>}{form&&<form onSubmit={submit}><div className="settings-fields"><label>YouTube တိုက်ရိုက်လင့်ခ်<input aria-label="YouTube တိုက်ရိုက်လင့်ခ်" value={form.video} maxLength={500} disabled={role!=='super_admin'||saving} onChange={e=>setForm({...form,video:e.target.value})}/></label><label>ဗီဒီယိုအခြေအနေ<select value={form.video_status} disabled={role!=='super_admin'||saving} onChange={e=>setForm({...form,video_status:e.target.value})}><option value="pause">ရပ်ထားမည်</option><option value="resume">ဖွင့်မည်</option></select></label></div><div className="oc-actions"><button type="button" className="oc-button" disabled={!changed?.length||saving} onClick={()=>setForm({video:result.data.video||'',video_status:result.data.video_status||'pause'})}>မူလအတိုင်း ပြန်ထားမည်</button><button className="oc-primary" disabled={!changed?.length||saving||role!=='super_admin'}>{saving?'သိမ်းနေပါသည်…':'ပြောင်းလဲမှု သိမ်းမည်'}</button></div></form>}</div>
}
