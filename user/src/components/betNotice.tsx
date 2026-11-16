import {createPortal} from 'react-dom';
import {animalLabel,formatMoney,translate,useLanguage} from '../i18n';
export type BetReceipt={round:number;amount:number;animals:{name:string;image:string}[]};
export default function BetNotice({message,success,receipt,onClose}:{message:string;success:boolean;receipt:BetReceipt|null;onClose:()=>void}){
 const [language]=useLanguage(),t=(key:string)=>translate(key,language);
 return createPortal(<div data-bet-notice className="pointer-events-none fixed inset-x-3 z-[100000000] flex justify-center" style={{top:'calc(env(safe-area-inset-top, 0px) + 84px)'}}>
  <div role={success?'status':'alert'} aria-live={success?'polite':'assertive'} className={`pointer-events-auto flex w-full max-w-md items-start gap-3 overflow-y-auto rounded-2xl border p-4 text-white shadow-2xl ${success?'border-emerald-400/45 bg-[#10251d]':'border-red-400/45 bg-[#30171a]'}`} style={{maxHeight:'calc(100dvh - 108px)'}}>
   <span aria-hidden="true" className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xl ${success?'bg-emerald-400/15 text-emerald-200':'bg-red-400/15 text-red-200'}`}>{success?'✓':'!'}</span>
   <div className="min-w-0 flex-1"><p className="text-sm font-bold leading-loose">{message}</p>{success&&receipt&&<><p className="mt-1 text-xs text-white/65">{t('round')} #{receipt.round} · {formatMoney(receipt.amount,language)}</p><div className="mt-3 flex flex-wrap items-center gap-2">{receipt.animals.map((animal,index)=><span key={index} className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/20 py-1 pr-2 text-xs"><img src={animal.image} alt="" className="h-8 w-8 rounded-md"/>{animalLabel(animal.name,language)}</span>)}</div></>}</div>
   <button type="button" aria-label={t('close')} className="-mr-1 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-xl text-white/65 hover:bg-white/10" onClick={onClose}>×</button>
  </div>
 </div>,document.body);
}
