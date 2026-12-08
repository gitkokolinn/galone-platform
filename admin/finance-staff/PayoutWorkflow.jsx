import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Check,ImagePlus,ShieldCheck} from 'lucide-react';
import {Callout,CopyText,money,method,amountOf} from './ui';
import './payoutWorkflow.css';
import {mergePayoutDetail,cancellationBlock} from './financeModel';
import PayoutReceipt from './PayoutReceipt';

// Durable action IDs survive a refresh while switching to a payment app.
const read=k=>{try{return JSON.parse(sessionStorage.getItem(k)||'null')}catch{return null}};
const save=(k,v)=>{try{v?sessionStorage.setItem(k,JSON.stringify(v)):sessionStorage.removeItem(k);return true}catch{return false}};
export default function PayoutWorkflow({data,finance,type,id,canAct,onChanged,onOther,onRisk}){
 const[detail,setDetail]=useState(data),[busy,setBusy]=useState(''),[error,setError]=useState(''),[riskChecked,setRiskChecked]=useState(false),[amount,setAmount]=useState(''),[file,setFile]=useState(null),[preview,setPreview]=useState('');
 const key=`galone-payout-intent:${finance.session.actor}:${type}:${id}`,[intent,setIntent]=useState(()=>read(key));
 const flight=useRef(false),alive=useRef(true),root=useRef(null);const[footer,setFooter]=useState(null);
 useEffect(()=>{setFooter(root.current?.closest('.shared-inspector')?.querySelector('[data-payout-footer]')||null)},[]);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[]);
 useEffect(()=>{setDetail(old=>mergePayoutDetail(old,data))},[data]);
 useEffect(()=>{if(!file){setPreview('');return}const url=URL.createObjectURL(file);setPreview(url);return()=>URL.revokeObjectURL(url)},[file]);
 const r=detail.request,work=detail.payout_work,receipt=detail.payout_receipt,reported=!!receipt?.reported,mine=work?.mine===true;
 const risks=detail.risks?.some(x=>x.review_status==='open'),large=Number(r.amount)>=(finance.config?.large_amount||500000);
 useEffect(()=>setRiskChecked(false),[JSON.stringify(detail.risks?.filter(x=>x.review_status==='open').map(x=>[x.id,x.review_version,x.evidence_fingerprint]))]);
 const otherStaff=!!r.claimed_by&&r.claimed_by!==finance.session.actor;
 const cancelBlocked=cancellationBlock(detail,finance.session.actor);
 const blocked=!!(otherStaff||r.access_banned||r.is_frozen||r.account_restricted||r.on_hold||r.review_class||r.pending_edit_amount!=null||detail.eligibility?.ok===false);
 const recording=mine&&!reported;const ready=canAct&&!busy&&(recording||!blocked)&&(recording||!risks||riskChecked);
 async function canonical(){const d=await finance.request(`/requests/${type}/${id}`);if(alive.current)setDetail(old=>mergePayoutDetail(old,d));onChanged();return d}
 useEffect(()=>{const resume=()=>{if(document.visibilityState==='visible')void canonical().catch(()=>{})};window.addEventListener('focus',resume);document.addEventListener('visibilitychange',resume);return()=>{window.removeEventListener('focus',resume);document.removeEventListener('visibilitychange',resume)}},[type,id,finance.request]);
 async function settle(saved){
  const op=await finance.request('/operations/'+saved.body.operation_id),d=await canonical();
  const reached=op.found&&op.action===saved.kind&&op.target_type===type&&op.target_id===Number(id)||saved.kind==='prepare'&&d.payout_work?.mine||saved.kind==='report-transfer'&&d.payout_work?.mine&&d.payout_receipt?.reported||saved.kind==='complete'&&d.request.status==='completed';
  if(reached){save(key,null);if(alive.current){setIntent(null);setError('')}return true}return false;
 }
 async function perform(kind){
  if(flight.current||!ready)return;flight.current=true;setBusy(kind);setError('');
  let saved=intent;
  try{
   if(saved&&saved.kind!==kind){if(!await settle(saved))throw Error('မူလလုပ်ဆောင်ချက် ပြီးပြီး/မပြီးကို အရင်ပြန်စစ်ပေးပါ။');saved=null}
   if(!saved){saved={kind,body:{operation_id:crypto.randomUUID(),review_token:detail.review_token,bank_checked:true,risk_checked:!!riskChecked,...(kind==='prepare'&&large?{amount:amountOf(amount)}:{})}};if(!save(key,saved))throw Error('ဤ browser တွင် လုပ်ဆောင်ချက်အမှတ် သိမ်းမရသေးပါ။ ငွေမလွှဲဘဲ browser သတ်မှတ်ချက်ကို စစ်ပေးပါ။');setIntent(saved)}
   await finance.request(`/requests/${type}/${id}/${kind}`,{method:'POST',body:saved.body});save(key,null);if(alive.current)setIntent(null);await canonical();
  }catch(e){
   if(e.status&&e.status<500&&![408,429].includes(e.status)){save(key,null);if(alive.current)setIntent(null);try{await canonical()}catch{}if(alive.current)setError(e.message)}
   else{let found=false;if(saved)try{found=await settle(saved)}catch{}if(!found&&alive.current)setError('လုပ်ဆောင်ချက် ပြီးပြီး/မပြီးကို အတည်မပြုနိုင်သေးပါ။ ငွေထပ်မလွှဲဘဲ အခြေအနေပြန်စစ်ပေးပါ။ '+e.message)}
  }finally{flight.current=false;if(alive.current)setBusy('')}
 }
 async function finish(){
  if(flight.current||!ready||!mine||!reported||!file&&!receipt?.id)return;
  if(file){flight.current=true;setBusy('upload');setError('');try{const body=new FormData();body.set('file',file);await finance.request(`/requests/${type}/${id}/receipt`,{method:'POST',body});const d=await canonical();if(!d.payout_receipt?.id)throw Error('ပြေစာသိမ်းပြီးကြောင်း မရသေးပါ။');if(alive.current)setFile(null)}catch(e){if(alive.current)setError('ငွေထပ်မလွှဲပါနှင့်။ ပြေစာကိုသာ ပြန်တင်ပေးပါ။ '+e.message);return}finally{flight.current=false;if(alive.current)setBusy('')}}
  await perform('complete');
 }
 async function check(){if(flight.current)return;flight.current=true;setBusy('check');try{if(intent&&!await settle(intent))setError('မူလအဆင့် အတည်မပြုရသေးပါ။ မူလလုပ်ဆောင်ချက်ကိုသာ ပြန်ပို့နိုင်ပါသည်။');else if(!intent)await canonical()}catch(e){setError(e.message)}finally{flight.current=false;if(alive.current)setBusy('')}}
 function select(e){const f=e.target.files?.[0];if(!f)return;if(f.size>5*1024*1024||!/^image\/(jpeg|png|webp)$/.test(f.type)){setError('5 MB အောက် JPG၊ PNG သို့မဟုတ် WebP ပြေစာပုံ ရွေးပေးပါ။');e.target.value='';return}setFile(f);setError('')}
 if(r.status!=='pending')return <p className="payout-transferred" role="status">{r.status==='completed'?'ငွေထုတ် အပြီးသတ်ပြီးပါပြီ။':'ဤတောင်းဆိုချက် ပယ်ဖျက်ပြီးပါပြီ။'}</p>;
 return <section ref={root} className="payout-flow" data-payout-workflow>
  <div className="payout-payee"><span>{method(r.method)} · {r.acc_name}</span><div><strong>{r.acc_number}</strong><CopyText value={r.acc_number}/></div><div><b>{money(r.amount)}</b><CopyText value={String(Number(r.amount))}/></div></div>
  <ol className="payout-steps" aria-label="ငွေထုတ် လုပ်ဆောင်မှုအဆင့်"><li className={work&&!work.legacy?'done':'current'}>1 စစ်ဆေးရန်</li><li className={reported?'done':mine?'current':''}>2 ငွေလွှဲရန်</li><li className={reported?'current':''}>3 ပြေစာပို့ရန်</li></ol>
  {(work&&!mine||otherStaff)?<Callout>{work?.legacy?'ယခင်က ကိုင်တွယ်ထားသော တောင်းဆိုချက်ဖြစ်ပါသည်။ ငွေမထပ်လွှဲဘဲ Main admin ထံ မူလငွေလွှဲကို စစ်ဆေးခိုင်းပါ။':'အခြားစက်မှ ဤတောင်းဆိုချက်ကို ဆောင်ရွက်နေပါသည်။ ငွေထပ်မလွှဲပါနှင့်။ လိုအပ်ပါက Main admin ထံ ဆက်သွယ်ပေးပါ။'}</Callout>:reported?<p className="payout-transferred" role="status"><Check size={17}/>ငွေလွှဲပြီး — ပြေစာပို့ရန်သာ ကျန်ပါသည်။ ငွေထပ်မလွှဲပါနှင့်။</p>:mine?<p className="payout-help">ဤစက်မှ ဆောင်ရွက်နေပါသည်။ လက်ခံသူအမည်နှင့် ပမာဏကို ငွေလွှဲအက်ပ်တွင် တိုက်စစ်ပေးပါ။</p>:<p className="payout-help">လက်ခံသူနှင့် ပမာဏကို စစ်ပြီးမှ ဆက်လုပ်ပေးပါ။ ဤခလုတ်က ဘဏ်မှ ငွေအလိုအလျောက် မလွှဲပါ။</p>}
  {blocked&&<Callout>ကန့်သတ်မှု သို့မဟုတ် စစ်ဆေးရန်အချက် ရှိနေသဖြင့် ငွေထုတ်ပေးရန် ဆက်မလုပ်နိုင်သေးပါ။ အောက်တွင် ဆောင်ရွက်နိုင်သည့်အရာများကို ကြည့်ပေးပါ။</Callout>}
  {risks&&<div className="payout-risk"><button type="button" onClick={onRisk}>သတိပေးချက် ကြည့်မည်</button><label><input type="checkbox" checked={riskChecked} disabled={!!busy} onChange={e=>setRiskChecked(e.target.checked)}/>လက်ရှိသတိပေးချက်များကို စစ်ဆေးပြီးပါပြီ</label></div>}
  {large&&!work&&<label className="field">ပမာဏကြီးသဖြင့် တောင်းဆိုပမာဏကို ပြန်ရိုက်စစ်ပေးပါ<input inputMode="numeric" value={amount} disabled={!!busy} onChange={e=>setAmount(e.target.value)}/></label>}
  {reported&&mine&&<div className="payout-attach"><label className="payout-file"><ImagePlus size={20}/>{file?'ပြေစာပုံ ပြောင်းရွေးမည်':receipt?.id?'ပြေစာအသစ်ဖြင့် အစားထိုးမည် (လိုအပ်မှ)':'ပြေစာပုံ ရွေးမည်'}<input type="file" accept=".jpg,.jpeg,.png,.webp" disabled={!!busy} onChange={select}/></label><small>JPG၊ PNG၊ WebP · အများဆုံး 5 MB</small>{preview?<a href={preview} target="_blank" rel="noopener noreferrer" aria-label="ပြေစာပုံ ချဲ့ကြည့်မည်"><img src={preview} alt="အပြီးသတ်မည့် ငွေလွှဲပြေစာ"/></a>:receipt?.id?<p>ပြေစာ သိမ်းထားပြီးပါပြီ။ အပြီးသတ် ဆက်လုပ်နိုင်ပါသည်။</p>:null}</div>}
  {reported&&mine&&receipt?.id&&!preview&&<PayoutReceipt finance={finance} type={type} id={id} receipt={receipt} pending readOnly onChanged={onChanged}/>}
  {intent&&<div className="payout-recovery"><button type="button" disabled={!!busy} onClick={check}>အခြေအနေ ပြန်စစ်မည်</button><button type="button" disabled={!ready||work&&!mine} onClick={()=>perform(intent.kind)}>မူလလုပ်ဆောင်ချက် ပြန်ပို့မည်</button></div>}
  {footer&&createPortal(<div className="payout-main-action">{error&&<p role="alert" className="payout-error">{error}</p>}{!work&&!otherStaff?<button className="primary" disabled={!ready||!!intent||large&&amountOf(amount)!==Number(r.amount)} onClick={()=>perform('prepare')}><ShieldCheck size={18}/>{busy?'စစ်ဆေးနေသည်…':reported?'ပြေစာ ဆက်တင်မည်':'စစ်ဆေးပြီး — ငွေလွှဲမည်'}</button>:mine&&!reported?<button className="primary" disabled={!ready||!!intent} onClick={()=>perform('report-transfer')}>{busy?'မှတ်သားနေသည်…':'ငွေလွှဲပြီး — ပြေစာတင်မည်'}</button>:mine?<button className="primary" disabled={!ready||!!intent||!file&&!receipt?.id} onClick={finish}>{busy==='upload'?'ပြေစာပို့နေသည်…':busy?'အပြီးသတ်နေသည်…':'ပြေစာပို့ပြီး အပြီးသတ်မည်'}</button>:<button disabled>အခြားစက်မှ ဆောင်ရွက်နေသည်</button>}
  <details className="payout-other"><summary>အခြားလုပ်ဆောင်ချက်များ</summary><div>{finance.session.role==='super_admin'&&work&&!mine&&<button type="button" disabled={!canAct||!!busy} onClick={()=>onOther('recover-work')}>Main admin · စက်ပြောင်း ဆက်ဆောင်ရွက်ရန်</button>}{!r.review_class&&<button type="button" disabled={!canAct||!!busy||!!work&&!mine||reported} onClick={()=>onOther(r.on_hold?'release-hold':'hold')}>{r.on_hold?'ဆိုင်းထားမှု ဖြေလွှတ်မည်':'ခေတ္တဆိုင်းထားမည်'}</button>}<button type="button" disabled={!canAct||!!busy||!!cancelBlocked} onClick={()=>onOther('cancel')}>အကြောင်းရင်းဖြင့် ပယ်ဖျက်မည်</button>{mine&&!reported&&<button type="button" disabled={!canAct||!!busy} onClick={()=>onOther('release')}>ငွေမလွှဲရသေး — ကိုင်တွယ်မှု ပြန်လွှတ်မည်</button>}</div>
  {cancelBlocked?<p className="request-cancel-help" role="status" data-cancel-blocked>{cancelBlocked}</p>:r.account_restricted&&<p className="request-cancel-help">ငွေမလွှဲရသေးကြောင်း စစ်ဆေးပြီးလျှင် “အခြားလုပ်ဆောင်ချက်များ” မှ ပယ်ဖျက်နိုင်ပါသည်။ ငွေစာရင်းကန့်သတ်ချက် ဆက်ရှိပါမည်။</p>}
  </details></div>,footer)}
 </section>;
}
