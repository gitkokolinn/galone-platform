const key='galone.pending-referral.v1',sourceKey=key+'.source';
let memoryCode='',memorySource='',storageFallback=false;
export function pendingReferral(params:URLSearchParams):string{
 const incoming=params.get('ref')??params.get('invite');
 if(!storageFallback)try{memoryCode=sessionStorage.getItem(key)??memoryCode;memorySource=sessionStorage.getItem(sourceKey)??memorySource}catch{storageFallback=true}
 if(incoming!==null){const code=incoming.trim().toUpperCase().slice(0,128);if(memorySource!==code){memoryCode=code;memorySource=code;try{sessionStorage.setItem(key,code);sessionStorage.setItem(sourceKey,code);storageFallback=false}catch{storageFallback=true}}}
 return memoryCode;
}
export function rememberReferral(value:string){memoryCode=value;try{sessionStorage.setItem(key,value);sessionStorage.setItem(sourceKey,memorySource);storageFallback=false}catch{storageFallback=true}}
export function clearReferral(){memoryCode='';memorySource='';try{sessionStorage.removeItem(key);sessionStorage.removeItem(sourceKey);storageFallback=false}catch{storageFallback=true}}
