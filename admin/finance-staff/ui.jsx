import useScrollLock from '../shared/useScrollLock';
import RelatedAccounts from './RelatedAccounts';
import AccountViewAction from '../shared/AccountViewAction';
import {integerAmount} from './financeModel';
import {X,AlertTriangle,Inbox,Copy,Check,CheckCircle2,ShieldAlert,ChevronDown} from 'lucide-react';
import {useEffect,useLayoutEffect,useRef,useState,useId} from 'react';
import {createPortal} from 'react-dom';
export const money=v=>Number(v||0).toLocaleString('en-US')+" ကျပ်";
export const amountOf=integerAmount;
export const when=value=>{
 const date=new Date(value);if(!value||!Number.isFinite(date.getTime()))return '—';
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Yangon',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false,numberingSystem:'latn'}).formatToParts(date),part=k=>parts.find(p=>p.type===k)?.value;
 return `${part('year')}/${part('month')}/${part('day')} ${part('hour')}:${part('minute')}`;
};
export const today=()=>new Date(Date.now()+390*60000).toISOString().slice(0,10);
export const uid=()=>crypto.randomUUID();
export const method=v=>({kpay:'KPay',wave:'Wave Money',wavepay:'Wave Money'})[v]||v;
export const statuses={pending:'စောင့်ဆိုင်းဆဲ',completed:'အတည်ပြုပြီး',cancelled:'ပယ်ဖျက်ပြီး'};
export const riskLabels={shared_ip:'တူညီသော အင်တာနက်အသုံးပြုမှု',shared_payment_account:'ငွေလက်ခံအကောင့် တူနေခြင်း',duplicate_transaction_id:'ငွေလွှဲမှတ်တမ်းအမှတ် ထပ်နေခြင်း',bonus_abuse_pattern:"ဆုကြေး ရယူမှု ထပ်စစ်ရန်",irregular_amount_edit:'ငွေသွင်းပမာဏ ပြင်ဆင်မှု',irregular_request:'တောင်းဆိုချက် ထပ်စစ်ရန်'};
export const auditLabels={adjust_balance:'လက်ကျန်ငွေ ချိန်ညှိခဲ့သည်',access_banned:'အသုံးပြုခွင့် Ban ချမှတ်ခဲ့သည်',access_restored:'အသုံးပြုခွင့် Ban ပြန်ဖြေခဲ့သည်',prepare:'ငွေထုတ်ဆောင်ရွက်ရန် စစ်ဆေးခဲ့သည်','recover-work':'စက်ပြောင်းဆောင်ရွက်မှု စစ်ဆေးခဲ့သည်',wallet_review:'ငွေစာရင်း စစ်ဆေးခဲ့သည်',wallet_result:'ငွေစာရင်း ဆောင်ရွက်ခဲ့သည်',hold:'ခဏဆိုင်းထားသည်','release-hold':'ဆိုင်းထားမှု ဖြေလွှတ်သည်',verify:'ပမာဏ စစ်ဆေးခဲ့သည်',release:'ကိုင်တွယ်မှု ပြန်လွှတ်သည်',unfreeze:'အကောင့်ဝင်ခွင့် ပြန်ဖွင့်သည်',freeze:'အကောင့် ယာယီပိတ်သည်',note:'မှတ်စု ရေးခဲ့သည်',notify:'အသိပေးစာ ပို့ခဲ့သည်',escalate:'ထပ်စစ်ရန် တင်ထားသည်',risk_review:'သတိပေးချက် စစ်ဆေးသည်',restrict:'ငွေစာရင်း ကန့်သတ်သည်',unrestrict:'ငွေစာရင်း ကန့်သတ်ချက်ဖြေသည်',export:'စာရင်း ဒေါင်းလုဒ်ယူသည်',completed:'အတည်ပြုပြီး',cancelled:'ပယ်ဖျက်ပြီး',claim:'ကိုင်တွယ်ခဲ့သည်',finance_hold:'ခဏဆိုင်းထားသည်',finance_release_hold:'ဆိုင်းထားမှု ဖြေလွှတ်သည်',finance_verified:'ပမာဏ အတည်ပြုစစ်ဆေးသည်',finance_release:'ကိုင်တွယ်မှု ပြန်လွှတ်သည်',amount_mismatch:'ပမာဏ မကိုက်ညီပါ',amount_ok:'ပမာဏ စစ်ပြီးပါပြီ',approved:'အတည်ပြုပြီး',edited:'ပမာဏပြင်ခဲ့သည်',edit_approved:'ပမာဏပြင်ဆင်မှု အတည်ပြုသည်'};
export function Badge({kind='pending',children}){return <span className={'badge '+kind}>{children||statuses[kind]||kind}</span>}
export function Empty({title='စာရင်း မရှိသေးပါ',body='အချက်အလက်အသစ် ရောက်လာလျှင် ဒီနေရာမှာ ပေါ်လာပါမယ်။'}){return <div className="empty"><Inbox size={30}/><h3>{title}</h3><p>{body}</p></div>}
export function CopyText({value}){
 const[copied,setCopied]=useState(false),[failed,setFailed]=useState(false),timer=useRef();useEffect(()=>()=>clearTimeout(timer.current),[]);
 return <><button type="button" className="copy" aria-label={String(value)+' ကူးမည်'} title={copied?'ကူးယူပြီးပါပြီ':'ကူးမည်'} onClick={async()=>{try{await navigator.clipboard.writeText(String(value));setCopied(true);setFailed(false);clearTimeout(timer.current);timer.current=setTimeout(()=>setCopied(false),1800)}catch{setFailed(true)}}}>{copied?<Check size={15}/>:<Copy size={15}/>}<span className="finance-sr-only">{copied?'ကူးယူပြီးပါပြီ':'ကူးမည်'}</span></button>{failed&&<span role="alert" className="copy-failed">မကူးနိုင်သေးပါ။ နံပါတ်ကို ဖိထားပြီး ကူးယူပေးပါ။</span>}</>;
}
// Feedback belongs to the active dialog so native modal inertness cannot block
// its dismiss control. Outside dialogs, use the current list's inline region.
export function Notice({notice,onClose}){
 const [host,setHost]=useState(null);
 useLayoutEffect(()=>{
  const locate=()=>{const dialog=[...document.querySelectorAll('dialog[open]')].at(-1);const target=dialog?.querySelector('[data-finance-feedback-slot]')||(!dialog&&document.querySelector('[data-finance-list-feedback]'))||null;setHost(current=>current===target?current:target)};
  locate();const observer=new MutationObserver(locate);observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open']});return()=>observer.disconnect();
 },[]);
 useLayoutEffect(()=>{if(!host||host.closest('dialog'))return;const rect=host.getBoundingClientRect();if(rect.top<0||rect.bottom>innerHeight)host.scrollIntoView({block:'nearest'})},[host,notice]);
 return host?createPortal(<div className={'finance-notice '+(notice.error?'error':'')} role={notice.error?'alert':'status'}>{notice.error?<AlertTriangle size={18}/>:<CheckCircle2 size={18}/>}<span>{notice.text}</span><button type="button" aria-label="အသိပေးစာပိတ်ရန်" onClick={onClose}><X size={16}/></button></div>,host):null;
}
export function Field({label,value,copy=false}){return <div className="detail-field"><span>{label}</span><strong>{value??'—'}{copy&&value?<CopyText value={value}/>:null}</strong></div>}
export function Callout({kind='warning',children}){return <div className={'callout '+kind} role={kind==='error'?'alert':undefined}><AlertTriangle size={17}/><div>{children}</div></div>}
export function Pager({data,onPage}){if(!data||!Number.isFinite(Number(data.total_pages))||Number(data.total_pages)<2)return null;return <div className="pager"><span>စုစုပေါင်း {Number(data.total||0).toLocaleString('en-US')} ခု</span><button disabled={data.page<=1} onClick={()=>onPage(data.page-1)}>ရှေ့စာမျက်နှာ</button><b>{data.page} / {data.total_pages}</b><button disabled={data.page>=data.total_pages} onClick={()=>onPage(data.page+1)}>နောက်စာမျက်နှာ</button></div>}
export function Modal({title,children,onClose,footer,busy=false}){useScrollLock();const ref=useRef(null),titleId=useId();useEffect(()=>{ref.current?.showModal();return()=>ref.current?.close()},[]);return <dialog ref={ref} className="finance-modal" aria-labelledby={titleId} onCancel={e=>{e.preventDefault();e.stopPropagation();if(!busy)onClose()}}><div className="modal-head"><h2 id={titleId}>{title}</h2><button type="button" className="icon-button" aria-label="ပိတ်မည်" disabled={busy} onClick={onClose}><X size={19}/></button></div><div className="finance-feedback-slot" data-finance-feedback-slot/><div className="modal-body">{children}</div>{footer&&<div className="modal-footer">{footer}</div>}</dialog>}
const friendlyRisk={shared_ip:'အခြားအကောင့်များနှင့် တူညီသော အင်တာနက်ကို အသုံးပြုထားသည့် အချက်တွေ့ရှိသည်။ Wi-Fi မျှဝေသုံးခြင်းလည်း ဖြစ်နိုင်သဖြင့် ထပ်စစ်ပေးပါ။',shared_payment_account:'အကောင့်နံပါတ်တစ်ခုကို ကစားသူတစ်ဦးထက်ပို၍ အသုံးပြုထားသည်။ အကောင့်ပိုင်ရှင်ကို ထပ်စစ်ပေးပါ။',duplicate_transaction_id:'လွှဲမှတ်တမ်းအမှတ်တူကို ထပ်အသုံးပြုရန် ကြိုးစားထားသည်။ မူရင်းတောင်းဆိုချက်ကို ထပ်စစ်ပေးပါ။',bonus_abuse_pattern:"အကောင့်များ၏ ဆုကြေး ရယူမှုနှင့် ဆက်စပ်အချက်အလက်များကို ထပ်စစ်ရန် တွေ့ရှိသည်။ အလိုအလျောက် အပြစ်မသတ်မှတ်ထားပါ။"};
export function RiskFacts({risk}){const labels={ip:'အသုံးပြုသော အင်တာနက်လိပ်စာ',account:'ငွေလက်ခံအကောင့်',method:'ငွေလွှဲနည်း',related_user_ids:'ဆက်စပ်ကစားသူအမှတ်များ',request_id:'တောင်းဆိုချက်အမှတ်',request_type:'လုပ်ဆောင်ချက်',device_id:'အသုံးပြုထားသည့် စက်မှတ်တမ်းအမှတ်'};const facts=risk.material_evidence;return facts&&<dl>{Object.entries(facts).filter(([k,v])=>labels[k]&&k!=='related_user_ids'&&v!=null).map(([k,v])=><div key={k}><dt>{labels[k]}</dt><dd>{Array.isArray(v)?v.join(', '):String(v)}</dd></div>)}</dl>}
export function RiskCard({risk,onUser,onReview,working,owner=false,finance}){
 const reason=risk.reason||risk.flag;
 const readable=/[\u1000-\u109f]/.test(reason||'')?reason:friendlyRisk[risk.risk_type]||'ဤတောင်းဆိုချက်နှင့် ဆက်စပ်အချက်အလက်ကို ထပ်မံစစ်ဆေးပေးပါ။';
 const state={open:'စစ်ဆေးရန်',dismissed:'မသက်ဆိုင်သဖြင့် ပယ်ထားသည်',reviewed:'စစ်ဆေးပြီး'}[risk.review_status]||'အခြေအနေ မသိရသေးပါ';
 return <article className={'risk-card risk-state-'+risk.review_status} data-finance-risk={risk.id}>
  <div className="risk-card-head"><span className="risk-card-symbol"><ShieldAlert size={18}/></span><Badge kind={risk.review_status==='open'?'warning':risk.review_status==='dismissed'?'neutral':'completed'}>{state}</Badge><span className="risk-card-id">#{risk.id}</span></div>
  <h3>{riskLabels[risk.risk_type]||'ထပ်မံစစ်ဆေးရန် အချက်'}</h3>
  <time className="risk-card-created" dateTime={risk.created_at}>{when(risk.created_at)}</time>
  {risk.username&&<div className="risk-card-player"><p className="risk-player-identity">{risk.username}<span>အကောင့် #{risk.user_id}</span></p>{onUser&&<AccountViewAction userId={risk.user_id} onOpen={onUser}/>}</div>}
  {!risk.username&&onUser&&<AccountViewAction userId={risk.user_id} onOpen={onUser}/>}
  <p className="risk-card-summary">{readable}</p>
  <RelatedAccounts risk={risk} finance={finance} onOpen={onUser}/>
  <details className="risk-card-evidence"><summary>တွေ့ရှိချက် အသေးစိတ်<ChevronDown size={15}/></summary><RiskFacts risk={risk}/><dl>{reason&&reason!==readable&&<div><dt>မူရင်းတွေ့ရှိချက်</dt><dd>{reason}</dd></div>}<div><dt>ဆက်စပ်အချက်အလက်</dt><dd>{risk.evidence||'အချက်အလက် မပါသေးပါ။'}</dd></div>{risk.related_refs&&<div><dt>ဆက်စပ်မှတ်တမ်း</dt><dd>{risk.related_refs}</dd></div>}{risk.review_note&&<div><dt>စစ်ဆေးတွေ့ရှိချက်</dt><dd>{risk.review_note}</dd></div>}{risk.reviewed_at&&<div><dt>စစ်ဆေးပြီးချိန်</dt><dd>{when(risk.reviewed_at)}{risk.reviewed_by&&' · '+risk.reviewed_by}</dd></div>}</dl></details>
  {risk.owner_required&&!owner&&<p className="small-help">Main admin အတည်ပြုရန် လွှဲထားသည်</p>}
  {onReview&&risk.review_status!=='open'&&<button disabled={working||risk.owner_required&&!owner} onClick={()=>onReview(risk,'open')}>ပြန်လည်စစ်ဆေးရန် ဖွင့်မည်</button>}
  {onReview&&risk.review_status==='open'&&<div className="inline-actions"><button disabled={working||risk.owner_required&&!owner} onClick={()=>onReview(risk,'reviewed')}>စစ်ဆေးပြီး</button><button disabled={working||risk.owner_required&&!owner} className="quiet" onClick={()=>onReview(risk,'dismissed')}>မသက်ဆိုင်သဖြင့် ပယ်မည်</button></div>}
 </article>;
}
