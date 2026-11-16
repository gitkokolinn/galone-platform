export function normalizePaymentDigits(value:string):string{
 return value.replace(/[၀-၉０-９]/g,char=>{const code=char.charCodeAt(0);return String(code>=0xff10?code-0xff10:code-0x1040)});
}
