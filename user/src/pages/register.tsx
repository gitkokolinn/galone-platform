import {loginDestination} from '../utils/loginDestination';
import {requestSignal} from '../utils/requestDeadline';
import {pendingReferral,rememberReferral,clearReferral} from '../utils/referralCode';
import ReferralCodeInput from '../components/referralCodeInput';
import {normalizeUsername,usernameProblem,passwordEnough,usernameLength,limitUsername,MAX_USERNAME_LENGTH,normalizePhoneInput,validPhoneInput} from '../utils/accountInput';
import {readableError,useLanguage,translate} from '../i18n';
import {TEST_SERVER_ORIGIN} from '../config';
import {useEffect,useState} from 'react';
import {useNavigate,Link,useSearchParams} from 'react-router-dom';
import {FaUser,FaLock,FaPhone,FaEye,FaEyeSlash,FaUserPlus,FaSpinner,FaGlobe} from 'react-icons/fa';
import {useGame} from '../hooks/useGame';
const BASE_URL=TEST_SERVER_ORIGIN;
const RegisterPage=()=>{
  const navigate=useNavigate(),[searchParams]=useSearchParams(),game=useGame();
  const [inviteCodeFromUrl,setInviteCode]=useState(()=>pendingReferral(searchParams));
  const [showPassword,setShowPassword]=useState(false),[showConfirmPassword,setShowConfirmPassword]=useState(false),[isLoading,setIsLoading]=useState(false),[showLanguageMenu,setShowLanguageMenu]=useState(false);
  const [language,setLanguage]=useLanguage();
  const [formData,setFormData]=useState({username:'',phone:'',password:'',confirmPassword:''});
  const [errors,setErrors]=useState({username:'',phone:'',password:'',confirmPassword:'',general:''});
  useEffect(()=>{setErrors(previous=>Object.fromEntries(Object.keys(previous).map(key=>[key,''])) as typeof previous)},[language]);
  useEffect(() => {
    localStorage.setItem("language", language);
  }, [language]);

  useEffect(() => {
    const check = async () => {
      const status = await game.checkAuth();
      if (status) navigate(loginDestination(searchParams.get("next")));
    };
    check();
  }, []);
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
      newErrors.password = t("password_error_weak");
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
          language: language, // Send selected language to backend
        }),
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(readableError(data.detail, t("general_error")));
      localStorage.setItem("user", JSON.stringify({
        user_id: data.user_id,
        username: data.username,
        balance: data.balance,
      }));
      localStorage.setItem("token", data.token);
      clearReferral();
      navigate(loginDestination(searchParams.get("next")));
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

  const loginParams=new URLSearchParams({next:loginDestination(searchParams.get("next"))});
  if(inviteCodeFromUrl)loginParams.set("ref",inviteCodeFromUrl);
  const loginLink=`/login?${loginParams}`;

  return (
    <div className="legacy-auth h-screen bg-[#0a0a0a] text-white flex flex-col overflow-hidden">
      <div className="fixed inset-0 bg-gradient-to-br from-[var(--bg-primary)] via-[var(--bg-secondary)] to-[var(--bg-tertiary)]" />
      <div className="fixed inset-0 bg-[repeating-linear-gradient(135deg,transparent,transparent_25px,rgba(220,20,60,0.03)_35px,rgba(220,20,60,0.03)_90px)]" />
      <div className="fixed top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-[var(--gold)] to-transparent" />
      <div className="fixed bottom-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-[var(--gold)] to-transparent" />
      <div className="fixed top-20 right-10 w-24 h-24 rounded-full border-4 border-[var(--gold)]/20 opacity-20 animate-pulse hidden sm:block" />
      <div className="fixed bottom-20 left-10 w-32 h-32 rounded-full border-4 border-[var(--casino-green)]/20 opacity-20 animate-pulse delay-1000 hidden sm:block" />

      <div className="relative z-10 flex-1 overflow-y-auto custom-scrollbar">
        <div className="min-h-full flex items-center justify-center p-4">
          <div className="w-full max-w-md py-8">
            {/* Language Selector Button */}
            <div className="absolute top-4 right-4 z-20">
              <button
                onClick={() => setShowLanguageMenu(!showLanguageMenu)}
                className="flex items-center gap-2 px-3 py-2 rounded-lg bg-black/50 border border-[var(--gold)]/30 hover:border-[var(--gold)] transition text-white"
              >
                <FaGlobe />
                <span>{language === 'ch' ? '中文' : 'မြန်မာ'}</span>
              </button>
              {showLanguageMenu && (
                <>
                  <div 
                    className="fixed inset-0 z-30"
                    onClick={() => setShowLanguageMenu(false)}
                  />
                  <div className="absolute right-0 mt-2 w-32 rounded-lg bg-black/90 border border-[var(--gold)]/30 backdrop-blur-sm overflow-hidden z-40">
                    <button
                      onClick={() => {
                        setLanguage('ch');
                        setShowLanguageMenu(false);
                      }}
                      className={`w-full px-4 py-2 text-left hover:bg-[var(--gold)]/20 transition ${language === 'ch' ? 'text-[var(--gold)]' : 'text-white'}`}
                    >
                      中文
                    </button>
                    <button
                      onClick={() => {
                        setLanguage('my');
                        setShowLanguageMenu(false);
                      }}
                      className={`w-full px-4 py-2 text-left hover:bg-[var(--gold)]/20 transition ${language === 'my' ? 'text-[var(--gold)]' : 'text-white'}`}
                    >
                      မြန်မာ
                    </button>
                  </div>
                </>
              )}
            </div>

            <div className="text-center mb-6">
              <div className="text-center mb-1">
                <div className="inline-flex items-center justify-center w-20 h-20 rounded-full mb-4 overflow-hidden">
                  <img data-brand-logo loading="lazy" decoding="async" 
           src={t("logo_src")}
  alt={t("brand_name")}
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-wider">
                <span className="text-white">{t("title")}</span>
                <span className="text-[var(--gold)]">{t("title_gold")}</span>
              </h1>
              <p className="text-[var(--text-dim)] mt-1 text-xs sm:text-sm">
                {t("subtitle")}
              </p>
              {inviteCodeFromUrl && (
                <div className="mt-3 inline-flex items-center gap-2 px-3 py-1 bg-[var(--gold)]/10 border border-[var(--gold)]/30 rounded-full">
                  <span className="text-xs text-[var(--gold)]">{t("invite_applied")}</span>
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
                  <p className="text-[var(--text-dim)]/50 text-xs">
                    {t("phone_example")}
                  </p>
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

                  <p className="mt-2 text-xs leading-relaxed text-white/60">{t("password_req_min_length")}</p>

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
                  disabled={isLoading}
                  className="w-full py-3 px-4 rounded-lg bg-gradient-to-b from-[var(--casino-green)] to-[var(--casino-green-dark)] text-white font-bold text-base sm:text-lg tracking-wider hover:from-[var(--casino-green-dark)] hover:to-[var(--casino-green)] transition-all transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 flex items-center justify-center gap-2 shadow-[var(--gold-glow-subtle)]"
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
                  <Link
                    to={loginLink}
                    className="text-[var(--gold)] font-bold hover:text-[var(--gold-dim)] transition hover:underline"
                  >
                    {t("login")}
                  </Link>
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
