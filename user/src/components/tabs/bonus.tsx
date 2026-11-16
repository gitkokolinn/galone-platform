import { useLanguage } from '../../i18n';
import { translate } from '../../i18n';
import {
  FaCoins,
  FaCrown,
  FaDice,
  FaDollarSign,
  FaFire,
  FaTrophy,
  FaUserPlus,
} from "react-icons/fa";

const Bonus = () => {
  useLanguage();
  const activeBonuses = [
    {
      icon: FaTrophy,
      title: translate("ui_three_wins"),
      reward: "+500",
      progress: 66,
    },
    {
      icon: FaDollarSign,
      title: "投注达10,000",
      reward: "+1000",
      progress: 45,
    },
    {
      icon: FaUserPlus,
      title: "邀请好友",
      reward: "+1000",
      progress: 0,
    },
    {
      icon: FaFire,
      title: "周常挑战",
      reward: "+5000",
      progress: 30,
    },
  ];

  const claimedBonuses = [
    {
      icon: FaDice,
      title: translate("ui_daily_first"),
      reward: "+200",
    },
    {
      icon: FaDice,
      title: "幸运轮盘",
      reward: "+300",
    },
  ];

  return (
    <div className="flex flex-col h-full overflow-y-scroll space-y-6 px-1">

      {/* ================= 进行中的任务 ================= */}
      <div className="flex flex-col">
        <div className="flex items-center justify-between mb-2 px-1">
          <div className="flex items-center gap-2">
            <FaCrown className="text-[var(--gold)] text-sm" />
            <span className="text-xs font-black uppercase tracking-widest text-white">
              {translate("ui_tasks")}</span>
          </div>
          <span className="text-[0.55rem] text-[var(--text-dim)]">
            {translate("ui_remaining")}{activeBonuses.length} {translate("ui_items")}</span>
        </div>

        <div className="space-y-2">
          {activeBonuses.map((b, i) => (
            <div
              key={i}
              className="rounded-xl border border-white/10 bg-gradient-to-br from-black/60 to-black/30 p-3 transition hover:border-[var(--gold)]/30"
            >
              <div className="flex justify-between items-start mb-2">
                <div className="flex gap-2">
                  <div className="w-9 h-9 rounded-lg bg-[var(--gold)]/20 flex items-center justify-center shadow-inner">
                    <b.icon className="text-[var(--gold)] text-sm" />
                  </div>

                  <div>
                    <div className="text-xs font-bold text-white">
                      {b.title}
                    </div>
                    <div className="flex items-center gap-1 text-sm font-black text-[var(--casino-green)]">
                      <FaCoins className="text-xs" />
                      {b.reward} {translate("ui_reward")}</div>
                  </div>
                </div>

                <button
                  disabled={b.progress < 100}
                  className={`hit-area px-3 py-1 rounded-lg text-[0.55rem] font-black tracking-widest ${
                    b.progress === 100
                      ? "bg-gradient-to-b from-[var(--gold)] to-[var(--gold-dim)] text-black shadow active:scale-95"
                      : "bg-white/10 text-[var(--text-dim)] cursor-not-allowed"
                  }`}
                >
                  {translate("claim")}</button>
              </div>

              {/* 进度条 */}
              <div className="h-1.5 rounded-full bg-black/40 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[var(--casino-green)] to-[var(--casino-green-dark)] transition-all duration-500"
                  style={{ width: `${b.progress}%` }}
                />
              </div>

              <div className="mt-1 text-right text-[0.5rem] text-[var(--text-dim)]">
                {translate("completed")}{b.progress}%
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ================= 已领取奖励 ================= */}
      <div className="flex mb-10 flex-col">
        <div className="flex items-center gap-2 mb-2 px-1">
          <FaCoins className="text-[var(--text-dim)] text-sm" />
          <span className="text-xs font-black uppercase tracking-widest text-[var(--text-dim)]">
            {translate("ui_claimed_reward")}</span>
        </div>

        <div className="space-y-2">
          {claimedBonuses.map((b, i) => (
            <div
              key={i}
              className="rounded-xl border border-white/5 bg-black/30 p-3 opacity-60"
            >
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center">
                  <b.icon className="text-white/50 text-sm" />
                </div>

                <div>
                  <div className="text-xs font-bold text-white/70">
                    {b.title}
                  </div>
                  <div className="text-sm font-black text-[var(--casino-green)]">
                    {b.reward} {translate("ui_reward")}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

    </div>
  );
};

export default Bonus;
