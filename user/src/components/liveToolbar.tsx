import type {ReactNode} from 'react';
import {FaStream, FaTimes} from 'react-icons/fa';
import {translate,useLanguage} from '../i18n';
export default function LiveToolbar({round,status,tone,url,label,activityLabel,activityExpanded,onActivityToggle}:{round:string;status:ReactNode;tone:string;url:string;label:string;activityLabel?:string;activityExpanded?:boolean;onActivityToggle?:()=>void}){
 const [language]=useLanguage();
 const toggleLabel=translate(activityExpanded?'activity_hide':'activity_show',language);
 const state=tone.includes('green')?'open':tone.includes('red')?'closed':tone.includes('amber')?'results':'other';
 const style={open:'border-emerald-400/35 bg-[#10251d]',closed:'border-red-400/35 bg-[#2b171b]',results:'border-amber-400/35 bg-[#29200e]',other:'border-[var(--gold)]/25 bg-[#100d09]'}[state];
 const dot={open:'bg-emerald-400',closed:'bg-red-400',results:'bg-amber-300',other:tone}[state];
 const clock=typeof status==='string'?status.match(/\b\d{1,3}:\d{2}(?::\d{2})?\b/)?.[0]:undefined;
 const caption=typeof status==='string'&&clock?status.replace(clock,'').replace(/[—–-]\s*$/,'').trim():status;
 return <div data-live-toolbar data-live-state={state} className={`live-toolbar grid shrink-0 items-center gap-x-1 border-b px-2 text-white ${style}`}>
  <div className="live-toolbar-copy flex min-w-0 flex-col justify-center">
   <span data-live-round title={round} className="w-fit max-w-full overflow-hidden whitespace-nowrap text-[10px] font-semibold leading-4 text-[var(--gold)]">{round}</span>
   <div data-live-status className="flex min-w-0 items-center gap-1 text-[10px] leading-[18px] text-white/90">
    {typeof caption==='string'&&<span aria-hidden="true" className={`h-1 w-1 shrink-0 rounded-full ${dot}`}/>}
    <div data-live-caption className="min-w-0 overflow-hidden text-ellipsis" title={typeof caption==='string'?caption:undefined}>{caption}</div>
    {clock&&<span data-live-countdown role="timer" aria-live="off" className="shrink-0 font-mono text-[11px] font-bold tabular-nums text-amber-200">{clock}</span>}
   </div>
  </div>
  {onActivityToggle&&<button type="button" data-activity-toggle={activityExpanded?undefined:''} data-activity-close={activityExpanded?'':undefined} aria-label={`${toggleLabel} · ${activityLabel}`} title={`${toggleLabel} · ${activityLabel}`} aria-controls="live-activity" aria-expanded={activityExpanded} onClick={onActivityToggle} className={`activity-switch flex h-11 shrink-0 items-center justify-center gap-1 rounded-lg border px-2 text-[10px] ${activityExpanded?'border-amber-300/45 bg-amber-400/15 text-amber-200':'border-white/10 bg-white/5 text-white/75'} hover:bg-white/10`}>
   {activityExpanded?<FaTimes aria-hidden="true" className="h-3 w-3"/>:<FaStream aria-hidden="true" className="h-3 w-3"/>}<span>{toggleLabel}</span>
  </button>}
  <a href={url} target="_blank" rel="noopener noreferrer" aria-label={label} title={label} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[var(--gold)]"><svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="white"><rect width="24" height="18" y="3" rx="5" fill="#b91c1c"/><path d="m10 8 6 4-6 4z"/></svg></a>
 </div>;
}
