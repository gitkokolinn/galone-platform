import {requestSignal} from '../utils/requestDeadline';
import {loginDestination} from '../utils/loginDestination';
import {pendingReferral} from '../utils/referralCode';
import {useSupportContact} from '../hooks/useSupportContact';
import { readableError } from '../i18n';
import { useLanguage, translate } from '../i18n';
import { TEST_SERVER_ORIGIN } from "../config";
import { useEffect, useState } from "react";
import { useNavigate, Link, useSearchParams } from "react-router-dom";
import {
  FaLock,
  FaEye,
  FaEyeSlash,
  FaSignInAlt,
  FaSpinner,
  FaUser,
  FaTelegram,
  FaTimes,
  FaGlobe,
} from "react-icons/fa";
import { useGame } from "../hooks/useGame";

// Import translations

const BASE_URL = TEST_SERVER_ORIGIN;

type Language = "ch" | "my";


const LoginPage = () => {
  const game = useGame();
  const support=useSupportContact();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const destination=loginDestination(searchParams.get("next"));

  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [showSupportPopup, setShowSupportPopup] = useState(false);
  const [showLanguageMenu, setShowLanguageMenu] = useState(false);

  // Language state
  const [language, setLanguage] = useLanguage();
  useEffect(() => {
    setErrors(previous => Object.fromEntries(Object.keys(previous).map(key => [key, ""])) as typeof previous);
  }, [language]);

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

  useEffect(() => {
    if (searchParams.get("reason") === "password-changed") setErrors(previous => ({ ...previous, general: translate("password_changed_signin", language) }));
    if (["session-expired","session-ended"].includes(searchParams.get("reason") || "")) {
      setErrors(previous => ({ ...previous, general: translate("session_ended", language) }));
    }
  }, [searchParams, language]);

  // Save language to localStorage when changed
  useEffect(() => {
    localStorage.setItem("language", language);
  }, [language]);

  useEffect(() => {
    let active = true;
    const check = async () => {
 
      const status = await game.checkAuth();
      if (active && status) navigate(destination);
    };
    check();
    return () => { active = false; };
  }, []);

  // Get translation function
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
      // UPDATED: Send language with login request
      const response = await fetch(`${BASE_URL}/api/auth/login`, {
        method: "POST",
        signal: requestSignal(),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: formData.identifier,
          password: formData.password,
          rememberMe: formData.rememberMe,
          language: language, // ADDED: Send current language preference
        }),
        credentials: "include",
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
          language: data.language || language, // Save language from response
        })
      );
      localStorage.setItem("token", data.token);
      
      // Update language from response if different
      if (data.language && data.language !== language) {
        setLanguage(data.language);
        localStorage.setItem("language", data.language);
      }
      
      navigate(destination);
    } catch (error: any) {
      if (error.message === "Failed to fetch") {
        setErrors((prev)=> ({
          ...prev, general: t("network_error_retry")
        }))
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

  // Handle language change without page reload
  const handleLanguageChange = (lang: Language) => {
    setLanguage(lang);
    localStorage.setItem("language", lang);
    setShowLanguageMenu(false);
    // No reload needed - translations will update immediately
  };

  // Get invite code from URL params to preserve when navigating to register
  const inviteCode = pendingReferral(searchParams);
  const registerParams = new URLSearchParams({next:destination});
  if(inviteCode)registerParams.set("ref",inviteCode);
  const registerLink = `/register?${registerParams}`;

  return (
    <div className="legacy-auth h-screen bg-[#0a0a0a] text-white flex flex-col overflow-hidden">
      <div className="fixed inset-0 bg-gradient-to-br from-[var(--bg-primary)] via-[var(--bg-secondary)] to-[var(--bg-tertiary)]" />
      <div className="fixed inset-0 bg-[repeating-linear-gradient(135deg,transparent,transparent_25px,rgba(220,20,60,0.03)_35px,rgba(220,20,60,0.03)_90px)]" />
      <div className="fixed top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-[var(--gold)] to-transparent" />
      <div className="fixed bottom-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-[var(--gold)] to-transparent" />
      <div className="fixed top-20 left-10 w-24 h-24 rounded-full border-4 border-[var(--gold)]/20 opacity-20 animate-pulse hidden sm:block" />
      <div className="fixed bottom-20 right-10 w-32 h-32 rounded-full border-4 border-[var(--casino-green)]/20 opacity-20 animate-pulse delay-1000 hidden sm:block" />

      {/* Language Selector Button */}
      <div className="legacy-auth-language fixed top-4 right-4 z-50">
        <button
          onClick={() => setShowLanguageMenu(!showLanguageMenu)}
          className="flex items-center gap-2 px-3 py-2 rounded-lg bg-black/80 border border-[var(--gold)]/30 hover:border-[var(--gold)] transition text-white backdrop-blur-sm"
        >
          <FaGlobe />
          <span>{language === 'ch' ? '中文' : 'မြန်မာ'}</span>
        </button>
        {showLanguageMenu && (
          <>
            <div 
              className="fixed inset-0 z-40"
              onClick={() => setShowLanguageMenu(false)}
            />
            <div className="absolute right-0 mt-2 w-32 rounded-lg bg-black/90 border border-[var(--gold)]/30 backdrop-blur-sm overflow-hidden z-50">
              <button
                onClick={() => handleLanguageChange('ch')}
                className={`w-full px-4 py-2 text-left hover:bg-[var(--gold)]/20 transition ${language === 'ch' ? 'text-[var(--gold)]' : 'text-white'}`}
              >
                中文
              </button>
              <button
                onClick={() => handleLanguageChange('my')}
                className={`w-full px-4 py-2 text-left hover:bg-[var(--gold)]/20 transition ${language === 'my' ? 'text-[var(--gold)]' : 'text-white'}`}
              >
                မြန်မာ
              </button>
            </div>
          </>
        )}
      </div>

      {showSupportPopup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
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
              <p className="text-[var(--text-dim)]">
                {t("contact_support_desc")}
              </p>
            </div>

            <a
              href={support?.url}
              aria-disabled={!support}
              tabIndex={support?0:-1}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-col items-center justify-center w-full py-3 px-4 rounded-lg bg-[#0088cc] hover:bg-[#006aa3] transition-all text-white font-bold tracking-wider"
            >
              <div className="flex items-center justify-center gap-3 text-base">
                <FaTelegram className="text-xl" />
                {t(support?"contact_support_btn":"support_not_configured")}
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

      <div className="relative z-10 flex-1 overflow-y-auto">
        <div className="min-h-full flex items-center justify-center p-4">
          <div className="w-full max-w-md py-8">
            <div className="text-center mb-8">
              <div className="text-center mb-1">
                <div className="inline-flex items-center justify-center w-20 h-20 rounded-full mb-4 overflow-hidden">
                  <img data-brand-logo loading="lazy" decoding="async"
  src={t("logo_src")}
  alt={t("brand_name")}
  className="w-full h-full object-cover"
/>
                </div>
              </div>
              
              <p className="text-[var(--text-dim)] mt-2 text-sm">
                {t("welcome_back")}
              </p>
            </div>

            <div className="rounded-xl border border-[var(--gold)]/30 bg-gradient-to-br from-black/70 to-black/30 backdrop-blur-sm p-6 sm:p-8 shadow-2xl">
              {errors.general && (
                <div className="mb-4 p-3 bg-red-500/20 border border-red-500/50 rounded-lg text-red-500 text-sm text-center">
                  {errors.general}
                </div>
              )}

                <Link data-login-register-bonus to={registerLink} className="mb-4 block rounded-xl border border-[var(--gold)]/40 bg-[var(--gold)]/10 p-4 text-center transition hover:bg-[var(--gold)]/15">
                  <span aria-hidden="true" className="text-xl">🎁</span>
                  <p className="mt-2 text-sm font-bold leading-loose text-[var(--gold)]">{t("login_register_bonus")}</p>
                  <span className="mt-3 inline-flex min-h-11 items-center justify-center rounded-lg bg-[var(--gold)] px-5 py-2 text-sm font-bold text-black">{t("register_now")}</span>
                </Link>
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
                      name="password" aria-label={translate("password")} autoCapitalize="none" autoCorrect="off"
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
                  disabled={isLoading}
                  className="w-full py-3 px-4 rounded-lg bg-gradient-to-b from-[var(--casino-green)] to-[var(--casino-green-dark)] text-white font-bold text-lg tracking-wider hover:from-[var(--casino-green-dark)] hover:to-[var(--casino-green)] transition-all transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 flex items-center justify-center gap-2 shadow-[var(--gold-glow-subtle)]"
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
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
