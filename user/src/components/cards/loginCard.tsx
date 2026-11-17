import { readableError } from '../../i18n';
import { useLanguage, translate } from '../../i18n';
import { TEST_SERVER_ORIGIN } from "../../config";

import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  FaLock,
  FaEye,
  FaEyeSlash,
  FaSignInAlt,
  FaSpinner,
  FaUser,
  FaTelegram,
  FaTimes,
} from "react-icons/fa";

const BASE_URL = TEST_SERVER_ORIGIN;
const SUPPORT_TELEGRAM = "#testing-support-disabled";




interface LoginCardProps {
  onSwitchToRegister: () => void;
  onSuccess?: () => void;
}

export default function LoginCard({ onSwitchToRegister, onSuccess }: LoginCardProps) {
  const navigate = useNavigate();

  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [showSupportPopup, setShowSupportPopup] = useState(false);

  const [language, setLanguage] = useLanguage();

  const [formData, setFormData] = useState({
    identifier: "",
    password: "",
    rememberMe: false,
  });
  const [errors, setErrors] = useState({
    identifier: "",
    password: "",
    general: "",
  });

  const t = (key: string): string => {
    return translate(key, language);
  };


  const validateForm = () => {
    let isValid = true;
    const newErrors = { identifier: "", password: "", general: "" };

    if (!formData.identifier.trim()) {
      newErrors.identifier = t("identifier_error_empty");
      isValid = false;
    }
    if (!formData.password) {
      newErrors.password = t("password_error_empty");
      isValid = false;
    }

    setErrors(newErrors);
    return isValid;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    setIsLoading(true);
    setErrors((prev) => ({ ...prev, general: "" }));

    try {
      const response = await fetch(`${BASE_URL}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: formData.identifier,
          password: formData.password,
          rememberMe: formData.rememberMe,
          language,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(readableError(data.detail, t("general_error")));
      }

      localStorage.setItem(
        "user",
        JSON.stringify({
          user_id: data.user_id,
          username: data.username,
          balance: data.balance,
          language: data.language || language,
        })
      );
      localStorage.setItem("token", data.token);

      if (data.language && data.language !== language) {
        setLanguage(data.language);
        localStorage.setItem("language", data.language);
      }

      // Push permission is no longer requested here: it is asked once after the first login (PushPrompt),
      // and users can enable it later from Profile > Settings. Login never depends on it.

      onSuccess?.();
      navigate("/");
    } catch (error: any) {
      if (error.message === "Failed to fetch") {
        setErrors((prev) => ({ ...prev, general: t("network_error_retry") }));
        return;
      }
      setErrors((prev) => ({
        ...prev,
        general: readableError(error.message, t("general_error")),
      }));
    } finally {
      setIsLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
    if (errors[name as keyof typeof errors]) {
      setErrors((prev) => ({ ...prev, [name]: "" }));
    }
  };

  // Login button is only disabled during loading or subscribing
  const isLoginDisabled = isLoading;

  return (
    <div className="max-h-[85vh] overflow-y-auto custom-scrollbar rounded-xl border border-[var(--gold)]/30 bg-gradient-to-br from-[#0f0f0f] to-black p-6 sm:p-8 shadow-2xl">
      {showSupportPopup && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="relative w-full max-w-md rounded-xl border border-[var(--gold)]/30 bg-gradient-to-br from-black/90 to-black/70 p-6 shadow-2xl">
            <button
              onClick={() => setShowSupportPopup(false)}
              className="absolute right-4 top-4 text-[var(--text-dim)] hover:text-[var(--gold)] transition"
            >
              <FaTimes size={20} />
            </button>

            <div className="text-center mb-6">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-[#0088cc]/20 mb-4">
                <FaTelegram className="text-3xl text-[#0088cc]" />
              </div>
              <h3 className="text-xl font-bold text-[var(--gold)] mb-2">{t("contact_support")}</h3>
              <p className="text-[var(--text-dim)]">{t("contact_support_desc")}</p>
            </div>

            <a
              href={SUPPORT_TELEGRAM}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-col items-center justify-center w-full py-3 px-4 rounded-lg bg-[#0088cc] hover:bg-[#006aa3] transition-all text-white font-bold tracking-wider"
            >
              <div className="flex items-center justify-center gap-3 text-base">
                <FaTelegram className="text-xl" />
                {t("contact_support_btn")}
              </div>
              <div className="text-[10px] opacity-80 font-normal mt-1">
                💡 {t("vpn_note")}
              </div>
            </a>

            <p className="text-center text-xs text-[var(--text-dim)]/50 mt-4">
              {t("support_hours")}
            </p>
          </div>
        </div>
      )}

      <div className="text-center mb-6">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full border-2 border-[var(--gold)] bg-gradient-to-b from-[var(--casino-green)] to-[var(--casino-green-dark)] mb-3 shadow-[var(--gold-glow-subtle)] overflow-hidden">
          <img data-brand-logo loading="lazy" decoding="async"
  src={t("logo_src")}
  alt={t("brand_name")}
            className="w-full h-full object-contain p-1"
          />
        </div>
        <h1 className="text-2xl sm:text-3xl font-black tracking-wider">
          <span className="text-white">{t('brand_name')}</span>
        </h1>
        <p className="text-[var(--text-dim)] mt-2 text-sm">{t("welcome_back")}</p>
      </div>

      {errors.general && (
        <div className="mb-4 p-3 bg-red-500/20 border border-red-500/50 rounded-lg text-red-500 text-sm text-center">
          {errors.general}
        </div>
      )}

      <button data-login-register-bonus type="button" onClick={onSwitchToRegister} className="mb-4 block w-full rounded-xl border border-[var(--gold)]/40 bg-[var(--gold)]/10 p-3 text-center transition hover:bg-[var(--gold)]/15"><p className="text-sm font-bold leading-loose text-[var(--gold)]">🎁 {t('login_register_bonus')}</p><span className="mt-2 inline-flex min-h-11 items-center justify-center rounded-lg bg-[var(--gold)] px-4 py-2 text-sm font-bold text-black">{t('register_now')}</span></button>
      <form noValidate onSubmit={handleSubmit} className="space-y-6">
        <div className="space-y-2">
          <label className="text-sm font-bold text-[var(--gold)] flex items-center gap-2">
            <FaUser className="text-xs" /> {t("identifier")}
          </label>
          <div className="relative">
            <input
              type="text"
              name="identifier" aria-label={translate("ui_identifier")}
              value={formData.identifier}
              onChange={handleChange}
              className={`w-full bg-black/50 border ${
                errors.identifier ? "border-red-500" : "border-[var(--gold)]/30"
              } rounded-lg py-3 px-4 text-white placeholder-[var(--text-dim)]/50 focus:outline-none focus:border-[var(--gold)] transition font-mono`}
              placeholder={t("identifier_placeholder")}
            />
            <FaUser className="absolute right-4 top-1/2 -translate-y-1/2 text-[var(--text-dim)]/50 text-sm" />
          </div>
          {errors.identifier && (
            <p className="text-red-500 text-xs mt-1">{errors.identifier}</p>
          )}
        </div>

        <div className="space-y-2">
          <label className="text-sm font-bold text-[var(--gold)] flex items-center gap-2">
            <FaLock className="text-xs" /> {t("password")}
          </label>
          <div className="relative">
            <input
              type={showPassword ? "text" : "password"}
              name="password" aria-label={translate("password")}
              value={formData.password}
              onChange={handleChange}
              className={`w-full bg-black/50 border ${
                errors.password ? "border-red-500" : "border-[var(--gold)]/30"
              } rounded-lg py-3 px-4 text-white placeholder-[var(--text-dim)]/50 focus:outline-none focus:border-[var(--gold)] transition font-mono`}
              placeholder={t("password_placeholder")}
            />
            <button
              type="button"
              aria-label={t(showPassword ? "password_hide" : "password_show")}
              aria-pressed={showPassword}
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-4 top-1/2 -translate-y-1/2 text-[var(--text-dim)]/50 hover:text-[var(--gold)] transition"
            >
              {showPassword ? <FaEyeSlash /> : <FaEye />}
            </button>
          </div>
          {errors.password && (
            <p className="text-red-500 text-xs mt-1">{errors.password}</p>
          )}
        </div>

        <div className="flex items-center justify-end text-sm">
          <button
            type="button"
            onClick={() => setShowSupportPopup(true)}
            className="text-[var(--gold)] hover:text-[var(--gold-dim)] transition hover:underline flex items-center gap-1 bg-transparent border-none cursor-pointer"
          >
            <FaTelegram className="text-[#0088cc]" />
            {t("forgot_password")}
          </button>
        </div>

        <button
          type="submit"
          disabled={isLoginDisabled}
          className={`w-full py-3 px-4 rounded-lg text-white font-bold text-lg tracking-wider transition-all transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 flex items-center justify-center gap-2 shadow-[var(--gold-glow-subtle)] ${
            isLoginDisabled
              ? "bg-gray-600 cursor-not-allowed"
              : "bg-gradient-to-b from-[var(--casino-green)] to-[var(--casino-green-dark)] hover:from-[var(--casino-green-dark)] hover:to-[var(--casino-green)]"
          }`}
        >
          {isLoading ? (
            <>
              <FaSpinner className="animate-spin" />
              {t("logging_in")}
            </>
          ) : (
            <>
              <FaSignInAlt />
              {t("login_btn")}
            </>
          )}
        </button>


      </form>
    </div>
  );
}
