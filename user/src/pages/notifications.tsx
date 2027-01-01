import PayoutReceipt from '../components/payoutReceipt';
import {campaignActions} from '../../../shared/ownerCampaigns.js';
import {depositCorrection} from '../../../shared/depositCorrection.js';
import TransactionNumberGuide from '../components/transactionNumberGuide';
import { moneyWording, formatDate as localizedDate, useLanguage, translate, readableError } from "../i18n";
import { normalizeStatus, statusText, pickText } from "../utils/api";
import CashbackCard from "../components/cashbackCard";
import {usePagedInbox} from "../hooks/usePagedInbox";
import '../auth.css';
import '../styles/notificationCenter.css';
import { useState, useMemo, useCallback,useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { Link, useOutletContext, useSearchParams } from "react-router-dom";
import type { useGame, PrivateNotification, Bonus, SystemNotification } from "../hooks/useGame";
import { FaBell, FaGift, FaBullhorn, FaWallet, FaDice, FaTrophy, FaCheckCircle, FaSync, FaInfoCircle, FaExclamationTriangle, FaStar, FaChevronDown, FaChevronUp } from "react-icons/fa";
import { MdPayment, MdCelebration } from "react-icons/md";

type Language = "ch" | "my";
type Tab = "private" | "bonus" | "system";
type PinnedNotice=({kind:'private';item:PrivateNotification}|{kind:'system';item:SystemNotification})&{owner:string};
function retainSelected<T extends {id:number;read:boolean}>(rows:T[],selected:T|undefined):T[]{
 if(!selected)return rows;
 const existing=rows.find(row=>row.id===selected.id);
 return existing?rows.map(row=>row.id===selected.id?{...row,read:row.read||selected.read}:row):[...rows,selected];
}
const privateIcons: Record<string, ReactNode> = {
  withdraw: <FaWallet/>, commission_withdraw: <FaWallet/>, recharge: <MdPayment/>,
  bet: <FaDice/>, bonus: <FaGift/>, win: <FaTrophy/>, reminder: <FaExclamationTriangle/>,
};
const systemIcons: Record<string, ReactNode> = {
  info: <FaInfoCircle/>, warning: <FaExclamationTriangle/>, reminder: <FaExclamationTriangle/>, promo: <FaStar/>, event: <MdCelebration/>,
};
function formatRelativeTime(dateStr: string, lang: Language): string {
  if (!dateStr) return "";
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  
  if (lang === "ch") {
    if (mins < 1) return translate("ui_just_now");
    if (mins < 60) return `${mins}分钟前`;
    if (hours < 24) return `${hours}小时前`;
    if (days < 7) return `${days}天前`;
    return localizedDate(dateStr, "date");
  } else {
    if (mins < 1) return "အခုလေးတင်";
    if (mins < 60) return `${mins} မိနစ်အကြာက`;
    if (hours < 24) return `${hours} နာရီအကြာက`;
    if (days < 7) return `${days} ရက်အကြာက`;
    return localizedDate(dateStr, "date");
  }
}

function NoticeTime({value,lang}:{value:string;lang:Language}){
 const date=new Date(value);
 return <time dateTime={value}>{formatRelativeTime(value,lang)}{value&&!Number.isNaN(date.getTime())&&<span data-design-absolute-date>{localizedDate(value,'datetime')} · MMT</span>}</time>;
}
interface TabButtonProps {
  label: string;
  icon: ReactNode;
  active: boolean;
  badge?: number;
  onClick: () => void;
  t: (key: string) => string;
}
const TabButton = ({ label, icon, active, badge, onClick, t }: TabButtonProps) => (
  <button type="button" onClick={onClick} aria-pressed={active} className="inbox-tab">
    <span className="inbox-tab-icon" aria-hidden="true">{icon}</span>
    <span>{t(label === "Notifications" ? "notifications_tab" : label === "Bonuses" ? "bonuses_tab" : "announcements_tab")}</span>
    {!!badge && badge > 0 && <span className="inbox-count">{badge > 99 ? "99+" : badge}</span>}
  </button>
);

function NoticeRow({kind,id,title,message,icon,read,expanded,busy,createdAt,lang,t,onOpen,onMarkSeen,warning=false,hasDetails=false,category="info",action,children}: {
  kind: "private" | "system"; id: number; title: string; message: string; icon: ReactNode; read: boolean;
  expanded: boolean; busy: boolean; createdAt: string; lang: Language; t: (key: string) => string;
  onOpen: () => void; onMarkSeen: (id:number) => void; warning?: boolean; hasDetails?: boolean;
  category?: string; action?: ReactNode; children?: ReactNode;
}) {
  const messageRef = useRef<HTMLSpanElement>(null);
  const [overflowing, setOverflowing] = useState(false);
  const expandable = hasDetails || overflowing;
  const open = expandable && expanded;

  // Measure the text at its actual width, including font/language changes.
  // Full messages need no redundant read-more control; details remain expandable.
  useLayoutEffect(() => {
    const node = messageRef.current;
    if (!node) return;
    let cancelled = false;
    const measure = () => {
      if (cancelled) return;
      setOverflowing(node.scrollHeight > Math.ceil(node.getBoundingClientRect().height) + 1);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    if (node.parentElement) observer.observe(node.parentElement);
    void document.fonts.ready.then(measure);
    document.fonts.addEventListener("loadingdone", measure);
    return () => {
      cancelled = true;
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", measure);
    };
  }, [message, expandable, open]);

  const content = <>
    <span className="inbox-row-icon" aria-hidden="true">{icon}</span>
    <span className="inbox-row-content">
      <span className="inbox-row-heading"><strong>{title}</strong>{!read && <span className="inbox-unread-dot"><span aria-hidden="true">○</span>{t("unread")}</span>}</span>
      <span ref={messageRef} className={`inbox-message ${open ? "expanded" : ""}`}>{moneyWording(message)}</span>
      <span className="inbox-row-meta">
        <NoticeTime value={createdAt} lang={lang}/>
        {read && <span className="inbox-read"><FaCheckCircle aria-hidden="true"/>{t("notification_read")}</span>}
        {expandable && <span className="inbox-details-label">{t(open ? "notification_read_less" : hasDetails ? "view_details" : "notification_read_more")}{open ? <FaChevronUp aria-hidden="true"/> : <FaChevronDown aria-hidden="true"/>}</span>}
      </span>
    </span>
  </>;

  return <article data-notification-kind={kind} data-notification-id={id} data-notification-read={read} data-notification-expandable={expandable} data-notification-category={category} className={`inbox-row ${warning ? "warning" : ""}`}>
    {expandable
      ? <button type="button" onClick={onOpen} aria-expanded={open} className="inbox-row-toggle">{content}</button>
      : <div className="inbox-row-toggle">{content}</div>}
    {((open && hasDetails) || action || (!read && (open || !expandable))) && <div className="inbox-row-expanded">
      {open && hasDetails && children}
      {(action || !read) && <div className="inbox-row-actions">{action}{!read && <button type="button" disabled={busy} onClick={()=>onMarkSeen(id)}>{t(busy ? "notification_saving" : "mark_read")}</button>}</div>}
    </div>}
  </article>;
}

const PrivateNotifCard = ({item,t,lang,onMarkSeen,busy,onOpen,expanded,game}: {item:PrivateNotification;t:(key:string)=>string;lang:Language;onMarkSeen:(id:number)=>void;busy:boolean;onOpen:()=>void;expanded:boolean;game:ReturnType<typeof useGame>}) => {
  const type=item.type||"default";
  const correction=type==='recharge'?depositCorrection(item.context):null;
  const receiptContext=item.context&&typeof item.context==='object'&&!Array.isArray(item.context)?item.context as {request_id?:unknown;has_payout_receipt?:boolean}:null;
  const receiptId=Number(receiptContext?.request_id);
  const hasReceipt=['withdraw','commission_withdraw'].includes(type)&&receiptContext?.has_payout_receipt===true&&Number.isSafeInteger(receiptId)&&receiptId>0;
  const paymentRows = type === "recharge" ? [...game.rechargeHistory,...game.pendingRecharges]
    : type === "commission_withdraw" ? [...game.commissionWithdrawHistory,...game.pendingCommissionWithdrawals]
    : type === "withdraw" ? [...game.withdrawHistory,...game.pendingWithdrawals] : [];
  const hasPaymentDetails = paymentRows.some(row=>!correction||Number(row.id)===correction.requestId);
  const actionKey=item.action_url as keyof typeof campaignActions;
  const campaignAction=actionKey && Object.hasOwn(campaignActions,actionKey) ? <Link to={actionKey} className="inbox-context-link">{campaignActions[actionKey][lang]}</Link> : undefined;
  const titles: Record<Language,Record<string,string>> = {
    ch: {commission_withdraw:translate("commission_withdraw","ch"),withdraw:"提现更新",recharge:"充值更新",bet:"投注更新",bonus:"奖励通知",win:"中奖结果",reminder:"提现条件提醒"},
    my: {commission_withdraw:"မိတ်ဆက်ခ ထုတ်ယူမှု",withdraw:"ငွေထုတ်အခြေအနေ",recharge:"ငွေသွင်းအခြေအနေ",bet:"လောင်းကြေးအခြေအနေ",bonus:"ဆုကြေးအကြောင်းကြားချက်",win:"ဆုပေါက်ရလဒ်",reminder:"ငွေထုတ်သတ်မှတ်ချက်"},
  };
  return <NoticeRow kind="private" id={item.id} title={correction?t('tx_correction_title'):(lang==="ch"?item.title_ch:item.title_my)||titles[lang][type]||t("notification")} message={lang==="ch"?(item.chinese_message||item.message):(item.myanmar_message||item.message)} icon={privateIcons[type]||<FaBell/>} read={item.read} expanded={expanded} busy={busy} createdAt={item.created_at} lang={lang} t={t} onOpen={onOpen} onMarkSeen={onMarkSeen} warning={!!correction||type==="deposit_reminder"} category={type} hasDetails={!!correction||hasPaymentDetails||hasReceipt} action={correction?<Link to={correction.url} className="inbox-context-link" data-deposit-correction-link>{t('tx_correction_action')}</Link>:campaignAction || (type==="deposit_reminder"?<Link to="/recharge" className="inbox-context-link"><FaWallet aria-hidden="true"/>{t("recharge_now")}</Link>:undefined)}>
    {correction&&<div className="mt-3 border-t border-white/10 pt-3"><TransactionNumberGuide method={correction.method} t={t} image={false}/></div>}
    {hasReceipt&&<PayoutReceipt id={receiptId} type={type==='commission_withdraw'?'commission':'withdraw'} t={t}/>}
    {!hasReceipt&&hasPaymentDetails&&<PaymentActivity game={game} kind={type} t={t} requestId={correction?.requestId}/>}
  </NoticeRow>;
};

const BonusCard = ({bonus,isClaiming,onClaim,t,lang,readOnly=false}: {bonus:Bonus;isClaiming:boolean;readOnly?:boolean;onClaim:(id:number)=>void;t:(key:string)=>string;lang:Language}) => {
  const pending=bonus.status==="pending",claimed=bonus.status==="claimed";
  return <article data-bonus-id={bonus.id} className={`inbox-bonus ${pending?"pending":""} ${bonus.bonus_type==='register'?'registration-bonus':''}`}>
    <div className="inbox-bonus-heading"><span className="inbox-row-icon" aria-hidden="true">{bonus.bonus_type==="register"?<MdCelebration/>:<FaGift/>}</span><div><h2>{t(bonus.bonus_type==="register"?"register_bonus":"system_bonus")}</h2><strong className="inbox-bonus-amount">{bonus.amount.toLocaleString("en-US")} <small>{t("currency_short")}</small></strong></div>{claimed&&<span className="inbox-read"><FaCheckCircle aria-hidden="true"/>{t("claimed")}</span>}{bonus.status==='ineligible'&&<span className="inbox-read">{t("guard_not_available")}</span>}</div>
    {bonus.bonus_type==='register'?<p className="inbox-bonus-description">{t(bonus.status==='ineligible'?'guard_ineligible':claimed?'auth_reward_success_intro':'auth_reward_inbox_note')}</p>:bonus.description&&<p className="inbox-bonus-description">{moneyWording(bonus.description)}</p>}
    <div className="inbox-bonus-footer"><div><NoticeTime value={bonus.created_at} lang={lang}/>{claimed&&bonus.claimed_at&&<span>{t("claimed_on")} {formatRelativeTime(bonus.claimed_at,lang)}</span>}</div>{pending&&<button type="button" disabled={isClaiming||readOnly} onClick={()=>onClaim(bonus.id)}>{isClaiming?<FaSync className="animate-spin" aria-hidden="true"/>:<FaGift aria-hidden="true"/>}{t(isClaiming?"claiming":"ui_claim_bonus")}</button>}</div>
    {pending&&<p className="inbox-bonus-note">{t(bonus.bonus_type==='register'?'auth_reward_condition':'ui_bonus_claim_note')}</p>}
  </article>;
};

const SysNotifCard = ({item,onMarkSeen,t,lang,busy,expanded,onOpen}: {item:SystemNotification;onMarkSeen:(id:number)=>void;t:(key:string)=>string;lang:Language;busy:boolean;expanded:boolean;onOpen:()=>void}) => {
  const type=item.notification_type||"info";
  return <NoticeRow kind="system" id={item.id} title={item.title} message={item.message} icon={systemIcons[type]||<FaInfoCircle/>} read={item.read} expanded={expanded} busy={busy} createdAt={item.created_at} lang={lang} t={t} onOpen={onOpen} onMarkSeen={onMarkSeen} warning={type==="warning"||type==="deposit_reminder"} category={type} action={type==="deposit_reminder"?<Link to="/recharge" className="inbox-context-link"><FaWallet aria-hidden="true"/>{t("recharge_now")}</Link>:undefined}/>;
};

const PaymentActivity=({game,kind,t,requestId}:{game:ReturnType<typeof useGame>;kind:string;t:(key:string)=>string;requestId?:number})=>{
 const rows=kind==='recharge'?[...game.rechargeHistory,...game.pendingRecharges]:kind==='commission_withdraw'?[...game.commissionWithdrawHistory,...game.pendingCommissionWithdrawals]:[...game.withdrawHistory,...game.pendingWithdrawals];
 const unique=[...new Map(rows.filter(row=>!requestId||Number(row.id)===requestId).map(row=>[Number(row.id),row])).values()].sort((a,b)=>Number(b.id)-Number(a.id)).slice(0,8);
 const[busy,setBusy]=useState(false),[failed,setFailed]=useState(false);
 const refresh=async()=>{if(busy)return;setBusy(true);setFailed(false);try{const results=await Promise.all(kind==='recharge'?[game.refreshRechargeHistory(),game.refreshPendingRecharges()]:kind==='commission_withdraw'?[game.refreshCommissionWithdrawHistory(),game.refreshPendingCommissionWithdrawals()]:[game.refreshWithdrawHistory(),game.refreshPendingWithdrawals()]);if(results.some(result=>result===false))setFailed(true)}catch{setFailed(true)}finally{setBusy(false)}};
 useEffect(()=>{void refresh()},[kind]);
 return <section data-notice-payments className="mt-3 space-y-2 border-t border-white/10 pt-3"><h3 className="text-sm font-bold text-[var(--gold)]">{t('ui_payment_history')}</h3><p className="text-xs leading-relaxed text-white/65">{t('ui_payment_history_note')}</p>
  {unique.map(row=>{const status=normalizeStatus(row.status);return <div key={row.id} data-payment-request={row.id} className="rounded-lg border border-white/10 bg-black/30 p-3"><div className="flex flex-wrap justify-between gap-2 text-xs"><span className="font-bold text-white">#{row.id} · {Number(row.amount).toLocaleString('en-US')} {t('currency_short')}</span><span className={status==='completed'?'text-emerald-300':status==='cancelled'?'text-red-300':'text-amber-200'}>{statusText(row.status)}</span></div><p className="mt-1 text-xs text-white/60">{row.created_at?localizedDate(row.created_at,'datetime'):''}</p>{'transfer_reference_last5' in row&&!!row.transfer_reference_last5&&<p className="mt-1 break-words text-xs text-white/80" data-transfer-last5>{t('withdraw_transfer_last5')} — <strong dir="ltr">{String(row.transfer_reference_last5)}</strong></p>}{'has_payout_receipt' in row&&!!row.has_payout_receipt&&kind!=='recharge'&&<PayoutReceipt id={row.id} type={kind==='commission_withdraw'?'commission':'withdraw'} t={t}/>} {'reason' in row&&!!row.reason&&<p className="mt-2 break-words text-xs text-red-200">{pickText(row.reason as Parameters<typeof pickText>[0])}</p>}</div>})}
  {!unique.length&&<p className="text-xs text-white/70">{t('ui_no_payment_history')}</p>}{failed&&<p role="alert" className="text-xs text-red-200">{t('wallet_status_failed')}</p>}
  <button type="button" disabled={busy} onClick={()=>void refresh()} className="min-h-11 rounded-lg border border-[var(--gold)]/30 px-3 text-xs text-[var(--gold)]">{t(busy?'wallet_checking_status':'wallet_check_status')}</button>
 </section>;
};

const EmptyState = ({icon,message,sub}: {icon:ReactNode;message:string;sub?:string}) => <div className="inbox-empty"><span aria-hidden="true">{icon}</span><p>{message}</p>{sub&&<small>{sub}</small>}</div>;
const FooterStats = ({total,unread,label,unreadLabel}: {total:number;unread:number;label:string;unreadLabel:string}) => <footer className="inbox-footer"><span>{label} · {total.toLocaleString("en-US")}</span>{unread>0&&<span>{unreadLabel} · {unread.toLocaleString("en-US")}</span>}</footer>;

export const NotificationContent = ({game,embedded=false}:{game:ReturnType<typeof useGame>;embedded?:boolean}) => {
 const[language]=useLanguage();const t=(key:string)=>translate(key,language);
 const[params,setParams]=useSearchParams();const requested=params.get(embedded?'notice':'tab');
 const requestedTab:Tab=requested==='bonus'||requested==='system'?requested:'private';
 const requestedId=Number(params.get('notification'))||null;
 const[activeTab,setActiveTab]=useState<Tab>(requestedTab),[onlyNew,setOnlyNew]=useState(params.get('unread')==='1'),[isRefreshing,setIsRefreshing]=useState(false);
 const[selected,setSelected]=useState<string|null>(requestedId?requestedTab+':'+requestedId:null);
 const readAttempts=useRef(new Set<string>());
 const[pinned,setPinned]=useState<PinnedNotice|null>(null);
 useEffect(()=>{setActiveTab(requestedTab);setOnlyNew(params.get('unread')==='1');setSelected(requestedId?requestedTab+':'+requestedId:null)},[requestedTab,requestedId,params.get('unread')]);
 const changeTab=(tab:Tab)=>{const next=new URLSearchParams(params);next.set(embedded?'notice':'tab',tab);next.delete('notification');next.delete('unread');setParams(next,{replace:true,state:window.history.state?.usr});};
 const[error,setError]=useState(''),[claimSuccess,setClaimSuccess]=useState<number|null>(null),[marking,setMarking]=useState<string|null>(null);
 const claimGuard=useRef(false),markGuard=useRef(false),refreshGuard=useRef(false);
 const owner=String(game.user?.user_id??'');
 const privateRevision=(game.privateNotifications??[]).map(row=>row.id+':'+row.read).join(',')+':'+game.unreadNotificationCount;
 const systemRevision=(game.systemNotifications??[]).map(row=>row.id+':'+row.read).join(',')+':'+game.systemNotificationsUnreadCount;
 const privatePage=usePagedInbox<PrivateNotification>({path:`/notifications/private/${owner}?unread_only=${onlyNew}`,field:'notifications',enabled:!!game.user&&activeTab==='private',revision:privateRevision});
 const systemPage=usePagedInbox<SystemNotification>({path:`/notifications/system/${owner}?unread_only=${onlyNew}`,field:'notifications',enabled:!!game.user&&activeTab==='system',revision:systemRevision});
 const privatePin=selected?.startsWith('private:')?(pinned?.kind==='private'&&pinned.owner===owner&&selected==='private:'+pinned.item.id?pinned.item:game.privateNotifications.find(row=>selected==='private:'+row.id)):undefined;
 const systemPin=selected?.startsWith('system:')?(pinned?.kind==='system'&&pinned.owner===owner&&selected==='system:'+pinned.item.id?pinned.item:game.systemNotifications.find(row=>selected==='system:'+row.id)):undefined;
 const sortedPrivate=useMemo(()=>[...retainSelected(privatePage.rows,privatePin)].sort((a,b)=>new Date(b.created_at).getTime()-new Date(a.created_at).getTime()),[privatePage.rows,privatePin]);
 const sortedSystem=useMemo(()=>[...retainSelected(systemPage.rows,systemPin)].sort((a,b)=>new Date(b.created_at).getTime()-new Date(a.created_at).getTime()),[systemPage.rows,systemPin]);
 const bonusRevision=(game.bonuses??[]).map(row=>row.id+':'+row.status).join(',')+':'+game.unclaimedBonusCount;
 const bonusPage=usePagedInbox<Bonus>({path:`/bonuses/${game.user?.user_id??''}?pending_only=${onlyNew}`,field:'bonuses',enabled:!!game.user&&activeTab==='bonus',revision:bonusRevision});
 const sortedBonuses=useMemo(()=>[...bonusPage.rows].sort((a,b)=>Number(b.status==='pending')-Number(a.status==='pending')||new Date(b.created_at).getTime()-new Date(a.created_at).getTime()),[bonusPage.rows]);
 const privateRows=onlyNew?sortedPrivate.filter(n=>!n.read||selected==='private:'+n.id):sortedPrivate,systemRows=onlyNew?sortedSystem.filter(n=>!n.read||selected==='system:'+n.id):sortedSystem,bonusRows=onlyNew?sortedBonuses.filter(b=>b.status==='pending'):sortedBonuses;
 const currentPage=activeTab==='private'?privatePage:activeTab==='system'?systemPage:bonusPage;
 const sysUnread=game.systemNotificationsUnreadCount;
 const activeUnread=activeTab==='private'?game.unreadNotificationCount:activeTab==='system'?sysUnread:game.unclaimedBonusCount;
 const cashbackRefresh=useRef<(()=>Promise<boolean>)|null>(null);
 const registerCashbackRefresh=useCallback((read:(()=>Promise<boolean>)|null)=>{cashbackRefresh.current=read},[]);
 const refresh=async()=>{if(refreshGuard.current)return;refreshGuard.current=true;setIsRefreshing(true);setError('');try{const results=await Promise.all([game.refreshPrivateNotifications(),game.refreshBonuses(),game.refreshSystemNotifications(),privatePage.refresh(),systemPage.refresh(),bonusPage.refresh(),cashbackRefresh.current?.()??Promise.resolve(true)]);if(results.some(r=>r===false))setError(t('notification_refresh_failed'));if(requestedId&&requestedTab!=='bonus')await game.loadNotification(requestedTab,requestedId)}catch{setError(t('notification_refresh_failed'))}finally{refreshGuard.current=false;setIsRefreshing(false)}};
 useEffect(()=>{if(game.user?.user_id)void refresh()},[game.user?.user_id,requestedId,requestedTab]);
 const mark=async(kind:'private'|'system',id?:number)=>{if(markGuard.current)return;markGuard.current=true;const key=kind+':'+(id??'all');setMarking(key);setError('');try{const ok=kind==='private'?(id===undefined?await game.markAllNotificationsAsRead():await game.markPrivateNotificationSeen(id)):(id===undefined?await game.markAllSystemNotificationsSeen():await game.markSystemNotificationSeen(id));if(ok===false)throw Error('read');setPinned(previous=>{if(!previous||previous.kind!==kind||id!==undefined&&previous.item.id!==id)return previous;if(previous.kind==='private')return{...previous,item:{...previous.item,read:true}};return{...previous,item:{...previous.item,read:true}}})}catch{setError(t('notification_save_failed'))}finally{markGuard.current=false;setMarking(null)}};
 useEffect(()=>{if(claimSuccess===null)return;const timer=window.setTimeout(()=>setClaimSuccess(null),6000);return()=>clearTimeout(timer)},[claimSuccess]);
 const claim=async(id:number)=>{if(claimGuard.current)return;claimGuard.current=true;setError('');setClaimSuccess(null);try{const result=await game.claimBonus(id);setClaimSuccess(result.amount);await bonusPage.refresh()}catch(e){setError(readableError(e instanceof Error?e.message:'',t('notification_claim_failed')))}finally{claimGuard.current=false}};
 const openRow=(kind:'private'|'system',id:number)=>{
  const key=kind+':'+id;if(selected===key){setSelected(null);setPinned(null);return;}setSelected(key);
  if(kind==='private'){const item=sortedPrivate.find(row=>row.id===id);setPinned(item?{owner,kind,item}:null)}
  else{const item=sortedSystem.find(row=>row.id===id);setPinned(item?{owner,kind,item}:null)}
 };
 useEffect(()=>{
   if(!selected||activeTab==='bonus'||marking!==null)return;
   const row=(activeTab==='private'?sortedPrivate:sortedSystem).find(n=>selected===activeTab+':'+n.id);
   if(!row||row.read||readAttempts.current.has(selected))return;
   readAttempts.current.add(selected);void mark(activeTab,row.id);
 },[selected,activeTab,sortedPrivate,sortedSystem,marking]);
 useEffect(()=>{
   if(!selected)return;
   const timer=requestAnimationFrame(()=>{const [kind,id]=selected.split(':');document.querySelector<HTMLElement>(`[data-notification-kind="${kind}"][data-notification-id="${id}"]`)?.scrollIntoView({block:'nearest'});});
   return()=>cancelAnimationFrame(timer);
 },[selected,sortedPrivate.length,sortedSystem.length]);
 if(game.loading&&!game.user)return <div data-notification-center data-notification-design="v2" className="p-6 text-white" role="status">{t('notification_refreshing')}</div>;
 if(!game.user&&!game.loading)return <div className="p-6 text-center text-white">{t('login_to_view')}</div>;
 return <div data-notification-center data-notification-design="v2" className={`notification-inbox ${embedded?"embedded":""}`}>
  <header className="inbox-header"><div><h1>{t('message_center')}</h1><p>{t('notification_intro')}</p></div><button type="button" disabled={isRefreshing} onClick={()=>void refresh()} aria-label={t('refresh')} className="inbox-refresh"><FaSync aria-hidden="true" className={isRefreshing?'animate-spin':''}/><span>{t(isRefreshing?'notification_refreshing':'refresh')}</span></button></header>
  <nav data-notification-tabs aria-label={t('message_center')} className="inbox-tabs">{(['private','bonus','system']as Tab[]).map((tab,i)=><TabButton key={tab} label={['Notifications','Bonuses','Announcements'][i]} icon={[<FaBell/>,<FaGift/>,<FaBullhorn/>][i]} active={activeTab===tab} badge={[game.unreadNotificationCount,game.unclaimedBonusCount,sysUnread][i]} onClick={()=>changeTab(tab)} t={t}/>)}</nav>
  <div className="inbox-toolbar"><div role="group" aria-label={t('notification_filter')} className="inbox-filters">{[false,true].map(value=><button type="button" key={String(value)} aria-pressed={onlyNew===value} onClick={()=>setOnlyNew(value)}>{t(value?(activeTab==='bonus'?'unclaimed':'unread'):'notification_all')}</button>)}</div>{activeTab!=='bonus'&&activeUnread>0&&<button type="button" disabled={marking!==null} onClick={()=>void mark(activeTab)} className="inbox-mark-all">{t(marking?'notification_saving':'notification_mark_all')}</button>}</div>
  {(error||currentPage.error)&&<div role="alert" className="notification-action-feedback error">{error||t('notification_refresh_failed')}</div>}
  {claimSuccess!==null&&<p role="status" className="notification-action-feedback success">✓ {t('success_claimed')} {claimSuccess.toLocaleString('en-US')} {t('currency_short')}</p>}
  {isRefreshing&&<p role="status" className="text-xs text-white/70">{t('notification_refreshing')}</p>}
  <section aria-busy={currentPage.busy||currentPage.moreBusy} aria-label={t(activeTab==='private'?'notifications_tab':activeTab==='bonus'?'bonuses_tab':'announcements_tab')} className="inbox-list">
   {activeTab!=='bonus'&&currentPage.busy&&!currentPage.rows.length&&<p role="status" className="p-4 text-xs text-white/70">{t('notification_refreshing')}</p>}
   {activeTab==='private'&&(privateRows.length?privateRows.map(item=><PrivateNotifCard key={item.id} item={item} t={t} lang={language} busy={marking!==null} onMarkSeen={id=>void mark('private',id)} game={game} expanded={selected==='private:'+item.id} onOpen={()=>openRow('private',item.id)}/>):!privatePage.busy&&!privatePage.error&&<EmptyState icon={<FaBell/>} message={t(onlyNew?'notification_no_unread':'no_notifications')}/>)}
   {activeTab==='system'&&(systemRows.length?systemRows.map(item=><SysNotifCard key={item.id} item={item} t={t} lang={language} busy={marking!==null} onMarkSeen={id=>void mark('system',id)} expanded={selected==='system:'+item.id} onOpen={()=>openRow('system',item.id)}/>):!systemPage.busy&&!systemPage.error&&<EmptyState icon={<FaBullhorn/>} message={t(onlyNew?'notification_no_unread':'no_announcements')}/>)}
   {activeTab==='bonus'&&<><CashbackCard readOnly={!!game.user?.access_ban?.active} userId={game.user?.user_id} tick={game.cashbackTick} t={t} registerRefresh={registerCashbackRefresh} onClaimed={()=>{void game.refreshBalance();void game.refreshPrivateNotifications()}}/>{bonusPage.busy&&!bonusRows.length?<p role="status" className="p-4 text-xs text-white/70">{t('notification_refreshing')}</p>:bonusRows.length?bonusRows.map(bonus=><BonusCard readOnly={!!game.user?.access_ban?.active} key={bonus.id} bonus={bonus} isClaiming={game.claimingBonusId!==null} onClaim={id=>void claim(id)} t={t} lang={language}/>):!bonusPage.error&&<EmptyState icon={<FaGift/>} message={t(onlyNew?'notification_no_bonus':'no_bonuses')}/>}</>}
  </section>
  {currentPage.hasMore&&<button type="button" data-inbox-load-more={activeTab} disabled={currentPage.busy||currentPage.moreBusy} onClick={()=>void currentPage.loadMore()} className="mt-3 min-h-11 w-full rounded-xl border border-[var(--gold)]/30 px-3 text-xs text-[var(--gold)] disabled:opacity-50">{t(currentPage.moreBusy?'notification_refreshing':'load_more')}</button>}
  <FooterStats total={currentPage.total} unread={activeUnread} label={t(activeTab==='private'?'notifications':activeTab==='bonus'?'bonuses':'announcements')} unreadLabel={t(activeTab==='bonus'?'unclaimed':'unread')}/>

 </div>;
};
export default function NotificationsAndBonuses(){const{game}=useOutletContext<{game:ReturnType<typeof useGame>}>();return <NotificationContent game={game}/>;}
