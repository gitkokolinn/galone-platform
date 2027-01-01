import { formatDate, translate, useLanguage } from "../i18n";
import type { PaymentStatus } from "../utils/api";
import { paymentClosingSoon } from "./paymentClosingBar";

/** In-page warning shown during the last 30 minutes before the selected payment service closes. */
export default function PaymentClosingNotice({ status, kind }: { status: PaymentStatus | null; kind: "deposit" | "withdraw" }) {
  const [language] = useLanguage();
  if (!paymentClosingSoon(status)) return null;
  return <section
    data-payment-closing-notice
    data-payment-service-kind={kind}
    role="status"
    aria-live="polite"
    className="wallet-alert"
    style={{ marginBottom: 12 }}
  >
    <strong>{translate(`wallet_closing_${kind}_title`, language)}</strong>
    {status?.closes_at && Number.isFinite(Date.parse(status.closes_at)) && <p>{translate('wallet_service_closes_at',language)} <time dateTime={status.closes_at}>{formatDate(status.closes_at,'datetime')}</time></p>}
    <p>{translate('wallet_closing_service_note',language)}</p>
  </section>;
}
