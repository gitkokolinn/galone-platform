import { useLanguage, translate } from '../i18n';
import { useState, useEffect } from "react";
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

  useEffect(() => {
    if (!game.user?.user_id) return;
    game.getFullProfile(game.user.user_id).then(setProfile).catch(console.error);
  }, [game.user?.user_id]);

  const isTelegramUser = profile?.phone?.startsWith("tg") ?? false;

  const handleSubmit = async () => {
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
      setError(err?.response?.data?.detail || err?.message || t("cp_failed"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white flex flex-col">
      <div className="sticky top-0 z-20 flex items-center gap-3 py-4 px-4 sm:px-6 border-b border-[var(--gold)]/40 bg-[#0a0a0a]/90 backdrop-blur-md">
        <button
          onClick={() => navigate(-1)}
          className="hit-area text-white/40 hover:text-[var(--gold)] transition p-1"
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
              <FaLock className="text-2xl text-white/30" />
            </div>
            <p className="text-white font-bold">{t("cp_cannot_change")}</p>
            <p className="text-sm text-white/40 leading-relaxed">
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
          <div className="rounded-2xl border border-white/10 bg-black/30 p-6 space-y-5">
            <div className="flex items-center justify-center w-16 h-16 mx-auto rounded-full border-2 border-[var(--gold)] bg-[var(--gold)]/10">
              <FaLock className="text-2xl text-[var(--gold)]" />
            </div>

            <p className="text-center text-sm text-white/40">
              {t("cp_subtitle")}
            </p>

            <PasswordField
              label={t("cp_current_password")}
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

            {error && (
              <div className="rounded-lg bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-400">
                {error}
              </div>
            )}

            {success && (
              <div className="rounded-lg bg-[var(--casino-green)]/10 border border-[var(--casino-green)]/30 px-4 py-3 text-sm text-[var(--casino-green)] flex items-center gap-2">
                <FaCheck /> {t("cp_success")}
              </div>
            )}

            <button
              onClick={handleSubmit}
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
          </div>
        )}
      </div>
    </div>
  );
};

const PasswordField = ({
  label, value, onChange, show, onToggle, placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  show: boolean;
  onToggle: () => void;
  placeholder: string;
}) => (
  <div className="space-y-1.5">
    <label className="text-xs uppercase tracking-wider text-white/40 font-bold">{label}</label>
    <div className="flex items-center gap-2 bg-white/5 border border-white/10 rounded-xl px-3 py-3 focus-within:border-[var(--gold)]/50 transition">
      <FaLock className="text-white/20 text-xs shrink-0" />
      <input
        aria-label={label}
        type={show ? "text" : "password"}
        value={value}
        onChange={(e) =>
          onChange(e.target.value)
        }
        placeholder={placeholder}
        className="flex-1 bg-transparent text-sm text-white placeholder-white/20 outline-none"
      />
      <button type="button" onClick={onToggle} className="text-white/30 hover:text-white/60 transition shrink-0">
        {show ? <FaEyeSlash className="text-xs" /> : <FaEye className="text-xs" />}
      </button>
    </div>
  </div>
);

export default ChangePasswordPage;
