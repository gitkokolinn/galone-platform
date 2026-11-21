import {moneyWording} from "../i18n";
import { formatDate as localizedDate } from '../i18n';
import { useLanguage, translate } from '../i18n';

import {normalizeStatus,statusText,pickText} from "../utils/api";
import CashbackCard from "../components/cashbackCard";
import { useState, useMemo, useEffect, useRef } from "react";
import {Link,useOutletContext,useSearchParams} from "react-router-dom";
import {readableError} from "../i18n";
import type { useGame } from "../hooks/useGame";
import type { PrivateNotification, Bonus, SystemNotification } from "../hooks/useGame";
import { 
  FaBell, 
  FaGift, 
  FaBullhorn, 
  FaWallet, 
  FaDice, 
  FaTrophy, 
  FaCheckCircle,
  FaSync,
  FaInfoCircle,
  FaExclamationTriangle,
  FaStar,
  FaCalendarAlt,
  FaClock
} from "react-icons/fa";
import { 
  MdPayment, 
  MdCelebration,
} from "react-icons/md";
import { GiTakeMyMoney, GiMoneyStack } from "react-icons/gi";


type Language = "ch" | "my";
type Tab = "private" | "bonus" | "system";


const NOTIF_ICON_CONFIG: Record<string, { icon: React.ReactNode; color: string; bgColor: string }> = {
  withdraw: { 
    icon: <FaWallet className="w-5 h-5" />, 
    color: "text-orange-400", 
    bgColor: "bg-orange-500/10 border-orange-500/20" 
  },
  recharge: { 
    icon: <MdPayment className="w-5 h-5" />, 
    color: "text-green-400", 
    bgColor: "bg-green-500/10 border-green-500/20" 
  },
  bet: { 
    icon: <FaDice className="w-5 h-5" />, 
    color: "text-blue-400", 
    bgColor: "bg-blue-500/10 border-blue-500/20" 
  },
  bonus: { 
    icon: <FaGift className="w-5 h-5" />, 
    color: "text-red-400", 
    bgColor: "bg-red-500/10 border-red-500/20" 
  },
  win: { 
    icon: <FaTrophy className="w-5 h-5" />, 
    color: "text-[#D4AF37]", 
    bgColor: "bg-[#D4AF37]/10 border-[#D4AF37]/20" 
  },
  default: { 
    icon: <FaBell className="w-5 h-5" />, 
    color: "text-gray-400", 
    bgColor: "bg-gray-500/10 border-gray-500/20" 
  }
};

const SYS_TYPE_CONFIG: Record<string, { icon: React.ReactNode; color: string; bgColor: string; badgeColor: string }> = {
  info: { 
    icon: <FaInfoCircle className="w-4 h-4" />, 
    color: "text-blue-400", 
    bgColor: "bg-blue-500/10", 
    badgeColor: "bg-blue-500/20 text-blue-300 border-blue-500/30" 
  },
  warning: { 
    icon: <FaExclamationTriangle className="w-4 h-4" />, 
    color: "text-yellow-400", 
    bgColor: "bg-yellow-500/10", 
    badgeColor: "bg-yellow-500/20 text-yellow-300 border-yellow-500/30" 
  },
  promo: { 
    icon: <FaStar className="w-4 h-4" />, 
    color: "text-[#D4AF37]", 
    bgColor: "bg-[#D4AF37]/10", 
    badgeColor: "bg-[#D4AF37]/20 text-[#D4AF37] border-[#D4AF37]/30" 
  },
  event: { 
    icon: <MdCelebration className="w-4 h-4" />, 
    color: "text-purple-400", 
    bgColor: "bg-purple-500/10", 
    badgeColor: "bg-purple-500/20 text-purple-300 border-purple-500/30" 
  }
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

interface TabButtonProps {
  label: string;
  icon: React.ReactNode;
  active: boolean;
  badge?: number;
  onClick: () => void;
  t: (key: string) => string;
}

const TabButton = ({ label, icon, active, badge, onClick, t }: TabButtonProps) => (
  <button
    onClick={onClick}
    aria-pressed={active}
    className={`relative flex min-h-14 flex-col items-center justify-center gap-1 px-1 py-2 rounded-xl text-sm font-bold transition-all duration-200 ${
      active
        ? "bg-[#D4AF37] text-black shadow-[0_0_20px_rgba(212,175,55,0.3)]"
        : "bg-white/5 text-white/80 hover:bg-white/10 hover:text-white/80"
    }`}
  >
    {icon}
    <span className="text-xs leading-relaxed text-center">
      {label === "Notifications" ? t("notifications_tab") :
       label === "Bonuses" ? t("bonuses_tab") : t("announcements_tab")}
    </span>
    {!!badge && badge > 0 && (
      <span className={`absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] flex items-center justify-center text-xs font-black rounded-full px-1 ${
        active ? "bg-black text-[#D4AF37]" : "bg-red-500 text-white"
      }`}>
        {badge > 99 ? "99+" : badge}
      </span>
    )}
  </button>
);

const PrivateNotifCard = ({ item, t, lang,onMarkSeen,busy,onOpen,expanded,game }: { item: PrivateNotification; t: (key: string) => string; lang: Language;onMarkSeen:(id:number)=>void;busy:boolean;onOpen:()=>void;expanded:boolean;game:ReturnType<typeof useGame> }) => {
  const type = item.type || "default";
  const isWin = type === "win";
  const isReminder = type === "reminder";
  const mode = t("notification");
  const config = NOTIF_ICON_CONFIG[type] || NOTIF_ICON_CONFIG.default;
  
  const titleMapCh: Record<string, string> = {
    commission_withdraw: translate("commission_withdraw", "ch"),
    withdraw: "提现更新",
    recharge: "充值更新",
    bet: "投注更新",
    bonus: "奖励通知",
    win: "恭喜中奖",
    reminder: "⚠️ 提现限制提醒",
  };
  
  const titleMapMy: Record<string, string> = {
    commission_withdraw: "ကော်မရှင်ထုတ်ယူခြင်း",
    withdraw: "ငွေထုတ်အခြေအနေ",
    recharge: "ငွေသွင်းအခြေအနေ",
    bet: "လောင်းကြေးအခြေအနေ",
    bonus: "ဆုကြေးအကြောင်းကြားချက်",
    win: "ဆုပေါက်ပြီ",
    reminder: "⚠️ ငွေထုတ်ကန့်သတ်ချက် သတိပေးချက်",
  };
  
  const title = lang === "ch" 
    ? (titleMapCh[type] ?? mode)
    : (titleMapMy[type] ?? mode);

  const displayMessage = lang === "ch" ? item.message : (item.myanmar_message || item.message);

  return (
    <div data-notification-kind="private" data-notification-id={item.id} className={`rounded-xl p-4 transition-all ${
      !item.read
        ? "bg-[#151515] border border-l-4 border-l-[#D4AF37] border-white/5 shadow-[0_0_15px_rgba(212,175,55,0.1)]"
        : "bg-[#151515] border border-l-4 border-l-transparent border-white/10"
    }`}>
      <button type="button" onClick={onOpen} aria-expanded={expanded} className="w-full text-left"><div className="flex gap-3">
        <div className={`flex-shrink-0 w-10 h-10 flex items-center justify-center rounded-lg ${config.bgColor} border ${config.color}`}>
          <div className={config.color}>
            {isReminder ? <FaExclamationTriangle className="w-4 h-4" /> : config.icon}
          </div>
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex justify-between items-start gap-2 flex-wrap">
            <span className={`text-xs font-semibold flex items-center gap-1.5 ${
              !item.read ? (isWin || isReminder ? "text-[#D4AF37]" : "text-white") : "text-white"
            }`}>
              {title}
              {item.read&&<span className="rounded-full border border-white/15 px-2 py-0.5 text-xs font-normal text-white/75">{t("notification_read")}</span>}
              {!item.read && !isReminder && (
                <span className="text-xs bg-[#D4AF37] text-black px-1.5 py-0.5 rounded-full">{t("new")}</span>
              )}
              {!item.read && isReminder && (
                <span className="text-xs px-1.5 py-0.5 rounded-full bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/30">{t("need_recharge")}</span>
              )}
            </span>
            <span className="text-xs text-white/60 whitespace-nowrap bg-black/30 px-2 py-0.5 rounded-full flex items-center gap-1 flex-shrink-0">
              <FaClock className="text-[0.35rem]" />
              {formatRelativeTime(item.created_at, lang)}
            </span>
          </div>
          <p className={`text-sm mt-1.5 leading-relaxed break-words ${expanded ? "whitespace-pre-line" : "line-clamp-2"} text-white/85`}>
            {moneyWording(displayMessage)}
          </p>
        </div>
      </div>
      
      <span className="mt-2 block min-h-8 text-xs font-bold text-[var(--gold)]">{t(expanded?"ui_hide_details":"view_details")} {expanded?"↑":"→"}</span></button>
      {expanded&&["recharge","withdraw","commission_withdraw"].includes(type)&&<PaymentActivity game={game} kind={type} t={t}/>}
      {!item.read&&<button type="button" disabled={busy} onClick={()=>onMarkSeen(item.id)} className="mt-2 min-h-11 rounded-lg border border-white/15 px-3 text-xs font-bold text-white disabled:opacity-60">{t(busy?"notification_saving":"mark_read")}</button>}
      {isReminder && (
        <div className="flex justify-end gap-2 mt-3 pt-2 border-t border-white/10">
          <Link to="/recharge" className="px-4 py-1.5 bg-[#D4AF37]/10 hover:bg-[#D4AF37]/20 text-[#D4AF37] text-xs font-medium rounded-lg transition-all duration-200 flex items-center gap-1.5 border border-[#D4AF37]/30">
            <FaWallet className="text-xs" />
            {t("recharge_now")}
          </Link>
        </div>
      )}
    </div>
  );
};

interface BonusCardProps {
  bonus: Bonus;
  isClaiming: boolean;
  onClaim: (id: number) => void;
  t: (key: string) => string;
  lang: Language;
}

const BonusCard = ({ bonus, isClaiming, onClaim, t, lang }: BonusCardProps) => {
  const isPending = bonus.status === "pending";
  const isClaimed = bonus.status === "claimed";
  const isRegister = bonus.bonus_type === "register";

  return (
    <div data-bonus-id={bonus.id} className={`relative overflow-hidden rounded-2xl border transition-all duration-300 ${
      isPending
        ? "bg-gradient-to-br from-[#1a1600] to-[#111] border-[#D4AF37]/40 shadow-[0_0_25px_rgba(212,175,55,0.15)]"
        : "bg-[#151515] border-white/10"
    }`}>
      {isPending && (
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#D4AF37]/60 to-transparent" />
      )}

      <div className="p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <div className={`w-12 h-12 flex-shrink-0 flex items-center justify-center rounded-xl text-2xl ${
              isPending 
                ? "bg-gradient-to-br from-[#D4AF37]/20 to-[#D4AF37]/5 border border-[#D4AF37]/30" 
                : "bg-white/5 border border-white/10"
            }`}>
              {isRegister ? (
                <MdCelebration className={`w-6 h-6 ${isPending ? "text-[#D4AF37]" : "text-white/80"}`} />
              ) : (
                <GiMoneyStack className={`w-6 h-6 ${isPending ? "text-[#D4AF37]" : "text-white/80"}`} />
              )}
            </div>

            <div className="min-w-0 break-words">
              <div className="flex items-center gap-2 mb-1 flex-wrap">
                <span className={`text-xs font-black uppercase tracking-widest px-2 py-0.5 rounded-full ${
                  isPending
                    ? "bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/30"
                    : "bg-white/5 text-white/70"
                }`}>
                  {isRegister ? t("register_bonus") : t("system_bonus")}
                </span>
                {isClaimed && (
                  <span className="text-xs font-bold text-green-400 bg-green-400/10 px-2 py-0.5 rounded-full border border-green-400/20 flex items-center gap-1">
                    <FaCheckCircle className="text-xs" /> {t("claimed")}
                  </span>
                )}
              </div>

              <p className={`text-xl font-black tabular-nums flex items-center gap-1 ${isPending ? "text-[#D4AF37]" : "text-white/80"}`}>
                <GiTakeMyMoney className="text-sm" />
                {bonus.amount.toLocaleString('en-US')} <span className="text-sm font-medium">{translate("currency_short")}</span>
              </p>

              {bonus.description && (
                <p className="text-xs text-white/70 mt-0.5 leading-relaxed">{moneyWording(bonus.description)}</p>
              )}
            </div>
          </div>

          {isPending && (
            <button
              onClick={() => onClaim(bonus.id)}
              disabled={isClaiming}
              className="flex-shrink-0 relative overflow-hidden bg-[#D4AF37] hover:bg-yellow-400 disabled:bg-[#D4AF37]/50 text-black font-black text-xs min-h-11 px-4 py-2.5 rounded-xl transition-all duration-200 hover:scale-105 active:scale-95 disabled:scale-100 disabled:cursor-not-allowed shadow-[0_4px_15px_rgba(212,175,55,0.3)]"
            >
              {isClaiming ? (
                <span className="flex items-center gap-1.5">
                  <FaSync className="w-3 h-3 animate-spin" />
                  {t("claiming")}
                </span>
              ) : (
                <span className="flex items-center gap-1">
                  <FaGift className="text-xs" /> {t("ui_claim_bonus")}
                </span>
              )}
            </button>
          )}
        </div>

        {isPending&&<p className="mt-3 text-xs leading-relaxed text-white/70">{t("ui_bonus_claim_note")}</p>}
        <div className="flex flex-wrap gap-2 justify-between mt-3 pt-2.5 border-t border-white/5">
          <span className="text-xs text-white/60 flex items-center gap-1">
            <FaCalendarAlt className="text-xs" />
            {formatRelativeTime(bonus.created_at, lang)}
          </span>
          {isClaimed && bonus.claimed_at && (
            <span className="text-xs text-green-300 flex items-center gap-1">
              <FaCheckCircle className="text-xs" />
              {t("claimed_on")} {formatRelativeTime(bonus.claimed_at, lang)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

interface SysNotifCardProps {
  item: SystemNotification;
  onMarkSeen: (id: number) => void;
  t: (key: string) => string;
  lang: Language;
  busy:boolean;
  expanded:boolean;
  onOpen:()=>void;
}

const SysNotifCard = ({ item, onMarkSeen, t, lang,busy,expanded,onOpen }: SysNotifCardProps) => {
  const notificationType = item.notification_type || "info";
  const config = SYS_TYPE_CONFIG[notificationType] || SYS_TYPE_CONFIG.info;
  
  const isReminder = item.notification_type === "reminder";

  return (
    <div data-notification-kind="system" data-notification-id={item.id}
      className={`rounded-xl border p-4 transition-all duration-200 ${
        !item.read
          ? "bg-[#151515] border-l-4 border-l-[#D4AF37] border-white/10"
          : "bg-[#151515] border-l-4 border-l-transparent border-white/10"
      }`}
    >
      <div className="flex flex-col gap-3">
        <button type="button" onClick={onOpen} aria-expanded={expanded} className="w-full text-left"><div className="flex gap-3 items-start">
          <div className={`w-10 h-10 flex-shrink-0 flex items-center justify-center rounded-xl ${
            !item.read ? `${config.bgColor} border ${config.color}` : "bg-white/3 border border-white/5"
          }`}>
            <div className={config.color}>
              {isReminder ? <FaExclamationTriangle className="w-4 h-4" /> : config.icon}
            </div>
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex justify-between items-start gap-2 flex-wrap">
              <span className={`text-sm font-black flex items-center gap-2 ${!item.read ? "text-white" : "text-white"}`}>
                {item.title}
                {item.read&&<span className="rounded-full border border-white/15 px-2 py-0.5 text-xs font-normal text-white/75">{t("notification_read")}</span>}
              {!item.read && !isReminder && (
                  <span className={`text-xs font-black px-1.5 py-0.5 rounded-full ${config.badgeColor}`}>{t("new")}</span>
                )}
                {!item.read && isReminder && (
                  <span className="text-xs font-black px-1.5 py-0.5 rounded-full bg-red-500/20 text-red-400 border border-red-500/30">{t("important")}</span>
                )}
              </span>
              <span className="text-xs text-white/60 whitespace-nowrap bg-black/30 px-2 py-0.5 rounded-full flex items-center gap-1 flex-shrink-0">
                <FaClock className="text-[0.4rem]" />
                {formatRelativeTime(item.created_at, lang)}
              </span>
            </div>
            <p className={`mt-1.5 break-words text-sm leading-relaxed text-white/85 ${expanded?"whitespace-pre-line":"line-clamp-2"}`}>
              {moneyWording(item.message)}
            </p>
            {item.user_id === null && !item.read && !isReminder && (
              <span className="inline-flex items-center gap-1 mt-2 text-xs text-white/70 bg-white/5 px-2 py-0.5 rounded-full border border-white/10">
                <FaBullhorn className="text-xs" /> {t("global_announcement")}
              </span>
            )}
          </div>

          {!item.read && !isReminder && <div className={`w-2 h-2 rounded-full flex-shrink-0 mt-1.5 ${config.color.replace('text', 'bg')}`} />}
        </div>
        
        <span className="mt-2 block min-h-8 text-xs font-bold text-[var(--gold)]">{t(expanded?"ui_hide_details":"view_details")} {expanded?"↑":"→"}</span></button>
        {!item.read&&!isReminder&&<button type="button" disabled={busy} onClick={()=>onMarkSeen(item.id)} className="min-h-11 self-end rounded-lg border border-white/15 px-3 text-xs font-bold text-white disabled:opacity-60">{t(busy?"notification_saving":"mark_read")}</button>}
        {isReminder && (
          <div className="flex gap-2 pt-2 border-t border-red-500/20">
            <Link to="/recharge" className="flex-1 bg-gradient-to-r from-red-500 to-red-600 hover:from-red-600 hover:to-red-700 text-white font-black text-sm py-2.5 rounded-xl flex items-center justify-center gap-2 transition-all duration-200 shadow-[0_4px_15px_rgba(239,68,68,0.3)]">
              <FaWallet className="text-base" />
              💰 {t("recharge_now")}
            </Link>
            
            {!item.read && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onMarkSeen(item.id);
                }}
                disabled={busy}
                className="px-4 py-2.5 bg-white/5 hover:bg-white/10 text-white/60 hover:text-white rounded-xl text-xs font-bold transition-all duration-200 border border-white/10"
              >
                {t("mark_read")}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

const PaymentActivity=({game,kind,t}:{game:ReturnType<typeof useGame>;kind:string;t:(key:string)=>string})=>{
 const rows=kind==='recharge'?[...game.rechargeHistory,...game.pendingRecharges]:kind==='commission_withdraw'?[...game.commissionWithdrawHistory,...game.pendingCommissionWithdrawals]:[...game.withdrawHistory,...game.pendingWithdrawals];
 const unique=[...new Map(rows.map(row=>[Number(row.id),row])).values()].sort((a,b)=>Number(b.id)-Number(a.id)).slice(0,8);
 const[busy,setBusy]=useState(false),[failed,setFailed]=useState(false);
 const refresh=async()=>{if(busy)return;setBusy(true);setFailed(false);try{const results=await Promise.all(kind==='recharge'?[game.refreshRechargeHistory(),game.refreshPendingRecharges()]:kind==='commission_withdraw'?[game.refreshCommissionWithdrawHistory(),game.refreshPendingCommissionWithdrawals()]:[game.refreshWithdrawHistory(),game.refreshPendingWithdrawals()]);if(results.some(result=>result===false))setFailed(true)}catch{setFailed(true)}finally{setBusy(false)}};
 useEffect(()=>{void refresh()},[kind]);
 return <section data-notice-payments className="mt-3 space-y-2 border-t border-white/10 pt-3"><h3 className="text-sm font-bold text-[var(--gold)]">{t('ui_payment_history')}</h3><p className="text-xs leading-relaxed text-white/65">{t('ui_payment_history_note')}</p>
  {unique.map(row=>{const status=normalizeStatus(row.status);return <div key={row.id} data-payment-request={row.id} className="rounded-lg border border-white/10 bg-black/30 p-3"><div className="flex flex-wrap justify-between gap-2 text-xs"><span className="font-bold text-white">#{row.id} · {Number(row.amount).toLocaleString('en-US')} {t('currency_short')}</span><span className={status==='completed'?'text-emerald-300':status==='cancelled'?'text-red-300':'text-amber-200'}>{statusText(row.status)}</span></div><p className="mt-1 text-xs text-white/60">{row.created_at?localizedDate(row.created_at,'datetime'):''}</p>{'reason' in row&&!!row.reason&&<p className="mt-2 break-words text-xs text-red-200">{pickText(row.reason as Parameters<typeof pickText>[0])}</p>}</div>})}
  {!unique.length&&<p className="text-xs text-white/70">{t('ui_no_payment_history')}</p>}{failed&&<p role="alert" className="text-xs text-red-200">{t('wallet_status_failed')}</p>}
  <button type="button" disabled={busy} onClick={()=>void refresh()} className="min-h-11 rounded-lg border border-[var(--gold)]/30 px-3 text-xs text-[var(--gold)]">{t(busy?'wallet_checking_status':'wallet_check_status')}</button>
 </section>;
};

const EmptyState = ({ icon, message, sub }: { icon: React.ReactNode; message: string; sub?: string;  }) => (
  <div className="text-center py-16 bg-[#0a0a0a] rounded-2xl border border-white/5">
    <div className="text-5xl text-white/10 flex justify-center mb-3">{icon}</div>
    <p className="text-white/70 text-base">{message}</p>
    {sub && <p className="text-white/60 text-xs mt-1 max-w-xs mx-auto">{sub}</p>}
  </div>
);

const FooterStats = ({ total, unread, label, unreadLabel }: { total: number; unread: number; label: string; unreadLabel: string }) => (
  <div className="flex justify-between items-center pt-3 px-1">
    <p className="text-white/60 text-xs flex items-center gap-1">
      <FaBell className="text-xs" /> {label} {total} {total > 1 ? "" : ""}
    </p>
    {unread > 0 && (
      <p className="text-white/60 text-xs flex items-center gap-1">
        <FaClock className="text-xs" /> {unread} {unreadLabel}
      </p>
    )}
  </div>
);

export const NotificationContent = ({game,embedded=false}:{game:ReturnType<typeof useGame>;embedded?:boolean}) => {
 const[language]=useLanguage();const t=(key:string)=>translate(key,language);
 const[params,setParams]=useSearchParams();const requested=params.get(embedded?'notice':'tab');
 const requestedTab:Tab=requested==='bonus'||requested==='system'?requested:'private';
 const requestedId=Number(params.get('notification'))||null;
 const[activeTab,setActiveTab]=useState<Tab>(requestedTab),[onlyNew,setOnlyNew]=useState(params.get('unread')==='1'),[isRefreshing,setIsRefreshing]=useState(false);
 const[selected,setSelected]=useState<string|null>(requestedId?requestedTab+':'+requestedId:null);
 const readAttempts=useRef(new Set<string>());
 useEffect(()=>{setActiveTab(requestedTab);setOnlyNew(params.get('unread')==='1');setSelected(requestedId?requestedTab+':'+requestedId:null)},[requestedTab,requestedId,params.get('unread')]);
 const changeTab=(tab:Tab)=>{const next=new URLSearchParams(params);next.set(embedded?'notice':'tab',tab);next.delete('notification');next.delete('unread');setParams(next,{replace:true,state:window.history.state?.usr});};
 const[error,setError]=useState(''),[claimSuccess,setClaimSuccess]=useState<number|null>(null),[marking,setMarking]=useState<string|null>(null);
 const claimGuard=useRef(false),markGuard=useRef(false),refreshGuard=useRef(false);
 const sortedPrivate=useMemo(()=>[...new Map((game.privateNotifications??[]).map(n=>[n.id,n])).values()].sort((a,b)=>new Date(b.created_at).getTime()-new Date(a.created_at).getTime()),[game.privateNotifications]);
 const sortedSystem=useMemo(()=>[...new Map((game.systemNotifications??[]).map(n=>[n.id,n])).values()].sort((a,b)=>new Date(b.created_at).getTime()-new Date(a.created_at).getTime()),[game.systemNotifications]);
 const sortedBonuses=useMemo(()=>[...(game.bonuses??[])].sort((a,b)=>Number(b.status==='pending')-Number(a.status==='pending')||new Date(b.created_at).getTime()-new Date(a.created_at).getTime()),[game.bonuses]);
 const privateRows=onlyNew?sortedPrivate.filter(n=>!n.read||selected==='private:'+n.id):sortedPrivate,systemRows=onlyNew?sortedSystem.filter(n=>!n.read||selected==='system:'+n.id):sortedSystem,bonusRows=onlyNew?sortedBonuses.filter(b=>b.status==='pending'):sortedBonuses;
 const sysUnread=sortedSystem.filter(n=>!n.read).length;
 const activeUnread=activeTab==='private'?game.unreadNotificationCount:activeTab==='system'?sysUnread:game.unclaimedBonusCount;
 const refresh=async()=>{if(refreshGuard.current)return;refreshGuard.current=true;setIsRefreshing(true);setError('');try{const results=await Promise.all([game.refreshPrivateNotifications(),game.refreshBonuses(),game.refreshSystemNotifications()]);if(results.some(r=>r===false))setError(t('notification_refresh_failed'));if(requestedId&&requestedTab!=='bonus')await game.loadNotification(requestedTab,requestedId)}catch{setError(t('notification_refresh_failed'))}finally{refreshGuard.current=false;setIsRefreshing(false)}};
 useEffect(()=>{if(game.user?.user_id)void refresh()},[game.user?.user_id,requestedId,requestedTab]);
 const mark=async(kind:'private'|'system',id?:number)=>{if(markGuard.current)return;markGuard.current=true;const key=kind+':'+(id??'all');setMarking(key);setError('');try{const ok=kind==='private'?(id===undefined?await game.markAllNotificationsAsRead():await game.markPrivateNotificationSeen(id)):(id===undefined?await game.markAllSystemNotificationsSeen():await game.markSystemNotificationSeen(id));if(ok===false)throw Error('read')}catch{setError(t('notification_save_failed'))}finally{markGuard.current=false;setMarking(null)}};
 useEffect(()=>{if(claimSuccess===null)return;const timer=window.setTimeout(()=>setClaimSuccess(null),6000);return()=>clearTimeout(timer)},[claimSuccess]);
 const claim=async(id:number)=>{if(claimGuard.current)return;claimGuard.current=true;setError('');setClaimSuccess(null);try{const result=await game.claimBonus(id);setClaimSuccess(result.amount)}catch(e){setError(readableError(e instanceof Error?e.message:'',t('notification_claim_failed')))}finally{claimGuard.current=false}};
 const openRow=(kind:'private'|'system',id:number)=>setSelected(value=>value===kind+':'+id?null:kind+':'+id);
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
 if(game.loading&&!game.user)return <div data-notification-center className="p-6 text-white" role="status">{t('notification_refreshing')}</div>;
 if(!game.user&&!game.loading)return <div className="p-6 text-center text-white">{t('login_to_view')}</div>;
 return <div data-notification-center className={`mx-auto w-full max-w-4xl space-y-3 bg-black p-3 pb-12 text-white ${embedded?"":"min-h-screen"}`}>
  <header className="flex flex-wrap items-center justify-between gap-2"><h1 className="flex items-center gap-2 text-lg font-bold text-[var(--gold)]"><FaBell/>{t('message_center')}</h1><button type="button" disabled={isRefreshing} onClick={()=>void refresh()} aria-label={t('refresh')} className="flex min-h-11 items-center gap-2 rounded-lg border border-white/15 px-3 text-sm disabled:opacity-60"><FaSync className={isRefreshing?'animate-spin':''}/>{t(isRefreshing?'notification_refreshing':'refresh')}</button></header>
  <p className="text-xs leading-relaxed text-white/75">{t('notification_intro')}</p>
  <nav data-notification-tabs aria-label={t('message_center')} className="grid grid-cols-3 gap-2">{(['private','bonus','system']as Tab[]).map((tab,i)=><TabButton key={tab} label={['Notifications','Bonuses','Announcements'][i]} icon={[<FaBell/>,<FaGift/>,<FaBullhorn/>][i]} active={activeTab===tab} badge={[game.unreadNotificationCount,game.unclaimedBonusCount,sysUnread][i]} onClick={()=>changeTab(tab)} t={t}/>)}</nav>
  <div className="flex flex-wrap items-center justify-between gap-2"><div role="group" aria-label={t('notification_filter')} className="flex gap-1 rounded-lg border border-white/10 p-1">{[false,true].map(value=><button type="button" key={String(value)} aria-pressed={onlyNew===value} onClick={()=>setOnlyNew(value)} className={`min-h-11 rounded-md px-3 text-xs ${onlyNew===value?'bg-white/15 font-bold text-[var(--gold)]':'text-white/80'}`}>{t(value?(activeTab==='bonus'?'unclaimed':'unread'):'notification_all')}</button>)}</div>{activeTab!=='bonus'&&activeUnread>0&&<button type="button" disabled={marking!==null} onClick={()=>void mark(activeTab)} className="min-h-11 rounded-lg border border-[var(--gold)]/30 px-3 text-xs font-bold text-[var(--gold)] disabled:opacity-60">{t(marking?'notification_saving':'notification_mark_all')}</button>}</div>
  {error&&<div role="alert" className="notification-action-feedback error">{error}</div>}
  {claimSuccess!==null&&<p role="status" className="notification-action-feedback success">✓ {t('success_claimed')} {claimSuccess.toLocaleString('en-US')} {t('currency_short')}</p>}
  {isRefreshing&&<p role="status" className="text-xs text-white/70">{t('notification_refreshing')}</p>}
  <section aria-label={t(activeTab==='private'?'notifications_tab':activeTab==='bonus'?'bonuses_tab':'announcements_tab')} className="space-y-3">
   {activeTab==='private'&&(privateRows.length?privateRows.map(item=><PrivateNotifCard key={item.id} item={item} t={t} lang={language} busy={marking!==null} onMarkSeen={id=>void mark('private',id)} game={game} expanded={selected==='private:'+item.id} onOpen={()=>openRow('private',item.id)}/>):<EmptyState icon={<FaBell/>} message={t(onlyNew?'notification_no_unread':'no_notifications')}/>)}
   {activeTab==='system'&&(systemRows.length?systemRows.map(item=><SysNotifCard key={item.id} item={item} t={t} lang={language} busy={marking!==null} onMarkSeen={id=>void mark('system',id)} expanded={selected==='system:'+item.id} onOpen={()=>openRow('system',item.id)}/>):<EmptyState icon={<FaBullhorn/>} message={t(onlyNew?'notification_no_unread':'no_announcements')}/>)}
   {activeTab==='bonus'&&<><CashbackCard userId={game.user?.user_id} tick={game.cashbackTick} t={t} onClaimed={()=>{void game.refreshBalance();void game.refreshPrivateNotifications()}}/>{bonusRows.length?bonusRows.map(bonus=><BonusCard key={bonus.id} bonus={bonus} isClaiming={game.claimingBonusId!==null} onClaim={id=>void claim(id)} t={t} lang={language}/>):<EmptyState icon={<FaGift/>} message={t(onlyNew?'notification_no_bonus':'no_bonuses')}/>}</>}
  </section>
  <FooterStats total={activeTab==='private'?sortedPrivate.length:activeTab==='system'?sortedSystem.length:sortedBonuses.length} unread={activeUnread} label={t(activeTab==='private'?'notifications':activeTab==='bonus'?'bonuses':'announcements')} unreadLabel={t(activeTab==='bonus'?'unclaimed':'unread')}/>

 </div>;
};
export default function NotificationsAndBonuses(){const{game}=useOutletContext<{game:ReturnType<typeof useGame>}>();return <NotificationContent game={game}/>;}
