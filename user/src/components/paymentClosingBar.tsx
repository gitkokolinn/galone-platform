import { useEffect, useState } from "react";
import { translate, useLanguage } from "../i18n";
import { getPaymentStatus } from "../utils/api";
import type { PaymentStatus } from "../utils/api";

const CLOSING_SOON_MS = 30 * 60 * 1000;

export function paymentClosingSoon(status: PaymentStatus | null | undefined, now = Date.now()) {
  if (!status) return false;
  const services = status.services
    ? [status.services.deposit, status.services.withdraw]
    : [status];
  return services.some(service => {
    if (!service?.open || !service.closes_at) return false;
    const closesAt = Date.parse(service.closes_at);
    return Number.isFinite(closesAt) && closesAt > now && closesAt - now <= CLOSING_SOON_MS;
  });
}

/**
 * Top marquee shown only for the last 30 minutes before the payment service closes.
 * The page stays on the server's clock even when the service-status poll is between updates.
 */
export function PaymentClosingBar({ status }: { status: PaymentStatus | null }) {
  const [language] = useLanguage();
  const [offset, setOffset] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const serverTime = status?.server_time ? Date.parse(status.server_time) : NaN;
    setOffset(Number.isFinite(serverTime) ? serverTime - Date.now() : 0);
  }, [status?.server_time]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  if (!paymentClosingSoon(status, now + offset)) return null;
  const text = translate("payment_closing_marquee", language).trim();
  if (!text) return null;
  const duration = Math.max(18, Math.round(text.length / 7) + 12);

  return <div
    role="status"
    aria-live="polite"
    className="ticker-bar shrink-0 w-full overflow-hidden whitespace-nowrap relative z-20"
    style={{
      background: "linear-gradient(90deg, rgba(120,53,15,0.98), rgba(146,64,14,0.98))",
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
  </div>;
}

export default PaymentClosingBar;

// Logged-out/preview visitors need the public payment status without the full player session.
export function PublicPaymentClosingBar() {
  const [status, setStatus] = useState<PaymentStatus | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => getPaymentStatus().then(value => { if (alive) setStatus(value); }).catch(() => {});
    load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, 30000);
    return () => { alive = false; window.clearInterval(timer); };
  }, []);
  return <PaymentClosingBar status={status} />;
}
