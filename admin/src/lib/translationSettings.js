import {GEMINI_TRANSLATION_MODEL,LEGACY_GEMINI_TRANSLATION_MODEL} from '../../../shared/supportTranslationPolicy.js';
export const translationSetupErrors={
 translation_key_invalid:'Google AI Studio က API key အပြည့်အစုံကို ပြန်ကူးထည့်ပေးပါ။',
 translation_access_denied:'Gemini က ဝင်ခွင့်မပြုသေးပါ။ API key နှင့် ဝန်ဆောင်မှုအသုံးပြုခွင့်ကို စစ်ဆေးပေးပါ။',
 translation_region_unavailable:'ဤ server တည်နေရာမှ Gemini API ကို အသုံးပြုခွင့် မရှိသေးပါ။',
 translation_quota_exceeded:'Gemini အသုံးပြုခွင့်ပမာဏ ပြည့်နေပါသည်။ ခဏနားပြီး ပြန်စမ်းပါ သို့မဟုတ် Google AI Studio မှာ quota ကို စစ်ပါ။',
 translation_model_unavailable:'ဤ Google project မှာ သတ်မှတ်ထားသော model ကို အသုံးပြုမရသေးပါ။',
 translation_quality_failed:'နမူနာစာ၏ အဓိပ္ပါယ်ကို မှန်ကန်စွာ ဘာသာမပြန်နိုင်သေးပါ။ လက်ရှိချိတ်ဆက်မှုကို မပြောင်းထားပါ။',
 translation_timeout:'Gemini အဖြေပြန်ချိန် ကြာနေပါသည်။ ပြန်စမ်းပေးပါ။',
 translation_settings_conflict:'သတ်မှတ်ချက် ပြောင်းထားပါသည်။ အခြေအနေပြန်စစ်ပြီးမှ ဆက်လုပ်ပေးပါ။',
 translation_settings_busy:'ချိတ်ဆက်မှု စစ်နေဆဲပါ။ ခဏစောင့်ပြီး အခြေအနေပြန်စစ်ပေးပါ။',
 translation_retry_later:'အကြိမ်များနေပါသည်။ 1 မိနစ်ခန့်နားပြီး ပြန်စမ်းပေးပါ။',
 translation_storage_unavailable:'သတ်မှတ်ချက် သိမ်းမရသေးပါ။ လက်ရှိချိတ်ဆက်မှုကို ဆက်ထားပါမည်။',
 translation_status_invalid:'ချိတ်ဆက်မှုအခြေအနေ ဖတ်မရသေးပါ။ ပြန်စစ်ပေးပါ။',
 translation_provider_unavailable:'Gemini ကို စမ်းသပ်ချိတ်ဆက်မရသေးပါ။ API key နှင့် Google AI Studio အခြေအနေကို ပြန်စစ်ပေးပါ။',
};
export function translationSettingsSnapshot(value){
 if(!value||!['gemini','openai','off'].includes(value.provider)||!Number.isSafeInteger(value.revision)||value.revision<0||!['enabled','key_present','can_reuse_key','editable','read_error','checking'].every(k=>typeof value[k]==='boolean')||!['dashboard','environment'].includes(value.source))throw Error('Invalid translation status');
 return {enabled:value.enabled,provider:value.provider,model:value.provider==='gemini'?[GEMINI_TRANSLATION_MODEL,LEGACY_GEMINI_TRANSLATION_MODEL].includes(value.model)?value.model:'Gemini':value.provider==='openai'?'OpenAI':'',revision:value.revision,key_present:value.key_present,can_reuse_key:value.can_reuse_key,editable:value.editable,read_error:value.read_error,checking:value.checking,source:value.source,tested_at:typeof value.tested_at==='string'&&Number.isFinite(Date.parse(value.tested_at))?value.tested_at:null,last_operation_id:typeof value.last_operation_id==='string'&&/^[-\w]{12,80}$/.test(value.last_operation_id)?value.last_operation_id:null};
}
// Keys intentionally bypass RTK/Redux, toast payloads and browser persistence.
// Never retain or display the raw Axios error: its request config contains data.
export async function translationSettingsRequest(client,{action,body,signal}={}){
 let received=false;
 try{
  const response=await client.request({url:'/admin/support-translation'+(action?'/'+action:''),method:action?'POST':'GET',...(action?{data:body}:{}),signal,timeout:20000});received=true;
  return translationSettingsSnapshot(response.data);
 }catch(error){
  const external=error.response?.data?.code,known=Object.hasOwn(translationSetupErrors,external||'');
  const code=known?external:received||!action?'translation_status_invalid':'translation_provider_unavailable';
  throw Object.assign(Error(translationSetupErrors[code]),{code,status:Number(error.response?.status)||0,uncertain:!!action&&(received||!known&&(!error.response||Number(error.response.status)>=500))});
 }
}
