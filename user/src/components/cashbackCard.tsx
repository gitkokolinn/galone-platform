import { translate } from '../i18n';
import { useCallback, useEffect, useRef, useState } from "react";
import { getCashback, claimAllCashback, pickText, apiErrorText } from "../utils/api";
import type { CashbackInfo } from "../utils/api";

type Translate = (key: string) => string;
type Phase = "idle" | "claiming" | "claimed" | "nothing" | "already" | "error";

// Daily loss cashback: unclaimed days stack up (no expiry) and are taken with ONE click ("Claim All").
// No confirm dialog; the button is disabled while processing; the server credits all pending days in one
// transaction, so a double click / retry can never pay twice. Cashback adds no turnover.
export const CashbackCard = ({
  userId, tick, t, onClaimed, registerRefresh,readOnly=false,
}: { readOnly?:boolean;userId: string | undefined; tick: number; t: Translate; onClaimed?: () => void; registerRefresh?:(refresh:(()=>Promise<boolean>)|null)=>void }) => {
  const [info, setInfo] = useState<CashbackInfo | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [msg, setMsg] = useState("");
  const [claimedTotal, setClaimedTotal] = useState(0);
  const [showHistory, setShowHistory] = useState(false);
  const [reading,setReading]=useState(true),[readFailed,setReadFailed]=useState(false);
  const readSequence=useRef(0),owner=useRef(userId);owner.current=userId;
  const busy = useRef(false); // synchronous guard: state updates are too slow for a fast double-tap

  const load = useCallback(async ():Promise<boolean> => {
    if (!userId||owner.current!==userId) return false;
    const sequence=++readSequence.current;setReading(true);setReadFailed(false);
    try {const result=await getCashback(userId);if(sequence===readSequence.current&&owner.current===userId)setInfo(result);return true}
    catch {if(sequence===readSequence.current&&owner.current===userId)setReadFailed(true);return false}
    finally {if(sequence===readSequence.current&&owner.current===userId)setReading(false)}
  }, [userId]);
  useEffect(()=>{setInfo(null);setPhase('idle');setMsg('');return()=>{++readSequence.current}},[userId]);
  useEffect(() => {void load();return()=>{++readSequence.current}}, [load, tick]);
  useEffect(()=>{registerRefresh?.(load);return()=>registerRefresh?.(null)},[load,registerRefresh]);

  const handleClaim = async () => {
    if (readOnly||busy.current || phase === "claiming") return;
    busy.current = true;
    setPhase("claiming");
    setMsg("");
    try {
      const r = await claimAllCashback();
      if(owner.current!==userId)return;
      if (r?.status === "success" || r?.claimed) {
        setClaimedTotal(Number(r.total_claimed ?? 0));
        setMsg(pickText(r.message));
        setPhase("claimed");
        onClaimed?.();
      } else {
        setMsg(pickText(r?.message));
        setPhase(r?.already_claimed ? "already" : "nothing");
      }
    } catch (err: any) {
      if(owner.current!==userId)return;
      setMsg(apiErrorText(err, t("error_default")));
      setPhase("error");
    } finally {
      busy.current = false;
      load();
    }
  };

  if (!userId) return null;

  const total = info?.unclaimed_total ?? 0;
  const days = info?.unclaimed ?? [];
  const hasUnclaimed = total > 0;
  const claiming = phase === "claiming";

  return (
    <div data-cashback-card className="rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/5 p-4 space-y-3">
      {readFailed&&<div role="alert" className="payment-inline-error"><p>{t('cashback_read_failed')}</p><button type="button" disabled={reading} onClick={()=>void load()} className="min-h-11 underline">{t('retry')}</button></div>}
      {reading&&<p role="status" className="text-xs text-white/70">{t('cashback_reading')}</p>}
      {hasUnclaimed ? (
        <>
          <p className="text-sm font-black text-[#D4AF37] leading-snug">
            {t("cashback_available").replace("{total}", total.toLocaleString('en-US'))}
          </p>

          <div className="space-y-1.5">
            {days.map((d) => (
              <div key={d.id} className="flex items-center justify-between text-[11px] text-white/60 bg-black/30 rounded-lg px-3 py-2">
                <span className="font-mono">{d.date}</span>
                <span className="text-white/40">{t("net_loss_label")} {Number(d.net_loss).toLocaleString('en-US')} · {d.rate}%</span>
                <span className="text-[#D4AF37] font-bold">{Number(d.amount).toLocaleString('en-US')} {translate("currency_short")}</span>
              </div>
            ))}
          </div>

          <button
            onClick={handleClaim}
            disabled={readOnly||claiming||reading||readFailed}
            className={`hit-area w-full rounded-lg py-2.5 text-sm font-black text-black bg-[#D4AF37] transition ${claiming ? "opacity-60 cursor-not-allowed animate-pulse" : "active:scale-[0.98]"}`}
          >
            {claiming ? t("cashback_claiming") : t("cashback_claim_all")}
          </button>
        </>
      ) : phase === "claimed" ? (
        <p role="status" className="payment-inline-success">
          {msg || t("cashback_claimed_done").replace("{total}", claimedTotal.toLocaleString('en-US'))}
        </p>
      ) : info&&!readFailed&&!reading ? (
        <p className="text-sm text-white/60 leading-snug">
          {phase === "already" ? (msg || t("cashback_already_claimed")) : t("cashback_none")}
        </p>
      ) : null}

      {phase === "claiming" && !hasUnclaimed && <p className="text-xs text-white/50">{t("cashback_claiming")}</p>}
      {phase === "error" && msg && <p role="alert" className="payment-inline-error">{msg}</p>}
      {phase === "nothing" && hasUnclaimed === false && msg && <p className="text-xs text-white/50">{msg}</p>}

      {(info?.history?.length ?? 0) > 0 && (
        <div>
          <button onClick={() => setShowHistory((v) => !v)} className="text-[11px] text-white/40 underline underline-offset-2">
            {t("cashback_history")} ({info!.history.length})
          </button>
          {showHistory && (
            <div className="mt-2 space-y-1.5">
              {info!.history.map((h: any, i: number) => {
                const days = Array.isArray(h.days) ? h.days.map((x: any) => (typeof x === "string" ? x : x?.date)).filter(Boolean) : [];
                return (
                  <div key={h.id ?? i} className="text-[11px] text-white/55 bg-black/30 rounded-lg px-3 py-2 space-y-0.5">
                    <div className="flex justify-between">
                      <span>{t("cashback_claim_day")}: {String(h.claimed_at ?? h.created_at ?? "").slice(0, 10)}</span>
                      <span className="text-[#D4AF37] font-bold">{Number(h.total ?? h.total_claimed ?? h.amount ?? 0).toLocaleString('en-US')} {translate("currency_short")}</span>
                    </div>
                    {days.length > 0 && <div className="text-white/35">{t("cashback_days")}: {days.join(", ")}</div>}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default CashbackCard;

