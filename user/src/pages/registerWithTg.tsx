import {normalizeUsername,usernameProblem,passwordEnough} from '../utils/accountInput';
import { readableError } from '../i18n';
import { translate } from '../i18n';
import { TEST_SERVER_ORIGIN } from "../config";
import { useEffect, useState } from "react";
import { useNavigate, Link, useSearchParams } from "react-router-dom";
import {
  FaUser,
  FaLock,
  FaPhone,
  FaEye,
  FaEyeSlash,
  FaDice,
  FaSpinner,
  // FaUserPlus,
  FaTelegram,
} from "react-icons/fa";
import { useGame } from "../hooks/useGame";

const BASE_URL = TEST_SERVER_ORIGIN;

const RegisterPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const game = useGame();

  const inviteCodeFromUrl = searchParams.get("invite");

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isTgLoading, setIsTgLoading] = useState(false);

  const [formData, setFormData] = useState({
    username: "",
    phone: "",
    password: "",
    confirmPassword: "",
  });

  const [errors, setErrors] = useState({
    username: "",
    phone: "",
    password: "",
    confirmPassword: "",
    general: "",
  });


  useEffect(() => {
    const check = async () => {
      const status = await game.checkAuth();
      if (status) navigate("/");
    };
    check();
  }, []);

  // Handle tg_code exchange when user returns from bot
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
          // credentials: "include",
        });
        const data = await res.json();
        if (!res.ok) throw new Error(readableError(data.detail, translate("ui_tg_register_failed")));
        localStorage.setItem("user", JSON.stringify({
          user_id: data.user_id,
          username: data.username,
          balance: data.balance,
        }));
        localStorage.setItem("token", data.token);
        navigate("/");
      } catch (err: any) {
        setErrors((p) => ({ ...p, general: err.message || "Telegram注册失败" }));
      } finally {
        setIsTgLoading(false);
      }
    };

    exchangeCode();
  }, []);

  const openTelegramBot = () => {
    // Build start param: if invite code exists, pass it; otherwise plain /start
    const startParam = inviteCodeFromUrl ? inviteCodeFromUrl : "";
    const deepLink = startParam
      ? `#testing-support-disabled`
      : `#testing-support-disabled`;
    window.open(deepLink, "_blank");
  };

  const validateForm = () => {
    let isValid = true;
    const newErrors = { username: "", phone: "", password: "", confirmPassword: "", general: "" };

    const usernameError=usernameProblem(formData.username);
    if(usernameError){newErrors.username=translate(usernameError);isValid=false;}

    if (!formData.phone.trim()) {
      newErrors.phone = translate("phone_error_empty");
      isValid = false;
    } else if (formData.phone.trim().length < 6) {
      newErrors.phone = translate("phone_error_invalid");
      isValid = false;
    }

    if (!formData.password) {
      newErrors.password = translate("password_error_empty");
      isValid = false;
    } else if (!passwordEnough(formData.password)) {
      newErrors.password = translate("password_error_weak");
      isValid = false;
    }

    if (!formData.confirmPassword) {
      newErrors.confirmPassword = translate("password_error_empty");
      isValid = false;
    } else if (formData.password !== formData.confirmPassword) {
      newErrors.confirmPassword = translate("password_error_mismatch");
      isValid = false;
    }

    setErrors(newErrors);
    return isValid;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;
    setIsLoading(true);
    setErrors((p) => ({ ...p, general: "" }));
    try {
      const res = await fetch(`${BASE_URL}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: normalizeUsername(formData.username),
          phone: formData.phone,
          password: formData.password,
          inviteCode: inviteCodeFromUrl || undefined,
        }),
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(readableError(data.detail, translate("general_error")));
      localStorage.setItem("user", JSON.stringify({
        user_id: data.user_id,
        username: data.username,
        balance: data.balance,
      }));
      localStorage.setItem("token", data.token);
      navigate("/");
    } catch (err: any) {
      setErrors((p) => ({ ...p, general: err.message || "注册失败" }));
    } finally {
      setIsLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((p) => ({ ...p, [name]: value }));
    if (errors[name as keyof typeof errors]) {
      setErrors((p) => ({ ...p, [name]: "" }));
    }
  };

  return (
    <div className="h-screen bg-[#0a0a0a] text-white flex flex-col overflow-hidden">
      <div className="fixed inset-0 bg-gradient-to-br from-[var(--bg-primary)] via-[var(--bg-secondary)] to-[var(--bg-tertiary)]" />
      <div className="fixed inset-0 bg-[repeating-linear-gradient(135deg,transparent,transparent_25px,rgba(220,20,60,0.03)_35px,rgba(220,20,60,0.03)_90px)]" />
      <div className="fixed top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-[var(--gold)] to-transparent" />
      <div className="fixed bottom-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-[var(--gold)] to-transparent" />
      <div className="fixed top-20 right-10 w-24 h-24 rounded-full border-4 border-[var(--gold)]/20 opacity-20 animate-pulse hidden sm:block" />
      <div className="fixed bottom-20 left-10 w-32 h-32 rounded-full border-4 border-[var(--casino-green)]/20 opacity-20 animate-pulse delay-1000 hidden sm:block" />

      <div className="relative z-10 flex-1 overflow-y-auto custom-scrollbar">
        <div className="min-h-full flex items-center justify-center p-4">
          <div className="w-full max-w-md py-8">

            <div className="text-center mb-6">
                    <div className="text-center mb-1">
                <div className="inline-flex items-center justify-center w-20 h-20 rounded-full border-2 border-[var(--gold)] bg-gradient-to-b from-[var(--casino-green)] to-[var(--casino-green-dark)] mb-4 shadow-[var(--gold-glow-subtle)] overflow-hidden">
                   <img loading="lazy" decoding="async" 
                      src="/galonegalone.png" 
                      alt="Galone Galone" 
                      className="w-full h-full object-cover"
                      />
                </div>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-wider">
                <span className="text-white">{translate("title")}</span>
                <span className="text-[var(--gold)]">{translate("ui_account")}</span>
              </h1>
              <p className="text-[var(--text-dim)] mt-1 text-xs sm:text-sm">
                {translate("ui_welcome")}</p>
              {inviteCodeFromUrl && (
                <div className="mt-3 inline-flex items-center gap-2 px-3 py-1 bg-[var(--gold)]/10 border border-[var(--gold)]/30 rounded-full">
                  <span className="text-xs text-[var(--gold)]">{translate("ui_invite_applied")}</span>
                  <span className="text-xs font-mono font-bold text-white">{inviteCodeFromUrl}</span>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[var(--gold)]/30 bg-gradient-to-br from-black/70 to-black/30 backdrop-blur-sm p-5 sm:p-6 shadow-2xl">

              {errors.general && (
                <div className="mb-4 p-3 bg-red-500/20 border border-red-500/50 rounded-lg text-red-500 text-sm text-center">
                  {errors.general}
                </div>
              )}

              <button
                type="button"
                onClick={openTelegramBot}
                disabled={isLoading || isTgLoading}
                className="w-full py-3 px-4 rounded-lg bg-[#0088cc] hover:bg-[#006aa3] transition-all text-white font-bold text-base tracking-wider flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed mb-4"
              >
                <FaTelegram className="text-xl" />
                {translate("ui_tg_register")}</button>

<p className="text-center text-white/30 text-[0.65rem] mb-4 -mt-2">
  {translate("vpn_note")}</p>
              <div className="relative flex items-center mb-4">
                <div className="flex-1 h-px bg-[var(--gold)]/20" />
                <span className="px-3 text-xs text-[var(--text-dim)]">{translate("ui_or")}</span>
                <div className="flex-1 h-px bg-[var(--gold)]/20" />
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">

                <div className="space-y-1">
                  <label className="text-xs sm:text-sm font-bold text-[var(--gold)] flex items-center gap-2">
                    <FaUser /> {translate("username")}</label>
                  <input
                    type="text"
                    name="username"
                    value={formData.username}
                    onChange={handleChange}
                    className={`w-full bg-black/50 border ${
                      errors.username ? "border-red-500" : "border-[var(--gold)]/30"
                    } rounded-lg py-2.5 px-3 text-sm text-white placeholder-[var(--text-dim)]/50 focus:outline-none focus:border-[var(--gold)] transition font-mono`}
                    placeholder={translate("username_placeholder")}
                    
                  />
                  {errors.username && (
                    <p className="text-red-500 text-xs mt-1">{errors.username}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="text-xs sm:text-sm font-bold text-[var(--gold)] flex items-center gap-2">
                    <FaPhone /> {translate("ui_phone_label")}</label>
                  <input
                    type="tel"
                    name="phone"
                    value={formData.phone}
                    onChange={handleChange}
                    className={`w-full bg-black/50 border ${
                      errors.phone ? "border-red-500" : "border-[var(--gold)]/30"
                    } rounded-lg py-2.5 px-3 text-sm text-white placeholder-[var(--text-dim)]/50 focus:outline-none focus:border-[var(--gold)] transition font-mono`}
                    placeholder={translate("phone_placeholder")}
                  />
                  {errors.phone && (
                    <p className="text-red-500 text-xs mt-1">{errors.phone}</p>
                  )}
                  <p className="text-[var(--text-dim)]/50 text-xs">
                    {translate("phone_example")}</p>
                </div>

                <div className="space-y-1">
                  <label className="text-xs sm:text-sm font-bold text-[var(--gold)] flex items-center gap-2">
                    <FaLock /> {translate("password")}</label>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      name="password"
                      value={formData.password}
                      onChange={handleChange}
                      className={`w-full bg-black/50 border ${
                        errors.password ? "border-red-500" : "border-[var(--gold)]/30"
                      } rounded-lg py-2.5 px-3 text-sm text-white placeholder-[var(--text-dim)]/50 focus:outline-none focus:border-[var(--gold)] transition font-mono pr-10`}
                      placeholder={translate("ui_secure_password")}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-dim)]/50 hover:text-[var(--gold)] transition"
                    >
                      {showPassword ? <FaEyeSlash /> : <FaEye />}
                    </button>
                  </div>

                  <p className="mt-2 text-xs text-white/60">{translate('password_req_min_length')}</p>
                  {errors.password && (
                    <p className="text-red-500 text-xs mt-1">{errors.password}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="text-xs sm:text-sm font-bold text-[var(--gold)] flex items-center gap-2">
                    <FaLock /> {translate("confirm_password")}</label>
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? "text" : "password"}
                      name="confirmPassword"
                      value={formData.confirmPassword}
                      onChange={handleChange}
                      className={`w-full bg-black/50 border ${
                        errors.confirmPassword ? "border-red-500" : "border-[var(--gold)]/30"
                      } rounded-lg py-2.5 px-3 text-sm text-white placeholder-[var(--text-dim)]/50 focus:outline-none focus:border-[var(--gold)] transition font-mono pr-10`}
                      placeholder={translate("ui_repeat_password")}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-dim)]/50 hover:text-[var(--gold)] transition"
                    >
                      {showConfirmPassword ? <FaEyeSlash /> : <FaEye />}
                    </button>
                  </div>
                  {errors.confirmPassword && (
                    <p className="text-red-500 text-xs mt-1">{errors.confirmPassword}</p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-3 px-4 rounded-lg bg-gradient-to-b from-[var(--casino-green)] to-[var(--casino-green-dark)] text-white font-bold text-base sm:text-lg tracking-wider hover:from-[var(--casino-green-dark)] hover:to-[var(--casino-green)] transition-all transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 flex items-center justify-center gap-2 shadow-[var(--gold-glow-subtle)]"
                >
                  {isLoading ? (
                    <>
                      <FaSpinner className="animate-spin" />
                      {translate("registering")}</>
                  ) : (
                    <>
                      <FaDice />
                      {translate("register_now")}</>
                  )}
                </button>

                <p className="text-center text-[var(--text-dim)] text-xs sm:text-sm">
                  {translate("have_account")}{" "}
                  <Link
                    to="/login"
                    className="text-[var(--gold)] font-bold hover:text-[var(--gold-dim)] transition hover:underline"
                  >
                    {translate("login")}</Link>
                </p>
              </form>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
};

export default RegisterPage;

