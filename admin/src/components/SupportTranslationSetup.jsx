import {useCallback,useEffect,useRef,useState} from 'react';
import {Languages,CheckCircle2,RefreshCw,Link2,LoaderCircle} from 'lucide-react';
import {axiosClient} from '../services/axiosClient';
import {translationSettingsRequest,translationSetupErrors} from '../lib/translationSettings';
import {normalizeTranslationKey,validTranslationKey,MAX_TRANSLATION_KEY_LENGTH} from '../../../shared/supportTranslationKey.js';

export default function SupportTranslationSetup(){
 const [snapshot,setSnapshot]=useState(null),[key,setKey]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(null),[notice,setNotice]=useState('');
 const alive=useRef(false),generation=useRef(0),readController=useRef(),writeController=useRef(),intent=useRef(),section=useRef();
 const read=useCallback(async()=>{
  const id=++generation.current;readController.current?.abort();const controller=new AbortController();readController.current=controller;
  setLoading(true);
  try{
   const value=await translationSettingsRequest(axiosClient,{signal:controller.signal});if(!alive.current||id!==generation.current)return;
   setSnapshot(value);setError(null);
   if(intent.current&&value.last_operation_id===intent.current.request_id){setKey('');intent.current=null;setNotice(value.enabled?'စမ်းသပ်ချိတ်ဆက်ပြီးပါပြီ။ စာများကို အလိုအလျောက် ဘာသာပြန်ပေးပါမည်။':'အလိုအလျောက်ဘာသာပြန် ပိတ်ပြီးပါပြီ။')}
  }catch(error){if(alive.current&&id===generation.current&&!controller.signal.aborted)setError({code:error.code,uncertain:false})}
  finally{if(alive.current&&id===generation.current)setLoading(false)}
 },[]);
 useEffect(()=>{
  alive.current=true;void read();
  if(window.location.hash==='#support-translation')section.current?.scrollIntoView({block:'start'});
  return()=>{alive.current=false;generation.current++;readController.current?.abort();writeController.current?.abort();intent.current=null};
 },[read]);
 async function change(action){
  if(busy||!snapshot||loading)return;
  const normalized=normalizeTranslationKey(key);
  if(action==='connect'&&!(snapshot.can_reuse_key&&!normalized)&&!validTranslationKey(normalized)){setError({code:'translation_key_invalid'});return}
  if(!intent.current||intent.current.action!==action||intent.current.key!==normalized)intent.current={action,key:normalized,revision:snapshot.revision,request_id:crypto.randomUUID()};
  const operation=intent.current,controller=new AbortController(),id=++generation.current;writeController.current=controller;readController.current?.abort();setBusy(true);setError(null);setNotice('');
  try{
   const value=await translationSettingsRequest(axiosClient,{action,body:{request_id:operation.request_id,revision:operation.revision,...(action==='connect'?(normalized?{api_key:normalized}:{use_existing_key:true}):{})},signal:controller.signal});
   if(!alive.current||id!==generation.current)return;
   setSnapshot(value);setKey('');intent.current=null;setNotice(action==='connect'?'စမ်းသပ်ချိတ်ဆက်ပြီးပါပြီ။ စာများကို အလိုအလျောက် ဘာသာပြန်ပေးပါမည်။':'အလိုအလျောက်ဘာသာပြန် ပိတ်ပြီးပါပြီ။');
  }catch(error){if(alive.current&&id===generation.current&&!controller.signal.aborted){setError({code:error.code,uncertain:error.uncertain});if(error.status===409)intent.current=null}}
  finally{if(alive.current&&id===generation.current)setBusy(false)}
 }
 return <section ref={section} id="support-translation" className="oc-card translation-setup" data-translation-setup aria-labelledby="translation-setup-title">
  <div className="translation-setup-heading"><span className="oc-icon"><Languages size={22} aria-hidden="true"/></span><div><h3 id="translation-setup-title">ဖောက်သည်ဝန်ဆောင်မှု ဘာသာပြန်</h3><p>တရုတ်စာကို ဝန်ထမ်းဘက်မှာ မြန်မာလို၊ မြန်မာပြန်စာကို တရုတ်ဘာသာသုံး ကစားသူဘက်မှာ တရုတ်လို ပြပေးပါမည်။</p></div></div>
  <div className={'translation-setup-state '+(snapshot?.enabled?'is-connected':'')} role="status"><span>{snapshot?.enabled?<CheckCircle2 size={18} aria-hidden="true"/>:<Link2 size={18} aria-hidden="true"/>}{busy||snapshot?.checking?'ချိတ်ဆက်မှု စမ်းသပ်နေပါသည်…':loading&&!snapshot?'အခြေအနေ ဖတ်နေပါသည်…':snapshot?.enabled?'အလိုအလျောက်ဘာသာပြန် ဖွင့်ထားသည်':'အလိုအလျောက်ဘာသာပြန် မဖွင့်ရသေးပါ'}</span><button className="oc-button" type="button" onClick={()=>void read()} disabled={loading||busy}><RefreshCw size={16} aria-hidden="true"/>အခြေအနေ ပြန်စစ်မည်</button></div>
  {notice&&<p className="translation-setup-success" role="status">{notice}</p>}
  {error&&<div className="translation-setup-error" role="alert">{error.uncertain?'အဖြေမရသေးလို့ ပြောင်းလဲပြီး/မပြီး မသေချာသေးပါ။ အခြေအနေ ပြန်စစ်မည်ကို နှိပ်ပေးပါ။':translationSetupErrors[error.code]||translationSetupErrors.translation_provider_unavailable}</div>}
  {snapshot?.read_error&&<p className="translation-setup-error" role="alert">သိမ်းထားသော ချိတ်ဆက်မှု ဖတ်မရသေးပါ။ Key အသစ်ထည့်ပြီး ပြန်ချိတ်ဆက်နိုင်ပါသည်။</p>}
  {snapshot&&!snapshot.editable&&<p className="translation-setup-error" role="alert">Server ၏ လုံခြုံစွာ သိမ်းဆည်းမှုကို မသုံးနိုင်သေးပါ။ ခဏအကြာ ပြန်စစ်ပေးပါ။</p>}
  {snapshot&&snapshot.editable&&<form autoComplete="off" onSubmit={e=>{e.preventDefault();document.activeElement?.blur();void change('connect')}}>
   <label htmlFor="support-gemini-key">Gemini API key<input id="support-gemini-key" name="gemini-api-key" type="password" autoComplete="new-password" spellCheck={false} autoCapitalize="none" maxLength={MAX_TRANSLATION_KEY_LENGTH} value={key} onChange={e=>{setKey(e.target.value);intent.current=null;setError(null)}} disabled={busy||loading||snapshot.checking} placeholder={snapshot.can_reuse_key?'ရှိပြီးသား key သုံးမည်':'API key ကို ကူးထည့်ပါ'} aria-describedby="translation-key-help" aria-invalid={error?.code==='translation_key_invalid'||undefined}/></label>
   <p id="translation-key-help" className="translation-setup-help">{snapshot.can_reuse_key?'Key ရှိပြီးသားဖြစ်လို့ အသစ်ထည့်စရာမလိုပါ။ ':'Key ကို လုံခြုံစွာ သိမ်းပေးပါမည်။ '}နမူနာစာ 2 ခု၏ အဓိပ္ပါယ်နှင့် နံပါတ်များကို စစ်ဆေးအောင်မြင်မှ ဘာသာပြန်ဖွင့်ပေးပါမည်။</p>
   <div className="translation-setup-actions"><button className="oc-primary" type="submit" disabled={busy||loading||snapshot.checking||!key.trim()&&!snapshot.can_reuse_key}>{busy?<LoaderCircle size={18} aria-hidden="true"/>:<Languages size={18} aria-hidden="true"/>}{busy?'စမ်းသပ်နေပါသည်…':'စမ်းသပ်ပြီး ချိတ်ဆက်မည်'}</button>{snapshot.enabled&&<button className="oc-button" type="button" disabled={busy||loading||snapshot.checking} onClick={()=>void change('disable')}>ဘာသာပြန် ပိတ်မည်</button>}<a href="https://aistudio.google.com/api-keys" target="_blank" rel="noreferrer">Google AI Studio မှ key ယူရန်</a></div>
  </form>}
  <p className="translation-setup-help">Gemini အခမဲ့ quota ကုန်သွားပါက မူရင်းစာကို ဆက်ဖတ်နိုင်ပါမည်။ စာပို့ခြင်းနှင့် ဖိုင်ပို့ခြင်းကို ဆက်သုံးနိုင်ပါသည်။ <a href="https://aistudio.google.com/docs/terms#data-use-unpaid" target="_blank" rel="noreferrer">အခမဲ့ဝန်ဆောင်မှု၏ စာသားအသုံးပြုမှု စည်းကမ်း</a></p>
 </section>;
}
