import {createPortal} from 'react-dom';
import {useDialogFocus} from '../hooks/useDialogFocus';
export interface PaymentReviewData {kind:'deposit'|'withdraw'|'commission';amount:number;method:string;name:string;phone:string;transactionId?:string;recipient?:{name:string;phone:string}}
export default function PaymentReview({data,busy,t,error,onClose,onConfirm}:{data:PaymentReviewData;busy:boolean;t:(key:string)=>string;error?:string;onClose:()=>void;onConfirm:()=>void}){
 const ref=useDialogFocus(true,()=>{if(!busy)onClose()});
 const rows=[[t('payment_method'),data.method==='kpay'?'KBZ Pay':'WavePay'],...(data.recipient?[[t('receive_account'),`${data.recipient.name} · ${data.recipient.phone}`]]:[]),[t(data.kind==='deposit'?'wallet_sender_name':'wallet_recipient_name'),data.name],[t('phone_number'),data.phone],...(data.transactionId?[[t('transaction_id'),data.transactionId]]:[])];
 return createPortal(<div className="fixed inset-0 z-[100000000] flex items-center justify-center bg-black/80 p-3">
  <div ref={ref} role="dialog" aria-modal="true" aria-label={t('wallet_review_title')} aria-busy={busy} className="flex max-h-[calc(var(--app-viewport-height,100dvh)-24px)] w-full max-w-md flex-col rounded-xl border border-[var(--gold)]/50 bg-[#140c08] p-4 text-white shadow-2xl">
   <h2 className="shrink-0 text-lg font-bold text-[var(--gold)]">{t('wallet_review_title')}</h2>
   <div className="min-h-0 overflow-y-auto py-3">
    <p className="text-sm text-white/70">{t(data.kind==='deposit'?'wallet_review_deposit':data.kind==='commission'?'wallet_review_commission':'wallet_review_withdraw')}</p>
    <p className="my-3 text-center text-2xl font-bold text-[var(--gold)]">{data.amount.toLocaleString('en-US')} {t('currency_short')}</p>
    <dl className="space-y-2">{rows.map(([label,value])=><div key={label} className="grid grid-cols-[1fr_1.4fr] gap-3 border-b border-white/10 pb-2 text-sm"><dt className="text-white/60">{label}</dt><dd className="break-all text-right font-semibold">{value}</dd></div>)}</dl>
    <p className="mt-3 text-xs leading-relaxed text-amber-200">{t('wallet_check_details')}</p>
    {error&&<p role="alert" className="mt-3 rounded-lg border border-red-400/30 bg-red-400/10 p-3 text-sm leading-relaxed text-red-200">{error}</p>}
   </div>
   <div className="mt-2 grid shrink-0 grid-cols-2 gap-2">
    <button type="button" disabled={busy} onClick={onClose} className="min-h-11 rounded-lg border border-white/20 px-2 font-bold disabled:opacity-50">{t('wallet_edit_details')}</button>
    <button type="button" disabled={busy} onClick={onConfirm} className="min-h-11 rounded-lg bg-[var(--casino-green)] px-2 font-bold text-black disabled:opacity-50">{t(busy?'submitting':'wallet_send_request')}</button>
   </div>
  </div>
 </div>,document.body);
}
