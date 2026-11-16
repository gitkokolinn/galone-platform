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
      className="inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5"
      role="status"
      aria-live="polite"
      style={{ maxWidth: "100%" }}
    >
      <span
        className="font-bold leading-snug"
        style={{ fontSize: "0.55rem", color: `rgb(${accent})`, textShadow: "0 1px 2px rgba(0,0,0,0.5)" }}
      >
        {t(textKey)}
      </span>
      <span className="text-white/90 font-mono leading-none" style={{ fontSize: "0.55rem" }}>
        {t("draw_wait_time").replace("{time}", formatElapsed(elapsed))}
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

