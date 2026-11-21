import {useRef,useState} from 'react';
import {formatDate} from '../i18n';
import {normalizeStatus,statusText,pickText} from '../utils/api';
export interface PaymentRequestView {id:number;amount:number;method:string;status:string;acc_name?:string;acc_number?:string;created_at:string|null;reason?:unknown;cancel_reason?:unknown;transaction_number?:string}
export function latestPaymentRequest(pending:PaymentRequestView[],history:PaymentRequestView[],submitted:PaymentRequestView|null):PaymentRequestView|null{
 if(pending.length)return pending[0];
 if(submitted)return history.find(row=>Number(row.id)===Number(submitted.id))??submitted;
 return history[0]??null;
}
export default function PaymentRequestStatus({request,t,onRefresh}:{request:PaymentRequestView;t:(key:string)=>string;onRefresh:()=>Promise<unknown>}){
 const checkingGuard=useRef(false);const[checking,setChecking]=useState(false);const[checkError,setCheckError]=useState(false);const status=normalizeStatus(request.status);const reason=pickText((request.reason||request.cancel_reason) as Parameters<typeof pickText>[0]);
 return <section id="wallet-latest-request" tabIndex={-1} style={{scrollMarginTop:'10rem'}} aria-label={t('wallet_latest_request')} className={`rounded-xl border border-l-4 bg-[#17130f] p-3 outline-none focus:ring-2 focus:ring-[var(--gold)] ${status==='completed'?'border-white/15 border-l-emerald-400':status==='cancelled'?'border-white/15 border-l-red-400':'border-white/15 border-l-[var(--gold)]'}`}>
  <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-bold text-[var(--gold)]">{t('wallet_latest_request')} #{request.id}</h2><p role="status" aria-live="polite" className={`rounded-full border px-2 py-1 text-xs font-bold ${status==='completed'?'border-emerald-400/30 bg-emerald-400/10 text-emerald-200':status==='cancelled'?'border-red-400/30 bg-red-400/10 text-red-200':'border-amber-400/30 bg-amber-400/10 text-amber-200'}`}>{status==='completed'?'✓':status==='cancelled'?'⊘':'◷'} {statusText(request.status)}</p></div>
  <p className="mb-1 mt-3 text-xl font-bold">{Number(request.amount).toLocaleString('en-US')} {t('currency_short')} <span className="text-sm font-normal text-white/60">· {request.method==='kpay'?'KBZ Pay':'WavePay'}</span></p>
  {status==='pending'&&<p className="mt-3 text-sm leading-relaxed text-amber-200">{t('wallet_wait_review')}</p>}
  {status==='cancelled'&&<div className="mt-3 rounded-lg bg-red-500/10 p-2 text-sm"><p className="font-bold text-red-200">{t('reason_label')}: {reason||t('wallet_rejection_unspecified')}</p><p className="mt-1 text-white/70">{t('wallet_fix_rejected')}</p></div>}
  {checkError&&<p role="alert" className="mt-2 text-sm text-red-200">{t('wallet_status_failed')}</p>}
  <details className="mt-1"><summary className="cursor-pointer min-h-11 flex items-center text-xs text-[var(--gold)]">{t('wallet_request_details')} ▾</summary>  <p className="break-words text-sm text-white/80">{request.acc_name} · {request.acc_number}</p>
  <p className="mt-1 text-xs text-white/50">{request.created_at?formatDate(request.created_at,'datetime'):''}</p>
  <button type="button" disabled={checking} onClick={async()=>{if(checkingGuard.current)return;checkingGuard.current=true;setChecking(true);setCheckError(false);try{const results=await onRefresh();if(results===false||(Array.isArray(results)&&results.some(value=>value===false)))setCheckError(true)}catch{setCheckError(true)}finally{checkingGuard.current=false;setChecking(false)}}} className="mt-3 min-h-11 rounded-lg border border-[var(--gold)]/40 px-3 text-sm font-bold text-[var(--gold)] disabled:opacity-50">{t(checking?'wallet_checking_status':'wallet_check_status')}</button></details>
 </section>;
}
