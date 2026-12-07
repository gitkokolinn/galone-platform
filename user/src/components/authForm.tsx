import RegistrationReviewGate from './registrationReviewGate';
import {confirmLogout,logoutPending} from '../utils/logoutConfirmation';
import {useEffect,useId,useRef,useState,type FormEvent,type ChangeEvent,type CompositionEvent} from 'react';
import {Link,useNavigate,useSearchParams} from 'react-router-dom';
import {FaUser,FaPhone,FaLock,FaEye,FaEyeSlash,FaArrowRight,FaSpinner,FaGift,FaHeadset,FaChevronDown} from 'react-icons/fa';
import {readableError,translate,useLanguage} from '../i18n';
import {TEST_SERVER_ORIGIN} from '../config';
import {requestSignal} from '../utils/requestDeadline';
import {prepareRegistrationDevice} from '../utils/registrationDevice';
import {announcePlayerSession,currentPrivateSession,privateSessionVersion} from '../utils/sessionClient';
import {loginDestination} from '../utils/loginDestination';
import {pendingReferral,rememberReferral,clearReferral} from '../utils/referralCode';
import {normalizeUsername,usernameProblem,passwordEnough,usernameLength,limitUsername,MAX_USERNAME_LENGTH,normalizePhoneInput,validPhoneInput} from '../utils/accountInput';
import ReferralCodeInput from './referralCodeInput';
import AuthLanguageMenu from './authLanguageMenu';
import SignupGiftMessage from './signupGiftMessage';
import WelcomeProtection,{useWelcomeProtection} from './welcomeProtection';
import '../auth.css';

export type AuthMode='login'|'register';
type Props={mode:AuthMode;embedded?:boolean;onSwitch?:()=>void;onSuccess?:()=>void};
type Values={identifier:string;username:string;phone:string;password:string;confirmPassword:string};
type Errors=Partial<Record<keyof Values|'general',string>>;
const emptyValues:Values={identifier:'',username:'',phone:'',password:'',confirmPassword:''};

export default function AuthForm({mode,embedded=false,onSwitch,onSuccess}:Props){
 const signup=mode==='register',[language,setLanguage]=useLanguage(),t=(key:string)=>translate(key,language);
 const [params]=useSearchParams(),navigate=useNavigate(),id=useId(),form=useRef<HTMLFormElement>(null),sending=useRef(false);
 const [values,setValues]=useState<Values>(emptyValues),[errors,setErrors]=useState<Errors>({}),[busy,setBusy]=useState(false);
 const [deviceChecking,setDeviceChecking]=useState(signup),[deviceBlocked,setDeviceBlocked]=useState(false),[reviewRequired,setReviewRequired]=useState(false),[reviewAllowance,setReviewAllowance]=useState<{phone:string;bonus:boolean}|null>(null);
 const [showPassword,setShowPassword]=useState(false),[showConfirm,setShowConfirm]=useState(false);
 const [referral,setReferral]=useState(()=>pendingReferral(params));
 const protection=useWelcomeProtection('register');
 const alive=useRef(true),authRequest=useRef<AbortController|null>(null);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;authRequest.current?.abort()}},[]);
 useEffect(()=>setErrors({}),[language]);
 useEffect(()=>{setDeviceBlocked(false);setReviewRequired(false);setReviewAllowance(null);setDeviceChecking(signup);if(!signup)return;const controller=new AbortController();void prepareRegistrationDevice(controller.signal).catch(cause=>{if(!controller.signal.aborted&&cause?.code==='REGISTRATION_APPROVAL_REQUIRED')setReviewRequired(true)}).finally(()=>{if(!controller.signal.aborted)setDeviceChecking(false)});return()=>controller.abort()},[signup]);
 const destination=loginDestination(params.get('next')),switchParams=new URLSearchParams({next:destination});
 if(referral)switchParams.set('ref',referral);
 const switchTo=`/${signup?'login':'register'}?${switchParams}`;
 const fieldId=(name:string)=>`${id}-${name}`;
 const error=(name:keyof Values)=>errors[name]?<p id={fieldId(name)+'-error'} className="auth-field-error">{t(errors[name]!)}</p>:null;
 const notice=!signup?params.get('reason'):null;
 const reason=notice==='password-changed'?'password_changed_signin':['session-expired','session-ended'].includes(notice||'')?'session_ended':null;

 function change(event:ChangeEvent<HTMLInputElement>){
  const name=event.target.name as keyof Values,raw=event.target.value;
  const composing=(event.nativeEvent as InputEvent).isComposing;
  const value=composing?raw:name==='username'?limitUsername(raw):name==='phone'?normalizePhoneInput(raw):raw;
  setValues(previous=>({...previous,[name]:value}));setErrors(previous=>({...previous,[name]:undefined,general:undefined}));
 }
 function commit(event:CompositionEvent<HTMLInputElement>){const name=event.currentTarget.name as 'username'|'phone',raw=event.currentTarget.value,value=name==='username'?limitUsername(raw):normalizePhoneInput(raw);setValues(previous=>({...previous,[name]:value}))}
 function validate(){
  const next:Errors={};
  if(signup){
   const issue=usernameProblem(values.username);if(issue)next.username=issue;
   if(!values.phone.trim())next.phone='phone_error_empty';else if(!validPhoneInput(values.phone))next.phone='phone_error_invalid';
  }else if(!values.identifier.trim())next.identifier='identifier_error_empty';
  if(!values.password)next.password='password_error_empty';else if(signup&&!passwordEnough(values.password))next.password='password_length_invalid';
  if(signup){if(!values.confirmPassword)next.confirmPassword='password_error_empty';else if(values.password!==values.confirmPassword)next.confirmPassword='password_error_mismatch'}
  setErrors(next);const first=Object.keys(next)[0];
  const focused=document.activeElement;
  if(first)requestAnimationFrame(()=>{if(document.activeElement!==focused)return;const input=form.current?.querySelector<HTMLInputElement>(`input[name="${first}"]`);input?.focus({preventScroll:true});input?.scrollIntoView({block:'nearest',behavior:'smooth'})});
  return !first;
 }
 async function submit(event:FormEvent){
  event.preventDefault();if(sending.current||!validate())return;
  sending.current=true;setBusy(true);setErrors({});
  const version=privateSessionVersion(),controller=new AbortController();authRequest.current=controller;
  try{
   if(logoutPending()&&!await confirmLogout())throw Error(t('logout_server_unconfirmed'));
   if(signup)await prepareRegistrationDevice(undefined,normalizePhoneInput(values.phone));
   const guard=signup?await protection.authorize():{};if(signup&&!guard)return;
   const body=signup?{username:normalizeUsername(values.username),phone:normalizePhoneInput(values.phone),password:values.password,inviteCode:referral||undefined,language}
    :{phone:values.identifier,password:values.password,rememberMe:false,language};
   const response=await fetch(`${TEST_SERVER_ORIGIN}/api/auth/${mode}`,{method:'POST',signal:requestSignal(controller.signal),credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,...guard})});
   const data=await response.json();if(!data||typeof data!=='object'||Array.isArray(data))throw Error(t('general_error'));if(!response.ok){if(signup&&await protection.recover(data))return;throw Object.assign(Error(readableError(data.detail,t('general_error'))),{code:data.code})}
   if(!alive.current||!currentPrivateSession(version))return;
   if(typeof data.token!=='string'||!data.token||!data.user_id)throw Error(t('general_error'));
   localStorage.setItem('user',JSON.stringify({user_id:data.user_id,username:data.username,balance:data.balance,language:data.language||language}));
   localStorage.setItem('token',data.token);
   announcePlayerSession();
   if(['my','ch'].includes(data.language)&&data.language!==language)setLanguage(data.language);
   if(signup)clearReferral();
   onSuccess?.();navigate(destination);
  }catch(cause){if(!alive.current||!currentPrivateSession(version))return;if(cause&&typeof cause==='object'&&'code'in cause){if(cause.code==='DEVICE_ALREADY_REGISTERED')setDeviceBlocked(true);if(cause.code==='REGISTRATION_APPROVAL_REQUIRED')setReviewRequired(true);}const connection=(cause instanceof Error||cause instanceof DOMException)&&(['TimeoutError','AbortError'].includes(cause.name)||cause instanceof TypeError&&/fetch|network|load failed/i.test(cause.message));setErrors({general:connection?'auth_connection_error':readableError(cause instanceof Error?cause.message:'',t('general_error'))})}
  finally{if(authRequest.current===controller)authRequest.current=null;sending.current=false;if(alive.current)setBusy(false)}
 }

 const described=(name:keyof Values,hint?:string)=>[hint,errors[name]?fieldId(name)+'-error':null].filter(Boolean).join(' ')||undefined;
 return <section data-auth-panel={mode} className={`auth-panel ${embedded?'auth-panel-embedded':''}`}>
  {embedded&&<div className="auth-panel-tools"><AuthLanguageMenu/></div>}
  <header className="auth-heading">
   <img data-brand-logo className="auth-panel-logo" src={t('logo_src').replace('.webp','-96.webp')} srcSet={`${t('logo_src').replace('.webp','-96.webp')} 96w, ${t('logo_src').replace('.webp','-192.webp')} 192w`} sizes="56px" alt={t('brand_name')} width={56} height={56}/>
   <span className="auth-eyebrow">{t('brand_name')}</span>
   <h1>{t(signup?'auth_register_title':'auth_login_title')}</h1>
   <p>{t(signup?'auth_register_intro':'auth_login_intro')}</p>
  </header>
  {!deviceChecking&&!deviceBlocked&&!reviewRequired&&reviewAllowance?.bonus!==false&&<div className="auth-welcome-strip" data-auth-register-reward><span className="auth-gift-icon" aria-hidden="true"><FaGift/></span><SignupGiftMessage/></div>}
  {reason&&!errors.general&&<p className="auth-message auth-message-info" role="status">{t(reason)}</p>}
  {!reviewRequired&&(errors.general||deviceBlocked)&&<div className="auth-message auth-message-error" role="alert" data-device-registration-blocked={deviceBlocked||undefined}><strong>{t(errors.general==='auth_connection_error'?'auth_connection_title':signup?'auth_register_retry':'auth_login_retry')}</strong><p>{deviceBlocked?t('device_already_registered'):errors.general==='auth_connection_error'?t(signup?'auth_register_connection_error':'auth_connection_error'):errors.general}</p>{deviceBlocked&&<Link className="auth-help-link" to="/preview/customer-service-preview"><FaHeadset aria-hidden="true"/>{t('contact_customer_service')}</Link>}</div>}
  {deviceChecking&&<p role="status" data-registration-checking className="auth-message auth-message-info">{t('review_checking_device')}</p>}
  {signup&&!deviceChecking&&reviewRequired&&<RegistrationReviewGate t={t} language={language} onApproved={(phone,username,bonus)=>{setReviewAllowance({phone,bonus});setValues(previous=>({...previous,phone,username}));setReviewRequired(false);setErrors({})}}/>}
  {reviewAllowance?.bonus===false&&<p className="auth-message auth-message-info">{t('review_no_bonus')}</p>}
  {!deviceChecking&&!deviceBlocked&&!reviewRequired&&<form ref={form} noValidate onSubmit={event=>void submit(event)} aria-busy={busy} className="auth-form">
   <fieldset disabled={busy}>
    {signup?<>
     <div className="auth-field auth-identity-field"><label htmlFor={fieldId('username')}><FaUser aria-hidden="true"/>{t('username')}<small data-username-count>{usernameLength(values.username)}/{MAX_USERNAME_LENGTH}</small></label>
      <div className="auth-input-wrap"><input id={fieldId('username')} name="username" readOnly={!!reviewAllowance?.phone} value={values.username} onChange={change} onCompositionEnd={commit} aria-label={t('username')} aria-invalid={!!errors.username} aria-describedby={described('username',fieldId('username')+'-hint')} autoComplete="nickname" placeholder={t('auth_name_placeholder')}/></div>
      <div id={fieldId('username')+'-hint'} className="auth-field-hint auth-name-hint"><span>{t('auth_name_hint')}</span></div>{error('username')}
     </div>
     <div className="auth-field auth-identity-field"><label htmlFor={fieldId('phone')}><FaPhone aria-hidden="true"/>{t('phone')}</label><div className="auth-input-wrap"><input id={fieldId('phone')} name="phone" readOnly={!!reviewAllowance?.phone} type="tel" inputMode="tel" autoComplete="tel" value={values.phone} onChange={change} onCompositionEnd={commit} aria-label={t('phone')} aria-invalid={!!errors.phone} aria-describedby={described('phone')} placeholder={t('auth_phone_placeholder')}/></div>{error('phone')}</div>
    </>:<div className="auth-field"><label htmlFor={fieldId('identifier')}><FaPhone aria-hidden="true"/>{t('auth_identifier_label')}</label><div className="auth-input-wrap"><input id={fieldId('identifier')} name="identifier" autoComplete="username" autoCapitalize="none" spellCheck={false} value={values.identifier} onChange={change} aria-label={t('ui_identifier')} aria-invalid={!!errors.identifier} aria-describedby={described('identifier')} placeholder={t('auth_identifier_placeholder')}/></div>{error('identifier')}</div>}
    <div className="auth-field"><label htmlFor={fieldId('password')}><FaLock aria-hidden="true"/>{t('password')}</label><div className="auth-input-wrap auth-password-wrap"><input id={fieldId('password')} name="password" type={showPassword?'text':'password'} autoComplete={signup?'new-password':'current-password'} autoCapitalize="none" autoCorrect="off" spellCheck={false} value={values.password} onChange={change} aria-label={t('password')} aria-invalid={!!errors.password} aria-describedby={described('password',signup?fieldId('password')+'-hint':undefined)} placeholder={t(signup?'auth_password_create':'password_placeholder')}/><button type="button" className="auth-password-toggle" onClick={()=>setShowPassword(previous=>!previous)} aria-label={t(showPassword?'password_hide':'password_show')} aria-pressed={showPassword}>{showPassword?<FaEyeSlash aria-hidden="true"/>:<FaEye aria-hidden="true"/>}</button></div>{signup&&<p id={fieldId('password')+'-hint'} className="auth-field-hint">{t('auth_password_hint')}</p>}{error('password')}</div>
    {signup&&<div className="auth-field"><label htmlFor={fieldId('confirmPassword')}><FaLock aria-hidden="true"/>{t('confirm_password')}</label><div className="auth-input-wrap auth-password-wrap"><input id={fieldId('confirmPassword')} name="confirmPassword" type={showConfirm?'text':'password'} autoComplete="new-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={values.confirmPassword} onChange={change} aria-label={t('confirm_password')} aria-invalid={!!errors.confirmPassword} aria-describedby={described('confirmPassword')} placeholder={t('auth_password_repeat')}/><button type="button" className="auth-password-toggle" onClick={()=>setShowConfirm(previous=>!previous)} aria-label={t(showConfirm?'password_hide':'password_show')} aria-pressed={showConfirm}>{showConfirm?<FaEyeSlash aria-hidden="true"/>:<FaEye aria-hidden="true"/>}</button></div>{error('confirmPassword')}</div>}
    {signup&&<details className="auth-referral"><summary><span>{t(referral?'auth_referral_added':'auth_referral_optional')}</span>{referral&&<strong>{referral}</strong>}<FaChevronDown aria-hidden="true"/></summary><div><ReferralCodeInput value={referral} onChange={value=>{setReferral(value);rememberReferral(value)}}/></div></details>}
    {!signup&&<Link className="auth-help-link" to="/preview/customer-service-preview"><FaHeadset aria-hidden="true"/>{t('auth_password_help')}</Link>}
    {signup&&<WelcomeProtection guard={protection}/>}
    <button type="submit" className="auth-submit" disabled={busy||signup&&protection.retry>0}>{busy?<FaSpinner aria-hidden="true" className="animate-spin"/>:null}<span>{t(busy?(signup?'registering':'logging_in'):(signup?'auth_register_action':'auth_login_action'))}</span>{!busy&&<FaArrowRight aria-hidden="true"/>}</button>
   </fieldset>
  </form>}
  <div className="auth-switch"><p>{t(signup?'auth_already_member':'auth_new_member')}</p>{onSwitch?<button type="button" disabled={busy} onClick={onSwitch} data-login-register-bonus={!signup||undefined}>{t(signup?'auth_login_action':'auth_register_action')}<FaArrowRight aria-hidden="true"/></button>:<Link data-login-register-bonus={!signup||undefined} to={switchTo}>{t(signup?'auth_login_action':'auth_register_action')}<FaArrowRight aria-hidden="true"/></Link>}</div>
  {signup&&!deviceBlocked&&!reviewRequired&&<p className="auth-support-note"><FaHeadset aria-hidden="true"/><Link to="/preview/customer-service-preview">{t('auth_need_help')}</Link></p>}
 </section>;
}
