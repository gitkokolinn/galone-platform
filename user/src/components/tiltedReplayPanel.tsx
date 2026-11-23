import {stopGameAudio} from '../utils/roundAudio';
import {useState} from 'react';
import {useLanguage,translate} from '../i18n';
import {uploadedReplayUrl} from '../utils/replayMedia';
import type {TiltedEvidence} from '../utils/replayMedia';
import {FaFilm,FaRedo,FaExternalLinkAlt,FaCheckCircle} from 'react-icons/fa';
import {RefundNotice} from './drawWait';
import '../tiltedReplay.css';
export default function TiltedReplayPanel({round,evidence,embedded=false}:{round:number;evidence:TiltedEvidence;embedded?:boolean}){
 const[language]=useLanguage(),[failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0);
 const t=(key:string)=>translate(key,language),src=uploadedReplayUrl(evidence.url);
 return <section data-tilted-replay data-live-region={embedded?undefined:true} data-live-presentation="replay" data-replay-phase={evidence.status} className={`tilted-replay flex w-full shrink-0 flex-col overflow-hidden ${embedded?'absolute inset-0 z-[80] h-full':'game-live-region h-[40vh] lg:h-full lg:w-[45vw]'}`}>
  <header className="tilted-replay-header"><span>{t('round_prefix')} #{round}</span><h2><FaFilm aria-hidden="true"/>{t('tilted_replay_title')}</h2></header>
  {evidence.status==='waiting'?<div data-replay-waiting role="status" className="tilted-replay-waiting">
   <RefundNotice t={t} reason="an_sao"/>
   <div className="tilted-replay-progress"><p><FaFilm aria-hidden="true"/>{t('tilted_waiting_video')}</p><span data-replay-waiting-dots className="live-waiting-dots" aria-hidden="true"><span/><span/><span/></span></div>
   <p className="tilted-replay-note">{t('tilted_next_after_video')}</p>
  </div>:src?<div className="tilted-replay-media">
   <p className="tilted-replay-refunded"><FaCheckCircle aria-hidden="true"/>{t('cancel_refund_body')}</p>
   {failed?<div role="alert" className="tilted-replay-error"><p>{t('tilted_video_error')}</p><div><button onClick={()=>{setFailed(false);setAttempt(n=>n+1)}}><FaRedo aria-hidden="true"/>{t('retry')}</button><a href={src} target="_blank" rel="noopener noreferrer"><FaExternalLinkAlt aria-hidden="true"/>{t('open_in_new_window')}</a></div></div>:<video key={src+attempt} data-tilted-video src={src} aria-label={`${t('view_replay')} #${round}`} controls autoPlay muted playsInline preload="auto" onVolumeChange={event=>{if(!event.currentTarget.muted&&event.currentTarget.volume>0)stopGameAudio()}} onError={()=>setFailed(true)}/>}
   <p role="status" className="tilted-replay-note">{t('tilted_showing_video')}</p>
  </div>:<p role="alert" className="tilted-replay-error">{t('tilted_video_error')}</p>}
 </section>;
}
