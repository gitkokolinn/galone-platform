import {useState} from 'react';
import {useLanguage,translate} from '../i18n';
import {uploadedReplayUrl} from '../utils/replayMedia';
import type {TiltedEvidence} from '../utils/replayMedia';
export default function TiltedReplayPanel({round,evidence}:{round:number;evidence:TiltedEvidence}){
 const[language]=useLanguage(),[failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0);
 const t=(key:string)=>translate(key,language),src=uploadedReplayUrl(evidence.url);
 return <section data-tilted-replay data-replay-phase={evidence.status} className="flex h-[40vh] w-full shrink-0 flex-col overflow-hidden border border-[var(--gold)]/35 bg-[#100d09] text-white lg:h-full lg:w-[45vw]">
  <header className="flex shrink-0 flex-wrap items-center justify-between gap-1 border-b border-[var(--gold)]/25 px-3 py-2"><span className="text-xs font-bold text-[var(--gold)]">{t('round_prefix')} #{round}</span><h2 className="text-xs font-bold text-amber-200">{t('history_cancel_an_sao')}</h2></header>
  {evidence.status==='waiting'?<div role="status" className="flex flex-1 flex-col items-center justify-center gap-3 px-5 text-center"><span aria-hidden="true" className="text-3xl">🎬</span><p className="text-sm font-bold text-[var(--gold)]">{t('tilted_waiting_video')}</p><p className="max-w-md text-xs leading-loose text-white/70">{t('tilted_next_after_video')}</p></div>:src?<div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-1 p-2">
   {failed?<div role="alert" className="flex flex-col items-center gap-2 p-3 text-center text-xs"><p>{t('tilted_video_error')}</p><button className="min-h-11 rounded-lg border border-[var(--gold)]/40 px-4 text-[var(--gold)]" onClick={()=>{setFailed(false);setAttempt(n=>n+1)}}>{t('retry')}</button><a href={src} target="_blank" rel="noopener noreferrer" className="min-h-11 py-2 underline">{t('open_in_new_window')}</a></div>:<video key={src+attempt} data-tilted-video src={src} aria-label={`${t('view_replay')} #${round}`} controls autoPlay muted playsInline preload="auto" onError={()=>setFailed(true)} className="min-h-0 w-full flex-1 rounded-lg bg-black object-contain"/>}
   <p role="status" className="shrink-0 px-2 text-center text-[10px] leading-relaxed text-white/75">{t('tilted_showing_video')}</p>
  </div>:<p role="alert" className="p-5 text-sm">{t('tilted_video_error')}</p>}
 </section>;
}
