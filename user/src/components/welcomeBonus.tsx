import {useEffect,useId,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {FaGift,FaSync,FaSpinner} from 'react-icons/fa';
import {translate,useLanguage,readableError} from '../i18n';
import {useDialogFocus} from '../hooks/useDialogFocus';
import type {Bonus,useGame} from '../hooks/useGame';
import '../auth.css';

type Game=ReturnType<typeof useGame>;
export function useRegistrationWelcome(game:Game,authChecked:boolean){
 const owner=String(game.user?.user_id??'');
 const ready=authChecked&&!game.loading&&game.isAuthenticated&&!!owner&&!game.user?.is_frozen&&!game.user?.access_ban?.active;
 // Keep the gate only while the authenticated server snapshot says pending.
 // A claim receipt or a recovery read updates this snapshot and opens the
 // intended page automatically; local storage and clicks cannot dismiss it.
 const offer=ready?game.bonuses.find(row=>row.bonus_type==='register'&&row.status==='pending'&&Number.isSafeInteger(Number(row.id))&&Number(row.id)>0&&Number.isFinite(Number(row.amount))&&Number(row.amount)>0)??null:null;
 return{offer,blocking:!!offer};
}

export default function WelcomeBonus({bonus,game,covered=false}:{bonus:Bonus;game:Game;covered?:boolean}){
 const [language]=useLanguage(),t=(key:string)=>translate(key,language),id=useId();
 const [phase,setPhase]=useState<'ready'|'claiming'|'checking'|'error'>('ready'),[error,setError]=useState(''),guard=useRef(false);
 const alive=useRef(true);useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[]);
 const busy=phase==='claiming'||phase==='checking';
 const dialog=useDialogFocus(!covered,()=>{});
 useEffect(()=>{if(covered)return;const previous=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=previous}},[covered]);
 async function check(){
  if(guard.current||busy)return;
  guard.current=true;setPhase('checking');
  try{const ok=await game.refreshBonuses();if(!alive.current)return;if(ok){setError('');setPhase('ready');void game.refreshBalance()}else setPhase('error')}
  finally{guard.current=false}
 }
 async function claim(){
  if(guard.current||busy||game.claimingBonusId!==null)return;
  guard.current=true;setPhase('claiming');setError('');
  try{await game.claimBonus(bonus.id)}
  catch(cause){if(!alive.current)return;setError(readableError(cause instanceof Error?cause.message:'',t('auth_reward_failed')));setPhase('checking');await Promise.all([game.refreshBonuses(),game.refreshBalance()]);if(alive.current)setPhase('error')}
  finally{guard.current=false}
 }
 if(covered)return null;
 return createPortal(<div className="welcome-reward-overlay">
  <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby={id+'-title'} aria-describedby={id+'-intro'} className="welcome-reward" data-registration-reward={bonus.id} data-reward-state={phase} aria-busy={busy}>
   <div className="welcome-reward-icon" aria-hidden="true"><FaGift/></div>
   <h2 id={id+'-title'}>{t('auth_reward_title')}</h2>
   <p id={id+'-intro'} className="welcome-reward-intro">{t('auth_reward_intro')}</p>
   <div className="welcome-reward-amount"><span>{t('auth_reward_amount_label')}</span><strong>{Number(bonus.amount).toLocaleString('en-US')}<small>{t('currency_short')}</small></strong></div>
   {phase==='error'&&<p role="alert">{error&&error!==t('auth_reward_failed')&&<>{error}<br/></>}{t('auth_reward_failed')}</p>}
   <button type="button" className="auth-submit" disabled={busy||game.claimingBonusId!==null} onClick={()=>{if(phase==='error')void check();else void claim()}}>{busy?<FaSpinner aria-hidden="true" className="animate-spin"/>:phase==='error'?<FaSync aria-hidden="true"/>:<FaGift aria-hidden="true"/>}<span>{t(phase==='checking'?'auth_reward_checking':busy?'claiming':phase==='error'?'auth_reward_recheck':'auth_reward_claim')}</span></button>
   <p className="welcome-reward-condition">{t('auth_reward_condition')}</p>
   <details className="welcome-reward-rules"><summary>{t('wallet_conditions_details')}</summary><p>{t('withdraw_turnover_rule')}</p><p>{t('turnover_explained')}</p></details>
  </div>
 </div>,document.body);
}
