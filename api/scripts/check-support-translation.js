// Explicit operator check: sends two synthetic messages, never reads the database.
import {supportTranslationConfig,translateChatBody} from '../src/services/supportTranslation.js';

const config=supportTranslationConfig();
try{
 if(!config.enabled)throw Object.assign(Error(),{code:'translation_unconfigured'});
 for(const [target,body] of [['my','您好，请核对编号 AG001 和金额 10,000。'],['ch','မင်္ဂလာပါ။ AG001 နှင့် 10,000 ကို စစ်ဆေးပေးပါ။']]){
  const text=await translateChatBody(body,target,{config});
  if(!text.includes('AG001')||!text.includes('10,000'))throw Object.assign(Error(),{code:'translation_values_changed'});
  console.log(JSON.stringify({provider:config.provider,model:config.model,target,status:'PASS',translation:text}));
 }
}catch(error){
 // Never print fetch errors, provider response bodies, environment or credentials.
 console.error(JSON.stringify({status:'FAIL',code:/^translation_[a-z_]+$/.test(error.code||'')?error.code:'translation_provider_unavailable'}));
 process.exitCode=1;
}
