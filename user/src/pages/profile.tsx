import PaymentIcon from "../components/paymentIcon";
import VipSummaryCard from "../components/vipSummaryCard";
import {useVipInfo} from "../hooks/useVipInfo";
import {vipAppearance} from "../utils/vipAppearance";
import { formatDate as localizedDate } from '../i18n';
import { useLanguage, translate } from '../i18n';
// export default ProfilePage;
import { useState, useEffect, useCallback } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import {
   FaWallet, FaHashtag,
  FaCopy, FaCheck, FaLink,
  FaCalendarAlt, FaUserFriends, FaCoins, FaKey,
  FaAngleRight, FaTrophy, FaChartLine, FaShieldAlt,
} from "react-icons/fa";
import { useGame } from "../hooks/useGame";
import type { FullProfile } from "../hooks/useGame";
import { FaDiamond } from "react-icons/fa6";

// ONLY ADDED: Language imports
import { pushSupported, subscribeToPush } from "../utils/pushNoti";

interface OutletContext {
  game: ReturnType<typeof useGame>;
  gameHistory: any[];
  isMuted: boolean;
  isFullscreen: boolean;
  countdown: number;
  viewerCount: number;
  isSpinning: boolean;
  setIsFullscreen: (value: boolean) => void;
}




const INVITE_BASE = `${window.location.origin}/preview?invite=`;

const ProfilePage = () => {
  const navigate = useNavigate();
  const { game } = useOutletContext<OutletContext>();

  // ONLY ADDED: Language state
  const [language] = useLanguage();

  const t = (key: string): string => {
    return translate(key, language);
  };

  const [profile, setProfile] = useState<FullProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [imageErrors, setImageErrors] = useState<Record<string, boolean>>({});

  const{vip,busy:vipLoading,error:vipError,refresh:refreshVip}=useVipInfo(game.user?.user_id,game.vipTick,game.walletTick);

  // Push: never auto-asked here; the user turns it on by hand
  const [pushOn, setPushOn] = useState<boolean>(() =>
    typeof Notification !== "undefined" && pushSupported() && Notification.permission === "granted" && localStorage.getItem("pushSubscribed") === "true"
  );
  const [pushBusy, setPushBusy] = useState(false);
  const pushDenied = typeof Notification !== "undefined" && Notification.permission === "denied";
  const handleEnablePush = async () => {
    if (pushBusy || pushOn) return;
    setPushBusy(true);
    try {
      const ok = await subscribeToPush();
      if (ok) { localStorage.setItem("pushSubscribed", "true"); setPushOn(true); }
    } finally { setPushBusy(false); }
  };

  const fetchProfile = useCallback(async () => {
    if (!game.user?.user_id) return;
    setLoading(true);
    setError(null);
    try {
      const data = await game.getFullProfile(game.user.user_id);
      setProfile(data);
    } catch (err: any) {
      setError(err?.response?.data?.detail || err?.message || translate("load_failed"));
    } finally {
      setLoading(false);
    }
  }, [game.user?.user_id]);

  useEffect(() => { fetchProfile(); }, [fetchProfile]);

  const handleCopyInvite = async () => {
    if (!profile) return;
    await navigator.clipboard.writeText(`${INVITE_BASE}${profile.user_id}`);
    setCopiedInvite(true);
    setTimeout(() => setCopiedInvite(false), 2000);
  };

  const handleCopyId = async () => {
    if (!profile) return;
    await navigator.clipboard.writeText(String(profile.user_id));
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  const handleImageError = (role: string) => {
    setImageErrors(prev => ({ ...prev, [role]: true }));
  };

  const fmt = (n: number) => (n ?? 0).toLocaleString();
  const fmtDate = (s: string | null) => {
    if (!s) return "—";
    return localizedDate(s, "date");
  };

  const eligibility = game.getWithdrawEligibility();
  const wageringPct = Math.min(
    eligibility.requiredWagering > 0
      ? (eligibility.totalWagered / eligibility.requiredWagering) * 100
      : 0,
    100
  );

  const currentVIP=vipAppearance(vip?.level??game.user?.vip_level);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0a0c] flex items-center justify-center">
        <div className="w-7 h-7 border-2 border-[#C9A03D] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="min-h-screen bg-[#0a0a0c] flex flex-col items-center justify-center gap-3 px-6">
        <p className="text-red-400 text-sm">{error || translate("ui_not_found")}</p>
        <button
          onClick={fetchProfile}
          className="px-4 py-2 text-xs font-bold bg-white/5 border border-white/10 text-white/60 rounded-lg"
        >
          {translate("retry")}</button>
      </div>
    );
  }

  const isVip = currentVIP.level > 1;
  const isTelegramUser = profile.phone?.startsWith("tg") ?? false;
  const inviteLink = `${INVITE_BASE}${profile.user_id}`;

  const quickActions = [
    { icon: <PaymentIcon direction="in" />, label: t("recharge"), path: "/recharge", color: "#C9A03D" },
    { icon: <PaymentIcon direction="out" />, label: t("withdraw"), path: "/withdraw", color: "#C9A03D" },
    ...(!isTelegramUser
      ? [{ icon: <FaKey />, label: t("password"), path: "/change-password", color: "#f87171" }]
      : []),
  ];

  return (
    <div
      className="profile-page"
      style={{
        minHeight: "100%",
        backgroundColor: "#0a0a0c",
        color: "white",
        overflowY: "visible",
        overscrollBehavior: "contain",
        WebkitOverflowScrolling: "touch",
      }}
    >
      <div style={{ maxWidth: 480, margin: "0 auto", padding: "16px 16px 40px" }}>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: "rgba(255,255,255,0.7)" }}>{t("profile")}</span>
          <button
            onClick={fetchProfile}
            style={{
              fontSize: 11, color: "rgba(255,255,255,0.35)", background: "rgba(255,255,255,0.05)",
              border: "1px solid rgba(255,255,255,0.08)", borderRadius: 8, padding: "4px 10px", cursor: "pointer",
            }}
          >
            {t("refresh")}
          </button>
        </div>

        <div style={{
          ...card,
          background: "#121214",
          border: "1px solid rgba(255,255,255,0.06)",
          boxShadow: "none",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{
              width: 52,
              height: 52,
              borderRadius: "50%",
              flexShrink: 0,
              position: "relative",
            }}>
              {!imageErrors[currentVIP.role] ? (
                <img loading="lazy" decoding="async"
                  src={currentVIP.image}
                  alt={currentVIP.nameCn}
                  onError={() => handleImageError(currentVIP.role)}
                  style={{
                    width: "100%",
                    height: "100%",
                    borderRadius: "50%",
                    objectFit: "cover",
                    border: `2px solid ${currentVIP.borderColor}`,
                  }}
                />
              ) : (
                <div style={{
                  width: "100%",
                  height: "100%",
                  borderRadius: "50%",
                  background: currentVIP.gradient,
                  border: `2px solid ${currentVIP.borderColor}`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}>
                  <FaDiamond style={{ fontSize: 20, color: "white" }} />
                </div>
              )}
              <span style={{
                position: "absolute",
                bottom: -2,
                right: -2,
                fontSize: 12,
                background: "#0a0a0c",
                borderRadius: "50%",
                padding: 2,
              }}>
                💎
              </span>
            </div>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4, flexWrap: "wrap" }}>
                <span style={{ fontSize: 15, fontWeight: 700, color: "white" }}>{profile.username}</span>
                {profile.is_agent && <Badge label={t("agent")} color="#4ade80" />}
              </div>

              <div style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                background: `${currentVIP.color}15`,
                border: `1px solid ${currentVIP.color}30`,
                borderRadius: 20,
                padding: "3px 10px",
                marginBottom: 4,
              }}>
                <FaShieldAlt style={{ fontSize: 9, color: currentVIP.color }} />
                <span style={{
                  fontSize: 10,
                  fontWeight: 600,
                  color: currentVIP.color,
                }}>
                  {currentVIP.name}
                </span>
              </div>

              <button
                onClick={handleCopyId}
                style={{ display: "flex", alignItems: "center", gap: 5, background: "none", border: "none", cursor: "pointer", padding: 0, color: "rgba(255,255,255,0.3)" }}
              >
                <FaHashtag style={{ fontSize: 9 }} />
                <span style={{ fontSize: 10, fontFamily: "monospace" }}>{profile.user_id}</span>
                {copiedId
                  ? <FaCheck style={{ fontSize: 8, color: "#C9A03D" }} />
                  : <FaCopy style={{ fontSize: 8 }} />}
              </button>

              <div style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 2, color: "rgba(255,255,255,0.2)" }}>
                <FaCalendarAlt style={{ fontSize: 7 }} />
                <span style={{ fontSize: 9 }}>{fmtDate(profile.created_at)}</span>
              </div>
            </div>
          </div>
        </div>

        <VipSummaryCard vip={vip} busy={vipLoading} error={vipError} onRetry={refreshVip} language={language}/>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 12 }}>
          <div style={{ ...card, background: "#121214" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 8 }}>
              <FaWallet style={{ fontSize: 10, color: "#C9A03D" }} />
              <span style={{ fontSize: 10, color: "rgba(255,255,255,0.3)", fontWeight: 600 }}>{t("balance")}</span>
            </div>
            <div style={{ fontSize: 20, fontWeight: 800, color: "white", lineHeight: 1 }}>{fmt(profile.balance)}</div>
            <div style={{ fontSize: 10, color: "rgba(255,255,255,0.2)", marginTop: 3 }}>{translate("currency_short")}</div>
          </div>

          <div style={{ ...card, background: "#121214" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 8 }}>
              <FaCoins style={{ fontSize: 10, color: "#C9A03D" }} />
              <span style={{ fontSize: 10, color: "rgba(255,255,255,0.3)", fontWeight: 600 }}>{t("commission_balance")}</span>
            </div>
            <div style={{ fontSize: 20, fontWeight: 800, color: "white", lineHeight: 1 }}>{fmt(profile.commission_balance)}</div>
            <div style={{ fontSize: 10, color: "rgba(255,255,255,0.2)", marginTop: 3 }}>{translate("currency_short")}</div>
          </div>
        </div>

        <div style={{ ...card, background: "#121214", marginBottom: 12 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
            <span style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", fontWeight: 600 }}>{t("wagering_progress")}</span>
            <span style={{
              fontSize: 10, fontWeight: 600, padding: "2px 8px", borderRadius: 20,
              background: eligibility.canWithdraw ? "rgba(74,222,128,0.1)" : "rgba(255,255,255,0.05)",
              border: eligibility.canWithdraw ? "1px solid rgba(74,222,128,0.2)" : "1px solid rgba(255,255,255,0.07)",
              color: eligibility.canWithdraw ? "#4ade80" : "rgba(255,255,255,0.25)",
            }}>
              {eligibility.canWithdraw ? `✓ ${t("can_withdraw")}` : `${wageringPct.toFixed(0)}%`}
            </span>
          </div>
          <div style={{ height: 4, borderRadius: 99, background: "rgba(255,255,255,0.06)", overflow: "hidden" }}>
            <div style={{
              height: "100%", borderRadius: 99, transition: "width 0.5s ease",
              width: `${wageringPct}%`,
              background: wageringPct >= 100 ? "#4ade80" : "#C9A03D",
            }} />
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6 }}>
            <span style={{ fontSize: 10, color: "rgba(255,255,255,0.2)", fontFamily: "monospace" }}>
              {fmt(eligibility.totalWagered)} {translate("currency_short")}
            </span>
            <span style={{ fontSize: 10, color: "rgba(255,255,255,0.2)", fontFamily: "monospace" }}>
              / {fmt(eligibility.requiredWagering)} {translate("currency_short")}
            </span>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: `repeat(${quickActions.length}, 1fr)`, gap: 8, marginBottom: 12 }}>
          {quickActions.map((btn) => (
            <button
              key={btn.label}
              onClick={() => navigate(btn.path)}
              style={{
                display: "flex", flexDirection: "column", alignItems: "center", gap: 6,
                padding: "12px 0", borderRadius: 12, cursor: "pointer",
                background: "#121214", border: "1px solid rgba(255,255,255,0.07)",
              }}
            >
              <span style={{ color: btn.color, fontSize: 14 }}>{btn.icon}</span>
              <span style={{ fontSize: 10, color: "rgba(255,255,255,0.4)", fontWeight: 600 }}>{btn.label}</span>
            </button>
          ))}
        </div>

        {game.unclaimedBonusCount > 0 && (
          <button
            onClick={() => navigate("/notifications")}
            style={{
              display: "flex", alignItems: "center", justifyContent: "space-between",
              width: "100%", padding: "12px 16px", borderRadius: 12, marginBottom: 12,
              background: "rgba(201,160,61,0.06)", border: "1px solid rgba(201,160,61,0.15)",
              cursor: "pointer",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <FaTrophy style={{ fontSize: 13, color: "#C9A03D" }} />
              <span style={{ fontSize: 13, fontWeight: 600, color: "#C9A03D" }}>
                {game.unclaimedBonusCount} {t("rewards_awaiting")}
              </span>
            </div>
            <FaAngleRight style={{ fontSize: 11, color: "rgba(201,160,61,0.4)" }} />
          </button>
        )}

        <SectionLabel title={t("today_stats")} icon={<FaChartLine style={{ fontSize: 10, color: "#C9A03D" }} />} />
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 2, borderRadius: 12, overflow: "hidden", marginBottom: 16 }}>
          <StatCell label={t("recharge")} value={`${fmt(profile.today_deposit)} ${translate("currency_short")}`} />
          <StatCell label={t("withdraw")} value={`${fmt(profile.today_withdraw)} ${translate("currency_short")}`} />
          <StatCell label={t("bet_amount")} value={`${fmt(profile.today_bet_amount)} ${translate("currency_short")}`} gold />
          <StatCell label={t("bet_count")} value={`${profile.today_bet_count} ${t("times")}`} gold />
        </div>

        <SectionLabel title={t("total_stats")} icon={<FaTrophy style={{ fontSize: 10, color: "#C9A03D" }} />} />
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 2, borderRadius: 12, overflow: "hidden", marginBottom: 16 }}>
          <StatCell label={t("total_recharge")} value={`${fmt(profile.all_time_deposit)} ${translate("currency_short")}`} />
          <StatCell label={t("total_withdraw")} value={`${fmt(profile.all_time_withdraw)} ${translate("currency_short")}`} />
          <StatCell label={t("total_bet_amount")} value={`${fmt(profile.all_time_bet_amount)} ${translate("currency_short")}`} gold />
          <StatCell label={t("total_bet_count")} value={`${profile.all_time_bet_count} ${t("times")}`} gold />
        </div>

        <SectionLabel title={t("pending")} icon={<FaWallet style={{ fontSize: 10, color: "#C9A03D" }} />} />
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 2, borderRadius: 12, overflow: "hidden", marginBottom: 16 }}>
          <StatCell label={t("recharge_pending")} value={`${game.pendingRecharges.length}`} />
          <StatCell label={t("withdraw_pending")} value={`${game.pendingWithdrawals.length}`} />
          <StatCell label={t("unread_messages")} value={`${game.totalUnreadCount}`} gold />
        </div>

        <SectionLabel title={t("referral_info")} icon={<FaUserFriends style={{ fontSize: 10, color: "#C9A03D" }} />} />
        <div style={{ borderRadius: 12, overflow: "hidden", marginBottom: 16 }}>
          <InfoRow label={t("direct_downline")} value={`${profile.direct_invites} ${t("people")}`} />
          <InfoRow label={t("second_downline")} value={`${profile.second_level_invites} ${t("people")}`} />
          <InfoRow label={t("total_commission")} value={`${fmt(profile.all_time_commission)} ${translate("currency_short")}`} />
          {profile.inviter_username && (
            <InfoRow label={t("inviter")} value={profile.inviter_username} />
          )}

          <div style={{
            display: "flex", alignItems: "center", justifyContent: "space-between",
            padding: "12px 14px", background: "#121214",
            borderBottom: "1px solid rgba(255,255,255,0.05)",
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
              <FaLink style={{ fontSize: 9, color: "#C9A03D" }} />
              <span style={{ fontSize: 12, color: "rgba(255,255,255,0.35)" }}>{t("invite_link")}</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 10, color: "#C9A03D", fontFamily: "monospace", maxWidth: 110, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {inviteLink}
              </span>
              <button
                onClick={handleCopyInvite}
                style={{
                  display: "flex", alignItems: "center", gap: 4,
                  padding: "4px 10px", borderRadius: 8, fontSize: 10, fontWeight: 600,
                  background: "rgba(201,160,61,0.08)", border: "1px solid rgba(201,160,61,0.2)",
                  color: "#C9A03D", cursor: "pointer",
                }}
              >
                {copiedInvite ? <><FaCheck style={{ fontSize: 8 }} /> {t("copied")}</> : <><FaCopy style={{ fontSize: 8 }} /> {t("copy")}</>}
              </button>
            </div>
          </div>
        </div>

        <SectionLabel title={t("account_details")} icon={<FaLink style={{ fontSize: 10, color: "#C9A03D" }} />} />
        <div style={{ borderRadius: 12, overflow: "hidden", marginBottom: 20 }}>
          <InfoRow label={t("phone")} value={isTelegramUser ? "Telegram " + t("user") : profile.phone} />
          <InfoRow label={t("user_role")} value={isVip ? `💎 ${currentVIP.name}` : `👤 ${t("normal_user")}`} />
          <InfoRow label={t("agent_status")} value={profile.is_agent ? `✅ ${t("yes")}` : t("no")} last />
        </div>

        <SectionLabel title={t("settings_push_title")} icon={<FaLink style={{ fontSize: 10, color: "#C9A03D" }} />} />
        <div style={{ ...card, marginBottom: 20, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: "white" }}>{t("settings_push_title")}</div>
            <div style={{ fontSize: 10, color: "rgba(255,255,255,0.35)", marginTop: 2 }}>
              {pushOn ? t("push_enabled_note") : pushDenied ? t("push_denied_note") : !pushSupported() ? t("push_unsupported_note") : t("push_off_note")}
            </div>
          </div>
          <button
            onClick={handleEnablePush}
            aria-label={t("settings_push_title")}
            disabled={pushOn || pushBusy || pushDenied || !pushSupported()}
            aria-pressed={pushOn}
            className="hit-area"
            style={{
              flexShrink: 0, width: 46, height: 26, borderRadius: 99, position: "relative",
              background: pushOn ? "#4ade80" : "rgba(255,255,255,0.12)", border: "none",
              opacity: (pushDenied || !pushSupported()) ? 0.4 : 1, cursor: pushOn ? "default" : "pointer", transition: "background .2s",
            }}
          >
            <span style={{ position: "absolute", top: 3, left: pushOn ? 23 : 3, width: 20, height: 20, borderRadius: "50%", background: "#fff", transition: "left .2s" }} />
          </button>
        </div>

        <br /><br /><br />
      </div>
    </div>
  );
};

const card: React.CSSProperties = {
  background: "#121214",
  border: "1px solid rgba(255,255,255,0.06)",
  borderRadius: 14,
  padding: "14px",
  marginBottom: 12,
};

const Badge = ({ label, color }: { label: string; color: string }) => (
  <span style={{
    fontSize: 9, padding: "2px 6px", borderRadius: 5, fontWeight: 600,
    background: `${color}15`, border: `1px solid ${color}30`, color,
    display: "inline-flex", alignItems: "center", gap: 3,
  }}>
    💎 {label}
  </span>
);

const SectionLabel = ({ title, icon }: { title: string; icon: React.ReactNode }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8, paddingLeft: 2 }}>
    {icon}
    <span style={{ fontSize: 10, color: "rgba(255,255,255,0.28)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.12em" }}>
      {title}
    </span>
  </div>
);

const StatCell = ({ label, value, gold }: { label: string; value: string; gold?: boolean }) => (
  <div style={{ background: "#121214", padding: "12px 14px" }}>
    <div style={{ fontSize: 9, color: "rgba(255,255,255,0.28)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 5 }}>
      {label}
    </div>
    <div style={{ fontSize: 14, fontWeight: 700, color: gold ? "#C9A03D" : "white", lineHeight: 1 }}>
      {value}
    </div>
  </div>
);

const InfoRow = ({ label, value, last }: { label: string; value: string; last?: boolean }) => (
  <div style={{
    display: "flex", alignItems: "center", justifyContent: "space-between",
    padding: "12px 14px", background: "#121214",
    borderBottom: last ? "none" : "1px solid rgba(255,255,255,0.05)",
  }}>
    <span style={{ fontSize: 12, color: "rgba(255,255,255,0.35)" }}>{label}</span>
    <span style={{ fontSize: 12, fontWeight: 500, color: "rgba(255,255,255,0.7)", maxWidth: "55%", textAlign: "right", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
      {value}
    </span>
  </div>
);

export default ProfilePage;
