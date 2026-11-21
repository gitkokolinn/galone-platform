import type {ReactNode} from 'react';
import {FaClock, FaStream} from 'react-icons/fa';
export default function LiveToolbar({round,status,tone,url,label,activityLabel,activityExpanded,onActivityToggle}:{round:string;status:ReactNode;tone:string;url:string;label:string;activityLabel?:string;activityExpanded?:boolean;onActivityToggle?:()=>void}){
 const state=tone.includes('green')?'open':tone.includes('red')?'closed':tone.includes('amber')?'results':'other';
 const style={open:'border-emerald-400/35 bg-[#10251d]',closed:'border-red-400/35 bg-[#2b171b]',results:'border-amber-400/35 bg-[#29200e]',other:'border-[var(--gold)]/25 bg-[#100d09]'}[state];
 const dot={open:'bg-emerald-400',closed:'bg-red-400',results:'bg-amber-300',other:tone}[state];
 const clock=typeof status==='string'?status.match(/\b\d{1,3}:\d{2}(?::\d{2})?\b/)?.[0]:undefined;
 const caption=typeof status==='string'&&clock?status.replace(clock,'').replace(/[—–-]\s*$/,'').trim():status;
 return <div data-live-toolbar data-live-state={state} className={`live-toolbar grid shrink-0 items-center gap-x-1 border-b px-2 text-white ${style}`}>
  <div className="col-start-1 row-start-1 flex min-w-0 items-center gap-1.5">
   <span data-live-round title={round} className="min-w-0 overflow-hidden whitespace-nowrap rounded-md border border-[var(--gold)]/35 bg-[var(--gold)]/10 px-2 py-0.5 text-[13px] font-bold leading-5 text-[var(--gold)]">{round}</span>
   {clock&&<span data-live-countdown role="timer" aria-live="off" className="flex shrink-0 items-center gap-1 rounded-md bg-black/25 px-1.5 py-0.5 font-mono text-sm font-bold leading-5 tabular-nums text-white"><FaClock aria-hidden="true" className="h-2.5 w-2.5 text-amber-300"/>{clock}</span>}
  </div>
  {onActivityToggle&&<button type="button" data-activity-toggle={activityExpanded?undefined:''} data-activity-close={activityExpanded?'':undefined} aria-label={activityLabel} title={activityLabel} aria-controls="live-activity" aria-expanded={activityExpanded} onClick={onActivityToggle} className={`flex h-11 w-11 items-center justify-center rounded-full ${activityExpanded?'text-[var(--gold)]':'text-white/65'} hover:bg-white/10`}><FaStream aria-hidden="true" className="h-3.5 w-3.5"/></button>}
  <a href={url} target="_blank" rel="noopener noreferrer" aria-label={label} title={label} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[var(--gold)]"><svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="white"><rect width="24" height="18" y="3" rx="5" fill="#b91c1c"/><path d="m10 8 6 4-6 4z"/></svg></a>
  <div data-live-status className="col-start-1 row-start-2 flex min-w-0 items-center gap-1.5 overflow-hidden">{typeof caption==='string'&&<span aria-hidden="true" className={`h-1 w-1 shrink-0 rounded-full ${dot}`}/>}<div className="min-w-0 flex-1 overflow-hidden whitespace-nowrap text-left text-[11px] leading-[22px] text-white/90" title={typeof caption==='string'?caption:undefined}>{caption}</div></div>
 </div>;
}
