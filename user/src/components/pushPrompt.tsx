import { useEffect, useState } from "react";
import { getPushPrompt, answerPushPrompt, claimPushPrompt } from "../utils/api";
import { pushSupported, subscribeToPush } from "../utils/pushNoti";
import {useDialogFocus} from '../hooks/useDialogFocus';

type Translate = (key: string) => string;

// Asked ONCE, on the user's first login. The server remembers any answer (POST /push/prompt) so we never
// ask again automatically. Skipping/denying never blocks login, and in-app notifications work without push.
export const PushPrompt = ({ enabled, t, userId, onOpenChange }: { enabled: boolean; t: Translate; userId?: string | number; onOpenChange?:(open:boolean)=>void }) => {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(()=>{onOpenChange?.(open);return()=>onOpenChange?.(false)},[open,onOpenChange]);

  useEffect(() => {
    if (!enabled || !userId) { setOpen(false); return; }
    let cancelled = false;
    (async () => {
      try {
        const p = await getPushPrompt();
        if (cancelled) return;
        // server decides; also never show when the browser can't do push or already decided
        if (p.should_ask && !p.subscribed && pushSupported() && Notification.permission === "default") {
          const claim = await claimPushPrompt();
          if (!cancelled && claim.claimed) setOpen(true);
        }
        else if (p.should_ask) { await answerPushPrompt("unsupported").catch(() => {}); }
      } catch { /* no prompt on error */ }
    })();
    return () => { cancelled = true; };
  }, [enabled, userId]);

  const accept = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const ok = await subscribeToPush();
      if (ok) localStorage.setItem("pushSubscribed", "true");
      await answerPushPrompt(ok ? "accepted" : Notification.permission === "granted" ? "accepted_without_delivery" : "denied").catch(() => {});
    } finally { setBusy(false); setOpen(false); }
  };
  const later = async () => {
    setOpen(false);
    await answerPushPrompt("later").catch(() => {});
  };
  const dialog=useDialogFocus(open,()=>{if(!busy)void later()});
  if (!open) return null;

  return (
    <div ref={dialog} data-push-prompt className="fixed inset-0 z-[9998] flex items-center justify-center bg-black/70 px-6" role="dialog" aria-modal="true">
      <div className="w-full max-w-sm rounded-2xl border border-[var(--gold)]/30 bg-[#0e0e12] p-5 text-center shadow-2xl">
        <div className="text-3xl mb-2" aria-hidden>🔔</div>
        <p className="text-sm text-white/90 font-bold leading-relaxed">{t("push_prompt_question")}</p>
        <div className="mt-5 flex gap-3">
          <button onClick={later} className="hit-area flex-1 rounded-lg border border-white/15 py-2.5 text-sm font-bold text-white/70">
            {t("push_prompt_later")}
          </button>
          <button onClick={accept} disabled={busy} className="hit-area flex-1 rounded-lg bg-[var(--gold)] py-2.5 text-sm font-black text-black disabled:opacity-60">
            {t("push_prompt_enable")}
          </button>
        </div>
      </div>
    </div>
  );
};

export default PushPrompt;

