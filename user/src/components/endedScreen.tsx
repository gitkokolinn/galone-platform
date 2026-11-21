import { translate } from "../i18n";
import { FaMoon, FaRegClock } from "react-icons/fa";
type Translate = (key: string) => string;
export const EndedScreen = ({
  t,
  preview = false,
  previewLabel,
}: {
  t: Translate;
  preview?: boolean;
  previewLabel?: string;
}) => (
  <section
    data-live-region
    data-game-ended
    data-game-ended-theme="night"
    role="status"
    className="game-live-region game-ended shrink-0 h-[40vh] lg:h-full w-full lg:w-[45vw] overflow-y-auto relative isolate"
  >
    <div className="game-ended-card">
      {preview && previewLabel && (
        <span className="payment-eyebrow">{previewLabel}</span>
      )}
      <div className="game-ended-heading">
        <span className="game-ended-icon" aria-hidden="true">
          <FaMoon />
        </span>
        <h2>{t("today_betting_closed")}</h2>
      </div>
      <p>{t("betting_ended_rest")}</p>
      <div className="game-ended-hours">
        <span>{t("game_ended_hours")}</span>
        <strong><FaRegClock aria-hidden="true" />{t("game_ended_time_range")}</strong>
      </div>
      <p className="game-ended-thanks">{t("good_luck_tomorrow")}</p>
    </div>
  </section>
);

export const PausedScreen = () => (
  <div
    role="status"
    data-game-paused="true"
    className="game-live-region flex shrink-0 h-[40vh] lg:h-full w-full lg:w-[45vw] items-center justify-center px-5 py-6 text-center"
    style={{
      background:
        "linear-gradient(160deg, #0d0518 0%, #080612 40%, #060510 100%)",
    }}
  >
    <div className="max-w-sm space-y-3">
      <h2 className="text-amber-300 font-bold text-sm">
        {translate("pause_title")}
      </h2>
      <p className="text-white/90 text-xs leading-relaxed">
        {translate("pause_body")}
      </p>
    </div>
  </div>
);
