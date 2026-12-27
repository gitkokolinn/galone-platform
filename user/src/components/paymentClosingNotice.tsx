import { translate, useLanguage } from "../i18n";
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
    <p>{translate(kind === "deposit" ? "payment_closing_deposit" : "payment_closing_withdraw", language)}</p>
  </section>;
}
