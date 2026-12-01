import { FaExclamationTriangle, FaRedo } from "react-icons/fa";

export default function LiveRecoveryNotice({ t, automatic, reason, onRetry, watchUrl }: {
  t: (key: string) => string;
  automatic: boolean;
  reason?: "ended" | "not_live";
  onRetry: () => void;
  watchUrl?: string;
}) {
  return <div data-player-cover data-live-error data-live-auto-stopped={reason}
    data-live-recovery={automatic ? "automatic" : "manual"}
    className="live-player-cover absolute inset-0 z-40 flex h-full w-full flex-col items-center justify-center gap-2 overflow-auto bg-[#09090b] px-4 py-3 text-center text-white">
    {automatic
      ? <span aria-hidden="true" className="h-6 w-6 shrink-0 rounded-full border-2 border-[var(--gold)]/20 border-t-[var(--gold)] motion-safe:animate-spin"/>
      : <span aria-hidden="true" className="text-xl text-[var(--gold)]"><FaExclamationTriangle/></span>}
    <p role="status" className="text-sm leading-relaxed text-white/85">{t(automatic ? "player_reconnecting" : "player_error")}</p>
    <p className="max-w-sm text-xs leading-relaxed text-white/65">{t(automatic ? "player_reconnect_help" : "player_retry_help")}</p>
    <button type="button" onClick={onRetry} className="flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[var(--gold)]/40 px-3 py-2 text-xs font-bold text-[var(--gold)]"><FaRedo aria-hidden="true"/>{t("retry")}</button>
    {watchUrl && <a href={watchUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-xs text-white/75 underline">{t("player_open_youtube")}</a>}
  </div>;
}
