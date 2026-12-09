import {useEffect, useState} from "react";

export type LiveLoadingState = "connecting" | "buffering" | "checking" | "resuming";

function ResumingNotice({t}: {t: (key: string) => string}) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    const clear = () => { clearTimeout(timer); timer = undefined; };
    const hide = () => { clear(); setVisible(false); };
    const start = () => {
      if (document.visibilityState !== "visible") return;
      timer = setTimeout(() => {
        timer = undefined;
        if (!stopped && document.visibilityState === "visible") setVisible(true);
      }, 500);
    };
    const restart = () => { hide(); start(); };
    // Delay only this small notice. The retained player resumes immediately.
    start();
    document.addEventListener("visibilitychange", restart);
    document.addEventListener("freeze", hide);
    document.addEventListener("resume", restart);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", restart);
    return () => {
      stopped = true; clear();
      document.removeEventListener("visibilitychange", restart);
      document.removeEventListener("freeze", hide);
      document.removeEventListener("resume", restart);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", restart);
    };
  }, []);
  if (!visible) return null;
  return <div data-player-cover data-live-resuming data-live-loading-state="resuming" className="live-player-cover pointer-events-none absolute inset-0 z-40 flex items-end justify-center bg-transparent px-3 py-4 text-center text-white">
    <p role="status" data-live-message-line data-live-loading-message className="flex items-center justify-center gap-2 rounded-full border border-[var(--gold)]/25 bg-[#09090b] px-4 py-2 text-[var(--gold)]"><span aria-hidden="true" className="h-4 w-4 shrink-0 rounded-full border-2 border-[var(--gold)]/20 border-t-[var(--gold)] motion-safe:animate-spin"/>{t('player_resuming')}</p>
  </div>;
}

export default function LiveLoadingNotice({ t, state = "connecting", active = true }: {
  t: (key: string) => string;
  state?: LiveLoadingState;
  active?: boolean;
}) {
  if (state === "resuming") return active ? <ResumingNotice t={t}/> : null;
  const key = state === "checking" ? "player_live_checking" : `player_${state}`;
  return <div data-player-cover data-live-loading-state={state} data-live-checking={state === "checking" || undefined} className="live-player-cover absolute inset-0 z-40 flex flex-col items-center justify-center gap-2 overflow-auto bg-[#09090b] px-4 py-3 text-center text-white">
    <span aria-hidden="true" className="h-6 w-6 shrink-0 rounded-full border-2 border-[var(--gold)]/20 border-t-[var(--gold)] motion-safe:animate-spin"/>
    <p role="status" data-live-message-line data-live-loading-message className="text-[var(--gold)]">{t(key)}</p>
  </div>;
}
