import {requestSignal} from '../../utils/requestDeadline';
import {pendingReferral,rememberReferral,clearReferral} from '../../utils/referralCode';
import ReferralCodeInput from '../referralCodeInput';
import {normalizeUsername,usernameProblem,passwordEnough,usernameLength,limitUsername,MAX_USERNAME_LENGTH,normalizePhoneInput,validPhoneInput} from '../../utils/accountInput';
import { readableError } from '../../i18n';
import { useLanguage, translate } from '../../i18n';
import { TEST_SERVER_ORIGIN } from "../../config";
import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  FaUser,
  FaLock,
  FaPhone,
  FaEye,
  FaEyeSlash,
  FaUserPlus,
  FaSpinner,
} from "react-icons/fa";

const BASE_URL = TEST_SERVER_ORIGIN;




interface RegisterCardProps {
  onSwitchToLogin: () => void;
  onSuccess?: () => void;
}

export default function RegisterCard({ onSwitchToLogin, onSuccess }: RegisterCardProps) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
//   const game = useGame();

  const [inviteCodeFromUrl,setInviteCode]=useState(()=>pendingReferral(searchParams));

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const [language] = useLanguage();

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

  const t = (key: string): string => {
    return translate(key, language);
  };


  const validateForm = () => {
    let isValid = true;
    const newErrors = { username: "", phone: "", password: "", confirmPassword: "", general: "" };

    const usernameError=usernameProblem(formData.username);
    if(usernameError){newErrors.username=t(usernameError);isValid=false;}

    if (!formData.phone.trim()) {
      newErrors.phone = t("phone_error_empty");
      isValid = false;
    } else if (!validPhoneInput(formData.phone)) {
      newErrors.phone = t("phone_error_invalid");
      isValid = false;
    }

    if (!formData.password) {
      newErrors.password = t("password_error_empty");
      isValid = false;
    } else if (!passwordEnough(formData.password)) {
      newErrors.password = translate("ui_password_hint");
      isValid = false;
    }

    if (!formData.confirmPassword) {
      newErrors.confirmPassword = t("password_error_empty");
      isValid = false;
    } else if (formData.password !== formData.confirmPassword) {
      newErrors.confirmPassword = t("password_error_mismatch");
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
        signal: requestSignal(),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: normalizeUsername(formData.username),
          phone: normalizePhoneInput(formData.phone),
          password: formData.password,
          inviteCode: inviteCodeFromUrl || undefined,
          language: language,
        }),
        // credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(readableError(data.detail, t("general_error")));
      
      localStorage.setItem(
        "user",
        JSON.stringify({
          user_id: data.user_id,
          username: data.username,
          balance: data.balance,
        })
      );
      localStorage.setItem("token", data.token);
      
      // Push permission is no longer requested here: it is asked once after the first login (PushPrompt),
      // and users can enable it later from Profile > Settings. Login never depends on it.
      
      onSuccess?.();
      clearReferral();
      navigate("/");
    } catch (err: any) {
      setErrors((p) => ({ ...p, general: readableError(err.message, t("general_error")) }));
    } finally {
      setIsLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name } = e.target;
    const composing=(e.nativeEvent as InputEvent).isComposing;
    const value=composing?e.target.value:name==='username'?limitUsername(e.target.value):name==='phone'?normalizePhoneInput(e.target.value):e.target.value;
    setFormData((p) => ({ ...p, [name]: value }));
    if (errors[name as keyof typeof errors]) {
      setErrors((p) => ({ ...p, [name]: "" }));
    }
  };

  // Register button is only disabled during loading or subscribing
  const isRegisterDisabled = isLoading;

  return (
    <div className="max-h-[85vh] overflow-y-auto custom-scrollbar rounded-xl border border-[var(--gold)]/30 bg-gradient-to-br from-[#0f0f0f] to-black p-5 sm:p-6 shadow-2xl">
      <div className="text-center mb-5">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full mb-3 overflow-hidden">
          <img data-brand-logo loading="lazy" decoding="async"
  src={t("logo_src")}
  alt={t("brand_name")}
            className="w-full h-full object-cover"
          />
        </div>
        <h1 className="text-xl sm:text-2xl font-black tracking-wider">
          <span className="text-white">{t("title")}</span>
          <span className="text-[var(--gold)]">{t("title_gold")}</span>
        </h1>
        <p className="text-[var(--text-dim)] mt-1 text-xs">{t("subtitle")}</p>
        {inviteCodeFromUrl && (
          <div className="mt-3 inline-flex items-center gap-2 px-3 py-1 bg-[var(--gold)]/10 border border-[var(--gold)]/30 rounded-full">
            <span className="text-xs text-[var(--gold)]">{t("invite_applied")}</span>
            <span className="text-xs font-mono font-bold text-white">{inviteCodeFromUrl}</span>
          </div>
        )}
      </div>

      {errors.general && (
        <div className="mb-4 p-3 bg-red-500/20 border border-red-500/50 rounded-lg text-red-500 text-sm text-center">
          {errors.general}
        </div>
      )}

      <form noValidate onSubmit={handleSubmit} className="space-y-4">
<ReferralCodeInput value={inviteCodeFromUrl} onChange={value=>{setInviteCode(value);rememberReferral(value)}}/>
        <div className="space-y-1">
          <label className="text-xs sm:text-sm font-bold text-[var(--gold)] flex items-center gap-2">
            <FaUser /> {t("username")}
          </label>
          <input
            type="text"
            name="username" aria-label={translate("username")} aria-describedby="registration-name-hint"
                    onCompositionEnd={e=>{const value=limitUsername(e.currentTarget.value);setFormData(p=>({...p,username:value}))}}
            value={formData.username}
            onChange={handleChange}
            className={`w-full bg-black/50 border ${
              errors.username ? "border-red-500" : "border-[var(--gold)]/30"
            } rounded-lg py-2.5 px-3 text-sm text-white placeholder-[var(--text-dim)]/50 focus:outline-none focus:border-[var(--gold)] transition font-mono`}
            placeholder={t("username_placeholder")}
            
          />
          <div className="account-name-hint" id="registration-name-hint"><span>{t('username_hint')}</span><span data-username-count>{usernameLength(formData.username)}/{MAX_USERNAME_LENGTH}</span></div>
                  {errors.username && (
            <p className="text-red-500 text-xs mt-1">{errors.username}</p>
          )}
        </div>

        <div className="space-y-1">
          <label className="text-xs sm:text-sm font-bold text-[var(--gold)] flex items-center gap-2">
            <FaPhone /> {t("phone")}
          </label>
          <input
            type="tel"
            name="phone" aria-label={translate("phone")}
                    onCompositionEnd={e=>{const value=normalizePhoneInput(e.currentTarget.value);setFormData(p=>({...p,phone:value}))}}
                    inputMode="tel" autoComplete="tel"
            value={formData.phone}
            onChange={handleChange}
            className={`w-full bg-black/50 border ${
              errors.phone ? "border-red-500" : "border-[var(--gold)]/30"
            } rounded-lg py-2.5 px-3 text-sm text-white placeholder-[var(--text-dim)]/50 focus:outline-none focus:border-[var(--gold)] transition font-mono`}
            placeholder={t("phone_placeholder")}
          />
          {errors.phone && (
            <p className="text-red-500 text-xs mt-1">{errors.phone}</p>
          )}
          <p className="text-[var(--text-dim)]/50 text-xs">{t("phone_example")}</p>
        </div>

        <div className="space-y-1">
          <label className="text-xs sm:text-sm font-bold text-[var(--gold)] flex items-center gap-2">
            <FaLock /> {t("password")}
          </label>
          <div className="relative">
            <input
              type={showPassword ? "text" : "password"}
              name="password" aria-label={translate("password")} autoCapitalize="none" autoCorrect="off"
              value={formData.password}
              onChange={handleChange}
              
              
              
              autoComplete="new-password"
              className={`w-full bg-black/50 border ${
                errors.password ? "border-red-500" : "border-[var(--gold)]/30"
              } rounded-lg py-2.5 px-3 text-sm text-white placeholder-[var(--text-dim)]/50 focus:outline-none focus:border-[var(--gold)] transition font-mono pr-10`}
              placeholder={t("password_placeholder")}
            />
            <button
              type="button"
              aria-label={t(showPassword ? "password_hide" : "password_show")}
              aria-pressed={showPassword}
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-dim)]/50 hover:text-[var(--gold)] transition"
            >
              {showPassword ? <FaEyeSlash /> : <FaEye />}
            </button>
          </div>

          <p className="text-[var(--text-dim)]/50 text-xs">{translate("ui_password_hint")}</p>

          {errors.password && (
            <p className="text-red-500 text-xs mt-1">{errors.password}</p>
          )}
        </div>

        <div className="space-y-1">
          <label className="text-xs sm:text-sm font-bold text-[var(--gold)] flex items-center gap-2">
            <FaLock /> {t("confirm_password")}
          </label>
          <div className="relative">
            <input
              type={showConfirmPassword ? "text" : "password"}
              name="confirmPassword" aria-label={translate("ui_repeat_password")} autoCapitalize="none" autoCorrect="off"
              value={formData.confirmPassword}
              onChange={handleChange}
              
              
              
              autoComplete="new-password"
              className={`w-full bg-black/50 border ${
                errors.confirmPassword ? "border-red-500" : "border-[var(--gold)]/30"
              } rounded-lg py-2.5 px-3 text-sm text-white placeholder-[var(--text-dim)]/50 focus:outline-none focus:border-[var(--gold)] transition font-mono pr-10`}
              placeholder={t("confirm_password_placeholder")}
            />
            <button
              type="button"
              aria-label={t(showConfirmPassword ? "password_hide" : "password_show")}
              aria-pressed={showConfirmPassword}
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
          disabled={isRegisterDisabled}
          className={`w-full py-3 px-4 rounded-lg text-white font-bold text-base sm:text-lg tracking-wider transition-all transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 flex items-center justify-center gap-2 shadow-[var(--gold-glow-subtle)] ${
            isRegisterDisabled
              ? "bg-gray-600 cursor-not-allowed"
              : "bg-gradient-to-b from-[var(--casino-green)] to-[var(--casino-green-dark)] hover:from-[var(--casino-green-dark)] hover:to-[var(--casino-green)]"
          }`}
        >
          {isLoading ? (
            <>
              <FaSpinner className="animate-spin" />
              {t("registering")}
            </>
          ) : (
            <>
              <FaUserPlus />
              {t("register_btn")}
            </>
          )}
        </button>

        <p className="text-center text-[var(--text-dim)] text-xs sm:text-sm">
          {t("have_account")}{" "}
          <button
            type="button"
            onClick={onSwitchToLogin}
            className="text-[var(--gold)] font-bold hover:text-[var(--gold-dim)] transition hover:underline bg-transparent border-none cursor-pointer p-0"
          >
            {t("login")}
          </button>
        </p>
      </form>
    </div>
  );
}
