import {useEffect,useId,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {FaGift,FaCheck,FaTimes,FaArrowRight,FaSpinner} from 'react-icons/fa';
import {translate,useLanguage,readableError} from '../i18n';
import {useDialogFocus} from '../hooks/useDialogFocus';
import type {Bonus,useGame} from '../hooks/useGame';
import {registrationWelcomeOwner,clearRegistrationWelcome} from '../utils/registrationWelcome';
import {openNotifications} from '../utils/notificationNavigation';
import '../auth.css';

type Game=ReturnType<typeof useGame>;
export function useRegistrationWelcome(game:Game,authChecked:boolean){
 const [owner,setOwner]=useState(registrationWelcomeOwner),[offer,setOffer]=useState<Bonus|null>(null);
 const userId=game.user?.user_id,frozen=game.user?.is_frozen;
 const dismiss=()=>{if(owner)clearRegistrationWelcome(owner);setOwner(null);setOffer(null)};
 useEffect(()=>{
  if(!owner||!authChecked||game.loading||!userId)return;
  if(owner!==String(userId)||frozen){clearRegistrationWelcome(owner);setOwner(null);setOffer(null);return}
  if(offer)return;
  const bonus=game.bonuses.find(row=>row.bonus_type==='register'&&row.status==='pending'&&Number.isSafeInteger(Number(row.id))&&Number(row.id)>0&&Number.isFinite(Number(row.amount))&&Number(row.amount)>0);
  if(bonus)setOffer({...bonus,amount:Number(bonus.amount)});
  else{clearRegistrationWelcome(owner);setOwner(null)}
 },[owner,authChecked,game.loading,userId,frozen,game.bonuses,offer]);
 return{offer,dismiss,blocking:!!owner||!!offer};
}

export default function WelcomeBonus({bonus,game,onDismiss}:{bonus:Bonus;game:Game;onDismiss:()=>void}){
 const [language]=useLanguage(),t=(key:string)=>translate(key,language),id=useId();
 const [phase,setPhase]=useState<'ready'|'claiming'|'success'|'error'>('ready'),[error,setError]=useState(''),guard=useRef(false);
 const confirmed=game.bonuses.some(row=>row.id===bonus.id&&row.status==='claimed'),complete=confirmed||phase==='success',busy=phase==='claiming'&&!complete;
 const dismiss=()=>{if(!busy)onDismiss()},dialog=useDialogFocus(true,dismiss);
 const checkInbox=()=>{onDismiss();openNotifications('bonus',bonus.id)};
 useEffect(()=>{const previous=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=previous}},[]);
 async function claim(){
  if(guard.current||busy||complete||game.claimingBonusId!==null)return;
  guard.current=true;setPhase('claiming');setError('');
  try{await game.claimBonus(bonus.id);setPhase('success');void game.refreshBalance()}
  catch(cause){setError(readableError(cause instanceof Error?cause.message:'',t('auth_reward_failed')));setPhase('error');void Promise.all([game.refreshBonuses(),game.refreshBalance()]).catch(()=>{})}
  finally{guard.current=false}
 }
 return createPortal(<div className="welcome-reward-overlay" onClick={event=>{if(event.target===event.currentTarget)dismiss()}}>
  <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby={id+'-title'} aria-describedby={id+'-intro'} className={`welcome-reward ${complete?'welcome-reward-success':''}`} data-registration-reward={bonus.id} data-reward-state={complete?'success':phase} aria-busy={busy}>
   <button type="button" className="welcome-reward-close" disabled={busy} onClick={dismiss} aria-label={t('close')}><FaTimes aria-hidden="true"/></button>
   <div className="welcome-reward-icon" aria-hidden="true">{complete?<FaCheck/>:<FaGift/>}</div>
   <h2 id={id+'-title'}>{t(complete?'auth_reward_success':'auth_reward_title')}</h2>
   <p id={id+'-intro'} className="welcome-reward-intro" role={complete?'status':undefined}>{t(complete?'auth_reward_success_intro':'auth_reward_intro')}</p>
   <div className="welcome-reward-amount"><span>{t(complete?'claimed':'auth_reward_amount_label')}</span><strong>{bonus.amount.toLocaleString('en-US')}<small>{t('currency_short')}</small></strong></div>
   {phase==='error'&&!complete&&<p role="alert">{error&&error!==t('auth_reward_failed')&&<>{error}<br/></>}{t('auth_reward_failed')}</p>}
   <button type="button" className="auth-submit" disabled={busy||(!complete&&game.claimingBonusId!==null)} onClick={()=>{if(complete)onDismiss();else if(phase==='error')checkInbox();else void claim()}}>{busy?<FaSpinner aria-hidden="true" className="animate-spin"/>:complete?<FaCheck aria-hidden="true"/>:phase==='error'?<FaArrowRight aria-hidden="true"/>:<FaGift aria-hidden="true"/>}<span>{t(complete?'auth_reward_continue':busy?'claiming':phase==='error'?'auth_reward_view':'auth_reward_claim')}</span></button>
   {!complete&&<><button type="button" className="welcome-reward-later" disabled={busy} onClick={dismiss}>{t('auth_reward_later')}</button><p className="welcome-reward-condition">{t('auth_reward_condition')}</p></>}
  </div>
 </div>,document.body);
}
