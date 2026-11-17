import { translate } from '../i18n';
type Translate = (key: string) => string;

// "Closed for today" screen (operation = 'break'). Shared by streamer.tsx and streamerPreview.tsx.
// Same content as before, laid out so nothing is covered or cut off:
//  - tighter spacing and a size that adapts to the available height
//  - the duplicate subtitle (it was the same sentence as the title) is hidden
//  - if the box is ever shorter than the content it scrolls, instead of clipping top and bottom
export const EndedScreen = ({ t, preview = false, previewLabel }: {
  t: Translate;
  preview?: boolean;
  previewLabel?: string;
}) => {
  const title = t("today_betting_closed");
  const subtitle = t("betting_ended_rest");
  const showSubtitle = subtitle && subtitle !== title;

  const divider = <div style={{ width: "70%", height: 1, background: "rgba(255,255,255,0.06)" }} />;

  return (
    <div
      className="game-live-region flex shrink-0 h-[40vh] lg:h-full w-full lg:w-[45vw] relative overflow-hidden isolate"
      style={{
        background: "linear-gradient(160deg, #0d0518 0%, #080612 40%, #060510 70%, #04040b 100%)",
        animation: "closedFadeIn 1s ease both",
      }}
    >
      <div className="absolute inset-0 overflow-y-auto scrollbar-hide">
        <div className="min-h-full flex flex-col items-center justify-center gap-1.5 px-4 py-3 text-center">
          {preview && previewLabel && (
            <span className="text-[0.4rem] bg-[var(--gold)]/20 text-[var(--gold)] px-2 py-0.5 rounded-full">
              {previewLabel}
            </span>
          )}

          <div
            style={{
              fontSize: "clamp(1.5rem, 7vh, 2.2rem)",
              lineHeight: 1,
              filter: "drop-shadow(0 0 16px rgba(167,139,250,0.35))",
              animation: "closedFloat 6s ease-in-out infinite",
            }}
          >
            🌙
          </div>

          <p
            className="text-white/85 font-black leading-snug"
            style={{ fontSize: "0.72rem", letterSpacing: "0.12em", animation: "fadeUp 0.4s 0.1s cubic-bezier(0.22,1,0.36,1) both" }}
          >
            {title}
          </p>
          {showSubtitle && (
            <p className="leading-snug" style={{ fontSize: "0.75rem", letterSpacing: "0.12em", color: "rgba(167,139,250,0.45)" }}>
              {subtitle}
            </p>
          )}

          <div
            className="w-full flex flex-col items-center gap-1.5 rounded-xl px-3 py-2 text-center"
            style={{
              maxWidth: 260,
              background: "rgba(255,255,255,0.03)",
              border: "1px solid rgba(167,139,250,0.12)",
              animation: "fadeUp 0.5s 0.25s ease both",
            }}
          >
            <p className="text-amber-400/90 font-black leading-snug" style={{ fontSize: "0.75rem" }}>
              {t("good_luck_tomorrow")}
            </p>

            {divider}

            <div className="flex flex-col items-center gap-0.5">
              <p className="leading-snug" style={{ fontSize: "0.75rem", color: "rgba(255,255,255,0.35)" }}>
                {t("daily_betting_hours")}
              </p>
              <div className="flex items-center gap-2">
                <div className="flex flex-col items-center">
                  <span className="text-white/80 font-black" style={{ fontSize: "0.58rem" }}>{translate("ui_noon")}</span>
                  <span style={{ fontSize: "0.34rem", color: "rgba(255,255,255,0.25)" }}>{t("start")}</span>
                </div>
                <div style={{ width: 16, height: 1, background: "rgba(167,139,250,0.35)" }} />
                <div className="flex flex-col items-center">
                  <span className="text-white/80 font-black" style={{ fontSize: "0.58rem" }}>{translate("ui_midnight")}</span>
                  <span style={{ fontSize: "0.34rem", color: "rgba(255,255,255,0.25)" }}>{t("end")}</span>
                </div>
              </div>
            </div>

            {divider}

            <p
              className="leading-snug whitespace-pre-line"
              style={{ fontSize: "0.75rem", color: "rgba(167,139,250,0.65)", fontWeight: 600 }}
            >
              {t("dont_miss_tomorrow")}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};


export const PausedScreen = () => (
  <div role="status" data-game-paused="true" className="game-live-region flex shrink-0 h-[40vh] lg:h-full w-full lg:w-[45vw] items-center justify-center px-5 py-6 text-center" style={{background:'linear-gradient(160deg, #0d0518 0%, #080612 40%, #060510 100%)'}}>
    <div className="max-w-sm space-y-3">
      <h2 className="text-amber-300 font-bold text-sm">{translate('pause_title')}</h2>
      <p className="text-white/90 text-xs leading-relaxed">{translate('pause_body')}</p>
    </div>
  </div>
);
