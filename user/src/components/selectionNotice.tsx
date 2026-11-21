import { FaCheckCircle, FaInfoCircle } from 'react-icons/fa';
import {formatMoney,useLanguage} from '../i18n';
export default function SelectionNotice({message,choices,amount,error=false}:{message:string;choices:{name:string;image:string}[];amount?:number;error?:boolean}){
 const [language]=useLanguage();
 // Selection feedback stays with the form, never over the Live player.
 return <div data-selection-notice role={error?'alert':'status'} aria-live={error?'assertive':'polite'} aria-atomic="true" className={`selection-pill flex max-w-full items-center justify-center gap-1.5 rounded-full border px-3 py-1 text-center text-[10px] leading-4 shadow-sm backdrop-blur-sm ${error?'border-red-300/20 bg-red-950/40 text-red-200':'border-amber-200/15 bg-amber-100/[.06] text-amber-100'}`}>
  {choices.length>0?<FaCheckCircle aria-hidden="true" className="h-3 w-3 shrink-0"/>:<FaInfoCircle aria-hidden="true" className="h-3 w-3 shrink-0"/>}
  <span className="min-w-0 break-words">{message}{amount!==undefined&&Number.isFinite(amount)&&amount>0&&<span className="whitespace-nowrap"> · {formatMoney(amount,language)}</span>}<span className="sr-only"> {choices.map(choice=>choice.name).join(' + ')}</span></span>
 </div>;
}
