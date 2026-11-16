import PaymentIcon from "../components/paymentIcon";
import SubmissionNotice from "../components/submissionNotice";
import PaymentSteps from '../components/paymentSteps';
import PaymentReview, {type PaymentReviewData} from '../components/paymentReview';
import PaymentRequestStatus, {latestPaymentRequest, type PaymentRequestView} from '../components/paymentRequestStatus';
import {normalizePaymentDigits} from '../utils/paymentInput';
import { formatDate as localizedDate } from '../i18n';
import { useLanguage, translate } from '../i18n';
import { TEST_API_BASE } from "../config";
import { pickText, statusText, normalizeStatus, apiErrorText, apiErrorCode } from "../utils/api";
import PaymentClosedNotice from "../components/paymentClosedNotice";
import { useState, useEffect, useRef } from "react";
import { useOutletContext } from "react-router-dom";
import axios from "axios";


const API_BASE_URL_PORT = TEST_API_BASE;

const TX_GUIDE_IMAGES: Record<Method, string> = {
  kpay: "/kk.jpg",
  wave: "/ww.jpg",
};
const KPAY_LOGO = "/kPay.jpg";
const WAVEPAY_LOGO = "/wavepay.png";

type Method = "kpay" | "wave";
type ToastType = "success" | "error";



interface DepositRecipient { id:number|null;method:Method;phone:string;name:string;token:string;expires_at:string; }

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
  titleKey?:string;
  type: ToastType;
  message: string;
}

interface OutletContext {
  game: ReturnType<typeof import("../hooks/useGame").useGame>;
}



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

const HashIcon = () => (
  <svg className="w-5 h-5 opacity-60" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <line x1="4" y1="9" x2="20" y2="9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    <line x1="4" y1="15" x2="20" y2="15" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    <line x1="10" y1="3" x2="8" y2="21" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    <line x1="16" y1="3" x2="14" y2="21" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

const CoinIcon = () => (
  <svg className="w-5 h-5 opacity-60" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.5" />
    <path d="M12 7v10M9.5 9.5C9.5 8.12 10.62 7 12 7s2.5 1.12 2.5 2.5S13.38 12 12 12s-2.5 1.12-2.5 2.5S10.62 17 12 17s2.5-1.12 2.5-2.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

const RechargePage = () => {
  const { game } = useOutletContext<OutletContext>();

  const [language] = useLanguage();
  useEffect(() => {
    setErrors(previous => Object.fromEntries(Object.keys(previous).map(key => [key, ""])) as typeof previous);
  }, [language]);

  const t = (key: string): string => {
    return translate(key, language);
  };

  const [method, setMethod] = useState<Method>("kpay");
  const [toast, setToast] = useState<Toast | null>(null);
  const [loading, setLoading] = useState(false);
  const [review,setReview]=useState<PaymentReviewData|null>(null);
  const [submissionError,setSubmissionError]=useState('');
  const submitting=useRef(false);
  const [submittedRequest,setSubmittedRequest]=useState<PaymentRequestView|null>(null);

  const [hasPendingRecharge, setHasPendingRecharge] = useState(false);

  const [recipient,setRecipient]=useState<DepositRecipient|null>(null);
  const [recipientLoading,setRecipientLoading]=useState(true);
  const [recipientError,setRecipientError]=useState(false);
  const [recipientExpired,setRecipientExpired]=useState(false);
  const [recipientRetry,setRecipientRetry]=useState(0);
  const [formData, setFormData] = useState<RechargeFormData>({
    accountHolderName: "",
    phoneNumber: "",
    transactionId: "",
    amount: "",
  });
  const [errors, setErrors] = useState<FormErrors>({});

  useEffect(()=>{
    if(!game.user?.user_id)return;
    if(game.paymentOpen===false){setRecipient(null);setRecipientLoading(false);return;}
    const key=`galone.deposit-recipient.${game.user.user_id}.${method}`;
    if(hasPendingRecharge){try{sessionStorage.removeItem(key)}catch{}setRecipient(null);setRecipientLoading(false);return;}
    const controller=new AbortController();setRecipient(null);setRecipientLoading(true);setRecipientError(false);setRecipientExpired(false);
    try{const saved=sessionStorage.getItem(key);if(saved&&recipientRetry===0){const value:DepositRecipient=JSON.parse(saved);if(value.method===method&&value.token&&new Date(value.expires_at).getTime()>Date.now()){setRecipient(value);setRecipientLoading(false);return}}}catch{}
    void axios.get<DepositRecipient>(`${API_BASE_URL_PORT}/recharge/recipient?method=${method}`,{signal:controller.signal}).then(response=>{
      if(response.data.method!==method||!response.data.token||!response.data.phone)throw Error('recipient');
      setRecipient(response.data);
      try{sessionStorage.setItem(key,JSON.stringify(response.data))}catch{}
    }).catch(error=>{if(!controller.signal.aborted){setRecipientError(true);if(error?.response?.data?.code==='payment_closed')void game.refreshPaymentStatus()}}).finally(()=>{if(!controller.signal.aborted)setRecipientLoading(false)});
    return()=>controller.abort();
  },[method,recipientRetry,game.user?.user_id,game.paymentOpen,hasPendingRecharge]);
  useEffect(()=>{
    if(!recipient)return;
    const timer=setTimeout(()=>setRecipientExpired(true),Math.max(0,new Date(recipient.expires_at).getTime()-Date.now()));
    return()=>clearTimeout(timer);
  },[recipient]);
  const phoneOptions=recipient?[recipient.phone]:[];
  const accountName=recipient?.name||'';

  const recentPhones: string[] = Array.from(
    new Set(
      [...(game.rechargeHistory ?? [])]
        .sort(
          (a, b) =>
            new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime()
        )
        .map((r) => r.acc_number)
        .filter(Boolean)
    )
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
    const normalized=name==='accountHolderName'?value:normalizePaymentDigits(value).replace(name==='amount'?/[,\s]/g:/[\s-]/g,'');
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

    const phoneRegex = /^(09|\+?95)[0-9]{7,9}$/;
    if (!formData.phoneNumber.trim()) {
      newErrors.phoneNumber = t("error_phone_required");
      isValid = false;
    } else if (!phoneRegex.test(formData.phoneNumber.trim())) {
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
    } else if ((!amountRegex.test(formData.amount.trim())||!Number.isSafeInteger(Number(formData.amount)))) {
      newErrors.amount = t("error_amount_invalid");
      isValid = false;
    } else if (parseInt(formData.amount) < 5000) {
      newErrors.amount = t("error_amount_min");
      isValid = false;
    }

    setErrors(newErrors);
    const firstInvalid = Object.entries(newErrors).find(([, message]) => Boolean(message))?.[0];
    if (firstInvalid) requestAnimationFrame(() => document.getElementById("recharge-" + firstInvalid)?.focus());
    return isValid;
  };

  // const hasRechargedBefore = game.rechargeHistory && game.rechargeHistory.length > 0;
  // const shouldRestrictRecharge = game.user && game.user.balance > 10000 && hasRechargedBefore;

  const submitRequest = async () => {
    if (submitting.current || loading || !review || review.kind!=='deposit' || !review.transactionId || !game.user || hasPendingRecharge || paymentClosed) return;
    if(!recipient||recipientExpired||recipient.method!==review.method){setSubmissionError(t('deposit_recipient_expired'));return;}
    submitting.current=true;setSubmissionError('');
    setLoading(true);
    try {
      const result = await game.createRechargeRequest({
        amount: review.amount,
        method:review.method,
        acc_name:review.name,
        acc_number:review.phone,
        transaction_number:review.transactionId,
        recipient_token:recipient.token,
      });

      const request={id:result.recharge_id,amount:review.amount,method:review.method,status:'pending',acc_name:review.name,acc_number:review.phone,transaction_number:review.transactionId,created_at:new Date().toISOString()};
      setSubmittedRequest(request);setHasPendingRecharge(true);setReview(null);
      void game.refreshPendingRecharges();void game.refreshRechargeHistory();
      requestAnimationFrame(()=>{const card=document.getElementById('wallet-latest-request');card?.focus({preventScroll:true});card?.scrollIntoView({behavior:'smooth',block:'start'});});

      setToast({
        type: "success",
        titleKey:"wallet_request_sent",
        message:
          pickText((result as any).message) ||
          `${t("recharge_success_prefix")} #${result.recharge_id} ${t("recharge_success_suffix")}`,
      });

      setFormData({ accountHolderName: "", phoneNumber: "", transactionId: "", amount: "" });
      setErrors({});
      setTimeout(() => setToast(null), 5000);
    } catch (error: any) {
      // payment_closed / recharge_pending_exists / duplicate_transaction_id / txn_number_required ...
      const code = apiErrorCode(error);
      const errorMessage = error?.response?.data
        ? apiErrorText(error, t("error_default"))
        : error?.request
        ? t("error_connection")
        : error?.message || t("error_default");

      setReview(null);setSubmissionError(error?.request&&!error?.response?t('wallet_uncertain_submit'):errorMessage);
      setToast({ type: "error", message: errorMessage });
      if (code === "duplicate_transaction_id") {
        // the server saved the row as cancelled with a reason: show it in history and clear the bad ID
        setFormData((f) => ({ ...f, transactionId: "" }));
        game.refreshRechargeHistory?.();
      } else if (code === "recharge_pending_exists") {
        game.refreshPendingRecharges();
      } else if (code === "payment_closed") {
        game.refreshPaymentStatus();
      }
      setTimeout(() => setToast(null), 6000);
    } finally {
      submitting.current=false;setLoading(false);
    }
  };

  const handleSubmit=async()=>{
    if(submitting.current||loading||!game.user||hasPendingRecharge||paymentClosed||recipientLoading||!recipient||recipientExpired||!validateForm())return;
    setSubmissionError('');setReview({kind:'deposit',amount:Number(formData.amount),method,name:formData.accountHolderName.trim(),phone:formData.phoneNumber,transactionId:formData.transactionId,recipient:recipient?{phone:recipient.phone,name:recipient.name}:undefined});
  };
  const refreshRequests=async()=>{await Promise.all([game.refreshPendingRecharges(),game.refreshRechargeHistory()])};
  const latestRequest=latestPaymentRequest(game.pendingRecharges??[],game.rechargeHistory??[],submittedRequest);

  const formatDateTime = (dateString: string | null) => {
    if (!dateString) return t("no_record");
    return localizedDate(dateString, "datetime");
  };

  const paymentClosed = game.paymentOpen === false;
  const isFormDisabled = loading || !game.user || hasPendingRecharge || paymentClosed || undefined;

  return (
    <div className="overflow-y-scroll bg-[#0b0b0b] text-white">
      {review&&<PaymentReview data={review} busy={loading} t={t} error={submissionError} onClose={()=>{if(!submitting.current)setReview(null)}} onConfirm={()=>void submitRequest()}/>}
      {toast&&<SubmissionNotice type={toast.type} title={t(toast.titleKey??(toast.type==='success'?'success':'failed'))} message={toast.message} closeLabel={t('notice_close')} onClose={()=>setToast(null)}/>} 

      <div className="sticky top-0 z-40 bg-[#0b0b0b]/95 backdrop-blur border-b border-white/10 px-3 py-2">
        <h1 className="font-black tracking-wide text-lg flex items-center gap-2">
          <PaymentIcon direction="in" className="w-6 h-6 text-[var(--gold)]" />
          {t("recharge")}<span className="text-[var(--gold)]">{t("balance")}</span>
        </h1>
        
        {game.user && (
          <p className="text-xs text-white/70 mt-1">
            {t("current_balance")}:{" "}
            <span className={`font-bold text-[var(--gold)]`}>
              {game.user.balance.toLocaleString()} {translate("currency_short")}
            </span>
          </p>
        )}
      </div>

      <div className="px-3 py-3 max-w-4xl mx-auto w-full space-y-3 pb-12">
        <PaymentSteps t={t}/>
        <PaymentClosedNotice status={game.paymentStatus} fallback={t("payment_closed_text")} />
        {latestRequest&&<PaymentRequestStatus request={latestRequest} t={t} onRefresh={refreshRequests}/>}
        {submissionError&&<div role="alert" className="rounded-lg border border-red-400/40 bg-red-500/10 p-3 text-sm text-red-200">{submissionError}<button type="button" onClick={()=>void refreshRequests()} className="mt-2 block min-h-11 underline">{t('wallet_check_status')}</button></div>}
        

        <div className="grid grid-cols-2 gap-2">
          <button
            disabled={isFormDisabled}
            aria-pressed={method === "kpay"} onClick={() => setMethod("kpay")}
            className={`flex-1 flex items-center justify-center gap-3 py-2 rounded-md border transition
              ${method === "kpay" ? "border-[var(--gold)] bg-[var(--casino-green)]" : "border-white/10 hover:border-[var(--gold)]/40"}
              ${isFormDisabled && "opacity-60 cursor-not-allowed"}`}
          >
            <img loading="lazy" decoding="async" src={KPAY_LOGO} className="h-9" alt="K Pay" />
            <span className="font-black">KBZ PAY</span>
          </button>
          <button
            disabled={isFormDisabled}
            aria-pressed={method === "wave"} onClick={() => setMethod("wave")}
            className={`flex-1 flex items-center justify-center gap-3 py-2 rounded-md border transition
              ${method === "wave" ? "border-[var(--gold)] bg-[var(--casino-green)]" : "border-white/10 hover:border-[var(--gold)]/40"}
              ${isFormDisabled && "opacity-60 cursor-not-allowed"}`}
          >
            <img loading="lazy" decoding="async" src={WAVEPAY_LOGO} className="h-9" alt="Wave Pay" />
            <span className="font-black">WAVE PAY</span>
          </button>
        </div>

        {recipientLoading&&<p role="status" className="py-3 text-sm text-white/65">{t('deposit_recipient_loading')}</p>}
        {!paymentClosed&&(recipientError||recipientExpired)&&<div role="alert" className="rounded-xl border border-amber-300/25 bg-amber-400/5 p-3 text-xs leading-loose text-amber-100"><p>{t(recipientExpired?'deposit_recipient_expired':'deposit_recipient_unavailable')}</p><button type="button" className="mt-2 min-h-11 rounded-lg border border-amber-300/30 px-3" disabled={recipientExpired&&!!formData.transactionId.trim()} onClick={()=>setRecipientRetry(n=>n+1)}>{t('deposit_recipient_retry')}</button><a className="ml-3 underline" href="/customer-service">{t('customer_service')}</a></div>}
        {!recipientLoading && !paymentClosed && (
          <div className="rounded-lg border border-white/10 overflow-hidden">
            <div className="flex items-center gap-2 px-3 py-2 bg-white/5 border-b border-white/10">
              <span className="w-2 h-2 rounded-full bg-[var(--gold)] animate-pulse" />
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-white/50">
                {t("receive_account")}
              </span>
              <span className="ml-auto text-[10px] font-bold text-[var(--gold)]/60 uppercase tracking-wider">
                {method === "kpay" ? "KBZ Pay" : "Wave Pay"}
              </span>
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
            {phoneOptions.length > 0 ? (
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between px-4 py-4 gap-3">
                <div className="flex items-center gap-3">
                  <img loading="lazy" decoding="async"
                    src={method === "kpay" ? KPAY_LOGO : WAVEPAY_LOGO}
                    className="h-10 w-10 sm:h-8 sm:w-8 rounded object-cover opacity-90 shrink-0"
                    alt={method}
                  />
                  <div className="flex flex-col gap-1 min-w-0">
                    {accountName && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--gold)]/15 border border-[var(--gold)]/30 text-[var(--gold)] text-xs font-black tracking-wide w-fit">
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--gold)] shrink-0 inline-block" />
                        <span className="truncate">{accountName}</span>
                      </span>
                    )}
                    <span className="font-black text-xl sm:text-2xl tracking-widest text-[var(--gold)] break-all">
                      {phoneOptions[0]}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try{await navigator.clipboard.writeText(phoneOptions[0]);
                    setToast({ type: "success", message: t("copied") });
                    setTimeout(() => setToast(null), 2000);
                    }catch{setToast({type:'error',message:t('wallet_copy_failed')});setTimeout(()=>setToast(null),5000);}
                  }}
                  className="w-full sm:w-auto shrink-0 px-4 py-2 rounded border border-[var(--gold)]/30 text-[var(--gold)] text-xs font-black uppercase tracking-widest hover:bg-[var(--gold)]/10 active:scale-95 transition-all"
                >
                  {t("copy")}
                </button>
              </div>
            ) : (
              <div className="px-4 py-4 text-white/30 text-sm italic">
                {t("no_phone_available")}
              </div>
            )}

            <p className="px-3 py-2 text-xs text-amber-200">{t('wallet_minimum')}</p>

            {/* <div className="px-4 py-3 bg-yellow-500/10 border-t border-yellow-500/20">
              <div className="flex items-start gap-2">
                <span className="text-yellow-500 text-sm font-bold">⚠️</span>
                <div className="flex-1">
                  <p className="text-yellow-400 text-sm font-bold">{t("recharge_reminder_title")}</p>
                  <p className="text-white/80 text-xs mt-1">
                    {t("recharge_reminder_prefix")}
                    <span className="text-[var(--gold)] font-bold">10,000 Ks</span>
                    {t("recharge_reminder_suffix")}
                  </p>
                  <p className="text-white/50 text-xs mt-1">
                    {t("recharge_reminder_follow_rules")}
                  </p>
                </div>
              </div>
            </div> */}

            <div className="px-3 py-2 bg-yellow-500/5 border-t border-yellow-500/10 flex items-center gap-2">
              <span className="text-yellow-500/70 text-xs">⚠</span>
              <span className="text-[10px] text-white/30">
                {t("transfer_first_note")}
              </span>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3">
          <form id="recharge-form" className="space-y-2 relative" noValidate aria-label={t("recharge")} onSubmit={(event) => { event.preventDefault(); void handleSubmit(); }}>
      
            
            <h3 className="text-xl font-black flex items-center gap-2">
              <PaymentIcon direction="in" className="w-7 h-7 text-[var(--gold)]" />
              {method === "kpay" ? "KBZ Pay " + t("recharge") : "Wave Pay " + t("recharge")}
            </h3>

            

            

            <div className="space-y-1">
              <label htmlFor="recharge-accountHolderName" className="text-xs uppercase text-white/60">{t("account_holder_name")}</label>
              <div
                className={`flex items-center gap-1 border rounded px-2 py-3 ${
                  errors.accountHolderName ? "border-red-500" : "border-white/10"
                } ${isFormDisabled && "opacity-60"}`}
              >
                <UserIcon />
                <input
                  id="recharge-accountHolderName" name="accountHolderName" autoComplete="name"
                  aria-invalid={Boolean(errors.accountHolderName)}
                  aria-describedby={errors.accountHolderName ? "recharge-accountHolderName-error" : undefined}
                  value={formData.accountHolderName}
                  onChange={handleInputChange}
                  disabled={isFormDisabled}
                  className="bg-transparent outline-none flex-1 text-sm"
                  placeholder={t("account_name_placeholder")}
                />
              </div>
              {errors.accountHolderName && (
                <p id="recharge-accountHolderName-error" role="alert" className="text-xs text-red-500">{errors.accountHolderName}</p>
              )}
              <p className="text-xs text-white/50">{t("account_name_note")}</p>
            </div>

            <div className="space-y-2">
              <label htmlFor="recharge-phoneNumber" className="text-xs uppercase text-white/60">{t("your_phone_number")}</label>

              {recentPhones.length > 0 && (
                <div className={`flex flex-wrap gap-2 ${isFormDisabled && "opacity-60"}`}>
                  {recentPhones.map((phone) => {
                    const isActive = formData.phoneNumber === phone;
                    return (
                      <button type="button" key={phone}
                        disabled={isFormDisabled}
                        onClick={() => {
                          setFormData((prev) => ({ ...prev, phoneNumber: phone }));
                          setErrors((prev) => ({ ...prev, phoneNumber: undefined }));
                        }}
                        className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all active:scale-95 disabled:cursor-not-allowed
                          ${
                            isActive
                              ? "bg-[var(--casino-green)] border-[var(--gold)] text-black"
                              : "bg-white/5 border-white/20 text-white/80 hover:border-[var(--gold)]/50 hover:bg-white/10"
                          }`}
                      >
                        {phone}
                      </button>
                    );
                  })}
                </div>
              )}

              <div
                className={`flex items-center gap-1 border rounded px-2 py-3 ${
                  errors.phoneNumber ? "border-red-500" : "border-white/10"
                } ${isFormDisabled && "opacity-60"}`}
              >
                <PhoneIcon />
                <input
                  id="recharge-phoneNumber" name="phoneNumber" autoComplete="tel"
                  aria-invalid={Boolean(errors.phoneNumber)}
                  aria-describedby={errors.phoneNumber ? "recharge-phoneNumber-error" : undefined}
                  type="tel"
                  inputMode="numeric"
                  value={formData.phoneNumber}
                  onChange={handleInputChange}
                  disabled={isFormDisabled}
                  className="bg-transparent outline-none flex-1 text-sm"
                  placeholder="09xxxxxxxx"
                />
              </div>

              {errors.phoneNumber && (
                <p id="recharge-phoneNumber-error" role="alert" className="text-xs text-red-500">{errors.phoneNumber}</p>
              )}
              <p className="text-xs text-white/50">{t("phone_number_note")}</p>
            </div>

            <div className="space-y-1">
              <label htmlFor="recharge-transactionId" className="text-xs uppercase text-white/60">{t("transaction_id_label")}</label>
              <div
                className={`flex items-center gap-1 border rounded px-2 py-3 ${
                  errors.transactionId ? "border-red-500" : "border-white/10"
                } ${isFormDisabled && "opacity-60"}`}
              >
                <HashIcon />
                <input
                  id="recharge-transactionId" name="transactionId" inputMode="numeric" autoComplete="off"
                  aria-invalid={Boolean(errors.transactionId)}
                  aria-describedby={errors.transactionId ? "recharge-transactionId-error" : undefined}
                  value={formData.transactionId}
                  onChange={handleInputChange}
                  disabled={isFormDisabled}
                  maxLength={5}
                  onPaste={event=>{const digits=normalizePaymentDigits(event.clipboardData.getData('text')).replace(/\s/g,'');if(/^\d{5,}$/.test(digits)){event.preventDefault();setFormData(previous=>({...previous,transactionId:digits.slice(-5)}));setErrors(previous=>({...previous,transactionId:undefined}));}}}
                  className="bg-transparent outline-none flex-1 text-sm"
                  placeholder={t("transaction_id_placeholder")}
                />
              </div>
              {errors.transactionId && (
                <p id="recharge-transactionId-error" role="alert" className="text-xs text-red-500">{errors.transactionId}</p>
              )}
              <p className="text-xs text-white/50">{t("transaction_id_note")}</p><p className="text-xs text-[var(--gold)]">{t('wallet_tx_example')}</p>
            </div>

            <div className="space-y-1">
              <label htmlFor="recharge-amount" className="text-xs uppercase text-white/60">{t("recharge_amount")}</label>
              <div
                className={`flex items-center gap-1 border rounded px-2 py-3 ${
                  errors.amount ? "border-red-500" : "border-white/10"
                } ${isFormDisabled && "opacity-60"}`}
              >
                <CoinIcon />
                <input
                  id="recharge-amount" name="amount" inputMode="numeric" autoComplete="off"
                  aria-invalid={Boolean(errors.amount)}
                  aria-describedby={errors.amount ? "recharge-amount-error" : undefined}
                  value={formData.amount}
                  onChange={handleInputChange}
                  disabled={isFormDisabled}
                  className="bg-transparent outline-none flex-1 text-sm"
                  placeholder={t("amount_placeholder")}
                />
              </div>
              {errors.amount && <p id="recharge-amount-error" role="alert" className="text-xs text-red-500">{errors.amount}</p>}
              <p className="text-xs text-white/50">{t("amount_note")} · {t('wallet_minimum')}</p>
              <div className="flex flex-wrap gap-2">{[5000,10000,20000].map(amount=><button type="button" key={amount} disabled={isFormDisabled} onClick={()=>{setFormData(previous=>({...previous,amount:String(amount)}));setErrors(previous=>({...previous,amount:undefined}));}} className="min-h-11 rounded-lg border border-[var(--gold)]/30 px-3 text-sm text-[var(--gold)] disabled:opacity-50">{amount.toLocaleString()}</button>)}</div>
            </div>

            <button type="submit"
              disabled={isFormDisabled||recipientLoading||!recipient||recipientExpired}
              className={`w-full py-2 rounded-lg bg-[var(--casino-green)] text-black font-black uppercase tracking-wide brightness-200 transition
                ${loading ? "opacity-70 cursor-not-allowed animate-pulse" : ""}
                ${!game.user ? "opacity-50 cursor-not-allowed" : ""}
                ${hasPendingRecharge ? "opacity-50 cursor-not-allowed" : ""}
               `}
            >
              {loading
  ? t("submitting")
  : !game.user
  ? t("please_login")
  : hasPendingRecharge
  ? t("has_pending_recharge")
  : t("wallet_review_button")}
            </button>
          </form>

          <details className="rounded-lg border border-white/10 p-3"><summary className="cursor-pointer min-h-11 flex items-center text-sm font-bold text-[var(--gold)]">{t('wallet_help_history')} ▾</summary><div className="space-y-5">
            <h3 className="text-lg font-black text-[var(--gold)]">{t("how_to_find_tx_id")}</h3>
            <p className="text-sm text-white/70 leading-relaxed">
              {method === "kpay" ? t("kpay_guide_text") : t("wave_guide_text")}
            </p>

            <img loading="lazy" decoding="async"
              src={TX_GUIDE_IMAGES[method]}
              className="rounded-lg border border-[var(--gold)]/20 w-full"
              alt={t("tx_guide_image")}
            />

                        {/* {game.rechargeHistory && game.rechargeHistory.length > 0 && (
              <div className="mt-6 p-4 bg-white/5 rounded-lg border border-white/10">
                <h4 className="text-sm font-black text-[var(--gold)] mb-3 flex items-center gap-2">
                  <span>📜</span> {t("previous_recharges") || "Previous Recharges"}
                </h4>
                <div className="space-y-3">
                  {game.rechargeHistory.map((recharge) => (
                    <div
                      key={recharge.id}
                      className="text-xs bg-black/30 rounded-lg p-3 border border-white/10 hover:border-[var(--gold)]/30 transition"
                    >
                      <div className="flex justify-between items-start mb-2">
                        <div>
                          <span className="text-white/50">{t("id")}:</span>
                          <span className="text-white ml-1 font-mono">#{recharge.id}</span>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            normalizeStatus(recharge.status) === "completed"
                              ? "bg-[var(--casino-green)]/20 text-[var(--casino-green)]"
                              : normalizeStatus(recharge.status) === "pending"
                              ? "bg-yellow-500/20 text-yellow-500"
                              : "bg-red-500/20 text-red-500"
                          }`}
                        >
                          {statusText(recharge.status)}
                        </span>
                      </div>
                      {normalizeStatus(recharge.status) === "cancelled" && (recharge as any).reason && (
                        <p className="text-[11px] text-red-400 mb-2">{t("reason_label")}: {(recharge as any).reason}</p>
                      )}
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div>
                          <p className="text-white/40">{t("amount")}</p>
                          <p className="text-white font-bold">
                            {recharge.amount.toLocaleString()} Ks
                          </p>
                        </div>
                        <div>
                          <p className="text-white/40">{t("payment_method")}</p>
                          <p className="text-white">
                            {recharge.method === "kpay" ? "KBZ Pay" : "Wave Pay"}
                          </p>
                        </div>
                        <div>
                          <p className="text-white/40">{t("account_name")}</p>
                          <p className="text-white truncate">{recharge.acc_name}</p>
                        </div>
                        <div>
                          <p className="text-white/40">{t("phone_number")}</p>
                          <p className="text-white text-[10px]">{recharge.acc_number}</p>
                        </div>
                        {recharge.transaction_number && (
                          <div className="col-span-2">
                            <p className="text-white/40">{t("transaction_id")}</p>
                            <p className="text-white font-mono text-[10px]">{recharge.transaction_number}</p>
                          </div>
                        )}
                      </div>
                      {normalizeStatus(recharge.status) === "completed" && Number((recharge as any).bonus_amount) > 0 && (
                        <p className="text-[11px] text-amber-300 mb-1">🎁 {t("daily_bonus_credited").replace("{amount}", Number((recharge as any).bonus_amount).toLocaleString())}</p>
                      )}
                      <div className="mt-2 pt-2 border-t border-white/5">
                        <p className="text-white/30 text-[9px]">
                          {formatDateTime(recharge.created_at)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )} */}
<div className="mt-6 p-4 bg-white/5 rounded-lg border border-white/10">
  <h4 className="text-sm font-black text-[var(--gold)] mb-3 flex items-center gap-2">
    <span>📜</span> {t("previous_recharges") || "Previous Recharges"}
  </h4>

  {game.rechargeHistory && game.rechargeHistory.length > 0 ? (
    <div className="space-y-3">
      {game.rechargeHistory.map((recharge) => (
        <div
          key={recharge.id}
          className="text-xs bg-black/30 rounded-lg p-3 border border-white/10 hover:border-[var(--gold)]/30 transition"
        >
          <div className="flex justify-between items-start mb-2">
            <div>
              <span className="text-white/50">{t("id")}:</span>
              <span className="text-white ml-1 font-mono">#{recharge.id}</span>
            </div>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                normalizeStatus(recharge.status) === "completed"
                  ? "bg-[var(--casino-green)]/20 text-[var(--casino-green)]"
                  : normalizeStatus(recharge.status) === "pending"
                  ? "bg-yellow-500/20 text-yellow-500"
                  : "bg-red-500/20 text-red-500"
              }`}
            >
              {statusText(recharge.status)}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div>
              <p className="text-white/40">{t("amount")}</p>
              <p className="text-white font-bold">
                {recharge.amount.toLocaleString()} {translate("currency_short")}
              </p>
            </div>

            <div>
              <p className="text-white/40">{t("payment_method")}</p>
              <p className="text-white">
                {recharge.method === "kpay" ? "KBZ Pay" : "Wave Pay"}
              </p>
            </div>

            <div>
              <p className="text-white/40">{t("account_name")}</p>
              <p className="text-white truncate">{recharge.acc_name}</p>
            </div>

            <div>
              <p className="text-white/40">{t("phone_number")}</p>
              <p className="text-white text-[10px]">
                {recharge.acc_number}
              </p>
            </div>

            {recharge.transaction_number && (
              <div className="col-span-2">
                <p className="text-white/40">{t("transaction_id")}</p>
                <p className="text-white font-mono text-[10px]">
                  {recharge.transaction_number}
                </p>
              </div>
            )}
          </div>

          <div className="mt-2 pt-2 border-t border-white/5">
            <p className="text-white/30 text-[9px]">
              {formatDateTime(recharge.created_at)}
            </p>
          </div>
        </div>
      ))}
    </div>
  ) : (
    <div className="py-6 text-center">
      <p className="text-white/40 text-sm">
        {t("no_recharge_history") || "No recharge history"}
      </p>
    </div>
  )}
</div>

            {game.pendingRecharges && game.pendingRecharges.length > 0 && (
              <div className="mt-6 p-4 bg-white/5 rounded-lg border border-[var(--gold)]/20">
                <h4 className="text-sm font-black text-[var(--gold)] mb-2">{t("recent_pending_recharges")}</h4>
                {game.pendingRecharges.map((recharge) => (
                  <div
                    key={recharge.id}
                    className="text-xs text-white/70 border-b border-white/10 py-2 last:border-0"
                  >
                    <div className="flex justify-between">
                      <span>{t("id")}: #{recharge.id}</span>
                      <span className="text-[var(--gold)]">
                        {recharge.amount.toLocaleString()} {translate("currency_short")}
                      </span>
                    </div>
                    <div className="flex justify-between text-[10px] text-white/50">
                      <span>{recharge.method === "kpay" ? "KBZ Pay" : "Wave Pay"}</span>
                      <span className="text-yellow-500">
                        {statusText(recharge.status)}
                      </span>
                    </div>
                    <div className="text-[9px] text-white/30 mt-1">
                      {formatDateTime(recharge.created_at)}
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

export default RechargePage;
