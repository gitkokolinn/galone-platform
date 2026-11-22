// Names count visible grapheme clusters so Myanmar combining signs and emoji
// are kept together. Passwords deliberately never pass through normalization.
export const MAX_USERNAME_LENGTH=12;
const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('my',{granularity:'grapheme'}):null;
const segments=value=>segmenter?Array.from(segmenter.segment(value),part=>part.segment):(value.match(/\P{M}\p{M}*|\p{M}+/gu)||[]);
export const normalizeUsername=value=>typeof value==='string'?value.trim().normalize('NFC'):'';
export const usernameLength=value=>segments(normalizeUsername(value)).length;
export function usernameIssue(value){
 const name=normalizeUsername(value);
 if(!name)return 'empty';
 if(Array.from(name).length>100||usernameLength(name)>MAX_USERNAME_LENGTH)return 'max';
 if(/[<>\p{Cc}\p{Cs}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069\u200b\ufeff]/u.test(name)||!/[\p{L}\p{N}\p{P}\p{S}]/u.test(name))return 'invalid';
 return null;
}
export function limitUsername(value,maximum=MAX_USERNAME_LENGTH){
 let result='',points=0;
 for(const part of segments(value.normalize('NFC')).slice(0,Math.max(0,Math.min(MAX_USERNAME_LENGTH,maximum)))){
  points+=Array.from(part).length;if(points>100)break;result+=part;
 }
 return result;
}
const hanDigits={'零':'0','〇':'0','一':'1','二':'2','两':'2','三':'3','四':'4','五':'5','六':'6','七':'7','八':'8','九':'9'};
export function normalizePhoneInput(value){
 if(typeof value!=='string')return '';
 return value.normalize('NFKC').replace(/[၀-၉]/gu,char=>String(char.codePointAt(0)-0x1040)).replace(/[零〇一二两三四五六七八九]/gu,char=>hanDigits[char]).replace(/[\s()\-‐‑‒–—]/gu,'');
}
export const validPhoneInput=value=>/^\+?[0-9]{6,20}$/.test(normalizePhoneInput(value));

export function telegramUsernameCandidate(value,id,suffix=''){
 let base=limitUsername(normalizeUsername(value).replace(/\s/g,'_'));
 if(usernameIssue(base))base=limitUsername(`tg_${id}`);
 const ending=String(suffix);
 return limitUsername(base,MAX_USERNAME_LENGTH-ending.length)+ending;
}
