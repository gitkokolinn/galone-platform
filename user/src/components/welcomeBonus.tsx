import {useEffect,useId,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {FaGift,FaCheck,FaSync,FaSpinner} from 'react-icons/fa';
import {translate,useLanguage,readableError} from '../i18n';
import {useDialogFocus} from '../hooks/useDialogFocus';
import type {Bonus,useGame} from '../hooks/useGame';
import '../auth.css';

type Game=ReturnType<typeof useGame>;
export function useRegistrationWelcome(game:Game,authChecked:boolean){
 const owner=String(game.user?.user_id??'');
 const ready=authChecked&&!game.loading&&game.isAuthenticated&&!!owner&&!game.user?.is_frozen;
 const [snapshot,setSnapshot]=useState<{owner:string;bonus:Bonus}|null>(null);
 // The authenticated server snapshot is authoritative, including after a new
 // tab, reload, or a login following an interrupted registration response.
 const pending=game.bonuses.find(row=>row.bonus_type==='register'&&row.status==='pending'&&Number.isSafeInteger(Number(row.id))&&Number(row.id)>0&&Number.isFinite(Number(row.amount))&&Number(row.amount)>0);
 const saved=snapshot?.owner===owner?snapshot.bonus:null;
 const offer=ready?(saved??pending??null):null;
 useEffect(()=>{
  if(!ready)return;
  if(pending&&!saved)setSnapshot({owner,bonus:{...pending,amount:Number(pending.amount)}});
  else if(snapshot&&snapshot.owner!==owner)setSnapshot(null);
 },[ready,owner,pending,saved,snapshot]);
 return{offer,finish:()=>setSnapshot(null),blocking:!!offer};
}

export default function WelcomeBonus({bonus,game,onContinue,covered=false}:{bonus:Bonus;game:Game;onContinue:()=>void;covered?:boolean}){
 const [language]=useLanguage(),t=(key:string)=>translate(key,language),id=useId();
 const [phase,setPhase]=useState<'ready'|'claiming'|'checking'|'success'|'error'>('ready'),[error,setError]=useState(''),guard=useRef(false);
 const confirmed=game.bonuses.some(row=>row.id===bonus.id&&row.status==='claimed'),complete=confirmed||phase==='success';
 const busy=!complete&&(phase==='claiming'||phase==='checking');
 const dialog=useDialogFocus(!covered,()=>{});
 useEffect(()=>{if(covered)return;const previous=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=previous}},[covered]);
 async function check(){
  if(guard.current||busy||complete)return;
  guard.current=true;setPhase('checking');
  try{const ok=await game.refreshBonuses();if(ok){setError('');setPhase('ready');void game.refreshBalance()}else setPhase('error')}
  finally{guard.current=false}
 }
 async function claim(){
  if(guard.current||busy||complete||game.claimingBonusId!==null)return;
  guard.current=true;setPhase('claiming');setError('');
  try{await game.claimBonus(bonus.id);setPhase('success');void game.refreshBalance()}
  catch(cause){setError(readableError(cause instanceof Error?cause.message:'',t('auth_reward_failed')));setPhase('checking');await Promise.all([game.refreshBonuses(),game.refreshBalance()]);setPhase('error')}
  finally{guard.current=false}
 }
 if(covered)return null;
 return createPortal(<div className="welcome-reward-overlay">
  <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby={id+'-title'} aria-describedby={id+'-intro'} className={`welcome-reward ${complete?'welcome-reward-success':''}`} data-registration-reward={bonus.id} data-reward-state={complete?'success':phase} aria-busy={busy}>
   <div className="welcome-reward-icon" aria-hidden="true">{complete?<FaCheck/>:<FaGift/>}</div>
   <h2 id={id+'-title'}>{t(complete?'auth_reward_success':'auth_reward_title')}</h2>
   <p id={id+'-intro'} className="welcome-reward-intro" role={complete?'status':undefined}>{t(complete?'auth_reward_success_intro':'auth_reward_intro')}</p>
   <div className="welcome-reward-amount"><span>{t(complete?'claimed':'auth_reward_amount_label')}</span><strong>{Number(bonus.amount).toLocaleString('en-US')}<small>{t('currency_short')}</small></strong></div>
   {phase==='error'&&!complete&&<p role="alert">{error&&error!==t('auth_reward_failed')&&<>{error}<br/></>}{t('auth_reward_failed')}</p>}
   <button type="button" className="auth-submit" disabled={busy||(!complete&&game.claimingBonusId!==null)} onClick={()=>{if(complete)onContinue();else if(phase==='error')void check();else void claim()}}>{busy?<FaSpinner aria-hidden="true" className="animate-spin"/>:complete?<FaCheck aria-hidden="true"/>:phase==='error'?<FaSync aria-hidden="true"/>:<FaGift aria-hidden="true"/>}<span>{t(complete?'auth_reward_continue':phase==='checking'?'auth_reward_checking':busy?'claiming':phase==='error'?'auth_reward_recheck':'auth_reward_claim')}</span></button>
   {!complete&&<p className="welcome-reward-condition">{t('auth_reward_condition')}</p>}
  </div>
 </div>,document.body);
}
