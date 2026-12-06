import { useEffect, useId, useRef, useState } from "react";
import { getPushPrompt, answerPushPrompt, claimPushPrompt } from "../utils/api";
import { pushSupported, subscribeToPush } from "../utils/pushNoti";
import {useDialogFocus} from '../hooks/useDialogFocus';

type Translate = (key: string) => string;

// Asked ONCE, on the user's first login. The server remembers any answer (POST /push/prompt) so we never
// ask again automatically. The browser owns its native permission decision.
export const PushPrompt = ({ enabled, t, userId, onOpenChange,rewardOffered=true }: { enabled: boolean; t: Translate; userId?: string | number; onOpenChange?:(open:boolean)=>void;rewardOffered?:boolean }) => {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed,setFailed]=useState(false);
  const alive=useRef(true);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[]);
  const submitting=useRef(false),id=useId();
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
    if (submitting.current) return;
    submitting.current=true;setBusy(true);setFailed(false);
    try {
      const ok = await subscribeToPush();
      if (ok) localStorage.setItem("pushSubscribed", "true");
      await answerPushPrompt(ok ? "accepted" : Notification.permission === "granted" ? "accepted_without_delivery" : "denied").catch(() => {});
      if(alive.current)setOpen(false);
    } catch {if(alive.current)setFailed(true)}
    finally {submitting.current=false;if(alive.current)setBusy(false)}
  };
  const dialog=useDialogFocus(open,()=>{});
  if (!open) return null;

  return (
    <div ref={dialog} data-push-prompt className="fixed inset-0 z-[9998] flex items-center justify-center bg-black/70 px-6" role="dialog" aria-modal="true" aria-labelledby={id+'-title'} aria-describedby={id+'-steps'} aria-busy={busy}>
      <div className="w-full max-w-sm rounded-2xl border border-[var(--gold)]/30 bg-[#0e0e12] p-5 text-center shadow-2xl">
        <div className="text-3xl mb-2" aria-hidden>🔔</div>
        <h2 id={id+'-title'} className="text-sm text-white/90 font-bold leading-loose [text-wrap:balance]">{t(rewardOffered?"push_prompt_question":"push_prompt_account_updates")}</h2>
        <div id={id+'-steps'} className="mt-3 space-y-2 text-xs leading-loose text-white/75 [text-wrap:pretty]"><p>{t("push_prompt_step_one")}</p><p>{t("push_prompt_step_two")}</p></div>
        {failed&&<p role="alert" className="mt-3 text-xs leading-loose text-amber-200">{t("push_connect_retry")}</p>}
        <div className="mt-5 flex gap-3">
          <button type="button" onClick={accept} disabled={busy} className="hit-area min-h-11 flex-1 rounded-lg bg-[var(--gold)] py-2.5 text-sm font-black text-black disabled:opacity-60">
            {t(busy?"account_push_connecting":failed?"retry":"push_prompt_enable")}
          </button>
        </div>
      </div>
    </div>
  );
};

export default PushPrompt;

