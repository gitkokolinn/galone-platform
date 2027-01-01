import axios from 'axios';
import {containPaymentDialogNavigation} from '../utils/paymentDialogNavigation';
import {useCallback,useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {Link,useOutletContext} from 'react-router-dom';
import {FaFilter,FaSync} from 'react-icons/fa';
import {formatDate,formatMoney,translate,useLanguage} from '../i18n';
import {TEST_API_BASE} from '../config';
import {currentPrivateSession,privateSessionVersion,PLAYER_SESSION_CHANGED} from '../utils/sessionClient';
import {pickText} from '../utils/api';
import type {useGame} from '../hooks/useGame';
import type {PaymentRequestView} from './paymentRequestStatus';
import PayoutReceipt from './payoutReceipt';
import '../styles/paymentHistory.css';

type Kind='deposit'|'withdraw'|'commission';
type ViewStatus='pending'|'completed'|'cancelled'|'unknown';
type Row=PaymentRequestView&{kind:Kind;requested_amount?:number;bonus_amount?:number;status_mismatch?:string[]};
type Rows=Record<Kind,Row[]>;
const kinds:Kind[]=['deposit','withdraw','commission'];
const key=(r:Row)=>r.kind+':'+r.id;
function status(raw:string):ViewStatus{
 const v=String(raw??'').trim().toLowerCase();
 if(['completed','approved','success'].includes(v))return 'completed';
 if(['cancelled','canceled','rejected','failed'].includes(v))return 'cancelled';
 return ['pending','processing'].includes(v)?'pending':'unknown';
}
const rowStatus=(r:Row):ViewStatus=>r.status_mismatch?'unknown':status(r.status);
function day(value:string|null){if(!value)return '';const time=new Date(value).getTime();return Number.isFinite(time)?new Date(time+390*60000).toISOString().slice(0,10):''}
function merge(kind:Kind,history:PaymentRequestView[],pending:PaymentRequestView[]):Row[]{
 const rows=new Map<string,Row>();
 for(const r of [...history,...pending]){const id=String(r.id),old=rows.get(id);rows.set(id,{...old,...r,kind,...(old&&status(old.status)!==status(r.status)?{status_mismatch:[old.status,r.status]}:old?.status_mismatch?{status_mismatch:old.status_mismatch}:{})})}
 return [...rows.values()];
}
export default function PaymentHistoryPanel({initialType,onClose}:{initialType:'deposit'|'withdraw'|'commission';onClose:()=>void}){
 const {game}=useOutletContext<{game:ReturnType<typeof useGame>}>(),[language]=useLanguage(),t=(k:string)=>translate(k,language);
 const uid=String(game.user?.user_id??''),owner=useRef(uid),close=useRef(onClose);close.current=onClose;
 const dialog=useRef<HTMLDialogElement>(null),controller=useRef<AbortController|null>(null),alive=useRef(false);
 const [rows,setRows]=useState<Rows>({deposit:[],withdraw:[],commission:[]}),[busy,setBusy]=useState(true),[failed,setFailed]=useState<Kind[]>([]),[loaded,setLoaded]=useState(false);
 const [type,setType]=useState<'all'|'deposit'|'withdraw'>(initialType==='deposit'?'deposit':'withdraw'),[subtype,setSubtype]=useState<'all'|'withdraw'|'commission'>(initialType==='commission'?'commission':'all');
 const [filter,setFilter]=useState('all'),[from,setFrom]=useState(''),[to,setTo]=useState(''),[selected,setSelected]=useState<string|null>(null);
 const refresh=useCallback(async()=>{
  if(!uid||owner.current!==uid||controller.current&&!controller.current.signal.aborted)return;
  const abort=new AbortController(),version=privateSessionVersion();controller.current=abort;setBusy(true);
  const paths={deposit:['recharge/history','recharge/pending','pending_recharges'],withdraw:['withdraw/history','withdraw/pending','pending_withdrawals'],commission:['withdraw/commission/history','withdraw/commission/pending','pending_commission_withdrawals']};
  const results=await Promise.allSettled(kinds.map(async kind=>{
   const [history,pending]=await Promise.all([axios.get(`${TEST_API_BASE}/${paths[kind][0]}/${uid}?limit=100`,{signal:abort.signal,timeout:12000}),axios.get(`${TEST_API_BASE}/${paths[kind][1]}/${uid}`,{signal:abort.signal,timeout:12000})]);
   const h=history.data.history,p=pending.data[paths[kind][2]];if(!Array.isArray(h)||!Array.isArray(p))throw Error('Invalid history response');
   return {kind,rows:merge(kind,h,p)};
  }));
  if(!alive.current||abort.signal.aborted||controller.current!==abort||!currentPrivateSession(version)||owner.current!==uid)return;
  setRows(previous=>{const next={...previous};for(const r of results)if(r.status==='fulfilled')next[r.value.kind]=r.value.rows;return next});
  setFailed(kinds.filter((_,i)=>results[i].status==='rejected'));setLoaded(true);setBusy(false);controller.current=null;
 },[uid]);
 useEffect(()=>{alive.current=true;const element=dialog.current,previous=document.activeElement;element?.showModal();void refresh();const leave=()=>close.current();window.addEventListener(PLAYER_SESSION_CHANGED,leave);return()=>{alive.current=false;controller.current?.abort();controller.current=null;window.removeEventListener(PLAYER_SESSION_CHANGED,leave);element?.close();if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true})}},[refresh]);
 useEffect(()=>{if(owner.current!==uid)close.current()},[uid]);
 const all=useMemo(()=>kinds.flatMap(k=>rows[k]).sort((a,b)=>(Date.parse(b.created_at||'')||0)-(Date.parse(a.created_at||'')||0)||Number(b.id)-Number(a.id)||a.kind.localeCompare(b.kind)),[rows]);
 const invalid=!!from&&!!to&&from>to;
 const visible=all.filter(r=>(type==='all'||type==='deposit'&&r.kind==='deposit'||type==='withdraw'&&r.kind!=='deposit')&&(type!=='withdraw'||subtype==='all'||r.kind===subtype)&&(filter==='all'||rowStatus(r)===filter)&&(!from&&!to||!!day(r.created_at)&&(!from||day(r.created_at)>=from)&&(!to||day(r.created_at)<=to)));
 const current=all.find(r=>key(r)===selected),label=(kind:Kind)=>t(kind==='deposit'?'h_deposit':kind==='withdraw'?'h_balance_withdraw':'h_commission');
 const reset=()=>{setType('all');setSubtype('all');setFilter('all');setFrom('');setTo('')};
 if(owner.current!==uid||!uid)return null;
 return createPortal(<dialog data-payment-history-page ref={dialog} className="payment-history-panel" aria-labelledby="payment-history-title" onCancel={e=>{if(e.target!==e.currentTarget)return;e.preventDefault();e.stopPropagation();onClose()}} onKeyDownCapture={containPaymentDialogNavigation}>
  <header className="h-panel-bar"><h2 id="payment-history-title">{t('h_title')}</h2><button type="button" className="h-close" autoFocus aria-label={t('close')} onClick={onClose}>×</button></header>
  <div className="h-panel-scroll"><div className="history-design" data-history-content>
   <header className="h-heading"><div><h1>{t('h_records')}</h1><p>{t('h_timezone')}</p></div><button type="button" className="h-button" disabled={busy} onClick={()=>void refresh()}><FaSync aria-hidden="true" className={busy?'animate-spin':''}/>{t(busy?'wallet_checking_status':'refresh')}</button></header>
   <nav className="h-types" aria-label={t('h_type')}>{(['all','deposit','withdraw'] as const).map(value=><button key={value} type="button" aria-pressed={type===value} onClick={()=>{setType(value);setSubtype('all')}}>{t(value==='all'?'h_all':value==='deposit'?'h_deposit':'h_withdraw')}</button>)}</nav>
   <details className="h-filter"><summary><span><FaFilter aria-hidden="true"/>{t('h_filter')}</span><span className="h-filter-summary">{t(filter==='all'?'h_filter_options':filter==='unknown'?'h_unknown':filter==='cancelled'?'request_cancelled':filter)}{(from||to)&&' · '+t('h_date_custom')}</span></summary>
    <div className="h-filter-form"><div className="h-fields"><Field id="history-status" label={t('h_status')}><select id="history-status" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">{t('h_status_all')}</option>{(['pending','completed','cancelled','unknown'] as const).map(v=><option key={v} value={v}>{t(v==='unknown'?'h_unknown':v==='cancelled'?'request_cancelled':v)}</option>)}</select></Field>
    {type==='withdraw'&&<Field id="history-subtype" label={t('h_withdraw_type')}><select id="history-subtype" value={subtype} onChange={e=>setSubtype(e.target.value as typeof subtype)}><option value="all">{t('h_all')}</option><option value="withdraw">{t('h_balance_withdraw')}</option><option value="commission">{t('h_commission')}</option></select></Field>}
    <Field id="history-from" label={t('h_from')}><input type="date" id="history-from" value={from} onChange={e=>setFrom(e.target.value)}/></Field><Field id="history-to" label={t('h_to')}><input type="date" id="history-to" value={to} onChange={e=>setTo(e.target.value)}/></Field></div>
    <div className="h-filter-actions"><button type="button" className="h-button" onClick={()=>{setFrom(day(new Date(Date.now()).toISOString()));setTo(day(new Date(Date.now()).toISOString()))}}>{t('h_today')}</button><button type="button" className="h-button" onClick={reset}>{t('h_reset')}</button></div>{invalid&&<p className="h-range-error" role="alert">{t('h_invalid_range')}</p>}</div>
   </details>
   <p className="h-coverage">{t('h_loaded_scope')}</p>
   {!!failed.length&&<div role="alert" className="h-alert"><p>{t(all.length?'h_cached_error':'h_read_error')}</p><p>{t('h_unread_sources')} — {failed.map(label).join(' / ')}</p><button type="button" className="h-button" disabled={busy} onClick={()=>void refresh()}>{t('retry')}</button></div>}
   {busy&&<p className="h-progress" role="status">{t(loaded?'h_refreshing':'h_loading')}</p>}
   {loaded&&!invalid&&<><div className="h-list-heading"><strong>{t('h_records')}</strong><span>{t('h_shown')} {visible.length} / {all.length}</span></div>{visible.length?<ul className="h-list" aria-label={t('h_records')}>{visible.map(row=><li key={key(row)} className="h-row" data-key={key(row)} data-kind={row.kind} data-status={rowStatus(row)}><button type="button" onClick={()=>setSelected(key(row))}>
    <span className="h-row-top"><span className="h-row-type"><span className="h-direction" aria-hidden="true">{row.kind==='deposit'?'↓':'↑'}</span><span><span className="h-row-title">{label(row.kind)}</span><span className="h-request">#{row.id}</span></span></span><strong className="h-amount" data-history-amount={row.amount}>{formatMoney(row.amount,language)}</strong></span>
    <span className="h-row-bottom"><Badge row={row} t={t}/><DateText value={row.created_at} t={t}/></span><span className="h-row-meta"><span>{method(row.method,t)}</span><span className="h-row-detail">{t('view_details')} <span aria-hidden="true">›</span></span></span>
    {(row.kind==='deposit'?row.transaction_number:row.transfer_reference_last5)&&<span className="h-ref">{t(row.kind==='deposit'?'transaction_id_label':'withdraw_transfer_last5')} — <b dir="ltr">{row.kind==='deposit'?row.transaction_number:row.transfer_reference_last5}</b></span>}
   </button></li>)}</ul>:!failed.length&&<section className="h-state"><span aria-hidden="true" className="h-state-mark">≡</span><p>{t(all.length?'h_no_results':'no_record')}</p>{!!all.length&&<button type="button" className="h-button" onClick={reset}>{t('h_reset')}</button>}</section>}</>}
   {(from||to)&&all.some(r=>!day(r.created_at))&&<p className="h-alert neutral">{t('h_missing_date_note')}</p>}<p className="h-footer-note">{t('h_time_note')}</p>
  </div></div>
  {current&&<HistoryDetail key={key(current)} row={current} label={label(current.kind)} language={language} t={t} onClose={()=>setSelected(null)}/>}
 </dialog>,document.body);
}
function Field({id,label,children}:{id:string;label:string;children:ReactNode}){return <div className="h-field"><label htmlFor={id}>{label}</label>{children}</div>}
function method(value:string,t:(k:string)=>string){const raw=String(value||''),v=raw.toLowerCase().replace(/\s/g,'');return ['kpay','kbzpay'].includes(v)?'KBZ Pay':['wave','wavepay'].includes(v)?'WavePay':raw||t('h_unavailable')}
function DateText({value,t}:{value:string|null;t:(k:string)=>string}){return value&&Number.isFinite(Date.parse(value))?<time dateTime={value}>{formatDate(value,'datetime')}</time>:<span className="h-row-date">{t('h_unavailable')}</span>}
function Badge({row,t}:{row:Row;t:(k:string)=>string}){const s=rowStatus(row);return <span className="h-badge" data-status={s}><span aria-hidden="true">{{pending:'◷',completed:'✓',cancelled:'×',unknown:'?'}[s]}</span>{t(s==='unknown'?'h_unknown':s==='cancelled'?'request_cancelled':s)}</span>}
function HistoryDetail({row,label,language,t,onClose}:{row:Row;label:string;language:'my'|'ch';t:(k:string)=>string;onClose:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null),[reveal,setReveal]=useState(false),reason=pickText((row.reason||row.cancel_reason) as Parameters<typeof pickText>[0],language),state=rowStatus(row),ref=row.kind==='deposit'?row.transaction_number:row.transfer_reference_last5;
 useEffect(()=>{const element=dialog.current,previous=document.activeElement;element?.showModal();return()=>{element?.close();if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true})}},[]);
 const fact=(name:string,value:ReactNode)=><div><dt>{t(name)}</dt><dd>{value}</dd></div>;
 return createPortal(<dialog data-history-detail ref={dialog} className="h-dialog" aria-labelledby="history-detail-title" onCancel={e=>{if(e.target!==e.currentTarget)return;e.preventDefault();e.stopPropagation();onClose()}} onKeyDownCapture={containPaymentDialogNavigation}>
  <header className="h-detail-header"><div><h2 id="history-detail-title">{t('h_detail')}</h2><p>{label} · #{row.id}</p></div><button type="button" className="h-close" autoFocus aria-label={t('close')} onClick={onClose}>×</button></header>
  <div className="h-detail-body"><p className="h-detail-amount" data-history-amount={row.amount}>{formatMoney(row.amount,language)}</p><Badge row={row} t={t}/>{state==='pending'&&<p className="h-detail-note">{t('h_pending_note')}</p>}{state==='unknown'&&<p className="h-detail-note">{t(row.status_mismatch?'h_status_conflict':'h_raw_status')} — {row.status_mismatch?.join(' / ')||row.status}</p>}
   <dl className="h-detail-facts">{fact('h_request_id','#'+row.id)}{fact('h_type',label)}{fact('payment_method',method(row.method,t))}{fact('h_created',<DateText value={row.created_at} t={t}/>)}{state==='completed'&&row.updated_at&&fact('wallet_completed_at',<DateText value={row.updated_at} t={t}/>)}{fact('account_name',row.acc_name||t('h_unavailable'))}{fact('phone_number',<><span data-history-phone>{row.acc_number?(reveal?row.acc_number:'•••• '+row.acc_number.slice(-4)):t('h_unavailable')}</span>{row.acc_number&&<button type="button" className="h-phone-toggle" aria-pressed={reveal} onClick={()=>setReveal(v=>!v)}>{t(reveal?'h_hide':'h_reveal')}</button>}</>)}{ref&&fact(row.kind==='deposit'?'transaction_id_label':'withdraw_transfer_last5',<code dir="ltr">{ref}</code>)}{row.kind==='deposit'&&row.requested_amount!=null&&row.requested_amount!==row.amount&&fact('h_requested_amount',formatMoney(row.requested_amount,language))}{row.kind==='deposit'&&Number(row.bonus_amount)>0&&fact('h_recorded_bonus',formatMoney(Number(row.bonus_amount),language))}</dl>
   {reason?<section className="h-reason"><strong>{t('reason_label')}</strong><p>{reason}</p></section>:state==='pending'&&<p className="h-detail-note">{t('h_no_delay_reason')}</p>}
   <div className="h-detail-actions">{row.has_payout_receipt&&row.kind!=='deposit'&&Number.isSafeInteger(Number(row.id))&&<PayoutReceipt id={Number(row.id)} type={row.kind} t={t}/>}<Link className="h-button" to="/customer-service" onClick={onClose}>{t('customer_service')}</Link></div>
  </div>
 </dialog>,document.body);
}
