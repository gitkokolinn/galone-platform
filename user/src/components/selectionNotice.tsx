import NoticePortal from './noticePortal';
export default function SelectionNotice({message,choices}:{message:string;choices:{name:string;image:string}[]}){
 return <NoticePortal><div data-selection-notice role="status" aria-live="polite" className="pointer-events-none flex items-center justify-center">
  <div className="w-full max-w-xs rounded-xl border border-[var(--gold)]/50 bg-[#17110b] px-4 py-3 text-center text-white shadow-xl">
   <div className="flex items-center justify-center gap-2"><span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--gold)]/15 text-sm font-bold text-[var(--gold)]">{choices.length||'!'}</span><p className="text-sm font-bold leading-relaxed text-[var(--gold)]">{message}</p></div>
   {choices.length>0&&<div className="mt-2 flex flex-wrap items-center justify-center gap-2 border-t border-white/10 pt-2">{choices.map((choice,i)=><span key={choice.name} className="flex items-center gap-1.5 text-xs text-white/85">{i>0&&<span aria-hidden="true" className="mr-1 text-[var(--gold)]">+</span>}<img src={choice.image} alt="" className="h-7 w-7 rounded-full"/>{choice.name}</span>)}</div>}
  </div>
 </div></NoticePortal>;
}
