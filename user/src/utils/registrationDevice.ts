import {TEST_API_BASE} from '../config';
import {translate} from '../i18n';
import {requestSignal} from './requestDeadline';

// Prepare the persistent HttpOnly browser identity before submitting signup, so
// even a lost signup response leaves the original device allowance in place.
let preparing:Promise<{ok:boolean;data:any}>|null=null;
export async function prepareRegistrationDevice(signal?:AbortSignal,phone?:string){
 if(phone){
  const language=localStorage.getItem('language')==='ch'?'zh-CN':'my';const response=await fetch(TEST_API_BASE+'/auth/registration-device?phone='+encodeURIComponent(phone),{credentials:'include',signal:requestSignal(signal),headers:{'Accept-Language':language}});const data=await response.json();if(!response.ok||data.can_register===false)throw Object.assign(Error(data.detail||translate('general_error',language==='zh-CN'?'ch':'my')),{code:data.code});return;
 }
 if(!preparing){
  const language=localStorage.getItem('language')==='ch'?'ch':'my';
  preparing=(async()=>{
   const response=await fetch(TEST_API_BASE+'/auth/registration-device',{
    credentials:'include',signal:requestSignal(),headers:{'Accept-Language':language==='ch'?'zh-CN':'my'}
   });
   return {ok:response.ok,data:await response.json()};
  })().finally(()=>{preparing=null});
 }
 const{ok,data}=await preparing;
 if(signal?.aborted)throw signal.reason||new DOMException('Request cancelled','AbortError');
 const language=localStorage.getItem('language')==='ch'?'ch':'my';
 if(!ok||data?.can_register===false)throw Object.assign(new Error(data?.code==='DEVICE_ALREADY_REGISTERED'?translate('device_already_registered',language):data?.detail||translate('general_error',language)),{code:data?.code});
}
