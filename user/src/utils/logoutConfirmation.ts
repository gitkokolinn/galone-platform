import axios from 'axios';
import {TEST_API_BASE} from '../config';

const storageKey='session:logout-pending';
export const logoutEvent='galone:logout-confirmation';
const transport=axios.create({timeout:6000,withCredentials:true});
let memoryPending:{userId:string}|null=null;
let oldToken:string|null=null,inFlight:Promise<boolean>|null=null;
export function logoutPending(){try{return JSON.parse(localStorage.getItem(storageKey)||'null') as {userId:string}|null||memoryPending}catch{return memoryPending}}
export function clearLogoutConfirmation(){try{localStorage.removeItem(storageKey)}catch{}memoryPending=null;oldToken=null;window.dispatchEvent(new Event(logoutEvent))}
export function beginLogout(userId:string,token:string|null){oldToken=token;memoryPending={userId};try{localStorage.setItem(storageKey,JSON.stringify(memoryPending))}catch{}window.dispatchEvent(new Event(logoutEvent))}

export function confirmLogout():Promise<boolean>{
  if(inFlight)return inFlight;
  const pending=logoutPending();if(!pending)return Promise.resolve(true);
  const token=oldToken,headers=token?{Authorization:'Bearer '+token}:{};
  inFlight=(async()=>{
    // After a reload use only the existing HttpOnly cookie. Never store the old
    // bearer token for recovery, and never revoke a subsequently logged-in user.
    if(!token){
      try{const current=await transport.get(`${TEST_API_BASE}/auth/me`,{headers});if(String(current.data.user_id)!==pending.userId){clearLogoutConfirmation();return true}}
      catch(e){if(axios.isAxiosError(e)&&e.response?.status===401){clearLogoutConfirmation();return true}return false}
    }
    try{await transport.post(`${TEST_API_BASE}/auth/logout`,{},{headers})}catch{/* A lost response may already have revoked the session. */}
    try{await transport.get(`${TEST_API_BASE}/auth/me`,{headers});return false}
    catch(e){if(axios.isAxiosError(e)&&e.response?.status===401){clearLogoutConfirmation();return true}return false}
  })().finally(()=>{inFlight=null});
  return inFlight;
}
