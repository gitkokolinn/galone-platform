import {useState} from 'react';
import {useSelector} from 'react-redux';
import {Bookmark,Trash2} from 'lucide-react';
import ActionMenu from '../components/ActionMenu';
import {readSavedFilters,saveFilters,restoreFilters,removeSavedFilters} from './savedFilters';
const periods={today:'ယနေ့',yesterday:'မနေ့က',week:'နောက်ဆုံး 7 ရက်',month:'ဒီလ',fixed:'သတ်မှတ်ရက်'};
export default function SavedFilters({filters,canSave,onApply}){
 const actor=useSelector(s=>s.auth.admin),id=String(actor?.admin_id??actor?.id),[initial]=useState(()=>{try{return{rows:readSavedFilters(id)}}catch(error){return{rows:[],error:error.message}}}),[rows,setRows]=useState(initial.rows),[name,setName]=useState(''),[error,setError]=useState(initial.error||''),[notice,setNotice]=useState('');
 function run(action){try{action();setError('')}catch(problem){setError(problem.message)}}
 return <ActionMenu filter label="သိမ်းထားသော စစ်ထုတ်မှုများ" count={rows.length}>
  {error&&<p className="ow-error" role="alert">{error}</p>}{notice&&<p className="ow-note" role="status">{notice}</p>}
  <div className="owner-saved-list">{rows.map(row=><div key={row.id}><button type="button" onClick={()=>run(()=>onApply(restoreFilters(row)))}><Bookmark size={15}/><span>{row.name}<small>{periods[row.period]}</small></span></button><button type="button" aria-label={row.name+' စစ်ထုတ်မှု ဖယ်ရှားရန်'} onClick={()=>run(()=>setRows(removeSavedFilters(id,row.id)))}><Trash2 size={15}/></button></div>)}</div>
  {!rows.length&&<p className="ow-note">မကြာခဏသုံးမည့် စစ်ထုတ်မှုကို အမည်ပေးပြီး သိမ်းနိုင်ပါသည်။</p>}
  <label>စစ်ထုတ်မှုအမည်<input maxLength={40} value={name} placeholder="ဥပမာ မနေ့က အရှုံးများသူများ" onChange={e=>setName(e.target.value)}/></label>
  <button className="ow-button" type="button" disabled={!canSave||!name.trim()||!!initial.error} onClick={()=>run(()=>{setRows(saveFilters(id,name,filters));setName('');setNotice('လက်ရှိစစ်ထုတ်မှု သိမ်းပြီးပါပြီ။')})}>လက်ရှိစစ်ထုတ်မှု သိမ်းမည်</button><p className="ow-note">ယနေ့၊ မနေ့က၊ နောက်ဆုံး 7 ရက်နှင့် ဒီလတို့ကို ပြန်သုံးချိန်တွင် ရက်အသစ်အလိုက် တွက်ပေးပါမည်။</p>
 </ActionMenu>;
}
