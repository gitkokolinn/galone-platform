import {useEffect,useRef,useState,useId} from 'react';
import {Callout,Modal,uid} from './ui';
import {loadFinanceIntent,saveFinanceIntent,clearFinanceIntent,loadFinanceDraft,saveFinanceDraft,clearFinanceDraft} from './financeIntent';

// Profile and request inspectors share the same durable release operation.
export default function AccountReviewRelease({user,finance,canAct,onClose,onChanged,onRefresh}){
 const id=user.user_id,actor=finance.session.actor,type='unrestrict';
 const formId=useId();
 const [intent,setIntent]=useState(()=>{
  const saved=loadFinanceIntent(actor,id,type)?.body;
  return{operation_id:saved?.operation_id||uid(),body:saved||null,expected_version:saved?.expected_version??Number(user.account_review_version||0)};
 });
 const [reason,setReason]=useState(()=>intent.body?.reason??loadFinanceDraft(actor,id,type)?.reason??''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[persisted,setPersisted]=useState(true);
 const flight=useRef(false),uncertain=!!intent.body;
 const current=!!user.account_restricted&&(finance.session.role==='super_admin'||user.can_release_account_review===true)&&intent.expected_version===Number(user.account_review_version||0);
 useEffect(()=>{if(!uncertain)setPersisted(saveFinanceDraft(actor,id,type,{reason}))},[actor,id,reason,uncertain]);
 function done(){clearFinanceIntent(actor,id,type);clearFinanceDraft(actor,id,type);onChanged();finance.tell('ငွေစာရင်းကန့်သတ်ချက် ဖြေလွှတ်ပြီးပါပြီ။');onClose()}
 async function reconcile(){
  const receipt=await finance.request('/operations/'+intent.operation_id);
  if(receipt.found&&receipt.action===type&&Number(receipt.user_id||receipt.target_id)===Number(id)){done();return true}
  return false;
 }
 async function check(){
  if(flight.current)return;flight.current=true;setBusy(true);setError('');
  try{if(!await reconcile())setError('မူလလုပ်ဆောင်ချက် အတည်မပြုရသေးပါ။ အခြေအနေပြန်စစ်ပါ သို့မဟုတ် မူလလုပ်ဆောင်ချက်ကိုသာ ပြန်ပို့ပေးပါ။')}
  catch{setError('အခြေအနေ ပြန်စစ်မရသေးပါ။ မူလလုပ်ဆောင်ချက်အမှတ်ကို ထိန်းထားပါတယ်။')}
  finally{flight.current=false;setBusy(false)}
 }
 async function submit(event){
  event.preventDefault();if(flight.current||!canAct||!reason.trim()||!uncertain&&!current)return;
  const body=intent.body||{operation_id:intent.operation_id,expected_version:intent.expected_version,reason:reason.trim()};
  if(!uncertain)try{saveFinanceIntent(actor,id,type,body)}catch{setError('ဒီ browser မှာ လုပ်ဆောင်ချက်အမှတ် သိမ်းမရသေးပါ။ Browser သတ်မှတ်ချက်ကို စစ်ပြီး ပြန်ကြိုးစားပေးပါ။');return}
  flight.current=true;setBusy(true);setError('');setIntent({...intent,body});
  try{await finance.request(`/users/${id}/${type}`,{method:'POST',body});done()}
  catch(e){
   if(e.status&&e.status<500&&![408,429].includes(e.status)){clearFinanceIntent(actor,id,type);setIntent({...intent,body:null});setError(e.message);if([403,409].includes(e.status))void onRefresh?.()}
   else{try{if(await reconcile())return}catch{}setError('ဆောင်ရွက်ပြီး/မပြီး အတည်မပြုရသေးပါ။ အသစ်ထပ်မလုပ်ဘဲ အခြေအနေပြန်စစ်ပေးပါ။ မူလလုပ်ဆောင်ချက်အမှတ်ကို ထိန်းထားပါတယ်။')}
  }finally{flight.current=false;setBusy(false)}
 }
 return <Modal title="ငွေစာရင်းကန့်သတ်ချက် ဖြေလွှတ်မည်" busy={busy} onClose={onClose} footer={<>
  <button type="button" disabled={busy} onClick={onClose}>မလုပ်တော့ပါ</button>
  {uncertain&&<button type="button" className="primary" disabled={busy} onClick={check}>အခြေအနေ ပြန်စစ်မည်</button>}
  <button type="submit" form={formId} className={uncertain?'secondary':'primary'} disabled={busy||!canAct||!reason.trim()||!uncertain&&!current}>{busy?'ဆောင်ရွက်နေသည်…':uncertain?'မူလလုပ်ဆောင်ချက် ပြန်ပို့မည်':'အတည်ပြုမည်'}</button>
 </>}>
  <form id={formId} onSubmit={submit}>
   <div className="modal-target"><strong>{user.username}</strong><span>#{id} · {user.phone}</span></div>
   <Callout kind="info">ငွေစာရင်း စစ်ဆေးပြီးမှ ပြန်ဖြေပေးပါ။ ကစားခြင်းနှင့် ငွေထုတ်ခြင်းအပေါ် ဤကန့်သတ်ချက်ကိုသာ ဖြေလွှတ်ပါမည်။ လက်ကျန်ငွေနှင့် တောင်းဆိုချက်အခြေအနေ မပြောင်းပါ။ Ban နှင့် အကောင့်ဝင်ခွင့်ပိတ်ထားမှု ရှိလျှင် သီးခြားဖြေရှင်းရန် လိုပါသည်။</Callout>
   {!uncertain&&!current&&<Callout kind="error">ကန့်သတ်မှုအခြေအနေ ပြောင်းသွားပါပြီ။ ဤနေရာကို ပိတ်ပြီး နောက်ဆုံးအချက်အလက်ကို ပြန်စစ်ပေးပါ။</Callout>}
   {error&&<Callout kind="error">{error}</Callout>}
   {uncertain?<p className="finance-uncertain-help">ပို့ပြီး/မပြီးကို အရင်စစ်ပေးပါ။ ပြန်ပို့လျှင် မူလအချက်အလက်နှင့် လုပ်ဆောင်ချက်အမှတ်ကိုသာ ပြန်သုံးပါမည်။</p>:<p className="small-help">{persisted?'ရေးထားသောအကြောင်းရင်းကို ဒီ browser မှာ ယာယီသိမ်းပေးထားပါတယ်။':'ဒီ browser မှာ ယာယီသိမ်းမရသေးပါ။ Refresh မလုပ်မီ ရေးထားသောစာကို ကူးယူထားပေးပါ။'}</p>}
   <label>စစ်ဆေးပြီး ပြန်ဖြေရသည့် အကြောင်းရင်း<textarea autoFocus required maxLength={1000} value={reason} disabled={busy||uncertain} onChange={e=>setReason(e.target.value)} placeholder="စစ်ဆေးတွေ့ရှိချက်ကို ရှင်းရှင်းလင်းလင်း ရေးပေးပါ။"/></label>
  </form>
 </Modal>;
}
