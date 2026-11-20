import PaymentIcon from "../components/paymentIcon";
import SubmissionNotice from "../components/submissionNotice";
import PaymentReview, {type PaymentReviewData} from '../components/paymentReview';
import PaymentRequestStatus, {latestPaymentRequest, type PaymentRequestView} from '../components/paymentRequestStatus';
import {normalizePaymentDigits} from '../utils/paymentInput';
import { formatDate as localizedDate } from '../i18n';
import { useLanguage, translate } from '../i18n';
import { TEST_API_BASE } from "../config";
import { pickText, statusText, apiErrorText } from "../utils/api";
import PaymentClosedNotice from "../components/paymentClosedNotice";
import { useState, useEffect, useRef } from "react";
import { useOutletContext } from "react-router-dom";


const KPAY_LOGO = "/kPay.jpg";
const WAVEPAY_LOGO = "/wavepay.png";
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
  turnover?: { required: number; done: number; remaining: number; met: boolean };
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
  <svg className="w-5 h-5 opacity-60" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="12" cy="8" r="4" stroke="currentColor" strokeWidth="1.5" />
    <path d="M4 20c0-4 3.582-7 8-7s8 3 8 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

const PhoneIcon = () => (
  <svg className="w-5 h-5 opacity-60" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="7" y="2" width="10" height="20" rx="2" stroke="currentColor" strokeWidth="1.5" />
    <circle cx="12" cy="18" r="1" fill="currentColor" opacity="0.6" />
    <line x1="9.5" y1="5.5" x2="14.5" y2="5.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

const CoinIcon = () => (
  <svg className="w-5 h-5 opacity-60" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.5" />
    <path d="M12 7v10M9.5 9.5C9.5 8.12 10.62 7 12 7s2.5 1.12 2.5 2.5S13.38 12 12 12s-2.5 1.12-2.5 2.5S10.62 17 12 17s2.5-1.12 2.5-2.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

const WithdrawPage = () => {
  const { game } = useOutletContext<OutletContext>();

  const [language] = useLanguage();
  useEffect(() => {
    setErrors(previous => Object.fromEntries(Object.keys(previous).map(key => [key, ""])) as typeof previous);
  }, [language]);

  const t = (key: string): string => {
    return translate(key, language);
  };

  const [activeTab, setActiveTab] = useState<Tab>("balance");
  const [method, setMethod] = useState<Method>("kpay");
  const [loading, setLoading] = useState(false);
  const [review,setReview]=useState<PaymentReviewData|null>(null);
  const [submissionError,setSubmissionError]=useState('');
  const submitting=useRef(false);
  const [submittedRequest,setSubmittedRequest]=useState<{kind:Tab;request:PaymentRequestView}|null>(null);
  const [eligibilityError,setEligibilityError]=useState(false);

  const [toast, setToast] = useState<Toast | null>(null);
  useEffect(()=>{if(!toast)return;const timer=window.setTimeout(()=>setToast(null),toast.type==='error'?6000:5000);return()=>clearTimeout(timer)},[toast]);

  const [hasPendingWithdrawal, setHasPendingWithdrawal] = useState(false);
  const [hasPendingCommission, setHasPendingCommission] = useState(false);

  const [eligibility, setEligibility] = useState<WithdrawEligibility>(DEFAULT_ELIGIBILITY);
  const [eligibilityLoading, setEligibilityLoading] = useState(false);

  const [formData, setFormData] = useState<WithdrawFormData>({
    accountHolderName: "",
    phoneNumber: "",
    amount: "",
  });

  const [commissionFormData, setCommissionFormData] = useState<CommissionFormData>({
    accountHolderName: "",
    phoneNumber: "",
  });

  const [errors, setErrors] = useState<FormErrors>({});
  const [commissionErrors, setCommissionErrors] = useState<CommissionFormErrors>({});

  const fetchEligibility = async () => {
    if (!game.user?.user_id) return;
    setEligibilityLoading(true);setEligibilityError(false);
    try {
      const token = localStorage.getItem("token");
      const res = await fetch(`${API_BASE}/withdraw/eligibility/${game.user.user_id}`, {
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to fetch eligibility");
      const raw: any = await res.json();
      const turnover = raw.turnover ?? { required: raw.requiredWagering ?? 0, done: raw.totalWagered ?? 0, remaining: 0, met: !!raw.wageringRequirementMet };
      const data: WithdrawEligibility = {
        ...raw,
        canWithdraw: !!(raw.canWithdraw ?? raw.can_withdraw),
        turnover,
        minRechargeHistoryMet: raw.minRechargeHistoryMet ?? true,
        wageringRequirementMet: turnover.met,
        totalWagered: turnover.done,
        requiredWagering: turnover.required,
        lastRechargeAmount: raw.lastRechargeAmount ?? 0,
        wageringProgress: turnover.required > 0 ? Math.min((turnover.done / turnover.required) * 100, 100) : 0,
      };
      setEligibility(data);return true;
    } catch (err) {
      setEligibilityError(true);console.error("Eligibility fetch failed:", err);return false;
    } finally {
      setEligibilityLoading(false);
    }
  };

  useEffect(() => {
    if (game.user?.user_id) {
      fetchEligibility();
    }
  }, [game.user?.user_id, game.walletTick]);

  const paymentClosed = game.paymentOpen === false;

  const recentBalancePhones: string[] = Array.from(
    new Set(
      [...(game.withdrawHistory ?? [])]
        .sort(
          (a, b) =>
            new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime()
        )
        .map((w) => w.acc_number)
        .filter(Boolean)
    )
  ).slice(0, 3);

  const recentCommissionPhones: string[] = Array.from(
    new Set(
      [...(game.commissionWithdrawHistory ?? [])]
        .sort(
          (a, b) =>
            new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime()
        )
        .map((w) => w.acc_number)
        .filter(Boolean)
    )
  ).slice(0, 3);

  const recentPhones = activeTab === "balance" ? recentBalancePhones : recentCommissionPhones;

  useEffect(() => {
    if (game.pendingWithdrawals && game.pendingWithdrawals.length > 0) {
      setHasPendingWithdrawal(true);
    } else {
      setHasPendingWithdrawal(false);
    }
  }, [game.pendingWithdrawals]);

  useEffect(() => {
    if (game.pendingCommissionWithdrawals && game.pendingCommissionWithdrawals.length > 0) {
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
    const normalized=name==='accountHolderName'?value:normalizePaymentDigits(value).replace(name==='amount'?/[,\s]/g:/[\s-]/g,'');
    setFormData((prev) => ({ ...prev, [name]: normalized }));
    if (errors[name as keyof FormErrors]) {
      setErrors((prev) => ({ ...prev, [name]: undefined }));
    }
  };

  const handleCommissionInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setCommissionFormData((prev) => ({ ...prev, [name]: name==='phoneNumber'?normalizePaymentDigits(value).replace(/[\s-]/g,''):value }));
    if (commissionErrors[name as keyof CommissionFormErrors]) {
      setCommissionErrors((prev) => ({ ...prev, [name]: undefined }));
    }
  };

  const applyRecentPhone = (phone: string) => {
    if (activeTab === "balance") {
      setFormData((prev) => ({ ...prev, phoneNumber: phone }));
      setErrors((prev) => ({ ...prev, phoneNumber: undefined }));
    } else {
      setCommissionFormData((prev) => ({ ...prev, phoneNumber: phone }));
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

    const phoneRegex = /^(09|\+?95)[0-9]{7,9}$/;
    if (!formData.phoneNumber.trim()) {
      newErrors.phoneNumber = t("error_phone_required");
      isValid = false;
    } else if (!phoneRegex.test(formData.phoneNumber.trim())) {
      newErrors.phoneNumber = t("error_phone_invalid");
      isValid = false;
    }

    const amount = parseInt(formData.amount);
    if (!formData.amount.trim() || (!/^[0-9]+$/.test(formData.amount.trim())||!Number.isSafeInteger(Number(formData.amount)))) {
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
    const firstInvalid = Object.entries(newErrors).find(([, message]) => Boolean(message))?.[0];
    if (firstInvalid) requestAnimationFrame(() => document.getElementById("withdraw-" + firstInvalid)?.focus());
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

    const phoneRegex = /^(09|\+?95)[0-9]{7,9}$/;
    if (!commissionFormData.phoneNumber.trim()) {
      newErrors.phoneNumber = t("error_phone_required");
      isValid = false;
    } else if (!phoneRegex.test(commissionFormData.phoneNumber.trim())) {
      newErrors.phoneNumber = t("error_phone_invalid");
      isValid = false;
    }

    if (game.user && (game.user.commission_balance ?? 0) < 1000) {
      newErrors.accountHolderName =
        newErrors.accountHolderName ||
        t("error_commission_insufficient");
      isValid = false;
    }

    setCommissionErrors(newErrors);
    const firstInvalid = Object.entries(newErrors).find(([, message]) => Boolean(message))?.[0];
    if (firstInvalid) requestAnimationFrame(() => document.getElementById("withdraw-" + firstInvalid)?.focus());
    return isValid;
  };

  const showToast = (type: ToastType, message: string) => {
    setToast({ type, message });
    
  };

  const submitRequest = async () => {
    if (submitting.current||loading||!review||!game.user) return;
    if (activeTab === "balance" && hasPendingWithdrawal) return;
    if (activeTab === "commission" && hasPendingCommission) return;
    if (activeTab === "balance" && (eligibilityLoading||eligibilityError||!eligibility.canWithdraw)) return;
    if (paymentClosed) return;

    submitting.current=true;setSubmissionError('');

    setLoading(true);
    try {
      if (activeTab === "balance") {
        const result = await game.createWithdrawRequest({
          amount:review.amount,
          method:review.method,
          acc_name:review.name,
          acc_number:review.phone,
        });
        const request={id:result.withdraw_id,amount:review.amount,method:review.method,status:'pending',acc_name:review.name,acc_number:review.phone,created_at:new Date().toISOString()};
        setSubmittedRequest({kind:'balance',request});setHasPendingWithdrawal(true);setReview(null);void game.refreshPendingWithdrawals();void game.refreshWithdrawHistory();
        requestAnimationFrame(()=>{const card=document.getElementById('wallet-latest-request');card?.focus({preventScroll:true});card?.scrollIntoView({behavior:'smooth',block:'start'});});
        const heldNote = (result as any).held_amount
          ? `\n${t("withdraw_held_note").replace("{amount}", Number((result as any).held_amount).toLocaleString())}`
          : "";
        showToast(
          "success",
          `${t("withdraw_success_prefix")} #${result.withdraw_id} ${t("withdraw_success_suffix")}` + heldNote
        );
        game.refreshBalance();
        setFormData({ accountHolderName: "", phoneNumber: "", amount: "" });
        setErrors({});
        fetchEligibility();
      } else {
        const amount = review.amount;
        const result = await game.createCommissionWithdrawRequest({
          amount,
          method:review.method,
          acc_name:review.name,
          acc_number:review.phone,
        });
        setSubmittedRequest({kind:'commission',request:{id:result.withdraw_id,amount,method:review.method,status:'pending',acc_name:review.name,acc_number:review.phone,created_at:new Date().toISOString()}});setHasPendingCommission(true);setReview(null);void game.refreshPendingCommissionWithdrawals();void game.refreshCommissionWithdrawHistory();
        requestAnimationFrame(()=>{const card=document.getElementById('wallet-latest-request');card?.focus({preventScroll:true});card?.scrollIntoView({behavior:'smooth',block:'start'});});
        showToast(
          "success",
          `${t("commission_success_prefix")} #${result.withdraw_id} ${t("commission_success_suffix")} ${amount.toLocaleString()} ${translate("currency_short")}`
        );
        setCommissionFormData({ accountHolderName: "", phoneNumber: "" });
        setCommissionErrors({});
      }
    } catch (error: any) {
      const msg = apiErrorText(error, t("error_default"));
      setReview(null);setSubmissionError(error?.request&&!error?.response?t('wallet_uncertain_submit'):msg);showToast("error", msg);
      if (activeTab === "balance") fetchEligibility(); // gate may have changed (bet settled, payment closed...)
    } finally {
      submitting.current=false;setLoading(false);
    }
  };

  const handleSubmit=async()=>{
    if(submitting.current||loading||!game.user||paymentClosed||(activeTab==='balance'&&(hasPendingWithdrawal||paymentClosed||eligibilityLoading||eligibilityError||!eligibility.canWithdraw))||(activeTab==='commission'&&hasPendingCommission))return;
    if(activeTab==='balance'?!validateForm():!validateCommissionForm())return;
    const form=activeTab==='balance'?formData:commissionFormData;
    setSubmissionError('');setReview({kind:activeTab==='balance'?'withdraw':'commission',amount:activeTab==='balance'?Number(formData.amount):game.user.commission_balance??0,method,name:form.accountHolderName.trim(),phone:form.phoneNumber});
  };
  const refreshRequests=async()=>Promise.all(activeTab==='balance'?[game.refreshPendingWithdrawals(),game.refreshWithdrawHistory(),fetchEligibility(),game.refreshBalance()]:[game.refreshPendingCommissionWithdrawals(),game.refreshCommissionWithdrawHistory(),game.refreshBalance()]);
  const latestRequest=latestPaymentRequest(activeTab==='balance'?game.pendingWithdrawals??[]:game.pendingCommissionWithdrawals??[],activeTab==='balance'?game.withdrawHistory??[]:game.commissionWithdrawHistory??[],submittedRequest?.kind===activeTab?submittedRequest.request:null);

  const formatDateTime = (dateString: string | null) => {
    if (!dateString) return t("no_record");
    return localizedDate(dateString, "datetime");
  };

  const isPending = activeTab === "balance" ? hasPendingWithdrawal : hasPendingCommission;
  const isEligibilityBlocked = activeTab === "balance" && (eligibilityLoading||eligibilityError||!eligibility.canWithdraw);

  const isFormDisabled = loading || !game.user || isPending;
  const isSubmitDisabled = isFormDisabled || isEligibilityBlocked || paymentClosed;

  const availableBalance = game.user?.balance ?? 0;

  const RequirementRow = ({
    met,
    label,
    detail,
  }: {
    met: boolean;
    label: string;
    detail?: string;
  }) => (
    <div className={`flex items-start gap-3 py-2.5 border-b border-white/5 last:border-0`}>
      <div
        className={`mt-0.5 flex-shrink-0 w-5 h-5 rounded-full flex items-center justify-center text-xs font-black
          ${met ? "bg-[var(--casino-green)] text-black" : "bg-white/10 text-white/30"}`}
      >
        {met ? "✓" : "✗"}
      </div>
      <div className="flex-1 min-w-0">
        <p className={`text-xs font-bold ${met ? "text-white" : "text-white/50"}`}>{label}</p>
        {detail && (
          <p className={`text-[11px] mt-0.5 ${met ? "text-white/60" : "text-white/30"}`}>
            {detail}
          </p>
        )}
      </div>
    </div>
  );

  return (
    <div className="overflow-y-scroll bg-[#0b0b0b] text-white min-h-screen">
      {review&&<PaymentReview data={review} busy={loading} t={t} error={submissionError} onClose={()=>{if(!submitting.current)setReview(null)}} onConfirm={()=>void submitRequest()}/>}
      {toast&&<SubmissionNotice type={toast.type} title={t(toast.type==='success'?'wallet_request_sent':'failed')} message={toast.message} closeLabel={t('notice_close')} onClose={()=>setToast(null)}/>} 

      <div className="sticky top-0 z-40 bg-[#0b0b0b]/95 backdrop-blur border-b border-white/10 px-3 py-2">
        <h1 className="font-black tracking-wide text-lg flex items-center gap-2">
          <PaymentIcon direction="out" className="w-6 h-6 text-[var(--gold)]" />
          {t("withdraw")}<span className="text-[var(--gold)]">{t("funds")}</span>
        </h1>
        
        {game.user && (
          <div className="flex gap-4 text-xs text-white/70 mt-1">
            <span>
              {t("balance")}:{" "}
              <span className="text-[var(--gold)] font-bold">
                {game.user.balance.toLocaleString()} {translate("currency_short")}
              </span>
            </span>
            {(game.user.withdraw_hold ?? 0) > 0 && (
              <span>
                {t("held_amount")}:{" "}
                <span className="text-yellow-400 font-bold">
                  {(game.user.withdraw_hold ?? 0).toLocaleString()} {translate("currency_short")}
                </span>
              </span>
            )}
            <span>
              {t("commission")}:{" "}
              <span className="text-[var(--gold)] font-bold">
                {game.user.commission_balance.toLocaleString()} {translate("currency_short")}
              </span>
            </span>
          </div>
        )}
      </div>

      <div className="px-3 py-3 max-w-4xl mx-auto w-full pb-12 space-y-3">
        <PaymentClosedNotice status={game.paymentStatus} fallback={t("payment_closed_text")} />
        <div className="flex gap-2 p-1 bg-white/5 rounded-xl border border-white/10">
          <button
            onClick={() => setActiveTab("balance")}
            className={`flex-1 py-2.5 rounded-lg text-sm font-black transition ${
              activeTab === "balance"
                ? "bg-[var(--casino-green)] text-black"
                : "text-white/50 hover:text-white"
            }`}
          >
            💰 {t("balance_withdraw")}
          </button>
          <button
            onClick={() => setActiveTab("commission")}
            className={`flex-1 py-2.5 rounded-lg text-sm font-black transition ${
              activeTab === "commission"
                ? "bg-[var(--gold)] text-black"
                : "text-white/50 hover:text-white"
            }`}
          >
            💎 {t("commission_withdraw")}
          </button>
        </div>

        {latestRequest&&<PaymentRequestStatus request={latestRequest} t={t} onRefresh={refreshRequests}/>}
        {submissionError&&<div role="alert" className="rounded-lg border border-red-400/40 bg-red-500/10 p-3 text-sm text-red-200">{submissionError}<button type="button" onClick={()=>void refreshRequests()} className="mt-2 block min-h-11 underline">{t('wallet_check_status')}</button></div>}
        {activeTab==='balance'&&<section aria-label={t('wallet_withdraw_overview')} className="rounded-xl border border-[var(--gold)]/30 bg-white/5 p-4">
          <h2 className="text-sm font-bold text-[var(--gold)]">{t('wallet_withdraw_overview')}</h2>
          <div className="mt-3 grid grid-cols-2 gap-3 text-sm"><div><p className="text-white/60">{t('withdrawable_amount')}</p><p className="mt-1 break-words text-lg font-bold">{eligibilityLoading||eligibilityError?'—':(eligibility.withdrawableAmount??0).toLocaleString()} {t('currency_short')}</p></div><div><p className="text-white/60">{t('held_amount')}</p><p className="mt-1 break-words text-lg font-bold text-amber-200">{eligibilityLoading||eligibilityError?'—':(eligibility.heldAmount??game.user?.withdraw_hold??0).toLocaleString()} {t('currency_short')}</p></div></div>
          <p className="mt-3 text-sm leading-relaxed">{eligibilityLoading?t('wallet_checking_status'):eligibilityError?t('wallet_eligibility_failed'):eligibility.canWithdraw?t('wallet_ready_withdraw'):pickText(eligibility.message,language)||t('conditions_not_met')}</p>
          {eligibilityError&&<button type="button" onClick={()=>void fetchEligibility()} className="mt-2 min-h-11 underline text-[var(--gold)]">{t('wallet_check_status')}</button>}
          <p className="mt-2 text-xs text-white/60">{t('wallet_minimum')}</p>{!eligibility.turnover?.met&&<p className="mt-2 text-xs leading-relaxed text-white/70">{t('turnover_explained')}</p>}
        </section>}
        

        {activeTab === "balance" && game.user && (
          <details className="rounded-lg border border-white/10 p-3"><summary className="cursor-pointer min-h-11 flex items-center text-sm font-bold text-[var(--gold)]">{t('wallet_conditions_details')} ▾</summary><div
            className={`rounded-xl border-2 overflow-hidden transition-all ${
              eligibilityLoading
                ? "border-white/10 bg-white/5"
                : eligibility.canWithdraw
                ? "border-[var(--casino-green)]/40 bg-[var(--casino-green)]/5"
                : "border-red-500/30 bg-red-500/5"
            }`}
          >
            <div
              className={`px-4 py-3 flex items-center justify-between border-b ${
                eligibilityLoading
                  ? "border-white/10 bg-white/5"
                  : eligibility.canWithdraw
                  ? "border-[var(--casino-green)]/20 bg-[var(--casino-green)]/10"
                  : "border-red-500/20 bg-red-500/10"
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="text-base">
                  {eligibilityLoading ? "⏳" : eligibility.canWithdraw ? "✅" : "🔒"}
                </span>
                <span className="text-sm font-black">
                  {eligibilityLoading
                    ? t("checking_conditions")
                    : eligibility.canWithdraw
                    ? t("conditions_met")
                    : t("withdraw_conditions")}
                </span>
              </div>
              {!eligibilityLoading && !eligibility.canWithdraw && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-red-400 font-bold">{t("not_met")}</span>
                  <button
                    onClick={fetchEligibility}
                    className="text-xs text-white/40 hover:text-white/70 transition px-2 py-0.5 rounded border border-white/10 hover:border-white/30"
                  >
                    {t("refresh")}
                  </button>
                </div>
              )}
              {!eligibilityLoading && eligibility.canWithdraw && (
                <button
                  onClick={fetchEligibility}
                  className="text-xs text-white/40 hover:text-white/70 transition px-2 py-0.5 rounded border border-white/10 hover:border-white/30"
                >
                  {t("refresh")}
                </button>
              )}
            </div>

            {!eligibilityLoading && (
              <div className="px-4 py-1">
                <RequirementRow
                  met={!!eligibility.turnover?.met}
                  label={
                    eligibility.turnover?.met
                      ? t("turnover_met")
                      : t("turnover_remaining").replace("{amount}", (eligibility.turnover?.remaining ?? eligibility.remainingTurnover ?? 0).toLocaleString())
                  }
                  detail={`${t("turnover_progress")}: ${(eligibility.turnover?.done ?? 0).toLocaleString()} / ${(eligibility.turnover?.required ?? 0).toLocaleString()} ${translate("currency_short")}`}
                />
                <RequirementRow
                  met={!eligibility.hasUnsettledBet}
                  label={eligibility.hasUnsettledBet ? t("bet_unsettled_block") : t("no_unsettled_bet")}
                />
                <RequirementRow
                  met={!paymentClosed}
                  label={paymentClosed ? t("payment_closed_short") : t("payment_open_short")}
                />
              </div>
            )}

            {!eligibilityLoading && !eligibility.canWithdraw && pickText(eligibility.message) && (
              <p className="px-4 pb-3 text-xs text-red-300 font-bold leading-snug">{pickText(eligibility.message)}</p>
            )}

            {!eligibilityLoading && (eligibility.turnover?.required ?? 0) > 0 && (
              <div className="px-4 pb-4 pt-2">
                <div className="flex justify-between text-[11px] text-white/40 mb-1.5">
                  <span>{t("turnover_progress")}</span>
                  <span>
                    {(eligibility.turnover?.done ?? 0).toLocaleString()} /{" "}
                    {(eligibility.turnover?.required ?? 0).toLocaleString()} {translate("currency_short")}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      eligibility.turnover?.met ? "bg-[var(--casino-green)]" : "bg-[var(--gold)]"
                    }`}
                    style={{ width: `${eligibility.wageringProgress}%` }}
                  />
                </div>
                <div className="text-right text-[10px] text-white/30 mt-1">
                  {t("completed")} {eligibility.wageringProgress.toFixed(1)}%
                </div>
              </div>
            )}

            {!eligibilityLoading && ((eligibility.heldAmount ?? 0) > 0 || eligibility.withdrawableAmount !== undefined) && (
              <div className="px-4 pb-3 grid grid-cols-2 gap-2 text-[11px] text-white/50">
                <div>
                  {t("withdrawable_amount")}
                  <p className="text-white font-bold text-xs">{(eligibility.withdrawableAmount ?? 0).toLocaleString()} {translate("currency_short")}</p>
                </div>
                <div>
                  {t("held_amount")}
                  <p className="text-yellow-400 font-bold text-xs">{(eligibility.heldAmount ?? 0).toLocaleString()} {translate("currency_short")}</p>
                </div>
              </div>
            )}
          </div></details>
        )}

        {activeTab === "commission" && (
          <div className="p-4 rounded-xl bg-[var(--gold)]/10 border border-[var(--gold)]/30">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[var(--gold)] text-lg">💎</span>
              <span className="text-sm font-bold text-[var(--gold)]">{t("commission_withdraw")}</span>
            </div>
            <p className="text-xs text-white/60">
              {t("commission_withdraw_desc")}{" "}
              <span className="text-[var(--gold)] font-bold">
                {(game.user?.commission_balance ?? 0).toLocaleString()} {translate("currency_short")}
              </span>
            </p>
            <p className="mt-3 text-xs leading-relaxed text-white/75">{t("commission_settlement_note")}</p>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            disabled={isFormDisabled}
            aria-pressed={method === "kpay"} onClick={() => setMethod("kpay")}
            className={`flex-1 flex items-center justify-center gap-3 py-2 rounded-md border transition
              ${
                method === "kpay"
                  ? "border-[var(--gold)] bg-[var(--casino-green)]"
                  : "border-white/10 hover:border-[var(--gold)]/40"
              }
              ${isFormDisabled && "opacity-60 cursor-not-allowed"}`}
          >
            <img loading="lazy" decoding="async" src={KPAY_LOGO} className="h-9" alt="K Pay" />
            <span className="font-black">KBZ PAY</span>
          </button>
          <button
            disabled={isFormDisabled}
            aria-pressed={method === "wave"} onClick={() => setMethod("wave")}
            className={`flex-1 flex items-center justify-center gap-3 py-2 rounded-md border transition
              ${
                method === "wave"
                  ? "border-[var(--gold)] bg-[var(--casino-green)]"
                  : "border-white/10 hover:border-[var(--gold)]/40"
              }
              ${isFormDisabled && "opacity-60 cursor-not-allowed"}`}
          >
            <img loading="lazy" decoding="async" src={WAVEPAY_LOGO} className="h-9" alt="Wave Pay" />
            <span className="font-black">WAVE PAY</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3">
          <form id="withdraw-form" className="space-y-2" noValidate aria-label={t("withdraw")} onSubmit={(event) => { event.preventDefault(); void handleSubmit(); }}>
            <h3 className="text-xl font-black flex items-center gap-2">
              <PaymentIcon direction="out" className="w-7 h-7 text-[var(--gold)]" />
              {method === "kpay" ? "KBZ Pay" : "Wave Pay"}{" "}
              {activeTab === "balance" ? t("withdraw") : t("commission_withdraw")}
            </h3>

            

            {activeTab === "balance" && isEligibilityBlocked && !isPending && (
              <div className="p-4 bg-red-500/10 border-2 border-red-500/30 rounded-lg">
                <p className="text-sm text-red-400 font-bold flex items-center gap-2 mb-2">
                  <span>🔒</span> {t("withdraw_locked")}
                </p>
                <p className="text-xs text-white/50">
                  {pickText(eligibility.message, language) || t("withdraw_locked_desc")}
                </p>
              </div>
            )}

            {activeTab === "balance" && (
              <>
                <div className="space-y-1">
                  <label htmlFor="withdraw-accountHolderName" className="text-xs uppercase text-white/60">{t("wallet_recipient_name")}</label>
                  <div
                    className={`flex items-center gap-1 border rounded px-2 py-3 ${
                      errors.accountHolderName ? "border-red-500" : "border-white/10"
                    } ${isFormDisabled && "opacity-60"}`}
                  >
                    <UserIcon />
                    <input
                      id="withdraw-accountHolderName" name="accountHolderName" autoComplete="name"
                  aria-invalid={Boolean(errors.accountHolderName)}
                  aria-describedby={errors.accountHolderName ? "withdraw-accountHolderName-error" : undefined}
                      value={formData.accountHolderName}
                      onChange={handleInputChange}
                      disabled={isFormDisabled}
                      className="bg-transparent outline-none flex-1 text-sm"
                      placeholder={t("account_name_placeholder")}
                    />
                  </div>
                  {errors.accountHolderName && (
                    <p id="withdraw-accountHolderName-error" role="alert" className="text-xs text-red-500">{errors.accountHolderName}</p>
                  )}
                  <p className="text-xs text-white/50">{t("account_name_note")}</p>
                </div>

                <div className="space-y-1">
                  <label htmlFor="withdraw-phoneNumber" className="text-xs uppercase text-white/60">{t("phone_number")}</label>
                  {recentPhones.length > 0 && (
                    <div className="flex flex-wrap gap-2 mb-1">
                      {recentPhones.map((phone) => (
                        <button type="button" key={phone}
                          disabled={isFormDisabled}
                          onClick={() => applyRecentPhone(phone)}
                          className={`hit-area px-3 py-1 rounded-full text-xs font-bold border transition
                            ${
                              formData.phoneNumber === phone
                                ? "bg-[var(--gold)] text-black border-[var(--gold)]"
                                : "bg-white/5 text-white/70 border-white/20 hover:border-[var(--gold)]/50 hover:text-white"
                            }
                            ${isFormDisabled && "opacity-50 cursor-not-allowed"}`}
                        >
                          {phone}
                        </button>
                      ))}
                    </div>
                  )}
                  <div
                    className={`flex items-center gap-1 border rounded px-2 py-3 ${
                      errors.phoneNumber ? "border-red-500" : "border-white/10"
                    } ${isFormDisabled && "opacity-60"}`}
                  >
                    <PhoneIcon />
                    <input
                      id="withdraw-phoneNumber" name="phoneNumber" type="tel" inputMode="tel" autoComplete="tel"
                  aria-invalid={Boolean(errors.phoneNumber)}
                  aria-describedby={errors.phoneNumber ? "withdraw-phoneNumber-error" : undefined}
                      value={formData.phoneNumber}
                      onChange={handleInputChange}
                      disabled={isFormDisabled}
                      className="bg-transparent outline-none flex-1 text-sm"
                      placeholder="09xxxxxxxx"
                    />
                  </div>
                  {errors.phoneNumber && (
                    <p id="withdraw-phoneNumber-error" role="alert" className="text-xs text-red-500">{errors.phoneNumber}</p>
                  )}
                  <p className="text-xs text-white/50">{t("phone_number_note")}</p>
                </div>

                <div className="space-y-1">
                  <label htmlFor="withdraw-amount" className="text-xs uppercase text-white/60">
                    {t("amount_label")} ({t("current_balance")}: {availableBalance.toLocaleString()} {translate("currency_short")})
                  </label>
                  <div
                    className={`flex items-center gap-1 border rounded px-2 py-3 ${
                      errors.amount ? "border-red-500" : "border-white/10"
                    } ${isFormDisabled && "opacity-60"}`}
                  >
                    <CoinIcon />
                    <input
                      id="withdraw-amount" name="amount" inputMode="numeric" autoComplete="off"
                  aria-invalid={Boolean(errors.amount)}
                  aria-describedby={errors.amount ? "withdraw-amount-error" : undefined}
                      value={formData.amount}
                      onChange={handleInputChange}
                      disabled={isFormDisabled}
                      className="bg-transparent outline-none flex-1 text-sm"
                      placeholder={t("amount_placeholder_withdraw")}
                    />
                  </div>
                  {errors.amount && <p id="withdraw-amount-error" role="alert" className="text-xs text-red-500">{errors.amount}</p>}
                  <p className="text-xs text-white/50">{t("amount_note_withdraw")}</p>
                </div>
              </>
            )}

            {activeTab === "commission" && (
              <>
                <div className="p-3 rounded-lg bg-[var(--gold)]/10 border border-[var(--gold)]/20 flex items-center justify-between">
                  <span className="text-xs text-white/60">{t("commission_amount")}</span>
                  <span className="text-[var(--gold)] font-black text-lg">
                    {(game.user?.commission_balance ?? 0).toLocaleString()} {translate("currency_short")}
                  </span>
                </div>

                <div className="space-y-1">
                  <label htmlFor="withdraw-accountHolderName" className="text-xs uppercase text-white/60">{t("wallet_recipient_name")}</label>
                  <div
                    className={`flex items-center gap-1 border rounded px-2 py-3 ${
                      commissionErrors.accountHolderName ? "border-red-500" : "border-white/10"
                    } ${isFormDisabled && "opacity-60"}`}
                  >
                    <UserIcon />
                    <input
                      id="withdraw-accountHolderName" name="accountHolderName" autoComplete="name"
                  aria-invalid={Boolean(commissionErrors.accountHolderName)}
                  aria-describedby={commissionErrors.accountHolderName ? "withdraw-accountHolderName-error" : undefined}
                      value={commissionFormData.accountHolderName}
                      onChange={handleCommissionInputChange}
                      disabled={isFormDisabled}
                      className="bg-transparent outline-none flex-1 text-sm"
                      placeholder={t("account_name_placeholder")}
                    />
                  </div>
                  {commissionErrors.accountHolderName && (
                    <p id="withdraw-accountHolderName-error" role="alert" className="text-xs text-red-500">{commissionErrors.accountHolderName}</p>
                  )}
                  <p className="text-xs text-white/50">{t("account_name_note")}</p>
                </div>

                <div className="space-y-1">
                  <label htmlFor="withdraw-phoneNumber" className="text-xs uppercase text-white/60">{t("phone_number")}</label>
                  {recentPhones.length > 0 && (
                    <div className="flex flex-wrap gap-2 mb-1">
                      {recentPhones.map((phone) => (
                        <button type="button" key={phone}
                          disabled={isFormDisabled}
                          onClick={() => applyRecentPhone(phone)}
                          className={`hit-area px-3 py-1 rounded-full text-xs font-bold border transition
                            ${
                              commissionFormData.phoneNumber === phone
                                ? "bg-[var(--gold)] text-black border-[var(--gold)]"
                                : "bg-white/5 text-white/70 border-white/20 hover:border-[var(--gold)]/50 hover:text-white"
                            }
                            ${isFormDisabled && "opacity-50 cursor-not-allowed"}`}
                        >
                          {phone}
                        </button>
                      ))}
                    </div>
                  )}
                  <div
                    className={`flex items-center gap-1 border rounded px-2 py-3 ${
                      commissionErrors.phoneNumber ? "border-red-500" : "border-white/10"
                    } ${isFormDisabled && "opacity-60"}`}
                  >
                    <PhoneIcon />
                    <input
                      id="withdraw-phoneNumber" name="phoneNumber" type="tel" inputMode="tel" autoComplete="tel"
                  aria-invalid={Boolean(commissionErrors.phoneNumber)}
                  aria-describedby={commissionErrors.phoneNumber ? "withdraw-phoneNumber-error" : undefined}
                      value={commissionFormData.phoneNumber}
                      onChange={handleCommissionInputChange}
                      disabled={isFormDisabled}
                      className="bg-transparent outline-none flex-1 text-sm"
                      placeholder="09xxxxxxxx"
                    />
                  </div>
                  {commissionErrors.phoneNumber && (
                    <p id="withdraw-phoneNumber-error" role="alert" className="text-xs text-red-500">{commissionErrors.phoneNumber}</p>
                  )}
                  <p className="text-xs text-white/50">{t("phone_number_note")}</p>
                </div>
              </>
            )}

            <button type="submit"
              disabled={isSubmitDisabled}
              className={`w-full py-2 rounded-lg font-black uppercase tracking-wide brightness-200 transition
                ${activeTab === "balance" ? "bg-[var(--casino-green)]" : "bg-[var(--gold)]"}
                text-black
                ${loading ? "opacity-70 cursor-not-allowed animate-pulse" : ""}
                ${!game.user ? "opacity-50 cursor-not-allowed" : ""}
                ${isPending ? "opacity-50 cursor-not-allowed" : ""}
                ${isEligibilityBlocked ? "opacity-50 cursor-not-allowed" : ""}`}
            >
              {loading
                ? t("submitting")
                : !game.user
                ? t("please_login")
                : isPending
                ? t("has_pending")
                : isEligibilityBlocked
                ? t("conditions_not_met")
                : activeTab === "balance"
                ? t("wallet_review_button")
                : t("wallet_review_button")}
            </button>
          </form>

          <details className="rounded-lg border border-white/10 p-3"><summary className="cursor-pointer min-h-11 flex items-center text-sm font-bold text-[var(--gold)]">{t('wallet_help_history')} ▾</summary><div className="space-y-5">
            <div className="bg-white/5 p-6 rounded-lg border border-white/10 h-fit">
              <h3 className="text-lg font-black text-[var(--gold)]">
                {activeTab === "balance" ? t("withdraw_rules") : t("commission_rules")}
              </h3>
              <ul className="text-sm text-white/70 space-y-3 list-disc pl-4 mt-3">
                {activeTab === "balance" ? (
                  <>
                    <li>{t("rule_recharge_required")}</li>
                    <li>{t("rule_min_withdraw")}</li>
                    <li>
                      {t("rule_wagering_required")} <strong className="text-white">{t("twice_last_recharge")}</strong>
                    </li>
                    <li>{t("rule_arrival_time")}</li>
                    <li>{t("rule_name_match")}</li>
                  </>
                ) : (
                  <>
                    <li>{t("rule_commission_full")}</li>
                    <li>{t("rule_commission_min")}</li>
                    <li>{t("rule_arrival_time")}</li>
                    <li>{t("rule_name_match")}</li>
                  </>
                )}
              </ul>
            </div>


{
  loading &&  <div className="fixed inset-0 z-[99999999] bg-black/75 flex items-center justify-center px-4">
    <div className="bg-[var(--bg-primary)] border-2 border-[var(--gold)] rounded-xl p-5 w-full max-w-sm">
      <div className="text-center">
        <div className="relative w-12 h-12 mx-auto mb-3">
          <div className="absolute inset-0 rounded-full border-3 border-[var(--gold)]/20"></div>
          <div className="absolute inset-0 rounded-full border-3 border-[var(--gold)] border-t-transparent animate-spin"></div>
        </div>
        <p className="text-sm text-white/70">{t("submitting")}</p>
      </div>
    </div>
  </div>
}
            {/* {activeTab === "balance" &&
              game.withdrawHistory &&
              game.withdrawHistory.length > 0 && (
                <div className="mt-6 p-4 bg-white/5 rounded-lg border border-white/10">
                  <h4 className="text-sm font-black text-[var(--gold)] mb-3 flex items-center gap-2">
                    <span>📜</span> {t("previous_withdrawals") || "Previous Withdrawals"}
                  </h4>
                  <div className="space-y-3">
                    {game.withdrawHistory.map((withdrawal) => (
                      <div
                        key={withdrawal.id}
                        className="text-xs bg-black/30 rounded-lg p-3 border border-white/10 hover:border-[var(--gold)]/30 transition"
                      >
                        <div className="flex justify-between items-start mb-2">
                          <div>
                            <span className="text-white/50">{t("id")}:</span>
                            <span className="text-white ml-1 font-mono">#{withdrawal.id}</span>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              normalizeStatus(withdrawal.status) === "completed"
                                ? "bg-[var(--casino-green)]/20 text-[var(--casino-green)]"
                                : normalizeStatus(withdrawal.status) === "pending"
                                ? "bg-yellow-500/20 text-yellow-500"
                                : "bg-red-500/20 text-red-500"
                            }`}
                          >
                            {statusText(withdrawal.status)}
                          </span>
                        </div>
                        {normalizeStatus(withdrawal.status) === "cancelled" && (withdrawal as any).reason && (
                          <p className="text-[11px] text-red-400 mb-2">{t("reason_label")}: {(withdrawal as any).reason}</p>
                        )}
                        <div className="grid grid-cols-2 gap-2 text-[11px]">
                          <div>
                            <p className="text-white/40">{t("amount")}</p>
                            <p className="text-white font-bold">
                              {withdrawal.amount.toLocaleString()} Ks
                            </p>
                          </div>
                          <div>
                            <p className="text-white/40">{t("payment_method")}</p>
                            <p className="text-white">
                              {withdrawal.method === "kpay" ? "KBZ Pay" : "Wave Pay"}
                            </p>
                          </div>
                          <div>
                            <p className="text-white/40">{t("account_name")}</p>
                            <p className="text-white truncate">{withdrawal.acc_name}</p>
                          </div>
                          <div>
                            <p className="text-white/40">{t("phone_number")}</p>
                            <p className="text-white text-[10px]">{withdrawal.acc_number}</p>
                          </div>
                        </div>
                        <div className="mt-2 pt-2 border-t border-white/5">
                          <p className="text-white/30 text-[9px]">
                            {formatDateTime(withdrawal.created_at)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )} */}


{activeTab === "balance" && (
  <div className="mt-6 p-4 bg-white/5 rounded-lg border border-white/10">
    <h4 className="text-sm font-black text-[var(--gold)] mb-3 flex items-center gap-2">
      <span>📜</span>
      {t("previous_withdrawals") || "Previous Withdrawals"}
    </h4>

    {game.withdrawHistory && game.withdrawHistory.length > 0 ? (
      <div className="space-y-3">
        {game.withdrawHistory.map((withdrawal) => (
          <div
            key={withdrawal.id}
            className="text-xs bg-black/30 rounded-lg p-3 border border-white/10 hover:border-[var(--gold)]/30 transition"
          >
            <div className="flex justify-between items-start mb-2">
              <div>
                <span className="text-white/50">{t("id")}:</span>
                <span className="text-white ml-1 font-mono">
                  #{withdrawal.id}
                </span>
              </div>

              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                  withdrawal.status === "completed"
                    ? "bg-[var(--casino-green)]/20 text-[var(--casino-green)]"
                    : withdrawal.status === "pending"
                    ? "bg-yellow-500/20 text-yellow-500"
                    : "bg-red-500/20 text-red-500"
                }`}
              >
                {statusText(withdrawal.status)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div>
                <p className="text-white/40">{t("amount")}</p>
                <p className="text-white font-bold">
                  {withdrawal.amount.toLocaleString()} {translate("currency_short")}
                </p>
              </div>

              <div>
                <p className="text-white/40">{t("payment_method")}</p>
                <p className="text-white">
                  {withdrawal.method === "kpay" ? "KBZ Pay" : "Wave Pay"}
                </p>
              </div>

              <div>
                <p className="text-white/40">{t("account_name")}</p>
                <p className="text-white truncate">{withdrawal.acc_name}</p>
              </div>

              <div>
                <p className="text-white/40">{t("phone_number")}</p>
                <p className="text-white text-[10px]">
                  {withdrawal.acc_number}
                </p>
              </div>
            </div>

            <div className="mt-2 pt-2 border-t border-white/5">
              <p className="text-white/30 text-[9px]">
                {formatDateTime(withdrawal.created_at)}
              </p>
            </div>
          </div>
        ))}
      </div>
    ) : (
      <div className="py-8 text-center">
        <p className="text-white/40 text-sm">
          {t("no_withdraw_history") || "No withdrawal history"}
        </p>
      </div>
    )}
  </div>
)}
            {activeTab === "balance" &&
              game.pendingWithdrawals &&
              game.pendingWithdrawals.length > 0 && (
                <div className="mt-6 p-4 bg-white/5 rounded-lg border border-[var(--gold)]/20">
                  <h4 className="text-sm font-black text-[var(--gold)] mb-2">
                    {t("recent_pending_withdrawals")}
                  </h4>
                  {game.pendingWithdrawals.map((withdrawal) => (
                    <div
                      key={withdrawal.id}
                      className="text-xs text-white/70 border-b border-white/10 py-2 last:border-0"
                    >
                      <div className="flex justify-between">
                        <span>{t("id")}: #{withdrawal.id}</span>
                        <span className="text-[var(--gold)]">
                          {withdrawal.amount.toLocaleString()} {translate("currency_short")}
                        </span>
                      </div>
                      <div className="flex justify-between text-[10px] text-white/50">
                        <span>{withdrawal.method === "kpay" ? "KBZ Pay" : "Wave Pay"}</span>
                        <span className="text-yellow-500">
                          {statusText(withdrawal.status)}
                        </span>
                      </div>
                      <div className="text-[9px] text-white/30 mt-1">
                        {formatDateTime(withdrawal.created_at)}
                      </div>
                    </div>
                  ))}
                </div>
              )}

            {activeTab === "commission" &&
              game.pendingCommissionWithdrawals &&
              game.pendingCommissionWithdrawals.length > 0 && (
                <div className="mt-6 p-4 bg-white/5 rounded-lg border border-[var(--gold)]/20">
                  <h4 className="text-sm font-black text-[var(--gold)] mb-2">
                    {t("recent_pending_commission")}
                  </h4>
                  {game.pendingCommissionWithdrawals.map((wd) => (
                    <div
                      key={wd.id}
                      className="text-xs text-white/70 border-b border-white/10 py-2 last:border-0"
                    >
                      <div className="flex justify-between">
                        <span>#{wd.id}</span>
                        <span className="text-[var(--gold)]">
                          {wd.amount.toLocaleString()} {translate("currency_short")}
                        </span>
                      </div>
                      <div className="flex justify-between text-[10px] text-white/50">
                        <span>{wd.method === "kpay" ? "KBZ Pay" : "Wave Pay"}</span>
                        <span className="text-yellow-500">
                          {statusText(wd.status)}
                        </span>
                      </div>
                      <div className="text-[9px] text-white/30 mt-1">
                        {formatDateTime(wd.created_at)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
          </div></details>
        </div>
      </div>
    </div>
  );
};

export default WithdrawPage;
