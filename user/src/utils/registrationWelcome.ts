const key='galone.registration-welcome.v1';
// A UI handoff only. The actual reward and amount always come from the server.
export function rememberRegistrationWelcome(userId:unknown,amount:unknown){
 if(!/^\d+$/.test(String(userId))||!Number.isFinite(Number(amount))||Number(amount)<=0)return;
 try{sessionStorage.setItem(key,String(userId))}catch{/* The ordinary bonus inbox remains available. */}
}
export function registrationWelcomeOwner(){try{return sessionStorage.getItem(key)||null}catch{return null}}
export function clearRegistrationWelcome(userId:string){try{if(sessionStorage.getItem(key)===userId)sessionStorage.removeItem(key)}catch{/* Per-mount state still dismisses the welcome. */}}
