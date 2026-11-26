import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Radio,Video,RefreshCw,AlertTriangle,Settings,RectangleVertical,RectangleHorizontal,Maximize2,Minimize2} from 'lucide-react';

export default function LiveMonitor({t,frame,videoURL,reload,revision,livePaused,autoPauseReason,monitorAlert,monitorWarningText,freshnessNotice,freshnessState,videoState,listenPlayer,startPlayer,onRefresh,onSettings}){
 const panel=useRef(null),expandButton=useRef(null);
 const[expanded,setExpanded]=useState(false),[portrait,setPortrait]=useState(()=>{try{return localStorage.getItem('live-staff-monitor-layout')==='portrait'}catch{return false}});
 useEffect(()=>{try{localStorage.setItem('live-staff-monitor-layout',portrait?'portrait':'landscape')}catch{}},[portrait]);
 // Keep the same iframe in place. Expansion changes layout and focus only.
 useLayoutEffect(()=>{
  if(!expanded)return;
  const section=panel.current,previous=document.activeElement,overflow=document.body.style.overflow,inert=[];
  for(let node=section;node?.parentElement&&node.parentElement!==document.body;node=node.parentElement){
   for(const sibling of node.parentElement.children)if(sibling!==node){inert.push([sibling,sibling.inert]);sibling.inert=true}
  }
  document.body.style.overflow='hidden';
  section.querySelector('[data-monitor-exit]')?.focus();
  const keyboard=event=>{
   if(event.key==='Escape'){event.preventDefault();setExpanded(false);return}
   if(event.key!=='Tab')return;
   const controls=[...section.querySelectorAll('button:not(:disabled),a[href],input')].filter(e=>e.getClientRects().length);
   const first=controls[0],last=controls.at(-1);if(!first)return;
   if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus()}
   else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}
  };
  document.addEventListener('keydown',keyboard);
  return()=>{document.removeEventListener('keydown',keyboard);document.body.style.overflow=overflow;for(const[element,value]of inert)element.inert=value;(previous?.isConnected?previous:expandButton.current)?.focus()};
 },[expanded]);
 return <section ref={panel} className={'panel monitor-panel'+(expanded?' is-expanded':'')} data-monitor-layout={portrait?'portrait':'landscape'} role={expanded?'dialog':undefined} aria-modal={expanded?'true':undefined} aria-label={expanded?t.live:undefined}>
  <div className="monitor-heading"><h2><Radio size={17}/>{t.live}</h2><span className="muted">ဗီဒီယိုအသံ ပိတ်ထားသည်</span>{expanded&&<button className="monitor-exit" data-monitor-exit onClick={()=>setExpanded(false)}><Minimize2 size={18}/>ပြန်ချုံ့မည်</button>}</div>
  <div className="monitor-content">
   <div className="video-frame">
    {videoURL&&!livePaused?<iframe ref={frame} key={videoURL+reload+String(revision)} title={t.live} src={videoURL} tabIndex={-1} allow="autoplay; encrypted-media; fullscreen" referrerPolicy="strict-origin-when-cross-origin" onLoad={()=>{listenPlayer();startPlayer()}}/>:null}
    {(!videoURL||monitorAlert)&&<div className="video-empty" role={freshnessNotice&&freshnessState==='checking'?'status':monitorAlert?'alert':'status'} aria-label={monitorAlert?monitorWarningText:t.noVideo} data-live-warning={monitorAlert||undefined} data-live-staff-freshness={freshnessNotice?freshnessState:undefined} data-live-staff-stopped={videoURL&&livePaused?autoPauseReason||'paused':undefined}>
     {freshnessNotice&&freshnessState==='checking'?<RefreshCw size={20}/>:monitorAlert?<AlertTriangle size={20}/>:<Video size={25}/>}
     <span>{monitorAlert?monitorWarningText:t.noVideo}</span>
    </div>}
   </div>
   <div className="monitor-info">
    {!monitorAlert&&<p className="monitor-status">{t[videoState]}</p>}
    <div className="monitor-tools">
     <button className="quiet refresh-live" aria-label={t.refresh} title={t.refresh} disabled={!videoURL||livePaused} onClick={onRefresh}><RefreshCw size={15}/><span>{t.refresh}</span></button>
     <button className="quiet monitor-aspect" data-monitor-aspect aria-pressed={portrait} aria-label={portrait?'အလျားလိုက်ကြည့်မည်':'ဒေါင်လိုက်ကြည့်မည်'} title={portrait?'အလျားလိုက်ကြည့်မည်':'ဒေါင်လိုက်ကြည့်မည်'} onClick={()=>setPortrait(v=>!v)}>{portrait?<RectangleHorizontal size={17}/>:<RectangleVertical size={17}/>}<span>{portrait?'အလျားလိုက်':'ဒေါင်လိုက်'}</span></button>
     <button ref={expandButton} className="quiet monitor-expand" data-monitor-expand aria-expanded={expanded} aria-label={expanded?'ပြန်ချုံ့မည်':'ချဲ့ကြည့်မည်'} title={expanded?'ပြန်ချုံ့မည်':'ချဲ့ကြည့်မည်'} onClick={()=>setExpanded(v=>!v)}>{expanded?<Minimize2 size={17}/>:<Maximize2 size={17}/>}<span>{expanded?'ပြန်ချုံ့':'ချဲ့ကြည့်'}</span></button>
     <button className="quiet monitor-settings" aria-label="တိုက်ရိုက် သတ်မှတ်ချက်များ" title="တိုက်ရိုက် သတ်မှတ်ချက်များ" onClick={()=>{setExpanded(false);onSettings()}}><Settings size={15}/><span>ဆက်တင်များ</span></button>
    </div>
   </div>
  </div>
 </section>;
}
