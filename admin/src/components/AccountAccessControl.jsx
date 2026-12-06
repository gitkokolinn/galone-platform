import {useEffect,useRef,useState} from 'react';import {axiosClient} from '../services/axiosClient';
import DialogSurface from './DialogSurface';import QueryError from './QueryError';import {ledgerTime} from '../lib/format';
export default function AccountAccessControl({id,onClose,onChanged}){
 const[data,setData]=useState(null),[error,setError]=useState(null),[busy,setBusy]=useState(false),[reason,setReason]=useState(''),[note,setNote]=useState(''),[my,setMy]=useState(''),[ch,setCh]=useState(''),[devices,setDevices]=useState([]),[ips,setIps]=useState([]),[tick,setTick]=useState(0),[rule,setRule]=useState(null);
 const pending=useRef(null),flight=useRef(false);useEffect(()=>{const c=new AbortController();setError(null);setData(null);axiosClient.get(`/admin/users/${id}/access`,{signal:c.signal}).then(r=>setData(r.data)).catch(e=>{if(!c.signal.aborted)setError(e)});return()=>c.abort()},[id,tick]);
 const active=data?.access_ban?.active,selected=data?.reasons?.[reason],toggle=(setter,value)=>setter(old=>old.includes(value)?old.filter(x=>x!==value):[...old,value]);
 async function submit(e){e.preventDefault();if(flight.current||!data)return;flight.current=true;setBusy(true);setError(null);
  if(!pending.current)pending.current={path:rule?`/admin/registration-rules/${rule.id}/release`:`/admin/users/${id}/access`,body:{client_request_id:crypto.randomUUID(),expected_version:rule?Number(rule.version):data.access_ban.version,note,...(!rule?{active:!active,reason_code:reason,reason_my:my,reason_ch:ch,device_ids:active?[]:devices,ips:active?[]:ips}:{})}};
  try{await axiosClient.post(pending.current.path,pending.current.body);pending.current=null;setRule(null);setNote('');setTick(t=>t+1);onChanged?.();if(!rule)onClose()}catch(e){if([400,403,404,409,422].includes(e.response?.status))pending.current=null;setError(e)}finally{flight.current=false;setBusy(false)}
 }
 return <DialogSurface label="အသုံးပြုခွင့်နှင့် အကောင့်ဖွင့်ခွင့် စီမံရန်" busy={busy} onClose={onClose}><form onSubmit={submit} className="access-control-form" data-owner-access-control>
  <header><h2>{rule?'စက် / IP အကောင့်ဖွင့်ခွင့် စည်းမျဉ်း ဖြုတ်ရန်':active?'အသုံးပြုခွင့် ကန့်သတ်မှု ပြန်ဖြေရန်':'အသုံးပြုခွင့် ကန့်သတ်ရန်'}</h2><button type="button" className="oc-button" disabled={busy} onClick={onClose}>ပိတ်မည်</button></header>
  {error&&<QueryError error={error} retry={()=>setTick(t=>t+1)} busy={busy}/>}
  {!data?<p role="status">အခြေအနေ ဖတ်နေပါသည်…</p>:<>
   <p className="ow-note">အကောင့်ဝင်ထားမှု ဆက်ရှိမည်။ ကစားခြင်း၊ ငွေသွင်း/ထုတ်တောင်းဆိုခြင်းနှင့် ဆုကြေးရယူခြင်းကို တားမည်။ ဖောက်သည်ဝန်ဆောင်မှုနှင့် ကိုယ်ပိုင်မှတ်တမ်းကို ဆက်ကြည့်နိုင်မည်။</p>
   <fieldset disabled={busy||!!pending.current}>
    {!active&&!rule&&<><label>ကန့်သတ်အကြောင်းရင်း<select required value={reason} onChange={e=>setReason(e.target.value)}><option value="">အကြောင်းရင်း ရွေးပေးပါ</option>{Object.entries(data.reasons).map(([key,r])=><option value={key} key={key}>{r.label}</option>)}</select></label>
     {reason==='custom'?<><label>ကစားသူမြင်ရမည့်စာ · မြန်မာ<textarea required maxLength={1000} value={my} onChange={e=>setMy(e.target.value)}/></label><label>ကစားသူမြင်ရမည့်စာ · တရုတ်<textarea required maxLength={1000} value={ch} onChange={e=>setCh(e.target.value)}/></label></>:selected&&<div className="ow-note" data-access-reason-preview><strong>ကစားသူထံ ပြမည့်စာ</strong><p lang="my">{selected.my}</p><p lang="zh">{selected.ch}</p></div>}
     <details><summary>စက် / IP မှ အကောင့်သစ်ဖွင့်ခွင့်ပါ စစ်ဆေးခိုင်းမည်</summary><p>ရွေးထားသောစက် သို့မဟုတ် IP မှ အကောင့်အသစ်ဖွင့်ရာတွင် Admin ခွင့်ပြုချက် လိုအပ်မည်။ တူညီသော IP သည် လူတစ်ယောက်တည်းဖြစ်ကြောင်း သက်သေမဟုတ်ပါ။</p>
      {!data.devices.length&&<p>ရွေးချယ်ရန် စက် / IP မှတ်တမ်း မရှိသေးပါ။</p>}
      {data.devices.map(d=><div className="access-device" key={d.id}><label><input type="checkbox" checked={devices.includes(Number(d.id))} onChange={()=>toggle(setDevices,Number(d.id))}/><span>{d.os} · {d.browser} · {ledgerTime(d.last_seen_at)}<small>တူညီသော browser မှတ်တမ်းရှိ အကောင့် {d.same_device_accounts} ခု</small></span></label></div>)}
      {[...new Set(data.devices.flatMap(d=>[d.first_ip,d.last_ip]).filter(Boolean))].map(ip=><label className="access-device" key={ip}><input type="checkbox" checked={ips.includes(ip)} onChange={()=>toggle(setIps,ip)}/><span>IP · {ip}</span></label>)}
      <p className="muted">စက်မှတ်တမ်းသည် browser cookie အခြေခံဖြစ်သည်။ Browser ပြောင်းခြင်းနှင့် IP ပြောင်းခြင်းတွင် အထောက်အထား ပြောင်းနိုင်ပါသည်။</p>
     </details></>}
    {active&&!rule&&<div className="ow-note"><p>{data.access_ban.my}</p><p>ကန့်သတ်ချိန် · {ledgerTime(data.access_ban.at)}</p><p>ဤအကောင့်ကို ပြန်ဖြေခြင်းက စက် / IP စည်းမျဉ်းနှင့် ငွေစာရင်းကန့်သတ်မှုကို အလိုအလျောက် မဖြုတ်ပါ။</p></div>}
    {rule&&<p>ရွေးထားသော {rule.subject_type==='ip'?'IP':'စက်'} အတွက် အကောင့်သစ်ဖွင့်ခွင့် စစ်ဆေးခိုင်းသည့် စည်းမျဉ်းကို ဖြုတ်ပါမည်။</p>}
    <label>Admin အတွင်းရေး စစ်ဆေးတွေ့ရှိချက် / အကြောင်းရင်း<textarea required maxLength={1000} value={note} onChange={e=>setNote(e.target.value)}/></label>
   </fieldset>
   <footer><button className="oc-button" type="submit" disabled={busy||!note.trim()||(!active&&!rule&&!reason)}>{busy?'ဆောင်ရွက်နေသည်…':pending.current?'မူလလုပ်ဆောင်ချက် ပြန်စစ်ပြီး ဆောင်ရွက်မည်':rule?'စည်းမျဉ်းဖြုတ်ရန် အတည်ပြုမည်':active?'အသုံးပြုခွင့် ပြန်ဖွင့်မည်':'ကန့်သတ်ရန် အတည်ပြုမည်'}</button></footer>
   {!rule&&<details><summary>ဤအကောင့်နှင့်ဆက်စပ်သော စက် / IP စည်းမျဉ်းများ ({data.rules.filter(r=>Number(r.active)).length})</summary>{data.rules.map(r=><div className="access-device" key={r.id}><span>{r.subject_type==='ip'?r.subject_value:'စက်မှတ်တမ်း #'+r.id} · {Number(r.active)?'စစ်ဆေးခွင့် လိုအပ်':'ဖြုတ်ထားပြီး'}</span>{Number(r.active)>0&&<button className="oc-button" type="button" disabled={busy||!!pending.current} onClick={()=>{setRule(r);setNote('')}}>စည်းမျဉ်းဖြုတ်မည်</button>}</div>)}</details>}
  </>}
 </form></DialogSurface>;
}
