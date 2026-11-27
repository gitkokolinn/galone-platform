export const GEMINI_TRANSLATION_MODEL='gemini-3.5-flash-lite';
// Read records from the previous release without silently changing their model.
export const STORED_GEMINI_TRANSLATION_MODELS=[GEMINI_TRANSLATION_MODEL,'gemini-3.8-flash'];
export const TRANSLATION_REVISION='natural-unicode-v2';
// Fixed, non-customer examples exercise meaning as well as immutable values.
// These are smoke checks, not a claim that arbitrary translations are perfect.
export const TRANSLATION_PROBES=[
 {target:'my',body:'你吃过了吗？请核对编号 AG001 和金额 10,000。'},
 {target:'ch',body:'မင်္ဂလာပါ။ AG001 နှင့် 10,000 ကို စစ်ဆေးပေးပါ။ တောင်းဆိုချက်ကို မပယ်ဖျက်ပါနှင့်။'}
];
export function translationProbeMeaning(text,target){
 return typeof text==='string'&&(target==='my'
  ? /စား/u.test(text)&&/လား/u.test(text)&&/စစ်|အတည်ပြု|တိုက်ဆိုင်/u.test(text)
  : target==='ch'&&/核对|检查|查验|确认/u.test(text)&&/不要|请勿|别|不.{0,6}取消|勿/u.test(text)&&/取消|撤销|撤回/u.test(text));
}
