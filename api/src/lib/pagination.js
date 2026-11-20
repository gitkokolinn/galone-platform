export function boundedInteger(value,fallback=20,max=100){
 if(value===undefined||value===null||value==='')return fallback;
 const number=Number(value);return Number.isFinite(number)?Math.max(1,Math.min(max,Math.trunc(number))):fallback;
}
