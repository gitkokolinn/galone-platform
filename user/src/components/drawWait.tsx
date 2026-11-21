import {FaHourglassHalf} from 'react-icons/fa';
import { useElapsedSeconds, formatElapsed } from "../hooks/useDrawWait";
import type { DrawWaitState } from "../hooks/useDrawWait";

type Translate = (key: string) => string;

// The waiting flag. Lives in the stream's top-left flag stack (under LIVE / online), NOT in the top status bar.
// It owns its own 1-second clock, so the big streamer component does not re-render every tick.
export const DrawWaitFlag = ({ state, t }: { state: DrawWaitState; t: Translate }) => {
  const elapsed = useElapsedSeconds(state.anchorMs);

  const textKey =
    state.phase === "delayed" ? "draw_wait_delayed"
    : state.phase === "drawing" ? "draw_wait_drawing"
    : "draw_wait_waiting";

  const delayed = state.phase === "delayed";
  const accent = delayed ? "251,146,60" : "251,191,36"; // orange when late, amber otherwise

  return (
    <div
      className="flex min-w-0 items-center gap-2"

      style={{ maxWidth: "100%" }}
    >
      <span
        role="status" aria-live="polite" className="inline-flex min-w-0 items-center gap-1 whitespace-nowrap font-medium leading-relaxed"
        style={{ fontSize: "0.6875rem", color: `rgb(${accent})` }}
      >
        <span data-draw-wait-icon aria-hidden="true" className="draw-wait-icon inline-flex h-3 w-3 shrink-0 items-center justify-center"><FaHourglassHalf/></span>{t(textKey)}
      </span>
      <span data-draw-wait-time role="timer" aria-live="off" aria-label={t("draw_wait_time").replace("{time}", formatElapsed(elapsed))} className="shrink-0 rounded bg-black/25 px-1 font-mono font-bold leading-5 tabular-nums text-white/90" style={{ fontSize: "0.75rem" }}>
        {formatElapsed(elapsed)}
      </span>
    </div>
  );
};

// Shown when a round was cancelled and every bet is already refunded. Deliberately short:
// no refund video, no extra explanation text.
export const RefundNotice = ({ t, variant = "full", reason }: { t: Translate; variant?: "full" | "compact"; reason?: string | null }) => {
  const compact = variant === "compact";
  return (
    <div className="flex flex-col items-center gap-1 text-center px-2">
      <p
        className="text-amber-400 font-black tracking-wide"
        style={{ fontSize: compact ? "0.5rem" : "0.7rem", animation: "fadeUp 0.3s cubic-bezier(0.22,1,0.36,1) both" }}
      >
        {t(reason === "an_sao" ? "an_sao_cancel_title" : reason === "timeout" ? "auto_cancel_title" : "manual_cancel_title")}
      </p>
      <p
        className="text-amber-300/90 font-bold whitespace-pre-line"
        style={{ fontSize: compact ? "0.44rem" : "0.56rem", animation: "fadeUp 0.35s 0.08s cubic-bezier(0.22,1,0.36,1) both" }}
      >
        {t(reason === "timeout" ? "auto_cancel_body" : "cancel_refund_body")}
      </p>
    </div>
  );
};

