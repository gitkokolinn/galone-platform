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
          <span className="game-ended-sparkle" />
          <span className="game-ended-sparkle game-ended-sparkle-small" />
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
    className="game-live-region game-paused shrink-0 h-[40vh] lg:h-full w-full lg:w-[45vw] overflow-y-auto relative isolate"
  >
    <div className="game-paused-card">
      <span aria-hidden="true" data-game-waiting-indicator className="live-waiting-dots"><span/><span/><span/></span>
      <h2 className="live-waiting-heading">
        {translate("pause_title")}
      </h2>
      <p>
        {translate("pause_body")}
      </p>
    </div>
  </div>
);
