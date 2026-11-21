import type {ReactNode} from 'react';
import {FaStream} from 'react-icons/fa';
export default function LiveToolbar({round,status,tone,url,label,activityLabel,activityExpanded,onActivityToggle}:{round:string;status:ReactNode;tone:string;url:string;label:string;activityLabel?:string;activityExpanded?:boolean;onActivityToggle?:()=>void}){
 const state=tone.includes('green')?'open':tone.includes('red')?'closed':tone.includes('amber')?'results':'other';
 const style={open:'border-emerald-400/50 bg-[#10291e]',closed:'border-red-400/50 bg-[#301719]',results:'border-amber-400/50 bg-[#29200e]',other:'border-[var(--gold)]/25 bg-[#100d09]'}[state];
 const dot={open:'bg-emerald-400',closed:'bg-red-400',results:'bg-amber-300',other:tone}[state];
 return <div data-live-toolbar data-live-state={state} className={`live-toolbar grid shrink-0 items-center gap-x-1 border-b px-2 text-white ${style}`}>
  <span data-live-round className="col-start-1 row-start-1 min-w-0 self-end break-words text-[11px] font-semibold leading-relaxed text-[var(--gold)]">{round}</span>
  {onActivityToggle&&<button type="button" data-activity-toggle={activityExpanded?undefined:''} data-activity-close={activityExpanded?'':undefined} aria-label={activityLabel} title={activityLabel} aria-controls="live-activity" aria-expanded={activityExpanded} onClick={onActivityToggle} className={`flex h-11 w-11 items-center justify-center rounded-full ${activityExpanded?'text-[var(--gold)]':'text-white/65'} hover:bg-white/10`}><FaStream aria-hidden="true" className="h-3.5 w-3.5"/></button>}
  <a href={url} target="_blank" rel="noopener noreferrer" aria-label={label} title={label} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[var(--gold)]"><svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="white"><rect width="24" height="18" y="3" rx="5" fill="#b91c1c"/><path d="m10 8 6 4-6 4z"/></svg></a>
  <div data-live-status className="col-start-1 row-start-2 flex min-w-0 items-center gap-1.5 self-start pb-1">{typeof status==='string'&&<span aria-hidden="true" className={`h-1 w-1 shrink-0 rounded-full ${dot}`}/>}<div className="min-w-0 break-words text-left text-[11px] leading-relaxed text-white/90">{status}</div></div>
 </div>;
}
