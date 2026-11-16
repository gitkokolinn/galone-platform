import { useEffect, useState } from "react";
import { pickText, currentLang, getTicker } from "../utils/api";
import type { TickerInfo } from "../utils/api";

// One-line scrolling announcement at the very top of the site.
// Hidden completely when the server says { active: false }. Only one message is ever active,
// so there is nothing to rotate: a new publish simply replaces the text (pushed by the `ticker_changed` event).
export const TickerBar = ({ ticker }: { ticker: TickerInfo | null }) => {
  if (!ticker || !ticker.active) return null;
  const text = pickText(ticker.text, currentLang()).trim();
  if (!text) return null;

  // ~7 chars per second keeps long Myanmar/Chinese lines readable on a phone
  const duration = Math.max(14, Math.round(text.length / 7) + 10);

  return (
    <div
      key={ticker.id ?? text}
      role="status"
      aria-live="polite"
      className="ticker-bar shrink-0 w-full overflow-hidden whitespace-nowrap relative z-20"
      style={{
        background: "linear-gradient(90deg, rgba(120,53,15,0.95), rgba(146,64,14,0.95))",
        borderBottom: "1px solid rgba(251,191,36,0.35)",
        paddingTop: "env(safe-area-inset-top, 0px)",
      }}
    >
      <div className="py-1.5">
        <span
          className="ticker-text inline-block pl-[100%] text-[0.62rem] sm:text-xs font-bold text-amber-100"
          style={{ animation: `tickerScroll ${duration}s linear infinite` }}
        >
          {text}
        </span>
      </div>
    </div>
  );
};

export default TickerBar;

// Logged-out visitors have no websocket session, so this variant polls the public endpoint.
export const PublicTickerBar = () => {
  const [ticker, setTicker] = useState<TickerInfo | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => getTicker().then((t) => { if (alive) setTicker(t); }).catch(() => {});
    load();
    const id = window.setInterval(() => { if (document.visibilityState === "visible") load(); }, 30000);
    return () => { alive = false; window.clearInterval(id); };
  }, []);
  return <TickerBar ticker={ticker} />;
};

