import SubmissionNotice from '../components/submissionNotice';
import { readableError, useLanguage, translate } from '../i18n';
import { useState, useEffect, useRef, useId } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { FaLock, FaEye, FaEyeSlash, FaChevronLeft, FaCheck } from "react-icons/fa";
import { useGame } from "../hooks/useGame";
import type { FullProfile } from "../hooks/useGame";




interface OutletContext {
  game: ReturnType<typeof useGame>;
}

const ChangePasswordPage = () => {
  const navigate = useNavigate();
  const { game } = useOutletContext<OutletContext>();

  const [language] = useLanguage();

  const t = (key: string): string => {
    return translate(key, language);
  };

  const [profile, setProfile] = useState<FullProfile | null>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const submitting=useRef(false);

  useEffect(() => {
    if (!game.user?.user_id) return;
    game.getFullProfile(game.user.user_id).then(setProfile).catch(console.error);
  }, [game.user?.user_id]);

  const isTelegramUser = profile?.phone?.startsWith("tg") ?? false;

  const handleSubmit = async () => {
    if(submitting.current)return;
    setError(null);

    if (!currentPassword || !newPassword || !confirmPassword) {
      setError(t("cp_all_fields_required"));
      return;
    }
    if (Array.from(newPassword).length < 6) {
      setError(t("password_length_invalid"));
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(t("password_error_mismatch"));
      return;
    }
    if (!game.user?.user_id) {
      setError(t("cp_user_not_found"));
      return;
    }

    submitting.current=true;
    setLoading(true);
    try {
      await game.changePassword(currentPassword, newPassword);
      setSuccess(true);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      window.location.replace("/login?reason=password-changed");
    } catch (err: any) {
      setError(readableError(err?.response?.data?.detail || err?.message,t("cp_failed")));
    } finally {
      submitting.current=false;
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white flex flex-col">
      {error&&<SubmissionNotice type="error" title={t('wallet_details_needed')} message={error} closeLabel={t('notice_close')} onClose={()=>setError(null)}/>}
      <div className="sticky top-0 z-20 flex items-center gap-3 py-4 px-4 sm:px-6 border-b border-[var(--gold)]/40 bg-[#0a0a0a]/90 backdrop-blur-md">
        <button
          type="button" aria-label={t("back")} onClick={() => navigate(-1)}
          className="hit-area text-white/75 hover:text-[var(--gold)] transition p-1"
        >
          <FaChevronLeft />
        </button>
        <h1 className="text-lg sm:text-xl font-bold tracking-wide">
          {t("cp_title")}<span className="text-[var(--gold)]">{t("cp_title_gold")}</span>
        </h1>
      </div>

      <div className="flex-1 px-4 py-8 max-w-md mx-auto w-full space-y-5">
        {isTelegramUser ? (
          <div className="rounded-2xl border border-white/10 bg-black/30 p-8 flex flex-col items-center gap-4 text-center">
            <div className="flex items-center justify-center w-16 h-16 rounded-full border-2 border-white/20 bg-white/5">
              <FaLock className="text-2xl text-white/70" />
            </div>
            <p className="text-white font-bold">{t("cp_cannot_change")}</p>
            <p className="text-sm text-white/75 leading-relaxed">
              {t("cp_telegram_desc")}
            </p>
            <button
              onClick={() => navigate(-1)}
              className="mt-2 px-6 py-2.5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-sm font-bold text-white/60 transition"
            >
              {t("cp_back")}
            </button>
          </div>
        ) : (
          <form noValidate aria-busy={loading} onSubmit={event=>{event.preventDefault();void handleSubmit()}} className="rounded-2xl border border-white/10 bg-black/30 p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-center w-16 h-16 mx-auto rounded-full border-2 border-[var(--gold)] bg-[var(--gold)]/10">
              <FaLock className="text-2xl text-[var(--gold)]" />
            </div>

            <p className="text-center text-sm text-white/75">
              {t("cp_subtitle")}
            </p>

            <PasswordField
              current label={t("cp_current_password")}
              value={currentPassword}
              onChange={setCurrentPassword}
              show={showCurrent}
              onToggle={() => setShowCurrent((v) => !v)}
              placeholder={t("cp_current_placeholder")}
            />
            <PasswordField
              label={t("cp_new_password")}
              value={newPassword}
              onChange={setNewPassword}
              show={showNew}
              onToggle={() => setShowNew((v) => !v)}
              placeholder={t("cp_new_placeholder")}
            />
            <PasswordField
              label={t("cp_confirm_password")}
              value={confirmPassword}
              onChange={setConfirmPassword}
              show={showConfirm}
              onToggle={() => setShowConfirm((v) => !v)}
              placeholder={t("cp_confirm_placeholder")}
            />



            {success && (
              <div role="status" className="rounded-lg bg-[var(--casino-green)]/10 border border-[var(--casino-green)]/30 px-4 py-3 text-sm text-[var(--casino-green)] flex items-center gap-2">
                <FaCheck /> {t("cp_success")}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-[var(--gold)] text-black font-black text-sm hover:brightness-110 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {loading ? (
                <span className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
              ) : (
                <FaLock />
              )}
              {loading ? t("cp_submitting") : t("cp_submit")}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

function PasswordField({label,value,onChange,show,onToggle,placeholder,current=false}:{label:string;value:string;onChange:(value:string)=>void;show:boolean;onToggle:()=>void;placeholder:string;current?:boolean}){
 const id=useId(),[language]=useLanguage();
 return <div className="space-y-2"><label htmlFor={id} className="text-xs font-bold text-white/80">{label}</label><div className="flex min-h-12 items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 focus-within:border-[var(--gold)]/60"><FaLock aria-hidden="true" className="shrink-0 text-xs text-[var(--gold)]"/><input id={id} aria-label={label} autoComplete={current?'current-password':'new-password'} type={show?'text':'password'} value={value} onChange={event=>onChange(event.target.value)} placeholder={placeholder} className="min-w-0 flex-1 bg-transparent py-3 text-sm text-white outline-none placeholder:text-white/45"/><button type="button" aria-label={translate(show?'password_hide':'password_show',language)} aria-pressed={show} onClick={onToggle} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--gold)] hover:bg-white/10">{show?<FaEyeSlash aria-hidden="true"/>:<FaEye aria-hidden="true"/>}</button></div></div>;
}
export default ChangePasswordPage;
