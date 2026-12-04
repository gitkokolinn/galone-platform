const hanDigits={'零':'0','〇':'0','一':'1','二':'2','两':'2','三':'3','四':'4','五':'5','六':'6','七':'7','八':'8','九':'9'};
export function transferReferenceInput(value){
 if(typeof value!=='string')return '';
 return value.normalize('NFKC').trim().replace(/[၀-၉]/gu,c=>String(c.codePointAt(0)-0x1040)).replace(/[零〇一二两三四五六七八九]/gu,c=>hanDigits[c]);
}
export const validTransferReference=value=>typeof value==='string'&&/^[0-9]{5}$/.test(transferReferenceInput(value));
