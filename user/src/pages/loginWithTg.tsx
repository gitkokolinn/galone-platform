import { readableError } from '../i18n';
import { translate } from '../i18n';
import { TEST_SERVER_ORIGIN } from "../config";

import { useEffect, useState } from "react";
import { useNavigate, Link, useSearchParams } from "react-router-dom";
import {
  FaLock,
  FaEye,
  FaEyeSlash,
  FaDice,
  FaSpinner,
  // FaGamepad,
  FaUser,
  FaTelegram,
  FaTimes,
} from "react-icons/fa";
import { useGame } from "../hooks/useGame";

const BASE_URL = TEST_SERVER_ORIGIN;
const SUPPORT_TELEGRAM = "#testing-support-disabled";

const LoginPage = () => {
  const game = useGame();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isTgLoading, setIsTgLoading] = useState(false);
  const [tgPolling, setTgPolling] = useState(false);
  const [showSupportPopup, setShowSupportPopup] = useState(false);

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
    const check = async () => {
      const status = await game.checkAuth();
      if (status) navigate("/");
    };
    check();
  }, []);

  useEffect(() => {
    const code = searchParams.get("tg_code");
    if (!code) return;

    const exchangeCode = async () => {
      setIsTgLoading(true);
      try {
        const res = await fetch(`${BASE_URL}/api/auth/telegram/exchange`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code }),
          credentials: "include",
        });
        const data = await res.json();
        if (!res.ok) throw new Error(readableError(data.detail, translate("ui_tg_failed")));
        localStorage.setItem(
          "user",
          JSON.stringify({
            user_id: data.user_id,
            username: data.username,
            balance: data.balance,
          })
        );
        localStorage.setItem("token", data.token);
        navigate("/");
      } catch (err: any) {
        setErrors((p) => ({ ...p, general: err.message || "Telegram登录失败" }));
      } finally {
        setIsTgLoading(false);
      }
    };

    exchangeCode();
  }, []);

  const startTelegramLogin = async () => {
    setIsTgLoading(true);
    setErrors((p) => ({ ...p, general: "" }));
    try {
      const res = await fetch(`${BASE_URL}/api/auth/telegram/init`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(readableError(data.detail, translate("ui_tg_failed")));

      const { login_token } = data;
      const deepLink = `#testing-support-disabled`;
      window.open(deepLink, "_blank");

      setTgPolling(true);
      const interval = setInterval(async () => {
        try {
          const pollRes = await fetch(`${BASE_URL}/api/auth/telegram/poll`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ login_token }),
            credentials: "include",
          });
          const pollData = await pollRes.json();
          if (pollRes.ok && pollData.token) {
            clearInterval(interval);
            setTgPolling(false);
            setIsTgLoading(false);
            localStorage.setItem(
              "user",
              JSON.stringify({
                user_id: pollData.user_id,
                username: pollData.username,
                balance: pollData.balance,
              })
            );
            localStorage.setItem("token", pollData.token);
            navigate("/");
          }
        } catch {}
      }, 3000);

      setTimeout(() => {
        clearInterval(interval);
        setTgPolling(false);
        setIsTgLoading(false);
        setErrors((p) => ({
          ...p,
          general: translate("ui_tg_timeout"),
        }));
      }, 300000);
    } catch (err: any) {
      setErrors((p) => ({
        ...p,
        general: err.message || "Telegram登录失败",
      }));
      setIsTgLoading(false);
    }
  };

  const validateForm = () => {
    let isValid = true;
    const newErrors = { identifier: "", password: "", general: "" };

    if (!formData.identifier.trim()) {
      newErrors.identifier = translate("identifier_placeholder");
      isValid = false;
    }
    if (!formData.password) {
      newErrors.password = translate("password_error_empty");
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
        }),
        credentials: "include",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(readableError(data.detail, translate("login_failed")));
      }

      localStorage.setItem(
        "user",
        JSON.stringify({
          user_id: data.user_id,
          username: data.username,
          balance: data.balance,
        })
      );
      localStorage.setItem("token", data.token);
      navigate("/");
    } catch (error: any) {
      setErrors((prev) => ({
        ...prev,
        general: error.message || "登录失败",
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

  return (
    <div className="h-screen bg-[#0a0a0a] text-white flex flex-col overflow-hidden">
      <div className="fixed inset-0 bg-gradient-to-br from-[var(--bg-primary)] via-[var(--bg-secondary)] to-[var(--bg-tertiary)]" />
      <div className="fixed inset-0 bg-[repeating-linear-gradient(135deg,transparent,transparent_25px,rgba(220,20,60,0.03)_35px,rgba(220,20,60,0.03)_90px)]" />
      <div className="fixed top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-[var(--gold)] to-transparent" />
      <div className="fixed bottom-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-[var(--gold)] to-transparent" />
      <div className="fixed top-20 left-10 w-24 h-24 rounded-full border-4 border-[var(--gold)]/20 opacity-20 animate-pulse hidden sm:block" />
      <div className="fixed bottom-20 right-10 w-32 h-32 rounded-full border-4 border-[var(--casino-green)]/20 opacity-20 animate-pulse delay-1000 hidden sm:block" />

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
              <h3 className="text-xl font-bold text-[var(--gold)] mb-2">{translate("contact_support")}</h3>
              <p className="text-[var(--text-dim)]">
                {translate("contact_support_desc")}</p>
            </div>

        <div>
  <a
    href={SUPPORT_TELEGRAM}
    target="_blank"
    rel="noopener noreferrer"
    className="w-full py-3 px-4 rounded-lg bg-[#0088cc] hover:bg-[#006aa3] transition-all text-white font-bold text-base tracking-wider flex items-center justify-center gap-3"
  >
    <FaTelegram className="text-xl" />
    {translate("contact_support")}</a>
  <p className="text-amber-400/60 text-[10px] text-center mt-2">
    {translate("vpn_note")}</p>
</div>

            <p className="text-center text-xs text-[var(--text-dim)]/50 mt-4">
              {translate("ui_support_hours")}
            </p>
          </div>
        </div>
      )}

      <div className="relative z-10 flex-1 overflow-y-auto">
        <div className="min-h-full flex items-center justify-center p-4">
          <div className="w-full max-w-md py-8">

            <div className="text-center mb-8">
              {/* <div className="inline-flex items-center justify-center w-20 h-20 rounded-full border-2 border-[var(--gold)] bg-gradient-to-b from-[var(--casino-green)] to-[var(--casino-green-dark)] mb-4 shadow-[var(--gold-glow-subtle)]">
                <FaGamepad className="text-4xl text-[var(--gold)]" />
              </div> */}
              <div className="text-center mb-1">
                <div className="inline-flex items-center justify-center w-20 h-20 rounded-full border-2 border-[var(--gold)] bg-gradient-to-b from-[var(--casino-green)] to-[var(--casino-green-dark)] mb-4 shadow-[var(--gold-glow-subtle)] overflow-hidden">
                   <img loading="lazy" decoding="async" 
                      src="/galonegalone.png" 
                      alt="GaloneGalone" 
                      className="w-full h-full object-cover"
                      />
                </div>
              </div>
              <h1 className="text-3xl sm:text-4xl font-black tracking-wider">
                <span className="text-white">{translate("brand_name")}</span>
              </h1>
              <p className="text-[var(--text-dim)] mt-2 text-sm">
                {translate("ui_login_welcome")}</p>
            </div>

            <div className="rounded-xl border border-[var(--gold)]/30 bg-gradient-to-br from-black/70 to-black/30 backdrop-blur-sm p-6 sm:p-8 shadow-2xl">

              {errors.general && (
                <div className="mb-4 p-3 bg-red-500/20 border border-red-500/50 rounded-lg text-red-500 text-sm text-center">
                  {errors.general}
                </div>
              )}

              <button
                type="button"
                onClick={startTelegramLogin}
                disabled={isTgLoading || isLoading}
                className="w-full py-3 px-4 rounded-lg bg-[#0088cc] hover:bg-[#006aa3] transition-all text-white font-bold text-base tracking-wider flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed mb-4"
              >
                {isTgLoading ? (
                  <>
                    <FaSpinner className="animate-spin" />
                    {tgPolling ? translate("ui_tg_wait") : translate("ui_tg_opening")}
                  </>
                ) : (
                  <>
                    <FaTelegram className="text-xl" />
                    {translate("ui_tg_login")}</>
                )}
              </button>
 
              <p className="text-center text-white/30 text-[0.65rem] mb-4 -mt-2">
  {translate("vpn_note")}</p>
              {tgPolling && (
                <div className="mb-4 p-3 bg-[#0088cc]/10 border border-[#0088cc]/30 rounded-lg text-[#0088cc] text-xs text-center">
                  {translate("ui_tg_open")}<strong>{translate("start")}</strong> {translate("login_btn")}</div>
              )}

              <div className="relative flex items-center mb-4">
                <div className="flex-1 h-px bg-[var(--gold)]/20" />
                <span className="px-3 text-xs text-[var(--text-dim)]">{translate("ui_or")}</span>
                <div className="flex-1 h-px bg-[var(--gold)]/20" />
              </div>

              <form onSubmit={handleSubmit} className="space-y-6">

                <div className="space-y-2">
                  <label className="text-sm font-bold text-[var(--gold)] flex items-center gap-2">
                    <FaUser className="text-xs" /> {translate("identifier")}</label>
                  <div className="relative">
                    <input
                      type="text"
                      name="identifier"
                      value={formData.identifier}
                      onChange={handleChange}
                      className={`w-full bg-black/50 border ${
                        errors.identifier ? "border-red-500" : "border-[var(--gold)]/30"
                      } rounded-lg py-3 px-4 text-white placeholder-[var(--text-dim)]/50 focus:outline-none focus:border-[var(--gold)] transition font-mono`}
                      placeholder={translate("identifier_placeholder")}
                    />
                    <FaUser className="absolute right-4 top-1/2 -translate-y-1/2 text-[var(--text-dim)]/50 text-sm" />
                  </div>
                  {errors.identifier && (
                    <p className="text-red-500 text-xs mt-1">{errors.identifier}</p>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-bold text-[var(--gold)] flex items-center gap-2">
                    <FaLock className="text-xs" /> {translate("password")}</label>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      name="password"
                      value={formData.password}
                      onChange={handleChange}
                      className={`w-full bg-black/50 border ${
                        errors.password ? "border-red-500" : "border-[var(--gold)]/30"
                      } rounded-lg py-3 px-4 text-white placeholder-[var(--text-dim)]/50 focus:outline-none focus:border-[var(--gold)] transition font-mono`}
                      placeholder={translate("password_error_empty")}
                    />
                    <button
                      type="button"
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
                    {translate("forgot_password")}</button>
                </div>

                <button
                  type="submit"
                  disabled={isLoading || isTgLoading}
                  className="w-full py-3 px-4 rounded-lg bg-gradient-to-b from-[var(--casino-green)] to-[var(--casino-green-dark)] text-white font-bold text-lg tracking-wider hover:from-[var(--casino-green-dark)] hover:to-[var(--casino-green)] transition-all transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 flex items-center justify-center gap-2 shadow-[var(--gold-glow-subtle)]"
                >
                  {isLoading ? (
                    <>
                      <FaSpinner className="animate-spin" />
                      {translate("logging_in")}</>
                  ) : (
                    <>
                      <FaDice />
                      {translate("login_btn")}</>
                  )}
                </button>

                <p className="text-center text-[var(--text-dim)] text-sm">
                  {translate("no_account")}{" "}
                  <Link
                    to="/register"
                    className="text-[var(--gold)] font-bold hover:text-[var(--gold-dim)] transition hover:underline"
                  >
                    {translate("register_now")}</Link>
                </p>
              </form>
            </div>


          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
