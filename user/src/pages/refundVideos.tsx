import {uploadedReplayUrl} from '../utils/replayMedia';
import {useEffect,useState} from 'react';
import {useSearchParams,Link,useLocation} from 'react-router-dom';
import {useLanguage,translate,formatDate} from '../i18n';
import {TEST_API_BASE} from '../config';
interface Replay{drawing_id:number;web_link:string|null;created_at:string|null}
function safeMedia(value:string|null){const uploaded=uploadedReplayUrl(value);if(uploaded)return{embed:false,url:uploaded};if(!value)return null;try{const u=new URL(value,location.origin);if(u.protocol==='https:'&&['www.youtube.com','www.youtube-nocookie.com'].includes(u.hostname)&&/^\/embed\/[A-Za-z0-9_-]{11}$/.test(u.pathname)){const start=u.searchParams.get('start');return{embed:true,url:u.origin+u.pathname+(start&&/^\d+$/.test(start)?'?start='+start:'')}}if(u.origin===location.origin&&/\.(mp4|webm)$/i.test(u.pathname))return{embed:false,url:u.href}}catch{/* Untrusted legacy links must not render. */}return null}
export default function RefundVideos(){
 const location=useLocation();const home=location.pathname.startsWith('/preview')?'/preview':'/';
 const[language]=useLanguage();const t=(key:string)=>translate(key,language);const[params]=useSearchParams();const id=Number(params.get('round'))||0;const[rows,setRows]=useState<Replay[]>([]),[busy,setBusy]=useState(true),[error,setError]=useState(false),[retry,setRetry]=useState(0),[selected,setSelected]=useState<number|null>(id||null);
 useEffect(()=>{
  const controller=new AbortController();let running=false,needsRefresh=true;
  setBusy(true);setError(false);
  const load=async(initial=false)=>{if(running)return;running=true;
   try{const response=await fetch(`${TEST_API_BASE}/drawing/refund-videos?limit=30${id?'&drawing_id='+id:''}`,{signal:controller.signal});if(!response.ok)throw Error('replay');const data=await response.json();if(!controller.signal.aborted){setRows(data.videos??[]);setError(false);needsRefresh=(data.videos??[]).some((row:Replay)=>!row.web_link);}}
   catch{if(initial&&!controller.signal.aborted)setError(true)}
   finally{running=false;if(!controller.signal.aborted)setBusy(false)}
  };
  void load(true);const timer=setInterval(()=>{if(needsRefresh)void load()},3000);
  return()=>{clearInterval(timer);controller.abort()};
 },[id,retry]);

 return <div data-refund-videos className="mx-auto min-h-screen max-w-4xl space-y-3 bg-[#0b0b0b] p-3 pb-12 text-white"><header className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 py-2"><h1 className="text-lg font-bold text-[var(--gold)]">{t('refund_videos')}</h1><Link className="flex min-h-11 items-center text-sm underline" to={home}>{t('back')}</Link></header>
 {busy?<p role="status">{t('loading_refund_videos')}</p>:error?<div role="alert"><p>{t('network_error_retry')}</p><button className="min-h-11 underline" onClick={()=>setRetry(r=>r+1)}>{t('reload')}</button></div>:rows.length===0?<p className="py-6 text-sm text-white/70">{t('no_refund_videos')}</p>:rows.map(row=>{const media=safeMedia(row.web_link);return <section key={row.drawing_id} className="rounded-xl border border-[var(--gold)]/25 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-bold text-amber-200">{t('round_prefix')} #{row.drawing_id} · {t('history_cancel_an_sao')}</h2><p className="text-xs text-white/60">{row.created_at?formatDate(row.created_at):''}</p></div>{media?<><button onClick={()=>setSelected(selected===row.drawing_id?null:row.drawing_id)} aria-expanded={selected===row.drawing_id} className="mt-2 min-h-11 rounded-lg border border-[var(--gold)]/40 px-3 text-sm font-bold text-[var(--gold)]">▶ {t('view_replay')}</button>{selected===row.drawing_id&&<div className="mt-3">{media.embed?<iframe title={`${t('view_replay')} #${row.drawing_id}`} src={media.url} className="aspect-video w-full rounded-lg border-0" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/>:<video src={media.url} controls playsInline className="aspect-video w-full rounded-lg"/>}<a href={media.url} target="_blank" rel="noopener noreferrer" className="mt-2 flex min-h-11 items-center text-sm underline">{t('open_in_new_window')}</a></div>}</>:<p className="mt-3 text-sm text-white/70">{t('replay_add_help')}</p>}</section>})}
 </div>;
}
