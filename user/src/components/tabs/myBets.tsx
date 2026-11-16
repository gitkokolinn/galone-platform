import CancellationHistory, { cancellationKind } from "../cancellationHistory";
import { formatDate as localizedDate } from '../../i18n';
import { useLanguage, translate } from '../../i18n';
import { TEST_API_BASE } from "../../config";
import { FaTicketAlt, FaTimes, FaSync, FaChevronDown, FaChevronUp, FaCoins } from "react-icons/fa";
import { useOutletContext } from "react-router-dom";
import axios from "axios";
import { useEffect, useState, useCallback } from "react";
import { Skeleton, ListSkeleton } from "../skeleton";

// ONLY ADDED: Language imports

const API_BASE_URL_PORT = TEST_API_BASE;
axios.defaults.withCredentials = true;
axios.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("token");
    if (token && config.headers) {
      config.headers["Authorization"] = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

const API_BASE = TEST_API_BASE;




interface OutletContext {
  game: any;
}

const animalImageMap: Record<string, string> = {
  "ကျား": "tiger.png",
  "ဆင်": "elephant.png",
  "ငါး": "fish.png",
  "လိပ်": "tortoise.png",
  "ကြက်": "chicken.png",
  "ပုစွန်": "shrimp.png",
  "ပုဇွန်": "shrimp.png",
  Tiger: "tiger.png",
  Elephant: "elephant.png",
  Fish: "fish.png",
  Tortoise: "tortoise.png",
  Chicken: "chicken.png",
  Shrimp: "shrimp.png",
};

const animalNamesChinese: Record<string, string> = {
  "ကျား": "虎",
  "ဆင်": "象",
  "ငါး": "鱼",
  "လိပ်": "龟",
  "ကြက်": "鸡",
  "ပုဇွန်": "虾",
  Tiger: "虎",
  Elephant: "象",
  Fish: "鱼",
  Tortoise: "龟",
  Chicken: "鸡",
  Shrimp: "虾",
};

const animalNamesMyanmar: Record<string, string> = {
  "ကျား": "ကျား",
  "ဆင်": "ဆင်",
  "ငါး": "ငါး",
  "လိပ်": "လိပ်",
  "ကြက်": "ကြက်",
  "ပုဇွန်": "ပုဇွန်",
  Tiger: "ကျား",
  Elephant: "ဆင်",
  Fish: "ငါး",
  Tortoise: "လိပ်",
  Chicken: "ကြက်",
  Shrimp: "ပုဇွန်",
};

interface OneBet {
  id: number;
  amount: number;
  commission: number;
  status: string;
  created_at: string;
  animal: string;
}

interface TwoBet {
  id: number;
  amount: number;
  commission: number;
  status: string;
  created_at: string;
  animal1: string;
  animal2: string;
}

interface HistoricalRound {
  cancel_reason?: string | null;
  drawing_id: number;
  drawing_created_at: string;
  result_one: string;
  result_two: string;
  result_three: string;
  total_bet_amount: number;
  total_won_amount: number;
  profit_loss: number;
  bets: {
    one: OneBet[];
    two: TwoBet[];
  };
}

const MyBets = () => {
  const { game } = useOutletContext<OutletContext>();
  const status = game?.drawingStatus;
  const currentPlayId = game?.currentDrawing?.id;
  const [oneBets, setOneBets] = useState<OneBet[]>([]);
  const [twoBets, setTwoBets] = useState<TwoBet[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isReloading, setIsReloading] = useState(false);
  const [historicalRounds, setHistoricalRounds] = useState<HistoricalRound[]>([]);
  const [expandedRound, setExpandedRound] = useState<number | null>(null);
  const [visibleRounds, setVisibleRounds] = useState(10);
  const [confirmModal, setConfirmModal] = useState<{
    type: "one" | "two" | "all";
    bet?: any;
  } | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);

  // ONLY ADDED: Language state
  const [language] = useLanguage();

  const t = (key: string): string => {
    return translate(key, language);
  };

  const getAnimalName = (animal: string) => {
    if (language === "ch") {
      return animalNamesChinese[animal] ?? animal;
    } else {
      return animalNamesMyanmar[animal] ?? animal;
    }
  };

  const fetchBets = useCallback(async (showLoader = false) => {
    if (!currentPlayId) return;
    if (showLoader) setIsLoading(true);
    try {
      const res = await axios.get(`${API_BASE}/drawing/current-bets`);
      const data = res.data;
      setOneBets((data?.bets?.one ?? []).map((b: any) => ({
        id: b.id, amount: b.amount, commission: b.commission,
        status: b.status, created_at: b.created_at, animal: b.result,
      })));
      setTwoBets((data?.bets?.two ?? []).map((b: any) => ({
        id: b.id, amount: b.amount, commission: b.commission,
        status: b.status, created_at: b.created_at,
        animal1: b.resultOne, animal2: b.resultTwo,
      })));
    } catch (err) {
      console.error("Failed to fetch bets:", err);
    } finally {
      if (showLoader) setIsLoading(false);
    }
  }, [currentPlayId]);

  const fetchHistoricalRounds = useCallback(async () => {
    try {
      const res = await axios.get(`${API_BASE}/drawing/bet-betted-history`);
      setHistoricalRounds(res.data.rounds || []);
    } catch (err) {
      console.error("Failed to fetch historical rounds:", err);
    }
  }, []);

  useEffect(() => {
    fetchBets(true);
    fetchHistoricalRounds();
  }, [fetchBets, fetchHistoricalRounds]);

  useEffect(() => {
    if (game?.drawingBets) fetchBets();
  }, [game?.drawingBets]);

  const pendingOne = oneBets.filter((b) => b.status === "pending");
  const pendingTwo = twoBets.filter((b) => b.status === "pending");
  const totalPending = pendingOne.length + pendingTwo.length;

  const handleReload = async () => {
    setIsReloading(true);
    await fetchBets();
    await fetchHistoricalRounds();
    setTimeout(() => setIsReloading(false), 600);
  };

  const toggleRound = (drawingId: number) => {
    setExpandedRound(expandedRound === drawingId ? null : drawingId);
  };

  const executeCancelOne = async (bet: OneBet) => {
    await axios.post(`${API_BASE_URL_PORT}/bet/clear`, {
      user_id: game?.user?.user_id,
      play_id: currentPlayId, 
      bet_type: "one", 
      bet_id: bet.id,
    });
    await fetchBets();
  };

  const executeCancelTwo = async (bet: TwoBet) => {
    await axios.post(`${API_BASE_URL_PORT}/bet/clear`, {
      user_id: game?.user?.user_id,
      play_id: currentPlayId, 
      bet_type: "two", 
      bet_id: bet.id,
    });
    await fetchBets();
  };

  const executeClearAll = async () => {
    await axios.post(`${API_BASE_URL_PORT}/bet/clear-all`, { 
      user_id: game?.user?.user_id,
      play_id: currentPlayId 
    });
    await fetchBets();
  };

  const handleConfirm = async () => {
    if (!confirmModal) return;
    setIsCancelling(true);
    try {
      if (confirmModal.type === "one") await executeCancelOne(confirmModal.bet);
      else if (confirmModal.type === "two") await executeCancelTwo(confirmModal.bet);
      else await executeClearAll();
    } finally {
      setIsCancelling(false);
      setConfirmModal(null);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4" role="status" aria-busy="true">
        <div className="bg-zinc-950/50 rounded-xl border border-white/5 p-4 space-y-3">
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-10 w-full" />
        </div>
        <div className="bg-zinc-950/50 rounded-xl border border-white/5">
          <ListSkeleton rows={5} />
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex flex-col gap-4 pb-6">
      {confirmModal && (
        <div className="fixed inset-0 z-[99999999] bg-black/75 flex items-center justify-center px-4">
          <div className="bg-[var(--bg-primary)] border-2 border-red-500 rounded-xl p-5 w-full max-w-sm relative overflow-hidden">
            {isCancelling && (
              <div className="absolute inset-0 bg-black/80 backdrop-blur-sm z-10 flex items-center justify-center">
                <div className="text-center">
                  <div className="relative w-12 h-12 mx-auto mb-3">
                    <div className="absolute inset-0 rounded-full border-3 border-[var(--gold)]/20"></div>
                    <div className="absolute inset-0 rounded-full border-3 border-[var(--gold)] border-t-transparent animate-spin"></div>
                    <div className="absolute inset-0 flex items-center justify-center">
                      <FaCoins className="text-[var(--gold)] text-base animate-pulse" />
                    </div>
                  </div>
                  <div className="flex items-center justify-center gap-1 mb-2">
                    <span className="text-sm font-bold text-[var(--gold)]">{t("cancelling_bet")}</span>
                    <div className="flex gap-0.5">
                      <div className="w-1 h-1 bg-[var(--gold)] rounded-full animate-bounce" style={{ animationDelay: '0s' }} />
                      <div className="w-1 h-1 bg-[var(--gold)] rounded-full animate-bounce" style={{ animationDelay: '0.2s' }} />
                      <div className="w-1 h-1 bg-[var(--gold)] rounded-full animate-bounce" style={{ animationDelay: '0.4s' }} />
                    </div>
                  </div>
                  <p className="text-[10px] text-white/40">{t("processing_cancel")}</p>
                </div>
              </div>
            )}
            <div className={isCancelling ? "opacity-30 blur-sm pointer-events-none" : ""}>
              <div className="text-center mb-4">
                <div className="w-16 h-16 mx-auto mb-3 bg-red-500/20 rounded-full flex items-center justify-center">
                  <span className="text-3xl">⚠️</span>
                </div>
                <h3 className="text-sm font-black text-white mb-2">
                  {confirmModal.type === "all" ? t("cancel_all_bets") : t("confirm_cancel_bet")}
                </h3>
              </div>

              {confirmModal.type === "one" && confirmModal.bet && (
                <div className="bg-black/40 rounded-lg p-4 mb-5 text-center border border-red-500/30">
                  <div className="flex items-center justify-center gap-3 mb-2">
                    <div className="w-16 h-16 rounded-lg overflow-hidden bg-zinc-900">
                      <img loading="lazy" decoding="async" 
                        src={`/${animalImageMap[confirmModal.bet.animal] || "tiger.png"}`} 
                        alt="" 
                        className="w-full h-full object-cover" 
                      />
                    </div>
                  </div>
                  <p className="text-[var(--gold)] text-lg font-black">
                    {confirmModal.bet.amount.toLocaleString()} {translate("currency_short")}
                  </p>
                  <p className="text-white/40 text-[10px] mt-1">
                    {t("animal")}: {getAnimalName(confirmModal.bet.animal)}
                  </p>
                </div>
              )}

              {confirmModal.type === "two" && confirmModal.bet && (
                <div className="bg-black/40 rounded-lg p-4 mb-5 text-center border border-red-500/30">
                  <div className="flex items-center justify-center gap-2 mb-2">
                    {[confirmModal.bet.animal1, confirmModal.bet.animal2].map((animal, i) => (
                      <div key={i} className="w-14 h-14 rounded-lg overflow-hidden bg-zinc-900">
                        <img loading="lazy" decoding="async" 
                          src={`/${animalImageMap[animal] || "tiger.png"}`} 
                          alt="" 
                          className="w-full h-full object-cover" 
                        />
                      </div>
                    ))}
                  </div>
                  <p className="text-[var(--gold)] text-lg font-black">
                    {confirmModal.bet.amount.toLocaleString()} {translate("currency_short")}
                  </p>
                  <p className="text-white/40 text-[10px] mt-1">
                    {getAnimalName(confirmModal.bet.animal1)} + {getAnimalName(confirmModal.bet.animal2)}
                  </p>
                </div>
              )}

              {confirmModal.type === "all" && (
                <div className="bg-black/40 rounded-lg p-4 mb-5 text-center border border-red-500/30">
                  <p className="text-white/70 text-sm mb-1">
                 <span className="text-[var(--gold)] font-black">{totalPending}</span> {t("pending_bets")}
                  </p>
                  <p className="text-white/40 text-[10px]">{t("irreversible")}</p>
                </div>
              )}

              <div className="flex gap-2">
                <button
                  onClick={() => setConfirmModal(null)}
                  disabled={isCancelling}
                  className="flex-1 py-2.5 rounded border border-white/20 text-white/70 text-xs font-bold hover:bg-white/5 transition"
                >
                  {t("back")}
                </button>
                <button
                  onClick={handleConfirm}
                  disabled={isCancelling}
                  className="flex-1 py-2.5 rounded bg-gradient-to-b from-red-500 to-red-600 text-white font-black text-xs disabled:opacity-50 transition"
                >
                  {isCancelling ? t("cancelling") : t("confirm_cancel")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="bg-zinc-950/50 rounded-xl border border-white/5">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/5">
          <div className="flex items-center gap-2">
            <div className="w-1.5 h-1.5 rounded-full bg-[var(--gold)] animate-pulse" />
            <span className="text-xs font-bold text-[var(--gold)]">{t("current_bets")}</span>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={handleReload} disabled={isReloading} className="hit-area p-1.5 rounded border border-white/10 text-white/40 hover:text-[var(--gold)]">
              <FaSync className={`text-[0.6rem] ${isReloading ? "animate-spin" : ""}`} />
            </button>
            <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--casino-green)]/15 text-[var(--gold)]">{totalPending}</span>
            {totalPending > 0 && status === "betting_open" && (
              <button onClick={() => setConfirmModal({ type: "all" })} className="text-xs text-red-400 border border-red-400 px-2 py-0.5 rounded hover:bg-red-500/10">
                {t("cancel_all")}
              </button>
            )}
          </div>
        </div>
        <div>
          {totalPending === 0 ? (
            <div className="py-16 text-center">
              <FaTicketAlt className="mx-auto text-2xl text-white/10 mb-2" />
              <p className="text-xs text-white/30">{t("no_bets")}</p>
            </div>
          ) : (
            <>
              {pendingOne.map((bet) => (
                <div key={bet.id} className="flex items-center justify-between px-4 py-3 border-b border-white/5 hover:bg-white/5">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg overflow-hidden bg-zinc-900">
                      <img loading="lazy" decoding="async" src={`/${animalImageMap[bet.animal] || "tiger.png"}`} alt="" className="w-full h-full object-cover" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-[var(--gold)]">{bet.amount.toLocaleString()} {translate("currency_short")}</div>
                      <div className="text-[0.5rem] text-green-400">{t("pending_result")}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className="text-[0.5rem] text-white/30">{t("time")}</div>
                      <div className="text-[0.6rem] font-mono">{localizedDate(bet.created_at, "time")}</div>
                    </div>
                    {status === "betting_open" && (
                      <button onClick={() => setConfirmModal({ type: "one", bet })} className="text-red-400 hover:bg-red-500/10 p-1 rounded">
                        <FaTimes size={10} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {pendingTwo.map((bet) => (
                <div key={bet.id} className="flex items-center justify-between px-4 py-3 border-b border-white/5 hover:bg-white/5">
                  <div className="flex items-center gap-2">
                    <div className="flex -space-x-1">
                      <div className="w-10 h-10 rounded-lg overflow-hidden bg-zinc-900">
                        <img loading="lazy" decoding="async" src={`/${animalImageMap[bet.animal1] || "tiger.png"}`} alt="" className="w-full h-full object-cover" />
                      </div>
                      <div className="w-10 h-10 rounded-lg overflow-hidden bg-zinc-900">
                        <img loading="lazy" decoding="async" src={`/${animalImageMap[bet.animal2] || "tiger.png"}`} alt="" className="w-full h-full object-cover" />
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-bold text-[var(--gold)]">{bet.amount.toLocaleString()} {translate("currency_short")}</div>
                      <div className="text-[0.5rem] text-green-400">{t("pending_result")}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className="text-[0.5rem] text-white/30">{t("time")}</div>
                      <div className="text-[0.6rem] font-mono">{localizedDate(bet.created_at, "time")}</div>
                    </div>
                    {status === "betting_open" && (
                      <button onClick={() => setConfirmModal({ type: "two", bet })} className="text-red-400 hover:bg-red-500/10 p-1 rounded">
                        <FaTimes size={10} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
              <div className="h-5"></div>
            </>
          )}
        </div>
      </div>

      <div className="bg-zinc-950/50 rounded-xl border border-white/5 flex flex-col">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/5">
          <div className="flex items-center gap-2">
            <FaCoins className="text-[var(--gold)] text-xs" />
            <span className="text-xs font-bold text-[var(--gold)]">{t("history")}</span>
          </div>
          <span className="text-[0.5rem] text-white/30">{t("recent_10_rounds")}</span>
        </div>
        <div className="pb-5">
          {historicalRounds.length === 0 ? (
            <div className="py-16 text-center">
              <p className="text-xs text-white/30">{t("no_history")}</p>
            </div>
          ) : (
            <>
              {historicalRounds.slice(0, visibleRounds).map((round) => {
                const isOpen = expandedRound === round.drawing_id;
                const allBets = [
                  ...round.bets.one.map(b => ({ ...b, type: "one" as const })),
                  ...round.bets.two.map(b => ({ ...b, type: "two" as const }))
                ].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
                
                const results = [round.result_one, round.result_two, round.result_three].filter(r => r && r !== "none");
                const cancelKind = cancellationKind(round.cancel_reason, null, results.includes("refund"));
                const hasBets = allBets.length > 0;
                
                return (
                  <div key={round.drawing_id} className="border-b border-white/5">
                    <button onClick={() => toggleRound(round.drawing_id)} className="w-full px-4 py-3 flex items-center justify-between hover:bg-white/5">
                      <div className="flex items-center gap-4">
                        <div>
                          <div className="text-sm font-bold text-[var(--gold)]">{t("round")} {String(round.drawing_id).padStart(3, '0')}</div>
                          <div className="text-[0.4rem] text-white/30">{localizedDate(round.drawing_created_at, "date")}</div>
                          {cancelKind && <CancellationHistory kind={cancelKind} t={t} compact />}
                        </div>
                        {hasBets ? (
                          <div className="flex gap-3">
                            <div className="text-center">
                              <div className="text-[0.4rem] text-white/40">{t("bets_count")}</div>
                              <div className="text-xs font-bold">{allBets.length}</div>
                            </div>
                            <div className="text-center">
                              <div className="text-[0.4rem] text-green-400/60">{t("wins")}</div>
                              <div className="text-xs font-bold text-green-400">{allBets.filter(b => b.status === "true").length}</div>
                            </div>
                            <div className="text-center">
                              <div className="text-[0.4rem] text-red-400/60">{t("losses")}</div>
                              <div className="text-xs font-bold text-red-400">{allBets.filter(b => b.status === "false").length}</div>
                            </div>
                          </div>
                        ) : (
                          <div className="text-[0.5rem] text-white/20">{t("no_bets_round")}</div>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {hasBets && !cancelKind && (
                         <div className={`text-xs font-bold ${((round.total_bet_amount - round.total_won_amount) * -1) >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                             {(round.total_bet_amount - round.total_won_amount) * -1}
                          </div>
                        )}
                        {isOpen ? <FaChevronUp className="text-white/30 text-[0.6rem]" /> : <FaChevronDown className="text-white/30 text-[0.6rem]" />}
                      </div>
                    </button>
                    
                    {isOpen && (
                      <div className="px-4 pb-3 space-y-3">
                        {results.length > 0 && (
                          <div className="bg-black/30 rounded-lg p-2">
                            <div className="text-[0.4rem] text-white/40 mb-1">{t("draw_results")}</div>
                            <div className="flex gap-2 justify-center">
                              {cancelKind ? <CancellationHistory kind={cancelKind} t={t} /> : results.map((animal, idx) => (
                                <div key={idx} className="text-center">
                                  <div className="w-8 h-8 rounded-lg overflow-hidden bg-zinc-900">
                                    <img loading="lazy" decoding="async" src={`/${animalImageMap[animal] || "tiger.png"}`} alt="" className="w-full h-full object-cover" />
                                  </div>
                                  <div className="text-[0.35rem] text-[var(--gold)] mt-0.5">{getAnimalName(animal)}</div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                        
                        {hasBets ? (
                          <>
                            <div className="grid grid-cols-2 gap-2">
                              <div className="bg-black/30 rounded-lg p-2 text-center">
                                <div className="text-[0.4rem] text-white/40">{t("total_bet")}</div>
                                <div className="text-xs font-bold">{round.total_bet_amount.toLocaleString()}</div>
                              </div>
                              <div className="bg-green-500/5 rounded-lg p-2 text-center border border-green-500/20">
                                <div className="text-[0.4rem] text-green-400/60">{t("won")}</div>
                                <div className="text-xs font-bold text-green-400">+{round.total_won_amount.toLocaleString()}</div>
                              </div>
                            </div>
                            
                            <div className="space-y-1 max-h-[300px] overflow-y-auto">
                              {allBets.map((bet) => {
                                const isWon = bet.status === "true";
                                const isRefunded = bet.status === "refund";
                                return (
                                  <div key={bet.id} className={`rounded-lg p-2 ${isRefunded ? 'bg-amber-500/5 border border-amber-500/20' : isWon ? 'bg-green-500/10 border border-green-500/30' : 'bg-red-500/5 border border-red-500/20'}`}>
                                    <div className="flex items-center justify-between">
                                      <div className="flex items-center gap-2">
                                        {bet.type === "one" ? (
                                          <div className="w-8 h-8 rounded overflow-hidden bg-zinc-900">
                                            <img loading="lazy" decoding="async" src={`/${animalImageMap[bet.animal] || "tiger.png"}`} alt="" className="w-full h-full object-cover" />
                                          </div>
                                        ) : (
                                          <div className="flex -space-x-1">
                                            <div className="w-8 h-8 rounded overflow-hidden bg-zinc-900">
                                              <img loading="lazy" decoding="async" src={`/${animalImageMap[bet.animal1] || "tiger.png"}`} alt="" className="w-full h-full object-cover" />
                                            </div>
                                            <div className="w-8 h-8 rounded overflow-hidden bg-zinc-900">
                                              <img loading="lazy" decoding="async" src={`/${animalImageMap[bet.animal2] || "tiger.png"}`} alt="" className="w-full h-full object-cover" />
                                            </div>
                                          </div>
                                        )}
                                        <div>
                                          <div className="text-[0.6rem] font-bold text-white">{bet.amount.toLocaleString()} {translate("currency_short")}</div>
                                          <div className="text-[0.35rem] text-white/30">{localizedDate(bet.created_at, "time")}</div>
                                        </div>
                                      </div>
                                      <div className="text-right">
                                        <div className="text-[0.4rem] text-white/40">{isRefunded ? t("refund") : isWon ? t("win") : t("loss")}</div>
                                        <div className={`text-xs font-bold ${isRefunded ? 'text-amber-300' : isWon ? 'text-green-400' : 'text-red-400'}`}>
                                          {isRefunded || isWon ? '+' : '-'}{(isWon ? (bet.commission || 0) : bet.amount).toLocaleString()}
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </>
                        ) : (
                          <div className="text-center py-4 text-[0.5rem] text-white/30">
                            {t("no_bets_this_round")}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
              {historicalRounds.length > visibleRounds && (
                <div className="px-4 pt-4">
                  <button
                    onClick={() => setVisibleRounds((v) => v + 10)}
                    className="w-full min-h-11 rounded-lg border border-[var(--gold)]/30 bg-white/[0.03] text-xs font-bold uppercase tracking-wider text-[var(--gold)] active:scale-[0.98] transition-transform"
                  >
                    {t("load_more")}
                  </button>
                </div>
              )}
              <div className="h-5"></div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default MyBets;
