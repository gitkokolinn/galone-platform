// Keep an uncertain staff action across dialog closure and reload, scoped to its actor.
const key=(actor,user,type)=>`finance-intent:v1:${actor}:${user}:${type}`;
export function loadFinanceIntent(actor,user,type){
 try{const value=JSON.parse(sessionStorage.getItem(key(actor,user,type))||'null');return value?.version===1&&typeof value.body?.operation_id==='string'?value:null}catch{return null}
}
export function saveFinanceIntent(actor,user,type,body){
 const value={version:1,body};sessionStorage.setItem(key(actor,user,type),JSON.stringify(value));return value;
}
export function clearFinanceIntent(actor,user,type){try{sessionStorage.removeItem(key(actor,user,type))}catch{}}
