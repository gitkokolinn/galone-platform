const key='galone.pending-referral.v1',sourceKey=key+'.source';
export function pendingReferral(params:URLSearchParams):string{
 const incoming=params.get('ref')??params.get('invite');
 try{if(incoming!==null){const code=incoming.trim().toUpperCase().slice(0,128);if(sessionStorage.getItem(sourceKey)!==code){sessionStorage.setItem(key,code);sessionStorage.setItem(sourceKey,code)}}return sessionStorage.getItem(key)||''}catch{return incoming?.trim().toUpperCase()||''}
}
export function rememberReferral(value:string){try{sessionStorage.setItem(key,value)}catch{}}
export function clearReferral(){try{sessionStorage.removeItem(key);sessionStorage.removeItem(sourceKey)}catch{}}
