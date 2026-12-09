import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Check,ShieldCheck} from 'lucide-react';
import {Callout,CopyText,money,method,amountOf,when} from './ui';
import {loadFinanceIntent,saveFinanceIntent,clearFinanceIntent} from './financeIntent';
import {canCancelUnreceivedDeposit} from '../../shared/financeReview.js';
import {cancellationBlock} from './financeModel';
import './depositWorkflow.css';
export default function DepositWorkflow({data,finance,id,canAct,onRefresh,onChanged,onOther,onRisk,onNext}){
 const r=data.request,actor=finance.session.actor,type='deposit-approve',root=useRef(null),alive=useRef(true),flight=useRef(false);
 const[footer,setFooter]=useState(null),[busy,setBusy]=useState(''),[failure,setFailure]=useState(''),[checked,setChecked]=useState(false),[riskChecked,setRiskChecked]=useState(false),[amount,setAmount]=useState(''),[confirmed,setConfirmed]=useState(false),[intent,setIntent]=useState(()=>loadFinanceIntent(actor,id,type));
 const risks=data.risks?.some(x=>x.review_status==='open'),large=Number(r.amount)>=(finance.config?.large_amount||500000),matches=data.reference_matches?.data||[];
 const blocked=r.access_banned?'အကောင့်အသုံးပြုခွင့် ပိတ်ထားပါသည်။ Main admin စစ်ဆေးရန် လွှဲပေးပါ။':r.is_frozen?'အကောင့် ယာယီပိတ်ထားပါသည်။ အကောင့်အချက်အလက်မှ ပြန်ဖွင့်ခွင့်ကို စစ်ပေးပါ။':r.review_class||r.pending_edit_amount!=null?'ငွေလက်ခံမှုနှင့် ပမာဏကို စစ်ဆေးနေပါသည်။ Main admin အတည်ပြုပြီးမှ ငွေထည့်နိုင်ပါမည်။':r.on_hold?'ဤတောင်းဆိုချက်ကို ဆိုင်းထားပါသည်။ ဘဏ်မှတ်တမ်းစစ်ပြီး “ဆိုင်းထားမှု ဖြုတ်မည်” ကို ရွေးပေးပါ။':!canAct?'စာရင်းကို ပြန်ဖတ်ပြီး ချိတ်ဆက်မှု ပြန်ကောင်းမှ ဆောင်ရွက်ပေးပါ။':'';
 const cancelBlocked=cancellationBlock(data,actor),cancelReview=canCancelUnreceivedDeposit(r),ready=!blocked&&!busy&&checked&&(!risks||riskChecked)&&(!large||amountOf(amount)===Number(r.amount));
 useEffect(()=>{alive.current=true;setFooter(root.current?.closest('.shared-inspector')?.querySelector('[data-deposit-footer]'));return()=>{alive.current=false}},[]);
 useEffect(()=>{setChecked(false);setRiskChecked(false);setAmount('')},[data.review_fingerprint,data.risk_review_key,JSON.stringify(data.risks?.filter(x=>x.review_status==='open').map(x=>[x.id,x.review_version,x.evidence_fingerprint])),JSON.stringify(matches.map(x=>[x.id,x.status,x.amount]))]);
 useEffect(()=>{const reset=()=>{if(document.visibilityState==='hidden'){setChecked(false);setRiskChecked(false)}};document.addEventListener('visibilitychange',reset);return()=>document.removeEventListener('visibilitychange',reset)},[]);
 function clear(){clearFinanceIntent(actor,id,type);if(alive.current)setIntent(null)}
 async function check(saved=intent){
  const op=saved?await finance.request('/operations/'+saved.body.operation_id):null;
  const detail=await finance.request('/requests/deposit/'+id);
  if(op?.found&&(op.action!=='approve'||op.target_type!=='deposit'||Number(op.target_id)!==Number(id)))throw Error('မူလလုပ်ဆောင်ချက်အမှတ် မကိုက်ပါ။ ငွေထပ်မထည့်ဘဲ Main admin စစ်ဆေးခိုင်းပါ။');
  if(op?.found||detail.request.status!=='pending'){clear();if(alive.current)setConfirmed(detail.request.status==='completed');onChanged();await onRefresh();return true}
  await onRefresh();return false;
 }
 async function recover(){if(flight.current)return;flight.current=true;setBusy('check');setFailure('');try{if(!await check())setFailure('အတည်ပြုပြီးကြောင်း မတွေ့သေးပါ။ မူလလုပ်ဆောင်ချက်ကိုသာ ပြန်ပို့နိုင်ပါသည်။')}catch(e){if(alive.current)setFailure(e.message)}finally{flight.current=false;if(alive.current)setBusy('')}}
 async function approve(retry=false){
  if(flight.current||!canAct||!retry&&!ready)return;flight.current=true;setBusy('approve');setFailure('');let saved=intent;
  try{
   if(!saved){saved=saveFinanceIntent(actor,id,type,{operation_id:crypto.randomUUID(),review_token:data.review_token,amount:Number(r.amount),bank_checked:true,risk_checked:!!riskChecked,risk_review_key:data.risk_review_key});setIntent(saved)}
   const result=await finance.request('/requests/deposit/'+id+'/approve',{method:'POST',body:saved.body});
   if(result.result!=='completed'&&!(result.result==='already_processed'&&result.status==='completed')){clear();await onRefresh();throw Error(result.staff_message||'ငွေထည့်ပြီးကြောင်း အတည်မပြုရသေးပါ။ လက်ရှိအခြေအနေကို ပြန်စစ်ပေးပါ။')}
   clear();if(alive.current)setConfirmed(true);onChanged();finance.tell('ငွေသွင်း #'+id+' · '+money(r.amount)+' အတည်ပြုပြီးပါပြီ။');
   // From here, a read/next failure must never be presented as failed credit.
   try{await onRefresh();if(onNext)await onNext()}catch(e){if(alive.current)setFailure('ငွေထည့်ပြီးပါပြီ။ နောက်စာရင်းဖတ်မရသေးပါ။ '+e.message)}
  }catch(e){
   if(confirmed)return;
   if(e.status&&e.status<500&&![408,429].includes(e.status)){clear();try{await onRefresh()}catch{}if(alive.current)setFailure(e.message)}
   else{let found=false;if(saved)try{found=await check(saved)}catch{}if(!found&&alive.current)setFailure('အတည်ပြုပြီး/မပြီး မသေချာသေးပါ။ ထပ်မလုပ်ဘဲ အခြေအနေပြန်စစ်ပေးပါ။ '+e.message)}
  }finally{flight.current=false;if(alive.current)setBusy('')}
 }
 useEffect(()=>{if(intent)void recover()},[]);
 return <section className="deposit-flow" ref={root} data-deposit-workflow>
  <div className="deposit-bank-card"><div className="deposit-bank-title"><b>{method(r.method)}</b><span>ဘဏ်မှတ်တမ်းနှင့် တိုက်စစ်ရန်</span></div>
   <div className="deposit-reference"><div><small>လုပ်ငန်းစဉ် နောက်ဆုံး 5 လုံး</small><strong>{String(r.transaction_number||'').slice(-5)||'မရှိသေးပါ'}</strong></div><CopyText value={r.transaction_number||''}/></div>
   <dl><div><dt>လက်ခံအကောင့်</dt><dd>{r.recipient_name||'မှတ်တမ်း မရှိသေးပါ'}<span>{r.recipient_phone||'လက်ရှိအကောင့်ဟု မယူဆဘဲ ဘဏ်မှတ်တမ်းစစ်ပေးပါ'}{r.recipient_phone&&<CopyText value={r.recipient_phone}/>}</span></dd></div><div><dt>ပေးပို့သူ</dt><dd>{r.acc_name}<span>{r.acc_number}<CopyText value={r.acc_number}/></span></dd></div><div><dt>တင်ချိန် (မြန်မာ)</dt><dd>{when(r.created_at)}</dd></div></dl>
  </div>
  {matches.length>0&&<details className="deposit-matches"><summary>နံပါတ်တူသော မှတ်တမ်း {matches.length}{data.reference_matches.more?'+':''} ခု — တိုက်စစ်ရန်</summary><p>နောက်ဆုံး 5 လုံးတူခြင်းတစ်ခုတည်းဖြင့် ငွေလွှဲတူသည်ဟု မသတ်မှတ်ပါ။ ဘဏ်မှတ်တမ်း၊ ပမာဏ၊ ပေးပို့သူနှင့် လက်ခံအကောင့်ကို တိုက်စစ်ပေးပါ။</p>{matches.map(x=><article key={x.id}><b>#{x.id} · {x.username} · {money(x.amount)}</b><span>{x.status==='completed'?'အတည်ပြုပြီး':'စောင့်ဆိုင်းဆဲ'} · {when(x.created_at)}</span><span>{x.acc_name} · {x.acc_number}</span><span>လက်ခံ — {x.recipient_name||'မသိရသေး'} · {x.recipient_phone||'မသိရသေး'}</span></article>)}</details>}
  {blocked&&<Callout>{blocked}</Callout>}
  {!blocked&&!confirmed&&<label className="deposit-check"><input type="checkbox" checked={checked} disabled={!!busy||!!intent} onChange={e=>setChecked(e.target.checked)}/><span>ဘဏ်မှတ်တမ်းတွင် ပမာဏ၊ လုပ်ငန်းစဉ်နှင့် လက်ခံအကောင့် ကိုက်ညီပြီး ငွေလက်ခံရရှိကြောင်း စစ်ပြီးပါပြီ</span></label>}
  {risks&&<div className="deposit-risk"><button onClick={onRisk}>သတိပေးချက် ကြည့်မည်</button><label><input type="checkbox" checked={riskChecked} disabled={!!busy||!!intent} onChange={e=>setRiskChecked(e.target.checked)}/>လက်ရှိသတိပေးချက်များကို စစ်ပြီးပါပြီ</label></div>}
  {large&&!blocked&&<label className="field">ပမာဏကြီးသဖြင့် {money(r.amount)} ကို ပြန်ရိုက်စစ်ပေးပါ<input inputMode="numeric" value={amount} disabled={!!busy||!!intent} onChange={e=>setAmount(e.target.value)}/></label>}
  {intent&&<div className="deposit-recovery"><Callout>မူလအတည်ပြုမှု၏ အဖြေကို ပြန်စစ်ရန် လိုပါသည်။ ငွေထပ်မထည့်ပါနှင့်။</Callout><button disabled={!!busy} onClick={recover}>အခြေအနေ ပြန်စစ်မည်</button><button disabled={!!busy||!canAct} onClick={()=>approve(true)}>မူလအတည်ပြုမှု ပြန်ပို့မည်</button></div>}
  {footer&&createPortal(<div className="deposit-main-action">{failure&&<p role="alert">{failure}</p>}{confirmed?<p className="deposit-confirmed"><Check size={18}/>ငွေထည့်ပြီးပါပြီ။ နောက်တစ်ခုကိုသာ ဆက်စစ်ပေးပါ။</p>:<button className="primary" disabled={!ready||!!intent} onClick={()=>approve()}><ShieldCheck size={18}/>{busy?'အတည်ပြုနေသည်…':onNext?'အတည်ပြုပြီး နောက်တစ်ခု':'စစ်ဆေးပြီး အတည်ပြုမည်'}</button>}
   <details className="deposit-other"><summary>အခြားလုပ်ဆောင်ချက်များ</summary><div>{!r.review_class&&<><button disabled={!canAct||!!busy||!!intent} onClick={()=>onOther(r.on_hold?'release-hold':'hold')}>{r.on_hold?'ဆိုင်းထားမှု ဖြုတ်မည်':'ခေတ္တဆိုင်းထားမည်'}</button><button disabled={!canAct||!!busy||!!intent} onClick={()=>onOther('review')}>ငွေလက်ခံမှု စစ်ဆေးရန်လွှဲမည်</button></>}{r.review_class&&finance.session.role==='super_admin'&&<button disabled={!canAct||!!busy} onClick={()=>onOther('resolve-review')}>Main admin စစ်ဆေးမှု အတည်ပြုရန်</button>}{cancelReview?<button disabled={!canAct||!!busy||!!intent} onClick={()=>onOther('cancel-unreceived')}>ငွေမရောက်ကြောင်း စစ်ပြီး ပယ်ချမည်</button>:<button className="danger-outline" disabled={!canAct||!!busy||!!intent||!!cancelBlocked} onClick={()=>onOther('cancel')}>အကြောင်းရင်းဖြင့် ပယ်ဖျက်မည်</button>}</div>{cancelBlocked&&<p data-cancel-blocked>{cancelBlocked}</p>}</details>
  </div>,footer)}
 </section>;
}
