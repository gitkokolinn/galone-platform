import { FaPauseCircle } from "react-icons/fa";

type Props = {
  t: (key: string) => string;
  ended?: boolean;
};

// Both the server pause and the player safety stop use the same localized copy.
export default function LiveInterruptionNotice({ t, ended = false }: Props) {
  return <>
    <span aria-hidden="true" className="live-notice-icon"><FaPauseCircle/></span>
    <div className="live-notice-copy">
      <p data-live-message-line className="live-notice-heading font-semibold text-[var(--gold)]">
        {t(ended ? "player_live_ended_stopped" : "player_not_live_stopped")}
      </p>
      <p className="live-notice-help text-white/70">
        {t("player_live_restore_help").split("\n").map((line, index) => <span key={index} data-live-message-line>{line}</span>)}
      </p>
    </div>
  </>;
}
