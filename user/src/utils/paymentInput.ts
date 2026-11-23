import {normalizePhoneInput,validPhoneInput} from '../../../shared/accountIdentity.js';

export function normalizePaymentDigits(value:string):string{
 return value.replace(/[၀-၉０-９]/g,char=>{const code=char.charCodeAt(0);return String(code>=0xff10?code-0xff10:code-0x1040)});
}

// Wallet phone fields share script/separator normalization with account forms.
// Keep the existing local payment prefix/length policy; amounts and transfer IDs
// deliberately continue to use normalizePaymentDigits above.
export function normalizePaymentPhone(value:string):string{
 return normalizePhoneInput(value);
}
export function validPaymentPhone(value:string):boolean{
 const phone=normalizePaymentPhone(value);
 return validPhoneInput(phone)&&/^(09|\+?95)[0-9]{7,9}$/.test(phone);
}
