import {FaBullhorn,FaClock} from 'react-icons/fa';
import { pickText, currentLang } from "../utils/api";
import type { LiveDisplay } from "../utils/api";

type Translate = (key: string) => string;

// Shown INSIDE the video player area (never in the Game Status bar), so a blank/error player is never visible.
//  - mode "custom"  -> admin announcement card (title, message, optional reopening time)
//  - live ended     -> "live stopped" text; independent from Game Status
export const PlayerNotice = ({ liveDisplay, t }: { liveDisplay: LiveDisplay | null | undefined; t: Translate }) => {
  const lang = currentLang();
  const custom = liveDisplay?.mode === "custom" && liveDisplay.announcement;

  if (custom) {
    const a = liveDisplay!.announcement!;
    const title = pickText(a.title, lang);
    const message = pickText(a.message, lang);
    return (
      <div data-live-notice className="absolute inset-0 z-[5] overflow-y-auto scrollbar-hide" style={{ background: "linear-gradient(160deg,#0d0518 0%,#080612 45%,#04040b 100%)" }}>
        <div className="min-h-full flex flex-col items-center justify-center gap-2 px-5 py-4 text-center">
          <div className="text-2xl text-[var(--gold)]" aria-hidden><FaBullhorn/></div>
          {title && <p className="text-amber-400 font-black leading-snug" style={{ fontSize: "0.8rem", letterSpacing: "0.04em" }}>{title}</p>}
          {message && <p className="text-white/85 leading-relaxed whitespace-pre-line" style={{ fontSize: "0.875rem", maxWidth: 320 }}>{message}</p>}
          {a.reopening_at_mmt && (
            <p className="text-amber-300/90 font-bold" style={{ fontSize: "0.75rem" }}>
              <FaClock aria-hidden="true" className="mr-1 inline"/> {t("reopening_at")}: {a.reopening_at_mmt} {t("myanmar_time_short")}
            </p>
          )}
        </div>
      </div>
    );
  }

  const text = pickText(liveDisplay?.live_ended_text, lang) || t("live_stopped_text");
  return (
    <div data-live-notice className="absolute inset-0 z-[5] overflow-y-auto px-5 text-center" style={{ background: "linear-gradient(160deg,#0d0518 0%,#080612 45%,#04040b 100%)" }}>
      <div className="min-h-full flex items-center justify-center py-4"><p className="text-white/85 font-bold leading-relaxed whitespace-pre-line" style={{ fontSize: "0.875rem", maxWidth: 320 }}>
        {text}
      </p></div>
    </div>
  );
};

export default PlayerNotice;

