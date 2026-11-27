// Google now issues opaque authorization keys (AQ....) as well as legacy AIza
// keys. Do not impose a base64url-only alphabet on a credential sent in a header.
export const MAX_TRANSLATION_KEY_LENGTH=4096;
export function normalizeTranslationKey(value){
 if(typeof value!=='string')return '';
 let key=value.trim();
 if(key.length>=2&&((key[0]==='"'&&key.at(-1)==='"')||(key[0]==="'"&&key.at(-1)==="'")))key=key.slice(1,-1).trim();
 return key;
}
export function validTranslationKey(key){
 return typeof key==='string'&&key.length>=20&&key.length<=MAX_TRANSLATION_KEY_LENGTH&&/^[\x21-\x7e]+$/.test(key);
}
export function googleTranslationKey(value){
 const key=normalizeTranslationKey(value);
 return validTranslationKey(key)&&(/^AIza[A-Za-z0-9_-]{35}$/.test(key)||key.startsWith('AQ.'))?key:'';
}
