import { FaCheckCircle, FaInfoCircle } from 'react-icons/fa';
export default function SelectionNotice({message,choices}:{message:string;choices:{name:string;image:string}[]}){
 // Selection feedback stays with the form, never over the Live player.
 return <div data-selection-notice role="status" aria-live="polite" aria-atomic="true" className="flex items-center gap-1 text-[11px] leading-relaxed text-[var(--gold)]">
  {choices.length>0?<FaCheckCircle aria-hidden="true" className="h-3 w-3 shrink-0"/>:<FaInfoCircle aria-hidden="true" className="h-3 w-3 shrink-0"/>}
  <span className="min-w-0 break-words">{message}<span className="sr-only"> {choices.map(choice=>choice.name).join(' + ')}</span></span>
 </div>;
}
