// Keep an uncertain staff action across dialog closure and reload, scoped to its actor.
const key=(actor,user,type)=>`finance-intent:v1:${actor}:${user}:${type}`;
export function loadFinanceIntent(actor,user,type){
 try{const value=JSON.parse(sessionStorage.getItem(key(actor,user,type))||'null');return value?.version===1&&typeof value.body?.operation_id==='string'?value:null}catch{return null}
}
export function saveFinanceIntent(actor,user,type,body){
 const value={version:1,body};sessionStorage.setItem(key(actor,user,type),JSON.stringify(value));return value;
}
export function clearFinanceIntent(actor,user,type){try{sessionStorage.removeItem(key(actor,user,type))}catch{}}

const draftActions=new Set(['note','notify','restrict','unrestrict','freeze','unfreeze','escalate']);
const draftKey=(actor,user,type)=>`finance-draft:v1:${actor}:${user}:${type}`;
// Storage can be unavailable or full. Preserve the newest text for this page
// without pretending it will survive a reload, or restoring an older saved copy.
const draftFallback=new Map();
function draftFields(value,type){
 const text=(name,max)=>typeof value?.[name]==='string'?value[name].slice(0,max):'';
 return{reason:text('reason',type==='note'?1500:1000),template:text('template',50)||'transaction',my:text('my',1500),ch:text('ch',1500)};
}
export function loadFinanceDraft(actor,user,type){
 if(!draftActions.has(type))return null;
 const key=draftKey(actor,user,type);if(draftFallback.has(key))return draftFallback.get(key);
 try{const value=JSON.parse(sessionStorage.getItem(key)||'null');return value?.version===1?draftFields(value,type):null}catch{return null}
}
export function saveFinanceDraft(actor,user,type,fields){
 if(!draftActions.has(type))return false;
 const key=draftKey(actor,user,type),value=draftFields(fields,type),empty=!value.reason.trim()&&!value.my.trim()&&!value.ch.trim()&&value.template==='transaction';
 try{if(empty)sessionStorage.removeItem(key);else sessionStorage.setItem(key,JSON.stringify({version:1,...value}));draftFallback.delete(key);return true}catch{draftFallback.set(key,empty?null:value);return false}
}
export function clearFinanceDraft(actor,user,type){const key=draftKey(actor,user,type);try{sessionStorage.removeItem(key);draftFallback.delete(key)}catch{draftFallback.set(key,null)}}
