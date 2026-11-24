import {requestSignal} from '../utils/requestDeadline';
import {uploadedReplayUrl} from '../utils/replayMedia';
import {useEffect,useRef,useState} from 'react';
import {useSearchParams,useOutletContext} from 'react-router-dom';
import {useLanguage,translate,formatDate} from '../i18n';
import {TEST_API_BASE} from '../config';
import {FaExclamationTriangle,FaSync} from 'react-icons/fa';
interface Replay{drawing_id:number;web_link:string|null;created_at:string|null}
function safeMedia(value:string|null){const uploaded=uploadedReplayUrl(value);if(uploaded)return{embed:false,url:uploaded};if(!value)return null;try{const u=new URL(value,location.origin);if(u.protocol==='https:'&&['www.youtube.com','www.youtube-nocookie.com'].includes(u.hostname)&&/^\/embed\/[A-Za-z0-9_-]{11}$/.test(u.pathname)){const start=u.searchParams.get('start');return{embed:true,url:u.origin+u.pathname+(start&&/^\d+$/.test(start)?'?start='+start:'')}}if(u.origin===location.origin&&/\.(mp4|webm)$/i.test(u.pathname))return{embed:false,url:u.href}}catch{/* Untrusted legacy links must not render. */}return null}
function RecordedReplay({url,title,t}:{url:string;title:string;t:(key:string)=>string}){
 const[failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0);
 return <div data-recorded-replay className="relative aspect-video overflow-hidden rounded-lg border border-white/10 bg-black">
  <video key={attempt} src={url} aria-label={title} controls playsInline hidden={failed} onError={()=>setFailed(true)} onLoadedData={()=>setFailed(false)} className="h-full w-full"/>
  {failed&&<div role="alert" data-replay-media-error className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-zinc-950 p-3 text-center text-xs leading-loose text-amber-100"><FaExclamationTriangle aria-hidden="true" className="text-sm text-amber-300"/><p>{t('replay_load_failed')}</p><button type="button" data-replay-media-retry onClick={()=>{setFailed(false);setAttempt(value=>value+1)}} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--gold)]/40 px-3 text-xs font-bold text-[var(--gold)]"><FaSync aria-hidden="true"/>{t('retry')}</button></div>}
 </div>;
}
export default function RefundVideos(){
 const[language]=useLanguage();const t=(key:string)=>translate(key,language);const[params]=useSearchParams();const id=Number(params.get('round'))||0;const[rows,setRows]=useState<Replay[]>([]),[busy,setBusy]=useState(true),[error,setError]=useState(false),[selected,setSelected]=useState<number|null>(id||null);
 const context=useOutletContext<{game?:{currentDrawing?:{id:number;cancel_reason?:string|null;tilted_video?:{status:string;url:string|null;published_at:string|null}|null}|null}}>();
 const drawing=context?.game?.currentDrawing,clip=drawing?.tilted_video;
 const clipRevision=[drawing?.cancel_reason==='an_sao'?drawing.id:'',clip?.status,clip?.url,clip?.published_at].join(':');
 const refresh=useRef<()=>void>(()=>{}),previousClip=useRef(clipRevision);
 useEffect(()=>{
  const controller=new AbortController();let running=false,needsRefresh=true,queued=false,failedRead=false;
  setRows([]);setSelected(id||null);setBusy(true);setError(false);
  const load=async(queue=false)=>{if(controller.signal.aborted)return;if(running){if(queue)queued=true;return;}running=true;setBusy(true);setError(false);
   try{const response=await fetch(`${TEST_API_BASE}/drawing/refund-videos?limit=30${id?'&drawing_id='+id:''}`,{signal:requestSignal(controller.signal)});if(!response.ok)throw Error('replay');const data=await response.json();if(!Array.isArray(data.videos))throw Error('replay');if(!controller.signal.aborted){setRows(data.videos);failedRead=false;needsRefresh=data.videos.some((row:Replay)=>!row.web_link);}}
   catch{if(!controller.signal.aborted){failedRead=true;setError(true)}}
   finally{running=false;if(!controller.signal.aborted){setBusy(false);if(queued){queued=false;void load()}}}
  };
  refresh.current=()=>{void load(true)};void load();
  const visible=()=>{if(document.visibilityState==='visible'&&navigator.onLine!==false)void load(true)},timer=setInterval(()=>{if(needsRefresh&&!failedRead&&document.visibilityState==='visible'&&navigator.onLine!==false)void load()},3000);
  document.addEventListener('visibilitychange',visible);window.addEventListener('focus',visible);window.addEventListener('online',visible);
  return()=>{clearInterval(timer);controller.abort();refresh.current=()=>{};document.removeEventListener('visibilitychange',visible);window.removeEventListener('focus',visible);window.removeEventListener('online',visible)};
 },[id]);
 useEffect(()=>{if(previousClip.current!==clipRevision){previousClip.current=clipRevision;refresh.current()}},[clipRevision]);

 return <div data-refund-videos className="mx-auto min-h-screen max-w-4xl space-y-3 bg-[#0b0b0b] p-3 pb-12 text-white"><header className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 py-2"><h1 className="text-lg font-bold text-[var(--gold)]">{t('refund_videos')}</h1><button type="button" data-replay-list-refresh disabled={busy} onClick={()=>refresh.current()} aria-label={t('refresh')} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--gold)]/30 px-3 text-xs text-[var(--gold)] disabled:opacity-50"><FaSync aria-hidden="true" className={busy?'animate-spin':''}/>{t('refresh')}</button></header>
 {error&&<div role="alert" data-replay-list-error className="rounded-xl border border-amber-300/30 bg-amber-300/10 p-3 text-xs leading-loose text-amber-100"><p>{t('network_error_retry')}</p><button type="button" disabled={busy} className="min-h-11 underline" onClick={()=>refresh.current()}>{t('reload')}</button></div>}
 {busy&&!rows.length?<p role="status">{t('loading_refund_videos')}</p>:!busy&&!error&&!rows.length?<p className="py-6 text-sm text-white/70">{t('no_refund_videos')}</p>:null}
 {rows.map(row=>{const media=safeMedia(row.web_link);return <section key={row.drawing_id} className="rounded-xl border border-[var(--gold)]/25 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-bold text-amber-200">{t('round_prefix')} #{row.drawing_id} · {t('history_cancel_an_sao')}</h2><p className="text-xs text-white/60">{row.created_at?formatDate(row.created_at):''}</p></div>{media?<><button onClick={()=>setSelected(selected===row.drawing_id?null:row.drawing_id)} aria-expanded={selected===row.drawing_id} className="mt-2 min-h-11 rounded-lg border border-[var(--gold)]/40 px-3 text-sm font-bold text-[var(--gold)]">▶ {t('view_replay')}</button>{selected===row.drawing_id&&<div className="mt-3">{media.embed?<iframe title={`${t('view_replay')} #${row.drawing_id}`} src={media.url} className="aspect-video w-full rounded-lg border-0" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/>:<RecordedReplay key={media.url} url={media.url} title={`${t('view_replay')} #${row.drawing_id}`} t={t}/>}<a href={media.url} target="_blank" rel="noopener noreferrer" className="mt-2 flex min-h-11 items-center text-sm underline">{t('open_in_new_window')}</a></div>}</>:<p className="mt-3 text-sm text-white/70">{t('replay_add_help')}</p>}</section>})}
 </div>;
}
