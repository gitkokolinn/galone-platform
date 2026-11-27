// Explicit operator check: sends two synthetic messages, never reads the database.
import {supportTranslationConfig,translateChatBody} from '../src/services/supportTranslation.js';
import {TRANSLATION_PROBES,translationProbeMeaning} from '../../shared/supportTranslationPolicy.js';

const config=supportTranslationConfig();
try{
 if(!config.enabled)throw Object.assign(Error(),{code:'translation_unconfigured'});
 for(const {target,body} of TRANSLATION_PROBES){
  const text=await translateChatBody(body,target,{config});
  if(!text.includes('AG001')||!text.includes('10,000'))throw Object.assign(Error(),{code:'translation_values_changed'});
  if(!translationProbeMeaning(text,target))throw Object.assign(Error(),{code:'translation_quality_failed'});
  console.log(JSON.stringify({provider:config.provider,model:config.model,target,status:'PASS',translation:text}));
 }
}catch(error){
 // Never print fetch errors, provider response bodies, environment or credentials.
 console.error(JSON.stringify({status:'FAIL',code:/^translation_[a-z_]+$/.test(error.code||'')?error.code:'translation_provider_unavailable'}));
 process.exitCode=1;
}
