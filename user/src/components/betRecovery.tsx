import {useEffect,useRef,useState} from 'react';
import {useGame} from '../hooks/useGame';
import {readableError,translate,useLanguage} from '../i18n';

export default function BetRecovery(){
  const game=useGame(),[language]=useLanguage(),[busy,setBusy]=useState(false),[error,setError]=useState(''),[resolved,setResolved]=useState(false),guard=useRef(false);
  useEffect(()=>{if(game.pendingBet||(!error&&!resolved))return;const timer=setTimeout(()=>{setError('');setResolved(false)},6000);return()=>clearTimeout(timer)},[game.pendingBet,error,resolved]);
  if(!game.pendingBet&&!busy&&!error&&!resolved)return null;
  const t=(key:string)=>translate(key,language);
  const recover=async()=>{if(guard.current)return;guard.current=true;setBusy(true);setError('');try{await game.reconcilePendingBet();setResolved(true)}catch(e){setError(readableError(e instanceof Error?e.message:'',t('bet_outcome_unknown')))}finally{guard.current=false;setBusy(false)}};
  return <section data-bet-recovery role="status" className="shrink-0 border-b border-amber-400/40 bg-[#29200b] px-3 py-2 text-xs leading-relaxed text-amber-100">{busy?<p>{t('wallet_checking_status')}</p>:game.pendingBet?<p>{t('bet_outcome_unknown')}</p>:resolved?<p>{t('bet_recovered_success')}</p>:null}{error&&<p role="alert">{error}</p>}{game.pendingBet&&<button type="button" disabled={busy} onClick={()=>void recover()} className="mt-1 min-h-11 rounded-lg border border-amber-300/60 px-3 font-bold">{t(busy?'wallet_checking_status':'bet_check_retry')}</button>}</section>;
}
