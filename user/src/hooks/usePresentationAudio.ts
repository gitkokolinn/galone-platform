import {useEffect,useRef} from 'react';
import {useLanguage} from '../i18n';
import {presentGameAudio,releaseGameAudio,type RoundAudioPhase} from '../utils/roundAudio';

// The caller supplies the exact rendered result/refund/replay phase and round.
// Socket arrival is deliberately not an audio trigger.
export function usePresentationAudio(round:number|null|undefined,phase:RoundAudioPhase,closing=false,active=true){
 const owner=useRef({}),seenSnapshot=useRef(false),[language]=useLanguage();
 useEffect(()=>{
  const valid=Number.isSafeInteger(round)&&Number(round)>0;
  const initial=!seenSnapshot.current;
  // 'waiting' can be the transient render before the stored overlay state
  // catches up to the first server snapshot. It is not a lifecycle transition.
  if(valid&&phase!=='waiting')seenSnapshot.current=true;
  // Landing on an already open/closed/night snapshot is quiet. A newly mounted
  // visible result is eligible once; the per-tab ledger prevents a replay.
  presentGameAudio(owner.current,round,phase,active&&(!initial||phase==='result'||phase==='cancelled'),closing,language);
 },[round,phase,language,closing,active]);
 useEffect(()=>{const token=owner.current;return()=>releaseGameAudio(token)},[]);
}
