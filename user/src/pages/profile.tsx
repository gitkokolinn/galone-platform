import {useCallback,useEffect,useRef,useState,type ReactNode} from 'react';
import {Link,useOutletContext} from 'react-router-dom';
import axios from 'axios';
import {FaCopy,FaCheck,FaSync,FaGift,FaBell,FaKey,FaUsers,FaChartLine,FaWallet,FaCoins,FaChevronRight,FaHeadset} from 'react-icons/fa';
import '../profile.css';
import '../styles/myAccount.css';
import VipSummaryCard from '../components/vipSummaryCard';
import SubmissionNotice from '../components/submissionNotice';
import {useVipInfo} from '../hooks/useVipInfo';
import {vipAppearance} from '../utils/vipAppearance';
import {formatDate,formatMoney,readableError,translate,useLanguage} from '../i18n';
import {pushSupported,subscribeToPush} from '../utils/pushNoti';
import {openNotifications} from '../utils/notificationNavigation';
import {TEST_API_BASE} from '../config';
import type {FullProfile,useGame} from '../hooks/useGame';

type Game=ReturnType<typeof useGame>;
type Feedback={type:'success'|'error';message:string};
export default function ProfilePage(){
 const{game}=useOutletContext<{game:Game}>(),[language]=useLanguage(),t=(key:string)=>translate(key,language);
 const[storedProfile,setProfile]=useState<FullProfile|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState('');
 const[notice,setNotice]=useState<Feedback|null>(null),[copying,setCopying]=useState('');
 const[pushOn,setPushOn]=useState(false),[pushBusy,setPushBusy]=useState(false);
 const pushSequence=useRef(0);
 const refreshGuard=useRef<string|null>(null),copyGuard=useRef(false),pushGuard=useRef(false),alive=useRef(true);
 const{vip,busy:vipLoading,error:vipError,refresh:refreshVip}=useVipInfo(game.user?.user_id,game.vipTick,game.walletTick);
 const uid=game.user?.user_id;
 const owner=useRef(uid),generation=useRef(0);if(owner.current!==uid){owner.current=uid;generation.current++}
 const profile=storedProfile&&String(storedProfile.user_id)===String(uid)?{...storedProfile,balance:game.user?.balance??storedProfile.balance,commission_balance:game.user?.commission_balance??storedProfile.commission_balance}:null;
 const[codeState,setCodeState]=useState<{owner:string;code:string}|null>(null);
 const agentCode=codeState?.owner===String(uid)?codeState.code:'';
 useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[]);
 const refresh=useCallback(async()=>{
  if(!uid||refreshGuard.current===String(uid))return;const requestOwner=String(uid),requestGeneration=generation.current;refreshGuard.current=requestOwner;setLoading(true);setError('');
  const results=await Promise.allSettled([game.getFullProfile(uid),axios.get<{code:string}>(`${TEST_API_BASE}/agent/code/${uid}`,{timeout:12000}),game.refreshBalance()]);
  if(alive.current&&String(owner.current)===requestOwner&&generation.current===requestGeneration){if(results[0].status==='fulfilled'&&String(results[0].value.user_id)===requestOwner)setProfile(results[0].value);else setError(translate('account_refresh_failed'));
   setCodeState(results[1].status==='fulfilled'?{owner:requestOwner,code:results[1].value.data.code}:null);setLoading(false)}
  if(refreshGuard.current===requestOwner)refreshGuard.current=null;
 },[uid]);
 useEffect(()=>{setNotice(null);setError('');void refresh()},[refresh]);
 useEffect(()=>{setProfile(current=>current&&String(current.user_id)===String(uid)?{...current,balance:game.user?.balance??current.balance,commission_balance:game.user?.commission_balance??current.commission_balance}:current)},[uid,game.user?.balance,game.user?.commission_balance]);
 useEffect(()=>{if(!notice)return;const timer=window.setTimeout(()=>setNotice(null),5000);return()=>clearTimeout(timer)},[notice]);
 useEffect(()=>{let active=true;
  const check=async()=>{if(pushGuard.current)return;const sequence=++pushSequence.current;const current=()=>active&&sequence===pushSequence.current;if(!pushSupported()||Notification.permission!=='granted'){if(current())setPushOn(false);return}
   try{const registration=await navigator.serviceWorker.getRegistration('/');const subscription=await registration?.pushManager.getSubscription();if(!subscription||!uid){if(current())setPushOn(false);return}const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(subscription.endpoint));const hash=Array.from(new Uint8Array(digest),value=>value.toString(16).padStart(2,'0')).join('');const{data}=await axios.get(`${TEST_API_BASE}/push/subscription-status/${uid}`,{params:{endpoint_hash:hash},timeout:10000});if(current())setPushOn(data.subscribed===true)}catch{if(current())setPushOn(false)}};
  void check();window.addEventListener('focus',check);return()=>{active=false;window.removeEventListener('focus',check)};
 },[uid]);
 const copy=async(kind:'id'|'invite')=>{
  if(!profile||copyGuard.current||(kind==='invite'&&!invite))return;copyGuard.current=true;setCopying(kind);
  try{await navigator.clipboard.writeText(kind==='id'?String(profile.user_id):invite);if(alive.current)setNotice({type:'success',message:t(kind==='id'?'account_id_copied':'account_invite_copied')})}
  catch{if(alive.current)setNotice({type:'error',message:t('account_copy_failed')})}finally{copyGuard.current=false;if(alive.current)setCopying('')}
 };
 const enablePush=async()=>{if(pushGuard.current||pushOn)return;pushGuard.current=true;++pushSequence.current;setPushBusy(true);
  try{const ok=await subscribeToPush();if(!alive.current)return;if(ok){localStorage.setItem('pushSubscribed','true');setPushOn(true);setNotice({type:'success',message:t('account_push_connected')})}else setNotice({type:'error',message:t('account_push_failed')})}
  catch{if(alive.current)setNotice({type:'error',message:t('account_push_failed')})}finally{pushGuard.current=false;if(alive.current)setPushBusy(false)}
 };
 const supported=pushSupported(),denied=typeof Notification!=='undefined'&&Notification.permission==='denied';
 const money=(value:number)=>formatMoney(Number(value||0),language),look=vipAppearance(vip?.level??game.user?.vip_level);
 const invite=agentCode?`${location.origin}/register?ref=${encodeURIComponent(agentCode)}`:'';
 if(!profile&&loading)return <div id="account-proposal" className="account-view account-loading ac-loading" role="status"><FaSync aria-hidden="true" className="animate-spin"/>{t('account_loading')}</div>;
 return <div data-account-page id="account-proposal" data-feedback-active={!!notice} className="account-view">
  <header className="account-heading ac-heading"><div><p className="account-eyebrow ac-eyebrow">{t('account_overview_title')}</p><h1>{t('profile')}</h1></div><button type="button" className="account-refresh" disabled={loading} onClick={()=>void refresh()} aria-label={t(loading?'account_refreshing':'refresh')}><FaSync aria-hidden="true" className={loading?'animate-spin':''}/><span>{t(loading?'account_refreshing':'refresh')}</span></button></header>
  {error&&<p role="alert" className="account-error ac-error">{readableError(error,t('account_refresh_failed'))}</p>}
  {!profile&&!loading&&<p className="account-muted ac-muted">{t('account_retry_help')}</p>}
  {profile&&<>
   <section className="account-card ac-card account-overview ac-overview" aria-label={t('account_details')}>
    <div className="account-identity ac-identity"><img src={look.image} alt=""/><div><h2>{profile.username}</h2><span className="account-tier ac-tag">{look.name}</span>{profile.is_agent&&<span className="account-tier ac-tag">{t('agent')}</span>}</div></div>
    <div className="account-id ac-id"><span>{t('user_id')} <strong className="ac-id-value">{profile.user_id}</strong></span><button type="button" disabled={!!copying} onClick={()=>void copy('id')} aria-label={t('account_copy_id')}><FaCopy aria-hidden="true"/>{t(copying==='id'?'account_copying':'copy')}</button></div>
    <dl className="account-wallet ac-wallet" aria-label={t('account_wallet')}><div><dt><FaWallet aria-hidden="true"/>{t('balance')}</dt><dd className="ac-number">{money(profile.balance)}</dd></div><div><dt><FaCoins aria-hidden="true"/>{t('commission_balance')}</dt><dd className="ac-number">{money(profile.commission_balance)}</dd></div></dl>
    <dl className="account-facts ac-facts"><Info label={t('phone')} value={profile.phone?.startsWith('tg')?'Telegram':profile.phone}/><Info label={t('account_joined')} value={profile.created_at?formatDate(profile.created_at,'date'):'—'}/></dl>
   </section>
   {(game.unclaimedBonusCount>0||game.unreadNotificationCount+game.systemNotificationsUnreadCount>0)&&<nav className="account-updates ac-updates" aria-label={t('notifications')}>{game.unclaimedBonusCount>0&&<button type="button" data-account-rewards onClick={()=>openNotifications('bonus',undefined,true)}><span className="account-action-icon ac-action-icon"><FaGift aria-hidden="true"/></span><span className="ac-update-copy">{t('ui_bonus_available')}<small>{t('ui_view_bonus')}</small></span><strong className="ac-count">{game.unclaimedBonusCount}</strong><FaChevronRight aria-hidden="true"/></button>}{game.unreadNotificationCount+game.systemNotificationsUnreadCount>0&&<button type="button" onClick={()=>openNotifications()}><span className="account-action-icon ac-action-icon"><FaBell aria-hidden="true"/></span><span className="ac-update-copy">{t('unread_messages')}</span><strong className="ac-count">{game.unreadNotificationCount+game.systemNotificationsUnreadCount}</strong><FaChevronRight aria-hidden="true"/></button>}</nav>}
   <div className="account-vip"><VipSummaryCard vip={vip} busy={vipLoading} error={vipError} onRetry={refreshVip} language={language}/></div>
   <section className="account-card ac-card" data-account-activity><div className="account-section-heading ac-section-heading"><h2 className="ac-title"><FaChartLine aria-hidden="true"/>{t('account_activity')}</h2>{profile.activity_date&&<time className="account-date ac-date" dateTime={profile.activity_date}>{profile.activity_date}</time>}</div><p className="account-caption ac-caption">{t('account_mmt_short')}</p><div className="account-stats ac-stats"><Stat label={t('today_bet_amount')} value={money(profile.today_bet_amount)}/><Stat label={t('today_bet_count')} value={Number(profile.today_bet_count||0).toLocaleString('en-US')+' '+t('times')}/></div><details className="account-details ac-details"><summary>{t('account_all_time')}</summary><div className="account-stats ac-stats"><Stat label={t('total_recharge')} value={money(profile.all_time_deposit)}/><Stat label={t('total_withdraw')} value={money(profile.all_time_withdraw)}/><Stat label={t('total_bet_amount')} value={money(profile.all_time_bet_amount)}/><Stat label={t('total_bet_count')} value={Number(profile.all_time_bet_count||0).toLocaleString('en-US')+' '+t('times')}/></div></details></section>
   <section className="account-card ac-card" data-account-referrals><div className="account-section-heading ac-section-heading"><h2 className="ac-title"><FaUsers aria-hidden="true"/>{t('referral_info')}</h2>{agentCode&&<strong className="account-code ac-code">{agentCode}</strong>}</div><div className="account-stats ac-stats"><Stat label={t('direct_downline')} value={String(profile.direct_invites)}/><Stat label={t('total_commission')} value={money(profile.all_time_commission)}/></div><Link to="/agent-center" className="account-link ac-card-link ac-button">{t('agent_center')}<FaChevronRight aria-hidden="true"/></Link><details className="account-details ac-details"><summary>{t('account_invite_details')}</summary><dl className="account-facts ac-facts"><Info label={t('second_downline')} value={String(profile.second_level_invites)}/>{profile.inviter_username&&<Info label={t('inviter')} value={profile.inviter_username}/>}</dl><p className="account-caption ac-caption">{t('invite_link')}</p><p className="account-invite ac-invite">{invite||t(loading?'loading':'account_link_retry')}</p><button type="button" className="account-outline ac-button" disabled={!!copying||!invite} onClick={()=>void copy('invite')}><FaCopy aria-hidden="true"/>{t(copying==='invite'?'account_copying':'account_copy_invite')}</button></details></section>
   <section className="account-card ac-card account-settings ac-settings" aria-label={t('account_settings_title')}><h2 className="ac-title">{t('account_settings_title')}</h2>{!profile.phone?.startsWith('tg')&&<Link to="/change-password" className="account-setting-row ac-setting-link"><span className="account-action-icon ac-action-icon"><FaKey aria-hidden="true"/></span><span className="ac-setting-copy">{t('change_password')}<small>{t('account_security_note')}</small></span><FaChevronRight aria-hidden="true"/></Link>}<div className="account-push ac-push"><div className="account-setting-row ac-setting-link"><span className="account-action-icon ac-action-icon"><FaBell aria-hidden="true"/></span><span className="ac-setting-copy">{t('settings_push_title')}<small>{t(pushOn?'account_push_enabled':denied?'account_push_blocked':!supported?'account_push_unavailable':'account_push_off')}</small></span>{pushOn&&<FaCheck aria-hidden="true" className="account-connected ac-connected"/>}</div><p className="account-caption ac-caption">{t(pushOn?'push_enabled_note':denied?'push_denied_note':!supported?'push_unsupported_note':'push_off_note')}</p><button type="button" onClick={()=>void enablePush()} disabled={pushOn||pushBusy||denied||!supported} className="account-outline ac-button">{pushBusy?<FaSync aria-hidden="true" className="animate-spin"/>:pushOn?<FaCheck aria-hidden="true"/>:<FaBell aria-hidden="true"/>}{t(pushBusy?'account_push_connecting':pushOn?'account_push_enabled':'account_push_enable')}</button></div><Link to="/customer-service" className="account-setting-row ac-setting-link"><span className="account-action-icon ac-action-icon"><FaHeadset aria-hidden="true"/></span><span className="ac-setting-copy">{t('contact_customer_service')}<small>{t('account_support_note')}</small></span><FaChevronRight aria-hidden="true"/></Link></section>
  </>}
  {notice&&<SubmissionNotice scope="account" type={notice.type} title={t(notice.type==='success'?'success':'error')} message={notice.message} closeLabel={t('close')} onClose={()=>setNotice(null)}/>}
 </div>;
}
function Stat({label,value}:{label:string;value:ReactNode}){return <div className="account-stat ac-stat"><p>{label}</p><strong><span className="ac-number">{value}</span></strong></div>}
function Info({label,value}:{label:string;value:ReactNode}){return <div><dt>{label}</dt><dd>{value??'—'}</dd></div>}
