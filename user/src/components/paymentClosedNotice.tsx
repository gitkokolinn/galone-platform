import {formatDate,translate,useLanguage} from '../i18n';
import type {PaymentStatus} from '../utils/api';

export default function PaymentClosedNotice({status}:{status:PaymentStatus|null;fallback?:string}){
 const [language]=useLanguage(),t=(key:string)=>translate(key,language);
 if(!status||status.open!==false)return null;
 const manual=status.reason==='manual_closed'||status.mode==='MANUAL';
 return <section data-payment-closed-notice role="status" className="mb-4 flex items-start gap-3 rounded-xl border border-amber-400/25 bg-amber-400/[0.07] p-4">
  <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-400/10 text-xl text-amber-200">◷</span>
  <div className="min-w-0 space-y-2 text-sm leading-loose"><p className="font-bold text-amber-100">{t(manual?'payment_temporarily_closed_title':'payment_outside_hours_title')}</p><p className="text-xs text-white/75">{t(manual?'payment_temporarily_closed_reason':'payment_outside_hours_reason')}</p>{status.next_open_at?<div className="pt-1"><p className="text-xs text-white/60">{t('payment_reopens_at')}</p><p className="text-sm font-bold text-[var(--gold)]">{formatDate(status.next_open_at)}</p></div>:<p className="text-xs text-white/60">{t('payment_service_hours_detail')}</p>}</div>
 </section>;
}
export {PaymentClosedNotice};
