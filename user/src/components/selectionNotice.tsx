import { FaCheckCircle, FaInfoCircle } from 'react-icons/fa';
export default function SelectionNotice({message,choices}:{message:string;choices:{name:string;image:string}[]}){
 // Selection feedback stays with the form, never over the Live player.
 return <div data-selection-notice role="status" aria-live="polite" aria-atomic="true" className="flex min-h-9 items-center gap-2 py-1 text-xs leading-relaxed text-[var(--gold)]">
  {choices.length>0?<FaCheckCircle aria-hidden="true" className="h-3.5 w-3.5 shrink-0"/>:<FaInfoCircle aria-hidden="true" className="h-3.5 w-3.5 shrink-0"/>}
  <span className="min-w-0 break-words">{message}{choices.length>0&&<span className="ml-2 text-white/80">{choices.map(choice=>choice.name).join(' + ')}</span>}</span>
 </div>;
}
