import {useEffect,useState} from 'react';
import {useSelector} from 'react-redux';
import {useGetSettingsQuery,useUpdateSettingsMutation} from '../services/adminApi';
import QueryError from '../components/QueryError';
import {useToast} from '../lib/useToast';
const snapshot=data=>({video:data.video||'',video_status:data.video_status||'pause'});
export default function LiveSettings(){
 const role=useSelector(s=>s.auth.admin?.role),result=useGetSettingsQuery(),[draft,setDraft]=useState({form:null,baseline:null,external:false}),[busy,setBusy]=useState(false),[save]=useUpdateSettingsMutation(),toast=useToast();
 const {form,external}=draft;
 useEffect(()=>{if(!result.currentData)return;const next=snapshot(result.currentData);setDraft(previous=>{
  if(!previous.form)return {form:next,baseline:next,external:false};
  const merged={...next};let conflict=previous.external;
  for(const key of Object.keys(next))if(previous.form[key]!==previous.baseline[key]){merged[key]=previous.form[key];if(next[key]!==previous.baseline[key]&&next[key]!==previous.form[key])conflict=true}
  return {form:merged,baseline:next,external:conflict};
 })},[result.currentData]);
 const changed=form?Object.keys(form).filter(key=>form[key]!==draft.baseline[key]):[];
 const edit=patch=>setDraft(previous=>({...previous,form:{...previous.form,...patch}}));
 async function submit(e){e.preventDefault();if(!changed.length||busy||result.error)return;const body=Object.fromEntries(changed.map(key=>[key,form[key]]));setBusy(true);try{
  await save(body).unwrap();setDraft(previous=>({...previous,baseline:{...previous.baseline,...body},external:false}));
  // Mark the submitted values clean before accepting the normalized server link.
  try{const data=await result.refetch().unwrap();const next=snapshot(data);setDraft({form:next,baseline:next,external:false})}catch{/* The read error remains actionable in QueryError. */}
  toast.success('တိုက်ရိုက်ဗီဒီယို သတ်မှတ်ချက် သိမ်းပြီးပါပြီ။');
 }catch(error){toast.error(error,'သိမ်းမရသေးပါ။')}finally{setBusy(false)}}
 return <div className="settings-group" data-owner-live-settings>
  {result.error&&<QueryError error={result.error} retry={result.refetch} busy={result.isFetching}/>} {result.isLoading&&<p role="status">သတ်မှတ်ချက် ဖတ်နေသည်…</p>}
  {external&&<p className="ow-error" role="status">အခြားနေရာမှ သတ်မှတ်ချက် ပြောင်းလဲထားပါသည်။ ရိုက်ထားသောအချက်အလက်ကို ဆက်ထိန်းထားပါတယ်။ မသိမ်းမီ ပြန်စစ်ပေးပါ။</p>}
  {form&&<form onSubmit={submit}><div className="settings-fields"><label>YouTube တိုက်ရိုက်လင့်ခ်<input aria-label="YouTube တိုက်ရိုက်လင့်ခ်" value={form.video} maxLength={500} disabled={role!=='super_admin'||busy} onChange={e=>edit({video:e.target.value})}/></label><label>ဗီဒီယိုအခြေအနေ<select value={form.video_status} disabled={role!=='super_admin'||busy} onChange={e=>edit({video_status:e.target.value})}><option value="pause">ရပ်ထားမည်</option><option value="resume">ဖွင့်မည်</option></select></label></div><div className="oc-actions"><button type="button" className="oc-button" disabled={!changed.length||busy} onClick={()=>setDraft(previous=>({...previous,form:{...previous.baseline},external:false}))}>မူလအတိုင်း ပြန်ထားမည်</button><button className="oc-primary" disabled={!changed.length||busy||!!result.error||role!=='super_admin'}>{busy?'သိမ်းနေပါသည်…':'ပြောင်းလဲမှု သိမ်းမည်'}</button></div></form>}
 </div>;
}
