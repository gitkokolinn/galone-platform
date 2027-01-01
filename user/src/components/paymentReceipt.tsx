import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FaCheck, FaExclamation, FaTimes, FaRegClock } from "react-icons/fa";
import { useDialogFocus } from "../hooks/useDialogFocus";
import type { PaymentRequestView } from "./paymentRequestStatus";
export type PaymentReceiptData = {
  type: "success" | "error";
  request?: PaymentRequestView;
  message?: string;
  uncertain?: boolean;
  heldAmount?: number;
};
export default function PaymentReceipt({
  data,
  t,
  onClose,
  onCheck,
}: {
  data: PaymentReceiptData;
  t: (key: string) => string;
  onClose: () => void;
  onCheck: () => void | Promise<unknown>;
}) {
  const guard = useRef(false),
    [checking, setChecking] = useState(false),
    [checkFailed, setCheckFailed] = useState(false);
  const check = async () => {
    if (guard.current) return;
    guard.current = true;
    setChecking(true);
    setCheckFailed(false);
    try {
      if ((await onCheck()) === false) setCheckFailed(true);
    } catch {
      setCheckFailed(true);
    } finally {
      guard.current = false;
      setChecking(false);
    }
  };
  const ref = useDialogFocus(true, () => {
      if (!guard.current) onClose();
    }),
    sent = data.type === "success",
    title = t(
      sent
        ? "wallet_request_sent"
        : data.uncertain
          ? "wallet_unsure_title"
          : "wallet_submit_error_title",
    );
  return createPortal(
    <div className="payment-dialog-backdrop">
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-busy={checking}
        aria-label={title}
        data-payment-receipt
        data-wallet-design="v2"
        data-submission-notice
        className={`payment-dialog wallet-receipt-dialog ${sent ? "sent" : "error"}`}
      >
        <header className="payment-dialog-header">
          <h2>{title}</h2>
          <button
            type="button"
            onClick={onClose}
            disabled={checking}
            aria-label={t("notice_close")}
            className="payment-icon-close"
          >
            <FaTimes aria-hidden="true" />
          </button>
        </header>
        <div className="payment-dialog-scroll">
          <div className="payment-receipt-icon" aria-hidden="true">
            {sent ? <FaCheck /> : <FaExclamation />}
          </div>
          <p
            className="payment-receipt-message"
            role={sent ? "status" : "alert"}
          >
            {sent
              ? t("wallet_received_pending")
              : data.message || t("wallet_try_again_details")}
          </p>
          {checkFailed && (
            <p role="alert" className="payment-form-alert">
              {t("wallet_status_failed")}
            </p>
          )}
          {data.request && (
            <section className="payment-receipt-summary">
              <p>
                <span>{t("wallet_request_number")}</span>
                <strong>#{data.request.id}</strong>
              </p>
              <strong className="payment-receipt-amount">
                {Number(data.request.amount).toLocaleString("en-US")}{" "}
                <small>{t("currency_short")}</small>
              </strong>
              <p>
                <span>
                  {data.request.method === "kpay" ? "KBZ Pay" : "WavePay"}
                </span>
                <span className="payment-pending">
                  <FaRegClock aria-hidden="true" />
                  {t("pending")}
                </span>
              </p>
            </section>
          )}
          {Number(data.heldAmount) > 0 && (
            <p className="payment-receipt-note">
              {t("withdraw_held_note").replace(
                "{amount}",
                Number(data.heldAmount).toLocaleString("en-US"),
              )}
            </p>
          )}
          <p className="payment-receipt-note">
            {t(
              sent
                ? "wallet_receipt_next"
                : data.uncertain
                  ? "wallet_no_repeat"
                  : "wallet_fix_and_retry",
            )}
          </p>
        </div>
        <footer
          className={`payment-dialog-actions ${!sent && !data.uncertain ? "single-action" : ""}`}
        >
          {(sent || data.uncertain) && (
            <button type="button" disabled={checking} onClick={onClose}>
              {t("close")}
            </button>
          )}
          <button
            type="button"
            className="primary"
            disabled={checking}
            onClick={sent || data.uncertain ? () => void check() : onClose}
          >
            {t(
              checking
                ? "wallet_checking_status"
                : sent || data.uncertain
                  ? "wallet_view_request"
                  : "wallet_edit_details",
            )}
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
