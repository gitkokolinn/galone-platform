import {useCallback,useLayoutEffect,useRef} from 'react';
import type {ReactNode} from 'react';
import {FaStream, FaTimes} from 'react-icons/fa';
import {translate,useLanguage} from '../i18n';
export default function LiveToolbar({round,status,tone,url,label,activityLabel,activityExpanded,onActivityToggle}:{round:string;status:ReactNode;tone:string;url:string;label:string;activityLabel?:string;activityExpanded?:boolean;onActivityToggle?:()=>void}){
 const [language]=useLanguage();
 const copyRef=useRef<HTMLDivElement>(null),lineRef=useRef<HTMLDivElement>(null);
 const fit=useCallback(()=>{
  const box=copyRef.current,line=lineRef.current;
  if(!box||!line||!box.clientWidth)return;
  line.style.setProperty('--live-toolbar-text-size','15px');
  const available=box.clientWidth-1,width=line.getBoundingClientRect().width;
  if(width<=available)return;
  // Reserve fixed gaps, timer padding and the wait icon while scaling glyphs.
  const size=Math.max(9,Math.min(15,15*(available-40)/Math.max(1,width-40)));
  line.style.setProperty('--live-toolbar-text-size',`${Math.floor(size*10)/10}px`);
 },[]);
 useLayoutEffect(()=>{fit();},[fit,round,status,language]);
 useLayoutEffect(()=>{
  const box=copyRef.current,line=lineRef.current;if(!box||!line)return;
  let disposed=false,frame=0;
  const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(fit);};
  let observedWidth=box.clientWidth;
  const resize=typeof ResizeObserver==='undefined'?null:new ResizeObserver(()=>{const width=box.clientWidth;if(width!==observedWidth){observedWidth=width;schedule();}});
  resize?.observe(box);
  const changes=new MutationObserver(fit);changes.observe(line,{childList:true,characterData:true,subtree:true});
  document.fonts.ready.then(()=>{if(!disposed)schedule();});
  document.fonts.addEventListener('loadingdone',schedule);window.addEventListener('resize',schedule);
  return()=>{disposed=true;cancelAnimationFrame(frame);resize?.disconnect();changes.disconnect();document.fonts.removeEventListener('loadingdone',schedule);window.removeEventListener('resize',schedule);};
 },[fit]);
 const toggleLabel=translate(activityExpanded?'activity_hide':'activity_show',language);
 const state=tone.includes('green')?'open':tone.includes('red')?'closed':tone.includes('amber')?'results':'other';
 const style={open:'border-emerald-400/35 bg-[#10251d]',closed:'border-red-400/35 bg-[#2b171b]',results:'border-amber-400/35 bg-[#29200e]',other:'border-[var(--gold)]/25 bg-[#100d09]'}[state];
 const dot={open:'bg-emerald-400',closed:'bg-red-400',results:'bg-amber-300',other:tone}[state];
 const clock=typeof status==='string'?status.match(/\b\d{1,3}:\d{2}(?::\d{2})?\b/)?.[0]:undefined;
 const caption=typeof status==='string'&&clock?status.replace(clock,'').replace(/[—–-]\s*$/,'').trim():status;
 return <div data-live-toolbar data-live-state={state} className={`live-toolbar flex shrink-0 items-center gap-x-1 border-b px-2 text-white ${style}`}>
  <div ref={copyRef} className="live-toolbar-copy min-w-0 overflow-hidden">
  <div ref={lineRef} data-live-toolbar-line className="live-toolbar-line inline-flex items-center gap-1.5 whitespace-nowrap">
   <span data-live-round title={round} className="whitespace-nowrap shrink-0 font-semibold text-[var(--gold)]">{round}</span>
   <div data-live-status className="flex shrink-0 items-center gap-1 font-medium text-white/90">
    {typeof caption==='string'&&<span aria-hidden="true" className={`h-1 w-1 shrink-0 rounded-full ${dot}`}/>}
    <div data-live-caption className="shrink-0" title={typeof caption==='string'?caption:undefined}>{caption}</div>
    {clock&&<span data-live-countdown role="timer" aria-live="off" className="live-toolbar-timer shrink-0 font-mono font-bold tabular-nums text-amber-200">{clock}</span>}
   </div>
  </div>
  </div>
  {onActivityToggle&&<button type="button" data-activity-toggle={activityExpanded?undefined:''} data-activity-close={activityExpanded?'':undefined} aria-label={`${toggleLabel} · ${activityLabel}`} title={`${toggleLabel} · ${activityLabel}`} aria-controls="live-activity" aria-expanded={activityExpanded} aria-pressed={activityExpanded} onClick={onActivityToggle} className={`activity-switch flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${activityExpanded?'border-amber-300/45 bg-amber-400/15 text-amber-200':'border-white/10 bg-white/5 text-white/75'} hover:bg-white/10`}>
   {activityExpanded?<FaTimes aria-hidden="true" className="h-3 w-3"/>:<FaStream aria-hidden="true" className="h-3 w-3"/>}
  </button>}
  <a href={url} target="_blank" rel="noopener noreferrer" aria-label={label} title={label} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[var(--gold)]"><svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="white"><rect width="24" height="18" y="3" rx="5" fill="#b91c1c"/><path d="m10 8 6 4-6 4z"/></svg></a>
 </div>;
}
