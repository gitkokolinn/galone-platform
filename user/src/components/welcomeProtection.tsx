import {useEffect,useRef,useState} from 'react';
import {FaSync,FaShieldAlt} from 'react-icons/fa';
import {TEST_API_BASE} from '../config';
import {requestSignal} from '../utils/requestDeadline';
import {normalizePhoneInput} from '../utils/accountInput';
import {welcomeHints} from '../utils/welcomeProtection';
import {privateSessionVersion,currentPrivateSession} from '../utils/sessionClient';
import {readableError,translate,useLanguage} from '../i18n';

type Challenge={id:string;image:string;expires_at:string};
export function useWelcomeProtection(subject:'register'|number){
 const[language]=useLanguage(),t=(key:string)=>translate(key,language);
 const[challenge,setChallenge]=useState<Challenge|null>(null),[answer,setAnswer]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[retryAt,setRetryAt]=useState(0),[now,setNow]=useState(Date.now());
 const alive=useRef(true),flight=useRef(false),controller=useRef<AbortController|null>(null),input=useRef<HTMLInputElement>(null);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;controller.current?.abort()}},[]);
 useEffect(()=>{if(!retryAt)return;const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer)},[retryAt]);
 const retry=Math.max(0,Math.ceil((retryAt-now)/1000));
 async function send(path:string,body:object){
  const version=privateSessionVersion(),token=localStorage.getItem('token'),abort=new AbortController();controller.current=abort;
  const response=await fetch(TEST_API_BASE+path,{method:'POST',credentials:'include',signal:requestSignal(abort.signal),headers:{'Content-Type':'application/json','Accept-Language':language==='ch'?'zh-CN':'my',...(typeof subject==='number'&&token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({...body,language})});
  const data=await response.json();
  if(!alive.current||!currentPrivateSession(version))throw new DOMException('Account changed','AbortError');
  if(!response.ok){if(Number(data.retry_after)>0){setRetryAt(Date.now()+Math.min(3600,Number(data.retry_after))*1000);setNow(Date.now())}throw Object.assign(Error(readableError(data.detail,t('general_error'))),{code:data.code})}
  return data;
 }
 async function load(){
  const data=await send(subject==='register'?'/auth/welcome-check':'/bonus/protection/'+subject,{client_signals:welcomeHints()});
  if(data.required){
   if(!data.challenge||typeof data.challenge.id!=='string'||typeof data.challenge.image!=='string'||!data.challenge.image.startsWith('data:image/png;base64,'))throw Error(t('general_error'));
   setChallenge(data.challenge);setAnswer('');setTimeout(()=>input.current?.focus({preventScroll:true}),0);
  }else{setChallenge(null);setAnswer('')}
  return data;
 }
 async function refresh(){
  if(flight.current||retry)return;flight.current=true;setBusy(true);setError('');
  try{await load()}catch(cause){if(alive.current)setError(readableError(cause instanceof Error?cause.message:'',t('guard_connection')))}finally{flight.current=false;if(alive.current)setBusy(false)}
 }
 async function authorize(){
  if(flight.current||retry)return null;flight.current=true;setBusy(true);setError('');
  try{
   const hints=welcomeHints();
   if(challenge){
    if(!/^\d{5}$/.test(answer)){setError(t('guard_enter'));input.current?.focus();return null}
    const data=await send('/auth/welcome-challenge',{id:challenge.id,answer});
    return{client_signals:hints,guard_proof:String(data.proof)};
   }
   const data=await load();return data.required?null:{client_signals:hints};
  }catch(cause){if(cause&&typeof cause==='object'&&'code'in cause&&cause.code==='WELCOME_BONUS_UNAVAILABLE')throw cause;if(alive.current){const message=readableError(cause instanceof Error?cause.message:'',t('guard_connection'));if(cause&&typeof cause==='object'&&'code'in cause&&cause.code==='WELCOME_CHALLENGE_REQUIRED'){setChallenge(null);setAnswer('');try{await load()}catch{}}if(alive.current)setError(message)}return null}
  finally{flight.current=false;if(alive.current)setBusy(false)}
 }
 function consumed(){setChallenge(null);setAnswer('')}
 async function recover(cause:unknown){
  const data=(cause as any)?.response?.data||cause;
  if(data?.code==='WELCOME_CHALLENGE_REQUIRED'){consumed();await refresh();return true}
  if(data?.code==='WELCOME_RATE_LIMIT'){setRetryAt(Date.now()+Math.min(3600,Number(data.retry_after)||60)*1000);setNow(Date.now());setError(data.detail||t('guard_connection'));return true}
  return false;
 }
 return{challenge,answer,setAnswer,error,busy,retry,input,refresh,authorize,consumed,recover,t};
}
export default function WelcomeProtection({guard}:{guard:ReturnType<typeof useWelcomeProtection>}){
 const {t}=guard;
 if(!guard.challenge&&!guard.error&&!guard.retry)return null;
 return <div className="welcome-protection" data-welcome-protection aria-busy={guard.busy}>
  {guard.challenge&&<><p className="welcome-protection-title"><FaShieldAlt aria-hidden="true"/>{t('guard_title')}</p><p className="welcome-protection-help">{t('guard_help')}</p><div className="welcome-protection-image"><img src={guard.challenge.image} width={210} height={70} alt={t('guard_image')}/><button type="button" onClick={()=>void guard.refresh()} disabled={guard.busy||guard.retry>0} aria-label={t('guard_refresh')}><FaSync aria-hidden="true"/></button></div><label>{t('guard_label')}<input ref={guard.input} data-welcome-answer value={guard.answer} onChange={e=>guard.setAnswer(normalizePhoneInput(e.target.value).replace(/\D/g,'').slice(0,5))} inputMode="numeric" autoComplete="off" aria-label={t('guard_label')} disabled={guard.busy}/></label></>}
  {guard.error&&<p className="welcome-protection-error" role="alert">{guard.error}</p>}
  {guard.retry>0&&<p role="status">{t('guard_retry')} {guard.retry} {t('seconds')}</p>}
 </div>;
}
