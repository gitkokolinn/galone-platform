import "../styles/paymentV2.css";
import {wholeKyat} from '../i18n';
import TransactionNumberGuide from '../components/transactionNumberGuide';
import {paymentServiceStatus} from "../utils/api";
import PaymentReceipt, {
  type PaymentReceiptData,
} from "../components/paymentReceipt";
import {
  WalletHeader,
  WalletServiceNavigation,
  WalletSupportLink,
  WalletMethods,
  WalletField,
  WalletHistory,
  WalletRecipient,
} from "../components/walletUI";
import PaymentIcon from "../components/paymentIcon";
import SubmissionNotice from "../components/submissionNotice";
import PaymentSteps from "../components/paymentSteps";
import PaymentReview, {
  type PaymentReviewData,
} from "../components/paymentReview";
import PaymentRequestStatus, {
  latestPaymentRequest,
  type PaymentRequestView,
} from "../components/paymentRequestStatus";
import { normalizePaymentDigits, normalizePaymentPhone, validPaymentPhone } from "../utils/paymentInput";
import { useLanguage, translate } from "../i18n";
import { TEST_API_BASE } from "../config";
import { apiErrorText, apiErrorCode } from "../utils/api";
import PaymentClosedNotice from "../components/paymentClosedNotice";
import PaymentClosingNotice from "../components/paymentClosingNotice";
import { useState, useEffect, useRef } from "react";
import { useOutletContext,useSearchParams } from "react-router-dom";
import axios from "axios";

const API_BASE_URL_PORT = TEST_API_BASE;

type Method = "kpay" | "wave";
type ToastType = "success" | "error";

interface DepositRecipient {
  id: number | null;
  method: Method;
  phone: string;
  name: string;
  token: string;
  expires_at: string;
}

interface RechargeFormData {
  accountHolderName: string;
  phoneNumber: string;
  transactionId: string;
  amount: string;
}

interface FormErrors {
  accountHolderName?: string;
  phoneNumber?: string;
  transactionId?: string;
  amount?: string;
}

interface Toast {
  titleKey?: string;
  type: ToastType;
  message: string;
}

interface OutletContext {
  game: ReturnType<typeof import("../hooks/useGame").useGame>;
}

const UserIcon = () => (
  <svg
    className="w-5 h-5 opacity-60"
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
  >
    <circle cx="12" cy="8" r="4" stroke="currentColor" strokeWidth="1.5" />
    <path
      d="M4 20c0-4 3.582-7 8-7s8 3 8 7"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </svg>
);

const PhoneIcon = () => (
  <svg
    className="w-5 h-5 opacity-60"
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
  >
    <rect
      x="7"
      y="2"
      width="10"
      height="20"
      rx="2"
      stroke="currentColor"
      strokeWidth="1.5"
    />
    <circle cx="12" cy="18" r="1" fill="currentColor" opacity="0.6" />
    <line
      x1="9.5"
      y1="5.5"
      x2="14.5"
      y2="5.5"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </svg>
);

const HashIcon = () => (
  <svg
    className="w-5 h-5 opacity-60"
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
  >
    <line
      x1="4"
      y1="9"
      x2="20"
      y2="9"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
    <line
      x1="4"
      y1="15"
      x2="20"
      y2="15"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
    <line
      x1="10"
      y1="3"
      x2="8"
      y2="21"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
    <line
      x1="16"
      y1="3"
      x2="14"
      y2="21"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </svg>
);

const CoinIcon = () => (
  <svg
    className="w-5 h-5 opacity-60"
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
  >
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.5" />
    <path
      d="M12 7v10M9.5 9.5C9.5 8.12 10.62 7 12 7s2.5 1.12 2.5 2.5S13.38 12 12 12s-2.5 1.12-2.5 2.5S10.62 17 12 17s2.5-1.12 2.5-2.5"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </svg>
);

const RechargePage = () => {
  const { game } = useOutletContext<OutletContext>();
  const serviceStatus = paymentServiceStatus(game.paymentStatus, "deposit");

  const [language] = useLanguage();
  useEffect(() => {
    setErrors(
      (previous) =>
        Object.fromEntries(
          Object.keys(previous).map((key) => [key, ""]),
        ) as typeof previous,
    );
  }, [language]);

  const t = (key: string): string => {
    return translate(key, language);
  };

  const[searchParams]=useSearchParams(),guideRequested=searchParams.get('help')==='transaction',guideMethod=searchParams.get('method');
  const guideRef=useRef<HTMLDetailsElement>(null);
  const [method, setMethod] = useState<Method>(()=>guideRequested&&guideMethod==='wave'?'wave':'kpay');
  useEffect(()=>{
   if(!guideRequested)return;
   if(guideMethod==='kpay'||guideMethod==='wave')setMethod(guideMethod);
   const frame=requestAnimationFrame(()=>{const guide=guideRef.current;if(guide){guide.open=true;guide.scrollIntoView({block:'start'});guide.focus({preventScroll:true})}});
   return()=>cancelAnimationFrame(frame);
  },[guideRequested,guideMethod]);
  const [toast, setToast] = useState<Toast | null>(null);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(
      () => setToast(null),
      toast.type === "error" ? 6000 : 5000,
    );
    return () => clearTimeout(timer);
  }, [toast]);
  const [loading, setLoading] = useState(false);
  const [review, setReview] = useState<PaymentReviewData | null>(null);
  const [receipt, setReceipt] = useState<PaymentReceiptData | null>(null);
  // An unsubmitted review cannot remain actionable after service closes.
  // Keep in-flight acknowledgements and drafts intact.
  useEffect(() => {
    if (serviceStatus?.open === false && !loading) setReview(null);
  }, [serviceStatus?.open, loading]);
  const [submissionError, setSubmissionError] = useState("");
  const [uncertainSubmission, setUncertainSubmission] = useState(false);
  const [checkingSubmission, setCheckingSubmission] = useState(false);
  const [submissionCheckFailed, setSubmissionCheckFailed] = useState(false);
  const submissionCheckGuard = useRef(false);
  const submissionFeedbackGeneration = useRef(0);
  const submitting = useRef(false);
  const [submittedRequest, setSubmittedRequest] =
    useState<PaymentRequestView | null>(null);

  const [hasPendingRecharge, setHasPendingRecharge] = useState(false);

  useEffect(() => {
    if (uncertainSubmission && game.pendingRecharges?.length) {
      submissionFeedbackGeneration.current += 1;
      setUncertainSubmission(false);
      setSubmissionCheckFailed(false);
    }
  }, [uncertainSubmission, game.pendingRecharges]);

  const [recipient, setRecipient] = useState<DepositRecipient | null>(null);
  const [recipientLoading, setRecipientLoading] = useState(true);
  const [recipientError, setRecipientError] = useState(false);
  const [recipientExpired, setRecipientExpired] = useState(false);
  const [recipientRetry, setRecipientRetry] = useState(0);
  const [formData, setFormData] = useState<RechargeFormData>({
    accountHolderName: "",
    phoneNumber: "",
    transactionId: "",
    amount: "",
  });
  const [errors, setErrors] = useState<FormErrors>({});

  useEffect(() => {
    if (!game.user?.user_id) return;
    if (serviceStatus?.open !== true) {
      setRecipient(null);
      setRecipientLoading(false);
      return;
    }
    const key = `galone.deposit-recipient.${game.user.user_id}.${method}`;
    if (hasPendingRecharge) {
      try {
        sessionStorage.removeItem(key);
      } catch {}
      setRecipient(null);
      setRecipientLoading(false);
      return;
    }
    const controller = new AbortController();
    setRecipient(null);
    setRecipientLoading(true);
    setRecipientError(false);
    setRecipientExpired(false);
    try {
      const saved = sessionStorage.getItem(key);
      if (saved && recipientRetry === 0) {
        const value: DepositRecipient = JSON.parse(saved);
        if (
          value.method === method &&
          value.token &&
          new Date(value.expires_at).getTime() > Date.now()
        ) {
          setRecipient(value);
          setRecipientLoading(false);
          return;
        }
      }
    } catch {}
    void axios
      .get<DepositRecipient>(
        `${API_BASE_URL_PORT}/recharge/recipient?method=${method}`,
        { signal: controller.signal },
      )
      .then((response) => {
        if (
          response.data.method !== method ||
          !response.data.token ||
          !response.data.phone
        )
          throw Error("recipient");
        setRecipient(response.data);
        try {
          sessionStorage.setItem(key, JSON.stringify(response.data));
        } catch {}
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setRecipientError(true);
          if (error?.response?.data?.code === "payment_closed")
            void game.refreshPaymentStatus();
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setRecipientLoading(false);
      });
    return () => controller.abort();
  }, [
    method,
    recipientRetry,
    game.user?.user_id,
    serviceStatus?.open,
    hasPendingRecharge,
  ]);
  useEffect(() => {
    if (!recipient) return;
    const timer = setTimeout(
      () => setRecipientExpired(true),
      Math.max(0, new Date(recipient.expires_at).getTime() - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [recipient]);
  const phoneOptions = recipient ? [recipient.phone] : [];
  const accountName = recipient?.name || "";

  const recentPhones: string[] = Array.from(
    new Set(
      [...(game.rechargeHistory ?? [])]
        .sort(
          (a, b) =>
            new Date(b.created_at ?? 0).getTime() -
            new Date(a.created_at ?? 0).getTime(),
        )
        .map((r) => normalizePaymentPhone(r.acc_number))
        .filter(Boolean),
    ),
  ).slice(0, 5);

  useEffect(() => {
    if (game.pendingRecharges && game.pendingRecharges.length > 0) {
      setHasPendingRecharge(true);
    } else {
      setHasPendingRecharge(false);
    }
  }, [game.pendingRecharges]);

  useEffect(() => {
    if (game.user) {
      game.refreshPendingRecharges();
      game.refreshRechargeHistory();
    }
  }, [game.user]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    const normalized =
      name === "accountHolderName"
        ? value
        : name === "phoneNumber"
          ? ((e.nativeEvent as InputEvent).isComposing ? value : normalizePaymentPhone(value))
          : normalizePaymentDigits(value).replace(
            name === "amount" ? /[,\s]/g : /[\s-]/g,
            "",
          );
    setFormData((prev) => ({ ...prev, [name]: normalized }));
    if (errors[name as keyof FormErrors]) {
      setErrors((prev) => ({ ...prev, [name]: undefined }));
    }
  };

  const validateForm = (): boolean => {
    const newErrors: FormErrors = {};
    let isValid = true;

    if (!formData.accountHolderName.trim()) {
      newErrors.accountHolderName = t("error_name_required");
      isValid = false;
    } else if (formData.accountHolderName.trim().length < 2) {
      newErrors.accountHolderName = t("error_name_min");
      isValid = false;
    }

    if (!formData.phoneNumber.trim()) {
      newErrors.phoneNumber = t("error_phone_required");
      isValid = false;
    } else if (!validPaymentPhone(formData.phoneNumber)) {
      newErrors.phoneNumber = t("error_phone_invalid");
      isValid = false;
    }

    const txIdRegex = /^[0-9]{5}$/;
    if (!formData.transactionId.trim()) {
      newErrors.transactionId = t("error_tx_required");
      isValid = false;
    } else if (!txIdRegex.test(formData.transactionId.trim())) {
      newErrors.transactionId = t("error_tx_invalid");
      isValid = false;
    }

    const amountRegex = /^[0-9]+$/;
    if (!formData.amount.trim()) {
      newErrors.amount = t("error_amount_required");
      isValid = false;
    } else if (
      !amountRegex.test(formData.amount.trim()) ||
      !Number.isSafeInteger(Number(formData.amount))
    ) {
      newErrors.amount = t("error_amount_invalid");
      isValid = false;
    } else if (parseInt(formData.amount) < 5000) {
      newErrors.amount = t("error_amount_min");
      isValid = false;
    }

    setErrors(newErrors);
    const firstInvalid = Object.entries(newErrors).find(([, message]) =>
      Boolean(message),
    )?.[0];
    if (firstInvalid) {
      setToast({
        type: "error",
        titleKey: "wallet_details_needed",
        message: Object.values(newErrors).find(Boolean) || t("error_default"),
      });
      requestAnimationFrame(() =>
        document.getElementById("recharge-" + firstInvalid)?.focus(),
      );
    }
    return isValid;
  };

  // const hasRechargedBefore = game.rechargeHistory && game.rechargeHistory.length > 0;
  // const shouldRestrictRecharge = game.user && game.user.balance > 10000 && hasRechargedBefore;

  const submitRequest = async () => {
    if (
      submitting.current ||
      loading ||
      !review ||
      review.kind !== "deposit" ||
      !review.transactionId ||
      !game.user
    )
      return;
    if (hasPendingRecharge) {
      setSubmissionError(t("has_pending_recharge"));
      return;
    }
    if (paymentClosed) {
      setSubmissionError(t("wallet_block_service"));
      return;
    }
    if (!recipient || recipientExpired || recipient.method !== review.method) {
      setSubmissionError(t("deposit_recipient_expired"));
      return;
    }
    submitting.current = true;
    setSubmissionError("");
    setLoading(true);
    try {
      const result = await game.createRechargeRequest({
        amount: review.amount,
        method: review.method,
        acc_name: review.name,
        acc_number: review.phone,
        transaction_number: review.transactionId,
        recipient_token: recipient.token,
      });

      const request = {
        id: result.recharge_id,
        amount: review.amount,
        method: review.method,
        status: "pending",
        acc_name: review.name,
        acc_number: review.phone,
        transaction_number: review.transactionId,
        created_at: new Date().toISOString(),
      };
      setSubmittedRequest(request);
      setHasPendingRecharge(true);
      setReview(null);
      void game.refreshPendingRecharges();
      void game.refreshRechargeHistory();

      setReceipt({ type: "success", request });
      setUncertainSubmission(false);
      setSubmissionCheckFailed(false);

      setFormData({
        accountHolderName: "",
        phoneNumber: "",
        transactionId: "",
        amount: "",
      });
      setErrors({});
    } catch (error: any) {
      // payment_closed / recharge_pending_exists / duplicate_transaction_id / txn_number_required ...
      const code = apiErrorCode(error);
      const errorMessage = error?.response?.data
        ? apiErrorText(error, t("error_default"))
        : error?.request
          ? t("error_connection")
          : error?.message || t("error_default");

      setReview(null);
      const uncertain = !!(error?.request && !error?.response);
      submissionFeedbackGeneration.current += 1;
      if (uncertain) setUncertainSubmission(true);
      setSubmissionCheckFailed(false);
      setSubmissionError(uncertain ? "" : errorMessage);
      setReceipt({
        type: "error",
        uncertain,
        message:
          error?.request && !error?.response
            ? t("wallet_uncertain_submit")
            : errorMessage,
      });
      if (code === "duplicate_transaction_id") {
        // the server saved the row as cancelled with a reason: show it in history and clear the bad ID
        setFormData((f) => ({ ...f, transactionId: "" }));
        game.refreshRechargeHistory?.();
      } else if (code === "recharge_pending_exists") {
        game.refreshPendingRecharges();
      } else if (code === "payment_closed") {
        game.refreshPaymentStatus();
      }
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (
      submitting.current ||
      loading ||
      !game.user ||
      hasPendingRecharge ||
      paymentClosed ||
      recipientLoading ||
      !recipient ||
      recipientExpired ||
      !validateForm()
    )
      return;
    setSubmissionError("");
    setToast(null);
    setReview({
      kind: "deposit",
      amount: Number(formData.amount),
      method,
      name: formData.accountHolderName.trim(),
      phone: normalizePaymentPhone(formData.phoneNumber),
      transactionId: formData.transactionId,
      recipient: recipient
        ? { phone: recipient.phone, name: recipient.name }
        : undefined,
    });
  };
  const refreshRequests = async () => {
    const generation = submissionFeedbackGeneration.current;
    const results = await Promise.all([
      game.refreshPendingRecharges(),
      game.refreshRechargeHistory(),
      game.refreshBalance(),
    ]);
    if (
      !results.some((result) => result === false) &&
      generation === submissionFeedbackGeneration.current
    ) {
      setUncertainSubmission(false);
      setSubmissionCheckFailed(false);
    }
    return results;
  };
  const checkSubmissionStatus = async () => {
    if (submissionCheckGuard.current) return;
    submissionCheckGuard.current = true;
    const generation = submissionFeedbackGeneration.current;
    setCheckingSubmission(true);
    setSubmissionCheckFailed(false);
    try {
      const results = await refreshRequests();
      if (generation === submissionFeedbackGeneration.current) {
        setSubmissionCheckFailed(results.some((result) => result === false));
      }
    } catch {
      if (generation === submissionFeedbackGeneration.current) {
        setSubmissionCheckFailed(true);
      }
    } finally {
      submissionCheckGuard.current = false;
      setCheckingSubmission(false);
    }
  };
  const latestRequest = latestPaymentRequest(
    game.pendingRecharges ?? [],
    game.rechargeHistory ?? [],
    submittedRequest,
  );

  const paymentClosed = serviceStatus?.open === false;
  const serviceStatusKnown = serviceStatus !== null;
  const isFormDisabled =
    loading || !game.user || hasPendingRecharge || !serviceStatusKnown || paymentClosed || undefined;

  return (
    <section className="wallet-page" data-wallet-design="v2" data-wallet-page="deposit">
      {review && (
        <PaymentReview
          data={review}
          busy={loading}
          t={t}
          error={submissionError}
          onClose={() => {
            if (!submitting.current) setReview(null);
          }}
          onConfirm={() => void submitRequest()}
        />
      )}
      {toast && (
        <SubmissionNotice
          type={toast.type}
          title={t(
            toast.titleKey ?? (toast.type === "success" ? "success" : "failed"),
          )}
          message={toast.message}
          closeLabel={t("notice_close")}
          onClose={() => setToast(null)}
        />
      )}
      {receipt && (
        <PaymentReceipt
          data={receipt}
          t={t}
          onClose={() => {
            setReceipt(null);
            requestAnimationFrame(() =>
              document
                .getElementById("wallet-latest-request")
                ?.focus({ preventScroll: true }),
            );
          }}
          onCheck={async () => {
            const results = await refreshRequests();
            if (results.some((result) => result === false)) return false;
            setReceipt(null);
            requestAnimationFrame(() => {
              const card = document.getElementById("wallet-latest-request");
              if (card) {
                const details = card.querySelector("details");
                if (details) details.open = true;
                card.focus({ preventScroll: true });
                card.scrollIntoView({ behavior: "smooth", block: "start" });
              }
            });
          }}
        />
      )}
      <WalletHeader
        navigation={<WalletServiceNavigation t={t}/>}
        title={t("recharge")}
        icon={<PaymentIcon direction="in" />}
        label={t("current_balance")}
        balance={
          game.user
            ? `${wholeKyat(game.user.balance)} ${t("currency_short")}`
            : undefined
        }
      />
      <div className="wallet-body">
        <PaymentClosingNotice status={serviceStatus} kind="deposit" />
        {!hasPendingRecharge && serviceStatusKnown && !paymentClosed && <PaymentSteps t={t} />}
        {uncertainSubmission && !receipt && (
          <div
            role="status"
            className="wallet-alert"
            data-wallet-submission-status="uncertain"
            aria-busy={checkingSubmission}
          >
            <span>{t("wallet_uncertain_status")}</span>{" "}
            <button
              type="button"
              data-wallet-submission-check
              disabled={checkingSubmission}
              onClick={() => void checkSubmissionStatus()}
            >
              {t(checkingSubmission ? "wallet_checking_status" : "wallet_check_status")}
            </button>
            {submissionCheckFailed && (
              <p role="alert" data-wallet-submission-check-failed>{t("wallet_status_failed")}</p>
            )}
          </div>
        )}
        {submissionError && (
          <div role="alert" className="wallet-alert error">
            {submissionError}
            <button type="button" onClick={() => void refreshRequests()}>
              {t("wallet_check_status")}
            </button>
          </div>
        )}
        <div className="wallet-layout">
          {!hasPendingRecharge && serviceStatusKnown && !paymentClosed && <div className="wallet-side">
            <WalletMethods
              method={method}
              onChange={setMethod}
              disabled={isFormDisabled}
              t={t}
            />
            {recipientLoading && (
              <p role="status" className="wallet-note">
                {t("deposit_recipient_loading")}
              </p>
            )}
            {!paymentClosed &&
              !hasPendingRecharge &&
              (recipientError || recipientExpired) && (
                <div role="alert" className="wallet-alert">
                  <p>
                    {t(
                      recipientExpired
                        ? "deposit_recipient_expired"
                        : "deposit_recipient_unavailable",
                    )}
                  </p>
                  <button
                    type="button"
                    disabled={
                      recipientExpired && !!formData.transactionId.trim()
                    }
                    onClick={() => setRecipientRetry((n) => n + 1)}
                  >
                    {t("deposit_recipient_retry")}
                  </button>
                  <a href="/customer-service">{t("customer_service")}</a>
                </div>
              )}
            {!recipientLoading && !paymentClosed && phoneOptions.length > 0 && (
              <WalletRecipient
                nameLabel={t("wallet_receiver_name")}
                title={t("receive_account")}
                name={accountName}
                phone={phoneOptions[0]}
                copyLabel={t("copy")}
                onCopy={async () => {
                  try {
                    await navigator.clipboard.writeText(phoneOptions[0]);
                    setToast({ type: "success", message: t("copied") });
                  } catch {
                    setToast({
                      type: "error",
                      message: t("wallet_copy_failed"),
                    });
                  }
                }}
              />
            )}
            {!paymentClosed && !hasPendingRecharge && recipient && (
              <p className="wallet-note">{t("transfer_first_note")}</p>
            )}

          </div>}
          <div className="wallet-form-card">
            {hasPendingRecharge&&latestRequest?<PaymentRequestStatus request={latestRequest} t={t} onRefresh={refreshRequests}/>:!serviceStatusKnown||paymentClosed?<PaymentClosedNotice status={serviceStatus} kind="deposit" onRefresh={game.refreshPaymentStatus}/>:<>
            <h2>{t("wallet_deposit_form")}</h2>
            <form
              id="recharge-form"
              noValidate
              aria-label={t("recharge")}
              onSubmit={(event) => {
                event.preventDefault();
                void handleSubmit();
              }}
            >
              <WalletField
                id="recharge-amount"
                label={<span className="wallet-amount-label"><span>{t("recharge_amount")}</span><small>{t("wallet_minimum")}</small></span>}
                icon={<CoinIcon />}
                error={errors.amount}
              >
                <input
                  id="recharge-amount"
                  name="amount"
                  inputMode="numeric"
                  lang="en"
                  dir="ltr"
                  autoComplete="off"
                  aria-invalid={!!errors.amount}
                  aria-describedby={
                    errors.amount ? "recharge-amount-error" : undefined
                  }
                  value={formData.amount}
                  onChange={handleInputChange}
                  disabled={isFormDisabled}
                  placeholder={t("amount_placeholder")}
                />
              </WalletField>
              <div className="wallet-amount-chips">
                {[5000, 10000, 20000].map((amount) => (
                  <button
                    key={amount}
                    type="button"
                    disabled={isFormDisabled}
                    onClick={() => {
                      setFormData((previous) => ({
                        ...previous,
                        amount: String(amount),
                      }));
                      setErrors((previous) => ({
                        ...previous,
                        amount: undefined,
                      }));
                    }}
                  >
                    {amount.toLocaleString("en-US")}
                  </button>
                ))}
              </div>

              <div className="wallet-fields-row">
                <WalletField
                  id="recharge-accountHolderName"
                  label={t("wallet_sender_name")}
                  icon={<UserIcon />}
                  error={errors.accountHolderName}
                >
                  <input
                    id="recharge-accountHolderName"
                    name="accountHolderName"
                    autoComplete="name"
                    aria-invalid={!!errors.accountHolderName}
                    aria-describedby={
                      errors.accountHolderName
                        ? "recharge-accountHolderName-error"
                        : undefined
                    }
                    value={formData.accountHolderName}
                    onChange={handleInputChange}
                    disabled={isFormDisabled}
                    placeholder={t("account_name_placeholder")}
                  />
                </WalletField>
                <WalletField
                  id="recharge-phoneNumber"
                  label={t("your_phone_number")}
                  icon={<PhoneIcon />}
                  error={errors.phoneNumber}
                >
                  <input
                    id="recharge-phoneNumber"
                    name="phoneNumber"
                    type="tel"
                    inputMode="numeric"
                    lang="en"
                    dir="ltr"
                    autoComplete="tel"
                    aria-invalid={!!errors.phoneNumber}
                    aria-describedby={
                      errors.phoneNumber
                        ? "recharge-phoneNumber-error"
                        : undefined
                    }
                    value={formData.phoneNumber}
                    onCompositionEnd={event => {
                      const phoneNumber = normalizePaymentPhone(event.currentTarget.value);
                      setFormData(previous => ({...previous, phoneNumber}));
                    }}
                    onChange={handleInputChange}
                    disabled={isFormDisabled}
                    placeholder="09xxxxxxxx"
                  />
                </WalletField>
              </div>
              {recentPhones.length > 0 && (
                <details className="wallet-recent">
                  <summary>{t("wallet_saved_phones")}</summary>
                  <div>
                    {recentPhones.map((phone) => (
                      <button
                        key={phone}
                        type="button"
                        disabled={isFormDisabled}
                        onClick={() => {
                          setFormData((previous) => ({
                            ...previous,
                            phoneNumber: normalizePaymentPhone(phone),
                          }));
                          setErrors((previous) => ({
                            ...previous,
                            phoneNumber: undefined,
                          }));
                        }}
                      >
                        {phone}
                      </button>
                    ))}
                  </div>
                </details>
              )}
              <WalletField
                id="recharge-transactionId"
                label={t("transaction_id_label")}
                icon={<HashIcon />}
                error={errors.transactionId}
                help={t("wallet_tx_example")}
              >
                <input
                  id="recharge-transactionId"
                  name="transactionId"
                  inputMode="numeric"
                  lang="en"
                  dir="ltr"
                  autoComplete="off"
                  maxLength={5}
                  aria-invalid={!!errors.transactionId}
                  aria-describedby={
                    errors.transactionId
                      ? "recharge-transactionId-error"
                      : undefined
                  }
                  value={formData.transactionId}
                  onChange={handleInputChange}
                  disabled={isFormDisabled}
                  placeholder={t("transaction_id_placeholder")}
                  onPaste={(event) => {
                    const digits = normalizePaymentDigits(
                      event.clipboardData.getData("text"),
                    ).replace(/\s/g, "");
                    if (/^\d{5,}$/.test(digits)) {
                      event.preventDefault();
                      setFormData((previous) => ({
                        ...previous,
                        transactionId: digits.slice(-5),
                      }));
                      setErrors((previous) => ({
                        ...previous,
                        transactionId: undefined,
                      }));
                    }
                  }}
                />
              </WalletField>
              <div className="wallet-submit">
                <button
                  type="submit"
                  disabled={
                    isFormDisabled ||
                    recipientLoading ||
                    !recipient ||
                    recipientExpired
                  }
                >
                  {t(
                    loading
                      ? "submitting"
                      : !game.user
                        ? "please_login"
                        : hasPendingRecharge
                          ? "has_pending_recharge"
                          : "wallet_review_button",
                  )}
                </button>
              </div>
            </form>
            </>}
          </div>
        </div>
        <details ref={guideRef} tabIndex={-1} id="transaction-number-help" className="wallet-disclosure scroll-mt-20" data-wallet-help>
          <summary>{t("wallet_help_label")}</summary>
          <div className="wallet-disclosure-content">
            <TransactionNumberGuide method={method} t={t}/>
            {!isFormDisabled&&<button type="button" data-transaction-guide-fill onClick={()=>{
              const input=document.getElementById('recharge-transactionId');
              if(input){if(guideRef.current)guideRef.current.open=false;input.scrollIntoView({block:'center'});input.focus({preventScroll:true})}
            }}>{t('tx_guide_fill_action')}</button>}
            <p>{t("account_name_note")}</p>
            <p>{t("phone_number_note")}</p>
            <p>
              {t("amount_note")} · {t("wallet_minimum")}
            </p>
          </div>
        </details>
        <div className="wallet-bottom-utilities">
        <WalletHistory
          rows={game.rechargeHistory ?? []}
          title={t("previous_recharges")}
          t={t}
        />
        <WalletSupportLink t={t}/>
        </div>
      </div>
    </section>
  );
};

export default RechargePage;
