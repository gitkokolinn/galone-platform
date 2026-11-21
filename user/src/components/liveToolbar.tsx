import type {ReactNode} from 'react';
export default function LiveToolbar({round,status,tone,url,label}:{round:string;status:ReactNode;tone:string;url:string;label:string}){
 const state=tone.includes('green')?'open':tone.includes('red')?'closed':tone.includes('amber')?'results':'other';
 const style={open:'border-emerald-400/50 bg-[#10291e]',closed:'border-red-400/50 bg-[#301719]',results:'border-amber-400/50 bg-[#29200e]',other:'border-[var(--gold)]/25 bg-[#100d09]'}[state];
 const dot={open:'bg-emerald-400',closed:'bg-red-400',results:'bg-amber-300',other:tone}[state];
 return <div data-live-toolbar data-live-state={state} className={`live-toolbar grid shrink-0 items-center gap-x-2 border-b border-l-4 px-2 py-1 text-white ${style}`}>
  <span data-live-round className="min-w-0 break-words rounded-md border border-[var(--gold)]/30 bg-black/20 px-2 py-1 text-center text-[11px] font-bold leading-relaxed text-[var(--gold)]">{round}</span>
  <div data-live-status className="flex min-w-0 items-center justify-center gap-1.5"><span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot}`}/><div className="min-w-0 break-words text-center text-xs leading-relaxed text-white">{status}</div></div>
  <a href={url} target="_blank" rel="noopener noreferrer" aria-label={label} title={label} className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-black/25 hover:bg-black/40 focus-visible:outline-2 focus-visible:outline-[var(--gold)]"><svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="white"><rect width="24" height="18" y="3" rx="5" fill="#b91c1c"/><path d="m10 8 6 4-6 4z"/></svg></a>
 </div>;
}
