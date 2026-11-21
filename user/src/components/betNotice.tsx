import NoticePortal from './noticePortal';
import {animalLabel,formatMoney,translate,useLanguage} from '../i18n';
export type BetReceipt={round:number;amount:number;animals:{name:string;image:string}[]};
export default function BetNotice({message,success,receipt,onClose}:{message:string;success:boolean;receipt:BetReceipt|null;onClose:()=>void}){
 const [language]=useLanguage(),t=(key:string)=>translate(key,language);
 return <NoticePortal><div data-bet-notice role={success?'status':'alert'} aria-live={success?'polite':'assertive'} className={`compact-action-notice pointer-events-auto flex items-center gap-2 rounded-xl border px-3 py-2 text-white shadow-lg backdrop-blur-md ${success?'border-emerald-300/25 bg-[#10251d]/90':'border-red-300/25 bg-[#30171a]/90'}`}>
  <span aria-hidden="true" className={`shrink-0 text-sm ${success?'text-emerald-300':'text-red-300'}`}>{success?'✓':'!'}</span>
  <div className="min-w-0 flex-1"><p className="text-xs font-semibold leading-relaxed">{message}</p>{success&&receipt&&<p className="mt-0.5 text-[10px] leading-relaxed text-white/70">#{receipt.round} · {receipt.animals.map(a=>animalLabel(a.name,language)).join(' + ')} · <span className="whitespace-nowrap">{formatMoney(receipt.amount,language)}</span></p>}</div>
  <button type="button" aria-label={t('close')} className="flex h-11 w-9 shrink-0 items-center justify-center rounded-lg text-lg text-white/65 hover:bg-white/10" onClick={onClose}>×</button>
 </div></NoticePortal>;
}
