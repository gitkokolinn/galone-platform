import {useEffect,useRef,useState,useId} from 'react';
import {Plus,Minus} from 'lucide-react';
import StaffReasonSelect from '../shared/StaffReasonSelect';
import {adjustmentInput,matchesAdjustmentReceipt,wholeKyat} from '../../shared/financeAdjustment';
import {loadBalanceIntent,saveBalanceIntent,clearBalanceIntent} from './balanceAdjustmentIntent';
import {Modal,Callout,money,uid} from './ui';

export default function BalanceAdjustment({user,finance,canAct,onClose,onChanged,onRefresh}){
 const id=user.user_id,actor=finance.session.actor,formId=useId(),flight=useRef(false),formRef=useRef(null);
 useEffect(()=>{
  const form=formRef.current,body=form?.closest('.modal-body'),dialog=form?.closest('dialog');let frame;
  const reveal=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{
   // Android Chrome can shrink only the visual viewport when its keyboard
   // opens. Keep the native dialog and its preview above that keyboard too.
   const viewport=window.visualViewport,height=viewport?.height||innerHeight,top=viewport?.offsetTop||0;
   if(dialog){dialog.style.maxHeight=Math.max(1,height-24)+'px';dialog.style.top=top+'px';dialog.style.bottom=Math.max(0,innerHeight-top-height)+'px';}
   const field=document.activeElement;if(form?.contains(field)&&field.matches('input,select,textarea'))field.scrollIntoView({block:'nearest',inline:'nearest'});
  });};
  const observer=new ResizeObserver(reveal);if(body)observer.observe(body);
  form?.addEventListener('focusin',reveal);window.addEventListener('resize',reveal);window.visualViewport?.addEventListener('resize',reveal);reveal();
  return()=>{cancelAnimationFrame(frame);observer.disconnect();form?.removeEventListener('focusin',reveal);window.removeEventListener('resize',reveal);window.visualViewport?.removeEventListener('resize',reveal);};
 },[]);
 const[initial]=useState(()=>{try{return{body:loadBalanceIntent(actor,id),error:''}}catch(e){return{body:null,error:e.message}}});
 const[intent,setIntent]=useState(initial.body),[balance,setBalance]=useState(initial.body?Number(initial.body.expected_balance):Number(user.balance));
 const[mode,setMode]=useState(Number(initial.body?.amount)<0?'deduct':'add'),[amount,setAmount]=useState(initial.body?String(Math.abs(Number(initial.body.amount))):''),[reason,setReason]=useState(initial.body?.reason||'');
 const[busy,setBusy]=useState(false),[error,setError]=useState(initial.error),[needsRefresh,setNeedsRefresh]=useState(false);
 const stale=!intent&&(needsRefresh||Number(user.balance)!==balance),value=wholeKyat(amount),next=value!==null&&value>0?balance+(mode==='deduct'?-value:value):null;
 async function refreshBalance(){if(flight.current)return;flight.current=true;setBusy(true);try{const data=await finance.request('/users/'+id);if(wholeKyat(data.user?.balance)===null)throw Error('လက်ကျန်ကို ဖတ်မရသေးပါ။');setBalance(Number(data.user.balance));setNeedsRefresh(false);setError('');onRefresh?.();}catch(e){setError(e.message)}finally{flight.current=false;setBusy(false)}}
 function finish(result,body){
  if(!matchesAdjustmentReceipt(result,body,id))throw Error('မူလလုပ်ဆောင်ချက်၏ အဖြေကို အတည်မပြုနိုင်သေးပါ။ အသစ်ထပ်မလုပ်ဘဲ ပြန်စစ်ပေးပါ။');
  clearBalanceIntent(actor,id,body.operation_id);setIntent(null);
  if(!result.ok){setError(result.detail);if(result.status_code===409)setNeedsRefresh(true);onRefresh?.();return;}
  finance.tell('လက်ကျန်ငွေ ချိန်ညှိပြီးပါပြီ။');onChanged?.();onClose();
 }
 async function submit(event){
  event.preventDefault();if(flight.current||initial.error||!intent&&(!canAct||stale))return;
  let body=intent;
  if(!body)try{const pending=loadBalanceIntent(actor,id);if(pending){setIntent(pending);setMode(Number(pending.amount)<0?'deduct':'add');setAmount(String(Math.abs(Number(pending.amount))));setBalance(Number(pending.expected_balance));setReason(pending.reason);setError('မူလလုပ်ဆောင်ချက်ကို အရင်ပြန်စစ်ပေးပါ။');return;}body={...adjustmentInput(amount,mode,balance,reason),operation_id:uid()};saveBalanceIntent(actor,id,body);}catch(e){setError(e.message);return;}
  flight.current=true;setBusy(true);setError('');setIntent(body);
  try{
   if(intent){const receipt=await finance.request('/operations/'+body.operation_id);if(receipt.found){if(receipt.action!=='adjust_balance'||Number(receipt.user_id)!==Number(id))throw Error('မူလလုပ်ဆောင်ချက်၏ အချက်အလက် မကိုက်ညီပါ။ စာရင်းမှတ်တမ်းကို ပြန်စစ်ပေးပါ။');finish(receipt.result,body);return;}}
   const result=await finance.request(`/users/${id}/adjust-balance`,{method:'POST',body});finish(result,body);
  }catch(e){
   if(e.data?.action_rejected===true&&e.data.operation_id===body.operation_id){try{clearBalanceIntent(actor,id,body.operation_id);setIntent(null);setError(e.message);if(e.status===409)setNeedsRefresh(true);onRefresh?.();}catch(storageError){setError(storageError.message)}}
   else setError('ဆောင်ရွက်ပြီး/မပြီး အတည်မပြုရသေးပါ။ မူလလုပ်ဆောင်ချက် ပြန်စစ်မည်ကို နှိပ်ပေးပါ။ '+e.message);
  }finally{flight.current=false;setBusy(false)}
 }
 return <Modal title="လက်ကျန်ငွေချိန်ညှိ" busy={busy} onClose={onClose} footer={<div className="balance-adjustment-footer"><div className="balance-adjustment-preview" aria-live="polite"><div><span>မူလလက်ကျန်</span><strong>{money(balance)}</strong></div><div><span>ချိန်ညှိပြီး လက်ကျန်</span><strong>{next===null||next<0||!Number.isSafeInteger(next)?'—':money(next)}</strong></div></div><div className="balance-adjustment-buttons"><button type="button" disabled={busy} onClick={onClose}>မလုပ်တော့ပါ</button><button type="submit" form={formId} className="primary" disabled={busy||!!initial.error||!intent&&(!canAct||stale||!value||value<0||!reason||next<0)}>{busy?'အဖြေ စောင့်နေသည်…':intent?'မူလလုပ်ဆောင်ချက် ပြန်စစ်မည်':'ချိန်ညှိမည်'}</button></div></div>}>
  <form ref={formRef} id={formId} onSubmit={submit} data-finance-balance-adjustment>
   <div className="modal-target"><strong>{user.username}</strong><span> · #{id} · {user.phone}</span></div>
   <p className="small-help">ချိန်ညှိရသည့် အကြောင်းရင်းကို ကစားသူထံ အသိပေးပါမယ်။</p>
   {error&&<Callout kind="error">{error}</Callout>}
   {intent&&<Callout kind="info">မူလတောင်းဆိုချက်၏ အဖြေကို အရင်ပြန်စစ်ပါမယ်။ ပမာဏပြောင်းပြီး ထပ်မပို့ပါ။</Callout>}
   {stale&&<Callout kind="warning">လက်ကျန် ပြောင်းသွားပါပြီ။ နောက်ဆုံးလက်ကျန်ကို ပြန်ဖတ်ပြီး ပမာဏကို စစ်ပေးပါ။<button type="button" disabled={busy} onClick={refreshBalance}>နောက်ဆုံးလက်ကျန် ပြန်ဖတ်မည်</button></Callout>}
   <div className="balance-adjustment-modes" role="group" aria-label="တိုးမည် သို့မဟုတ် နုတ်မည်">{[['add','တိုးမည်',Plus],['deduct','နုတ်မည်',Minus]].map(([key,label,Icon])=><button key={key} type="button" aria-pressed={mode===key} disabled={busy||!!intent} onClick={()=>setMode(key)}><Icon size={18}/>{label}</button>)}</div>
   <label>တိုး / နုတ်မည့် ပမာဏ (ကျပ်)<input autoFocus inputMode="numeric" autoComplete="off" value={amount} disabled={busy||!!intent} placeholder="ဥပမာ 5000" onChange={e=>setAmount(e.target.value)}/></label>
   {!!amount&&(value===null||value<=0)&&<p role="alert" className="small-help">ပမာဏကို သုညထက်ကြီးသော ကျပ်အပြည့် ကိန်းပြည့်ဖြင့် ထည့်ပေးပါ။</p>}
   {next!==null&&next<0&&<p role="alert" className="small-help">လက်ကျန်ငွေထက် ပိုနုတ်၍ မရပါ။</p>}
   <StaffReasonSelect kind="adjustment" value={reason} disabled={busy||!!intent} onChange={setReason}/>
  </form>
 </Modal>;
}
