import {createPortal} from 'react-dom';
export default function SubmissionNotice({type,title,message,closeLabel,onClose}:{type:'success'|'error';title:string;message:string;closeLabel:string;onClose:()=>void}){
 const success=type==='success';
 // Render outside the route's scrolling/stacking containers so the whole notice stays visible.
 return createPortal(<div data-submission-notice role={success?'status':'alert'} className="pointer-events-none fixed inset-x-0 z-[100000000] flex justify-center px-3 sm:justify-end sm:px-4" style={{top:'calc(var(--test-notice-height, 0px) + env(safe-area-inset-top, 0px) + 12px)'}}>
  <div className={`pointer-events-auto flex w-full max-w-sm items-start gap-2 overflow-hidden rounded-xl border border-l-4 bg-[#17130f] p-3 text-white shadow-xl ${success?'border-white/15 border-l-emerald-400':'border-white/15 border-l-red-400'}`} style={{maxHeight:'calc(100dvh - var(--test-notice-height, 0px) - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px) - 24px)'}}>
   <span aria-hidden="true" className={`mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-lg font-bold ${success?'bg-emerald-400/15 text-emerald-300':'bg-red-400/15 text-red-300'}`}>{success?'✓':'!'}</span>
   <div className="flex min-h-0 min-w-0 flex-1 flex-col self-stretch py-1"><p className="shrink-0 break-words text-sm font-bold text-[var(--gold)]">{title}</p><p data-submission-message className="mt-1 min-h-0 overflow-y-auto overscroll-contain whitespace-pre-line break-words text-sm leading-relaxed text-white/85" style={{overflowWrap:'anywhere'}}>{message}</p></div>
   <button type="button" onClick={onClose} aria-label={closeLabel} className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-xl text-white/70 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[var(--gold)]">×</button>
  </div>
 </div>,document.body);
}
