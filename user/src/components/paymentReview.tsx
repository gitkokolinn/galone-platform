import { createPortal } from "react-dom";
import { FaShieldAlt, FaTimes } from "react-icons/fa";
import { useDialogFocus } from "../hooks/useDialogFocus";
export interface PaymentReviewData {
  kind: "deposit" | "withdraw" | "commission";
  amount: number;
  method: string;
  name: string;
  phone: string;
  transactionId?: string;
  recipient?: { name: string; phone: string };
}
export default function PaymentReview({
  data,
  busy,
  t,
  error,
  onClose,
  onConfirm,
}: {
  data: PaymentReviewData;
  busy: boolean;
  t: (key: string) => string;
  error?: string;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const ref = useDialogFocus(true, () => {
    if (!busy) onClose();
  });
  const details = [
    [
      t(
        data.kind === "deposit"
          ? "wallet_sender_name"
          : "wallet_recipient_name",
      ),
      data.name,
    ],
    [t("phone_number"), data.phone],
    ...(data.transactionId
      ? [[t("transaction_id_label"), data.transactionId]]
      : []),
  ];
  const rows = (values: string[][]) => (
    <dl className="payment-details">
      {values.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
  return createPortal(
    <div className="payment-dialog-backdrop">
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={t("wallet_review_title")}
        aria-busy={busy}
        className="payment-dialog wallet-review-dialog"
      >
        <header className="payment-dialog-header">
          <div>
            <span className="payment-eyebrow">
              {t(
                data.kind === "deposit"
                  ? "wallet_review_deposit"
                  : data.kind === "commission"
                    ? "wallet_review_commission"
                    : "wallet_review_withdraw",
              )}
            </span>
            <h2>{t("wallet_review_title")}</h2>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label={t("notice_close")}
            className="payment-icon-close"
          >
            <FaTimes aria-hidden="true" />
          </button>
        </header>
        <div className="payment-dialog-scroll">
          <div className="payment-amount">
            <span>{t("amount_label")}</span>
            <strong>
              {data.amount.toLocaleString("en-US")}{" "}
              <small>{t("currency_short")}</small>
            </strong>
            <span className="payment-method-badge">
              {data.method === "kpay" ? "KBZ Pay" : "WavePay"}
            </span>
          </div>
          {error && (
            <div role="alert" className="payment-form-alert">
              {error}
            </div>
          )}
          {data.recipient && (
            <section className="payment-detail-group">
              <h3>{t("wallet_transfer_to")}</h3>
              {rows([
                [t("wallet_receiver_name"), data.recipient.name],
                [t("phone_number"), data.recipient.phone],
              ])}
            </section>
          )}
          <section className="payment-detail-group">
            <h3>
              {t(
                data.kind === "deposit"
                  ? "wallet_transfer_details"
                  : "wallet_payout_form",
              )}
            </h3>
            {rows(details)}
          </section>
          <p className="payment-review-note">
            <FaShieldAlt aria-hidden="true" />
            {t("wallet_check_details")}
          </p>
        </div>
        <footer className="payment-dialog-actions">
          <button type="button" disabled={busy} onClick={onClose}>
            {t("wallet_edit_details")}
          </button>
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={onConfirm}
          >
            {t(busy ? "submitting" : "wallet_send_request")}
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
