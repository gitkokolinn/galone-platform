import {wholeKyat} from '../i18n';
import {paymentServiceStatus} from "../utils/api";
import { withdrawalReasons } from "../utils/withdrawReasons";
import WithdrawStatus from "../components/withdrawStatus";
import PaymentReceipt, {
  type PaymentReceiptData,
} from "../components/paymentReceipt";
import {
  WalletHeader,
  WalletMethods,
  WalletField,
  WalletHistory,
} from "../components/walletUI";
import PaymentIcon from "../components/paymentIcon";
import SubmissionNotice from "../components/submissionNotice";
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
import { apiErrorText } from "../utils/api";
import PaymentClosedNotice from "../components/paymentClosedNotice";
import { useState, useEffect, useRef } from "react";
import { useOutletContext } from "react-router-dom";

const API_BASE = TEST_API_BASE;

type Method = "kpay" | "wave";
type ToastType = "success" | "error";
type Tab = "balance" | "commission";

interface WithdrawFormData {
  accountHolderName: string;
  phoneNumber: string;
  amount: string;
}

interface CommissionFormData {
  accountHolderName: string;
  phoneNumber: string;
}

interface FormErrors {
  accountHolderName?: string;
  phoneNumber?: string;
  amount?: string;
}

interface CommissionFormErrors {
  accountHolderName?: string;
  phoneNumber?: string;
}

interface Toast {
  titleKey?: string;
  type: ToastType;
  message: string;
}

interface WithdrawEligibility {
  canWithdraw: boolean;
  minRechargeHistoryMet: boolean;
  wageringRequirementMet: boolean;
  totalWagered: number;
  lastRechargeAmount: number;
  requiredWagering: number;
  wageringProgress: number;
  // from the server (1x turnover rules)
  reasons?: string[];
  messages?: Record<string, any>;
  message?: any;
  turnover?: {
    required: number;
    done: number;
    remaining: number;
    met: boolean;
  };
  remainingTurnover?: number;
  hasUnsettledBet?: boolean;
  unsettledBets?: number;
  paymentOpen?: boolean;
  hasPendingWithdraw?: boolean;
  withdrawableAmount?: number;
  heldAmount?: number;
}

interface OutletContext {
  game: ReturnType<typeof import("../hooks/useGame").useGame>;
}

const DEFAULT_ELIGIBILITY: WithdrawEligibility = {
  canWithdraw: false,
  minRechargeHistoryMet: false,
  wageringRequirementMet: false,
  totalWagered: 0,
  lastRechargeAmount: 0,
  requiredWagering: 0,
  wageringProgress: 0,
};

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

const WithdrawPage = () => {
  const { game } = useOutletContext<OutletContext>();
  const serviceStatus = paymentServiceStatus(game.paymentStatus, "withdraw");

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

  const [activeTab, setActiveTab] = useState<Tab>("balance");
  const [method, setMethod] = useState<Method>("kpay");
  const [loading, setLoading] = useState(false);
  const [review, setReview] = useState<PaymentReviewData | null>(null);
  const [receipt, setReceipt] = useState<PaymentReceiptData | null>(null);
  const [receiptTab, setReceiptTab] = useState<Tab>("balance");
  // An unsubmitted review cannot remain actionable after service closes.
  // Keep in-flight acknowledgements and drafts intact.
  useEffect(() => {
    if (serviceStatus?.open === false && !loading) setReview(null);
  }, [serviceStatus?.open, loading]);
  const [submissionError, setSubmissionError] = useState("");
  const [uncertainSubmissions, setUncertainSubmissions] = useState<Partial<Record<Tab, boolean>>>({});
  const [checkingSubmission, setCheckingSubmission] = useState<Tab | null>(null);
  const [submissionCheckFailures, setSubmissionCheckFailures] = useState<Partial<Record<Tab, boolean>>>({});
  const submissionCheckGuard = useRef(false);
  const submissionFeedbackGeneration = useRef<Record<Tab, number>>({ balance: 0, commission: 0 });
  const submitting = useRef(false);
  const [submittedRequest, setSubmittedRequest] = useState<{
    kind: Tab;
    request: PaymentRequestView;
  } | null>(null);
  const [eligibilityError, setEligibilityError] = useState(false);

  const [toast, setToast] = useState<Toast | null>(null);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(
      () => setToast(null),
      toast.type === "error" ? 6000 : 5000,
    );
    return () => clearTimeout(timer);
  }, [toast]);

  const [hasPendingWithdrawal, setHasPendingWithdrawal] = useState(false);
  const [hasPendingCommission, setHasPendingCommission] = useState(false);

  useEffect(() => {
    for (const kind of ["balance", "commission"] as const) {
      const pending = kind === "balance" ? game.pendingWithdrawals : game.pendingCommissionWithdrawals;
      if (uncertainSubmissions[kind] && pending?.length) {
        submissionFeedbackGeneration.current[kind] += 1;
        setUncertainSubmissions((previous) => ({ ...previous, [kind]: false }));
        setSubmissionCheckFailures((previous) => ({ ...previous, [kind]: false }));
      }
    }
  }, [uncertainSubmissions, game.pendingWithdrawals, game.pendingCommissionWithdrawals]);

  const [eligibility, setEligibility] =
    useState<WithdrawEligibility>(DEFAULT_ELIGIBILITY);
  const [eligibilityLoading, setEligibilityLoading] = useState(true);

  const [formData, setFormData] = useState<WithdrawFormData>({
    accountHolderName: "",
    phoneNumber: "",
    amount: "",
  });

  const [commissionFormData, setCommissionFormData] =
    useState<CommissionFormData>({
      accountHolderName: "",
      phoneNumber: "",
    });

  const [errors, setErrors] = useState<FormErrors>({});
  const [commissionErrors, setCommissionErrors] =
    useState<CommissionFormErrors>({});

  const eligibilityGeneration = useRef(0);
  useEffect(() => () => { eligibilityGeneration.current += 1; }, []);
  const fetchEligibility = async () => {
    if (!game.user?.user_id) return;
    const generation = ++eligibilityGeneration.current;
    setEligibilityLoading(true);
    setEligibilityError(false);
    try {
      const token = localStorage.getItem("token");
      const res = await fetch(
        `${API_BASE}/withdraw/eligibility/${game.user.user_id}`,
        {
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          credentials: "include",
          signal: AbortSignal.timeout(12000),
        },
      );
      if (!res.ok) throw new Error("Failed to fetch eligibility");
      const raw: any = await res.json();
      if (generation !== eligibilityGeneration.current) return false;
      const turnover = raw.turnover ?? {
        required: raw.requiredWagering ?? 0,
        done: raw.totalWagered ?? 0,
        remaining: Math.max(
          0,
          Number(raw.requiredWagering ?? 0) - Number(raw.totalWagered ?? 0),
        ),
        met: !!raw.wageringRequirementMet,
      };
      const data: WithdrawEligibility = {
        ...raw,
        canWithdraw: !!(raw.canWithdraw ?? raw.can_withdraw),
        turnover,
        minRechargeHistoryMet: raw.minRechargeHistoryMet ?? true,
        wageringRequirementMet: turnover.met,
        totalWagered: turnover.done,
        requiredWagering: turnover.required,
        lastRechargeAmount: raw.lastRechargeAmount ?? 0,
        wageringProgress:
          turnover.required > 0
            ? Math.min((turnover.done / turnover.required) * 100, 100)
            : 0,
      };
      setEligibility(data);
      return true;
    } catch (err) {
      if (generation !== eligibilityGeneration.current) return false;
      setEligibilityError(true);
      console.error("Eligibility fetch failed:", err);
      return false;
    } finally {
      if (generation === eligibilityGeneration.current) setEligibilityLoading(false);
    }
  };

  useEffect(() => {
    if (game.user?.user_id) {
      fetchEligibility();
    }
  }, [game.user?.user_id, game.walletTick, serviceStatus?.open]);

  const paymentClosed = serviceStatus?.open === false;
  const serviceStatusKnown = serviceStatus !== null;

  const recentBalancePhones: string[] = Array.from(
    new Set(
      [...(game.withdrawHistory ?? [])]
        .sort(
          (a, b) =>
            new Date(b.created_at ?? 0).getTime() -
            new Date(a.created_at ?? 0).getTime(),
        )
        .map((w) => normalizePaymentPhone(w.acc_number))
        .filter(Boolean),
    ),
  ).slice(0, 3);

  const recentCommissionPhones: string[] = Array.from(
    new Set(
      [...(game.commissionWithdrawHistory ?? [])]
        .sort(
          (a, b) =>
            new Date(b.created_at ?? 0).getTime() -
            new Date(a.created_at ?? 0).getTime(),
        )
        .map((w) => normalizePaymentPhone(w.acc_number))
        .filter(Boolean),
    ),
  ).slice(0, 3);

  const recentPhones =
    activeTab === "balance" ? recentBalancePhones : recentCommissionPhones;

  useEffect(() => {
    if (game.pendingWithdrawals && game.pendingWithdrawals.length > 0) {
      setHasPendingWithdrawal(true);
    } else {
      setHasPendingWithdrawal(false);
    }
  }, [game.pendingWithdrawals]);

  useEffect(() => {
    if (
      game.pendingCommissionWithdrawals &&
      game.pendingCommissionWithdrawals.length > 0
    ) {
      setHasPendingCommission(true);
    } else {
      setHasPendingCommission(false);
    }
  }, [game.pendingCommissionWithdrawals]);

  useEffect(() => {
    if (game.user) {
      game.refreshPendingWithdrawals();
      game.refreshPendingCommissionWithdrawals();
      game.refreshWithdrawHistory();
      game.refreshCommissionWithdrawHistory();
    }
  }, [game.user]);

  useEffect(() => {
    setFormData({ accountHolderName: "", phoneNumber: "", amount: "" });
    setCommissionFormData({ accountHolderName: "", phoneNumber: "" });
    setErrors({});
    setCommissionErrors({});
  }, [activeTab]);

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

  const handleCommissionInputChange = (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const { name, value } = e.target;
    const normalized = name === "phoneNumber" && !(e.nativeEvent as InputEvent).isComposing
      ? normalizePaymentPhone(value) : value;
    setCommissionFormData((prev) => ({ ...prev, [name]: normalized }));
    if (commissionErrors[name as keyof CommissionFormErrors]) {
      setCommissionErrors((prev) => ({ ...prev, [name]: undefined }));
    }
  };

  const applyRecentPhone = (phone: string) => {
    if (activeTab === "balance") {
      setFormData((prev) => ({ ...prev, phoneNumber: normalizePaymentPhone(phone) }));
      setErrors((prev) => ({ ...prev, phoneNumber: undefined }));
    } else {
      setCommissionFormData((prev) => ({ ...prev, phoneNumber: normalizePaymentPhone(phone) }));
      setCommissionErrors((prev) => ({ ...prev, phoneNumber: undefined }));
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

    const amount = parseInt(formData.amount);
    if (
      !formData.amount.trim() ||
      !/^[0-9]+$/.test(formData.amount.trim()) ||
      !Number.isSafeInteger(Number(formData.amount))
    ) {
      newErrors.amount = t("error_amount_invalid");
      isValid = false;
    } else if (amount < 5000) {
      newErrors.amount = t("error_amount_min_withdraw");
      isValid = false;
    } else if (game.user && amount > game.user.balance) {
      newErrors.amount = t("error_insufficient_balance");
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
        document.getElementById("withdraw-" + firstInvalid)?.focus(),
      );
    }
    return isValid;
  };

  const validateCommissionForm = (): boolean => {
    const newErrors: CommissionFormErrors = {};
    let isValid = true;

    if (!commissionFormData.accountHolderName.trim()) {
      newErrors.accountHolderName = t("error_name_required");
      isValid = false;
    } else if (commissionFormData.accountHolderName.trim().length < 2) {
      newErrors.accountHolderName = t("error_name_min");
      isValid = false;
    }

    if (!commissionFormData.phoneNumber.trim()) {
      newErrors.phoneNumber = t("error_phone_required");
      isValid = false;
    } else if (!validPaymentPhone(commissionFormData.phoneNumber)) {
      newErrors.phoneNumber = t("error_phone_invalid");
      isValid = false;
    }

    if (game.user && (game.user.commission_balance ?? 0) < 1000) {
      newErrors.accountHolderName =
        newErrors.accountHolderName || t("error_commission_insufficient");
      isValid = false;
    }

    setCommissionErrors(newErrors);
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
        document.getElementById("withdraw-" + firstInvalid)?.focus(),
      );
    }
    return isValid;
  };

  const submitRequest = async () => {
    if (submitting.current || loading || !review || !game.user) return;
    if (
      (activeTab === "balance" && hasPendingWithdrawal) ||
      (activeTab === "commission" && hasPendingCommission)
    ) {
      setSubmissionError(t("wallet_block_pending"));
      return;
    }
    if (paymentClosed) {
      setSubmissionError(t("wallet_block_service"));
      return;
    }
    if (
      activeTab === "balance" &&
      (eligibilityLoading || eligibilityError || !eligibility.canWithdraw)
    ) {
      setSubmissionError(
        eligibilityLoading
          ? t("wallet_checking_status")
          : eligibilityError
            ? t("wallet_eligibility_failed")
            : withdrawalReasons({
                data: eligibility,
                closed: paymentClosed,
                pending: hasPendingWithdrawal,
                balance: game.user.balance,
                t,
                language,
              }).join("\n") || t("conditions_not_met"),
      );
      return;
    }

    submitting.current = true;
    setSubmissionError("");
    setReceiptTab(activeTab);

    setLoading(true);
    try {
      if (activeTab === "balance") {
        const result = await game.createWithdrawRequest({
          amount: review.amount,
          method: review.method,
          acc_name: review.name,
          acc_number: review.phone,
        });
        const request = {
          id: result.withdraw_id,
          amount: review.amount,
          method: review.method,
          status: "pending",
          acc_name: review.name,
          acc_number: review.phone,
          created_at: new Date().toISOString(),
        };
        setSubmittedRequest({ kind: "balance", request });
        setHasPendingWithdrawal(true);
        setReview(null);
        void game.refreshPendingWithdrawals();
        void game.refreshWithdrawHistory();
        setReceipt({
          type: "success",
          request,
          heldAmount: Number(result.held_amount || 0),
        });
        setUncertainSubmissions((previous) => ({ ...previous, balance: false }));
        setSubmissionCheckFailures((previous) => ({ ...previous, balance: false }));
        game.refreshBalance();
        setFormData({ accountHolderName: "", phoneNumber: "", amount: "" });
        setErrors({});
        fetchEligibility();
      } else {
        const amount = review.amount;
        const result = await game.createCommissionWithdrawRequest({
          amount,
          method: review.method,
          acc_name: review.name,
          acc_number: review.phone,
        });
        const request = {
          id: result.withdraw_id,
          amount,
          method: review.method,
          status: "pending",
          acc_name: review.name,
          acc_number: review.phone,
          created_at: new Date().toISOString(),
        };
        setSubmittedRequest({ kind: "commission", request });
        setReceipt({ type: "success", request });
        setUncertainSubmissions((previous) => ({ ...previous, commission: false }));
        setSubmissionCheckFailures((previous) => ({ ...previous, commission: false }));
        setHasPendingCommission(true);
        setReview(null);
        void game.refreshPendingCommissionWithdrawals();
        void game.refreshCommissionWithdrawHistory();
        setCommissionFormData({ accountHolderName: "", phoneNumber: "" });
        setCommissionErrors({});
      }
    } catch (error: any) {
      const msg = apiErrorText(error, t("error_default"));
      setReview(null);
      const uncertain = !!(error?.request && !error?.response);
      submissionFeedbackGeneration.current[activeTab] += 1;
      if (uncertain) {
        setUncertainSubmissions((previous) => ({ ...previous, [activeTab]: true }));
      }
      setSubmissionCheckFailures((previous) => ({ ...previous, [activeTab]: false }));
      setSubmissionError(uncertain ? "" : msg);
      setReceipt({
        type: "error",
        uncertain,
        message:
          error?.request && !error?.response
            ? t("wallet_uncertain_submit")
            : msg,
      });
      if (error?.response?.data?.code === "payment_closed") void game.refreshPaymentStatus();
      if (activeTab === "balance") fetchEligibility(); // gate may have changed (bet settled, payment closed...)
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
      paymentClosed ||
      (activeTab === "balance" &&
        (hasPendingWithdrawal ||
          paymentClosed ||
          eligibilityLoading ||
          eligibilityError ||
          !eligibility.canWithdraw)) ||
      (activeTab === "commission" && hasPendingCommission)
    )
      return;
    if (activeTab === "balance" ? !validateForm() : !validateCommissionForm())
      return;
    const form = activeTab === "balance" ? formData : commissionFormData;
    setSubmissionError("");
    setToast(null);
    setReview({
      kind: activeTab === "balance" ? "withdraw" : "commission",
      amount:
        activeTab === "balance"
          ? Number(formData.amount)
          : (game.user.commission_balance ?? 0),
      method,
      name: form.accountHolderName.trim(),
      phone: normalizePaymentPhone(form.phoneNumber),
    });
  };
  const refreshRequests = async (kind: Tab = activeTab) => {
    const generation = submissionFeedbackGeneration.current[kind];
    const results = await Promise.all(
      kind === "balance"
        ? [
            game.refreshPendingWithdrawals(),
            game.refreshWithdrawHistory(),
            fetchEligibility(),
            game.refreshBalance(),
          ]
        : [
            game.refreshPendingCommissionWithdrawals(),
            game.refreshCommissionWithdrawHistory(),
            game.refreshBalance(),
          ],
    );
    if (
      !results.some((result) => result === false) &&
      generation === submissionFeedbackGeneration.current[kind]
    ) {
      setUncertainSubmissions((previous) => ({ ...previous, [kind]: false }));
      setSubmissionCheckFailures((previous) => ({ ...previous, [kind]: false }));
    }
    return results;
  };
  const checkSubmissionStatus = async () => {
    if (submissionCheckGuard.current) return;
    submissionCheckGuard.current = true;
    const kind = activeTab;
    const generation = submissionFeedbackGeneration.current[kind];
    setCheckingSubmission(kind);
    setSubmissionCheckFailures((previous) => ({ ...previous, [kind]: false }));
    try {
      const results = await refreshRequests(kind);
      if (generation === submissionFeedbackGeneration.current[kind]) {
        setSubmissionCheckFailures((previous) => ({ ...previous, [kind]: results.some((result) => result === false) }));
      }
    } catch {
      if (generation === submissionFeedbackGeneration.current[kind]) {
        setSubmissionCheckFailures((previous) => ({ ...previous, [kind]: true }));
      }
    } finally {
      submissionCheckGuard.current = false;
      setCheckingSubmission(null);
    }
  };
  const latestRequest = latestPaymentRequest(
    activeTab === "balance"
      ? (game.pendingWithdrawals ?? [])
      : (game.pendingCommissionWithdrawals ?? []),
    activeTab === "balance"
      ? (game.withdrawHistory ?? [])
      : (game.commissionWithdrawHistory ?? []),
    submittedRequest?.kind === activeTab ? submittedRequest.request : null,
  );

  const isPending =
    activeTab === "balance" ? hasPendingWithdrawal : hasPendingCommission;
  const isEligibilityBlocked =
    activeTab === "balance" &&
    (eligibilityLoading || eligibilityError || !eligibility.canWithdraw);

  const isFormDisabled = loading || !game.user || isPending;
  const isBalanceTooLow =
    Number(
      activeTab === "balance"
        ? (game.user?.balance ?? 0)
        : (game.user?.commission_balance ?? 0),
    ) < 5000;
  const isSubmitDisabled =
    isFormDisabled || isEligibilityBlocked || !serviceStatusKnown || paymentClosed || isBalanceTooLow;

  const showBlocked = !!((activeTab === "balance" && (eligibilityError || !eligibility.canWithdraw)) || paymentClosed || isBalanceTooLow);
  const withdrawalStatus = (<WithdrawStatus
              data={activeTab === "balance" ? eligibility : undefined}
              checking={activeTab === "balance" && eligibilityLoading}
              failed={activeTab === "balance" && eligibilityError}
              closed={paymentClosed}
              pending={isPending}
              commission={activeTab === "commission"}
              balance={Number(
                activeTab === "balance"
                  ? (game.user?.balance ?? 0)
                  : (game.user?.commission_balance ?? 0),
              )}
              available={Number(
                activeTab === "balance"
                  ? (eligibility.withdrawableAmount ?? 0)
                  : (game.user?.commission_balance ?? 0),
              )}
              held={eligibility.heldAmount ?? game.user?.withdraw_hold ?? 0}
              onRefresh={() => void fetchEligibility()}
              t={t}
              language={language}
            />);

  const RequirementRow = ({
    met,
    label,
    detail,
  }: {
    met: boolean;
    label: string;
    detail?: string;
  }) => (
    <div
      className={`flex items-start gap-3 py-2.5 border-b border-white/5 last:border-0`}
    >
      <div
        className={`mt-0.5 flex-shrink-0 w-5 h-5 rounded-full flex items-center justify-center text-xs font-black
          ${met ? "bg-[var(--casino-green)] text-black" : "bg-white/10 text-white/30"}`}
      >
        {met ? "✓" : "✗"}
      </div>
      <div className="flex-1 min-w-0">
        <p
          className={`text-xs font-bold ${met ? "text-white" : "text-white/50"}`}
        >
          {label}
        </p>
        {detail && (
          <p
            className={`text-[11px] mt-0.5 ${met ? "text-white/60" : "text-white/30"}`}
          >
            {detail}
          </p>
        )}
      </div>
    </div>
  );

  const currentForm = activeTab === "balance" ? formData : commissionFormData;
  const currentErrors = activeTab === "balance" ? errors : commissionErrors;
  const updateForm =
    activeTab === "balance" ? handleInputChange : handleCommissionInputChange;
  return (
    <section className="wallet-page" data-wallet-page="withdraw">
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
            const results = await refreshRequests(receiptTab);
            if (results.some((result) => result === false)) return false;
            setActiveTab(receiptTab);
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
        title={t("withdraw")}
        icon={<PaymentIcon direction="out" />}
        label={t(activeTab === "balance" ? "balance" : "commission")}
        balance={
          game.user
            ? `${wholeKyat(activeTab === "balance" ? game.user.balance : game.user.commission_balance)} ${t("currency_short")}`
            : undefined
        }
      />
      <div className="wallet-body">
        <div className="wallet-tabs" role="group" aria-label={t("withdraw")}>
          <button
            type="button"
            aria-pressed={activeTab === "balance"}
            onClick={() => setActiveTab("balance")}
          >
            {t("balance_withdraw")}
          </button>
          <button
            type="button"
            aria-pressed={activeTab === "commission"}
            onClick={() => setActiveTab("commission")}
          >
            {t("commission_withdraw")}
          </button>
        </div>
        {uncertainSubmissions[activeTab] && !receipt && (
          <div
            role="status"
            className="wallet-alert"
            data-wallet-submission-status="uncertain"
            data-wallet-submission-service={activeTab}
            aria-busy={checkingSubmission === activeTab}
          >
            <span>{t("wallet_uncertain_status")}</span>{" "}
            <button
              type="button"
              data-wallet-submission-check
              disabled={checkingSubmission !== null}
              onClick={() => void checkSubmissionStatus()}
            >
              {t(checkingSubmission === activeTab ? "wallet_checking_status" : "wallet_check_status")}
            </button>
            {submissionCheckFailures[activeTab] && (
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
          {!isPending && serviceStatusKnown && !showBlocked && <div className="wallet-side">
            {withdrawalStatus}
            <WalletMethods
              method={method}
              onChange={setMethod}
              disabled={isFormDisabled}
              t={t}
            />
            {activeTab === "balance" && (
              <details className="wallet-disclosure" data-wallet-conditions>
                <summary>{t("wallet_conditions_details")}</summary>
                <div className="wallet-disclosure-content">
                  <div className="wallet-condition-list">
                    <RequirementRow
                      met={!!eligibility.turnover?.met}
                      label={
                        eligibility.turnover?.met
                          ? t("turnover_met")
                          : t("turnover_remaining").replace(
                              "{amount}",
                              (
                                eligibility.turnover?.remaining ??
                                eligibility.remainingTurnover ??
                                0
                              ).toLocaleString("en-US"),
                            )
                      }
                      detail={`${t("turnover_progress")}: ${(eligibility.turnover?.done ?? 0).toLocaleString("en-US")} / ${(eligibility.turnover?.required ?? 0).toLocaleString("en-US")} ${t("currency_short")}`}
                    />
                    <RequirementRow
                      met={!eligibility.hasUnsettledBet}
                      label={t(
                        eligibility.hasUnsettledBet
                          ? "bet_unsettled_block"
                          : "no_unsettled_bet",
                      )}
                    />
                    <RequirementRow
                      met={!paymentClosed}
                      label={t(
                        paymentClosed
                          ? "payment_closed_short"
                          : "payment_open_short",
                      )}
                    />
                  </div>
                  <div className="wallet-condition-progress">
                    <div
                      style={{
                        width: `${Math.min(100, Math.max(0, eligibility.wageringProgress))}%`,
                      }}
                    />
                  </div>
                  <p>
                    {t("completed")} {eligibility.wageringProgress.toFixed(1)}%
                  </p>
                  <p>{t("turnover_explained")}</p>
                  <button
                    type="button"
                    onClick={() => void fetchEligibility()}
                    className="min-h-11 text-[var(--gold)]"
                  >
                    {t("refresh")}
                  </button>
                </div>
              </details>
            )}
          </div>}
          <div className="wallet-form-card">
            {isPending&&latestRequest?<PaymentRequestStatus request={latestRequest} t={t} onRefresh={refreshRequests}/>:!serviceStatusKnown||paymentClosed?<PaymentClosedNotice status={serviceStatus} kind="withdraw" onRefresh={game.refreshPaymentStatus}/>:showBlocked?withdrawalStatus:<>
            <h2>{t("wallet_payout_form")}</h2>
            <form
              id="withdraw-form"
              noValidate
              aria-label={t("withdraw")}
              onSubmit={(event) => {
                event.preventDefault();
                void handleSubmit();
              }}
            >
              <div className="wallet-fields-row">
                <WalletField
                  id="withdraw-accountHolderName"
                  label={t("wallet_recipient_name")}
                  icon={<UserIcon />}
                  error={currentErrors.accountHolderName}
                >
                  <input
                    id="withdraw-accountHolderName"
                    name="accountHolderName"
                    autoComplete="name"
                    value={currentForm.accountHolderName}
                    aria-invalid={!!currentErrors.accountHolderName}
                    aria-describedby={
                      currentErrors.accountHolderName
                        ? "withdraw-accountHolderName-error"
                        : undefined
                    }
                    onChange={updateForm}
                    disabled={isFormDisabled}
                    placeholder={t("account_name_placeholder")}
                  />
                </WalletField>
                <WalletField
                  id="withdraw-phoneNumber"
                  label={t("your_phone_number")}
                  icon={<PhoneIcon />}
                  error={currentErrors.phoneNumber}
                >
                  <input
                    id="withdraw-phoneNumber"
                    name="phoneNumber"
                    type="tel"
                    inputMode="numeric"
                    lang="en"
                    dir="ltr"
                    autoComplete="tel"
                    value={currentForm.phoneNumber}
                    onCompositionEnd={event => {
                      const phoneNumber = normalizePaymentPhone(event.currentTarget.value);
                      if (activeTab === "balance") setFormData(previous => ({...previous, phoneNumber}));
                      else setCommissionFormData(previous => ({...previous, phoneNumber}));
                    }}
                    aria-invalid={!!currentErrors.phoneNumber}
                    aria-describedby={
                      currentErrors.phoneNumber
                        ? "withdraw-phoneNumber-error"
                        : undefined
                    }
                    onChange={updateForm}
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
                        onClick={() => applyRecentPhone(phone)}
                      >
                        {phone}
                      </button>
                    ))}
                  </div>
                </details>
              )}
              {activeTab === "balance" ? (
                <WalletField
                  id="withdraw-amount"
                  label={t("amount_label")}
                  icon={<CoinIcon />}
                  error={errors.amount}
                  help={t("amount_note_withdraw")}
                >
                  <input
                    id="withdraw-amount"
                    name="amount"
                    inputMode="numeric"
                    lang="en"
                    dir="ltr"
                    autoComplete="off"
                    value={formData.amount}
                    aria-invalid={!!errors.amount}
                    aria-describedby={
                      errors.amount ? "withdraw-amount-error" : undefined
                    }
                    onChange={handleInputChange}
                    disabled={isFormDisabled}
                    placeholder={t("amount_placeholder_withdraw")}
                  />
                </WalletField>
              ) : (
                <p className="wallet-note">
                  {t("rule_commission_full")} · {t("rule_commission_min")}
                </p>
              )}
              <div className="wallet-submit">
                <button type="submit" disabled={isSubmitDisabled}>
                  {t(
                    loading
                      ? "submitting"
                      : !game.user
                        ? "please_login"
                        : isPending
                          ? "has_pending"
                          : isEligibilityBlocked || isBalanceTooLow
                            ? "conditions_not_met"
                            : "wallet_review_button",
                  )}
                </button>
              </div>
            </form>
            </>}
          </div>
        </div>
        <details className="wallet-disclosure" data-wallet-help>
          <summary>{t("wallet_help_label")}</summary>
          <div className="wallet-disclosure-content">
            <h3>
              {t(
                activeTab === "balance" ? "withdraw_rules" : "commission_rules",
              )}
            </h3>
            {activeTab === "commission" && (
              <>
                <p>{t("commission_withdraw_desc")}</p>
                <p>{t("commission_settlement_note")}</p>
              </>
            )}
            <ul>
              {(activeTab === "balance"
                ? [
                    "rule_recharge_required",
                    "rule_min_withdraw",
                    "rule_wagering_required",
                    "rule_arrival_time",
                    "rule_name_match",
                  ]
                : [
                    "rule_commission_full",
                    "rule_commission_min",
                    "rule_arrival_time",
                    "rule_name_match",
                  ]
              ).map((key) => (
                <li key={key}>
                  {t(key)}
                  {key === "rule_wagering_required" && (
                    <>
                      {" "}
                      <strong>{t("twice_last_recharge")}</strong>
                    </>
                  )}
                </li>
              ))}
            </ul>
            <p>{t("phone_number_note")}</p>
            <p>{t("account_name_note")}</p>
          </div>
        </details>
        <WalletHistory
          rows={
            activeTab === "balance"
              ? (game.withdrawHistory ?? [])
              : (game.commissionWithdrawHistory ?? [])
          }
          title={t("previous_withdrawals")}
          t={t}
        />
      </div>
    </section>
  );
};

export default WithdrawPage;
