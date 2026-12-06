import axios,{CanceledError} from 'axios';
import {identifyPayment,acknowledgePayment} from './paymentSubmission';
import type {AxiosRequestConfig} from 'axios';
import {TEST_API_BASE} from '../config';
import {serverConnectionSucceeded,serverConnectionFailed} from './connectionStatus';

const origin = new URL(TEST_API_BASE);
const language = () => localStorage.getItem('language') === 'ch' ? 'zh-CN' : 'my';
const isPlayerApi = (config?: AxiosRequestConfig) => {
  if (!config?.url) return false;
  const url = new URL(config.url, config.baseURL || window.location.origin);
  return url.origin === origin.origin && (url.pathname === origin.pathname || url.pathname.startsWith(origin.pathname + '/'));
};
const sessionTransport = axios.create({timeout:12000,withCredentials:true});
const confirmations = new Map<string, Promise<boolean | null>>();
export const PLAYER_ACCESS_CHANGED='galone:player-access-changed';
let redirecting = false;
export const PLAYER_SESSION_CHANGED='galone:player-session-changed';
let privateVersion=0,privateController=new AbortController();
export const privateSessionVersion=()=>privateVersion;
export const currentPrivateSession=(version:number)=>version===privateVersion;
export function resetPrivateRequests(){privateVersion++;privateController.abort();privateController=new AbortController();return privateVersion}
export function playerSessionIdentity(token:string|null):string|null{
 if(!token)return null;
 try{const data=JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));if(data.user_id)return String(data.user_id)+':'+String(data.auth_version||0)}catch{}
 return 'opaque:'+token;
}
export const changedPlayerStorage=(event:StorageEvent)=>event.key==='token'&&playerSessionIdentity(event.oldValue)!==playerSessionIdentity(event.newValue);
export function announcePlayerSession(){resetPrivateRequests();window.dispatchEvent(new Event(PLAYER_SESSION_CHANGED))}
window.addEventListener('storage',event=>{if(changedPlayerStorage(event))resetPrivateRequests()});

type ScopedConfig=AxiosRequestConfig&{playerSession?:{version:number;identity:string|null}};
const publicReads=new Set(['/settings','/live-display','/ticker','/payment/status','/draw-wait','/activity','/drawing/current','/drawing/history','/agent/program']);
function privateOperation(config:AxiosRequestConfig){
 const path=new URL(config.url!,config.baseURL||window.location.origin).pathname.slice(origin.pathname.length);
 return !publicReads.has(path)&&!/^\/auth\/(?:login|register|logout|registration-device|telegram\/)/.test(path)&&!path.startsWith('/support/guest/');
}
function assertPrivateResponse(config?:ScopedConfig){
 const scope=config?.playerSession;
 if(scope&&(!currentPrivateSession(scope.version)||scope.identity!==playerSessionIdentity(localStorage.getItem('token'))))throw new CanceledError('Previous account response discarded');
}

function acceptRenewal(token: string, renewed: unknown) {
  if (typeof renewed === 'string' && localStorage.getItem('token') === token) {
    localStorage.setItem('token', renewed);
  }
}

// A private endpoint refusing one operation does not necessarily end the login.
// Only the canonical session check can confirm that it was actually revoked.
export function confirmUserSession(token: string): Promise<boolean | null> {
  const existing = confirmations.get(token);
  if (existing) return existing;
  const check = sessionTransport.get(`${TEST_API_BASE}/auth/me`, {
    headers:{Authorization:`Bearer ${token}`,'Accept-Language':language()},
  }).then(response => {
    acceptRenewal(token,response.headers['x-session-token']);
    return true;
  }).catch(error => error.response?.status === 401 ? false : null)
    .finally(() => { confirmations.delete(token); });
  confirmations.set(token,check);
  return check;
}

axios.defaults.withCredentials = true;
axios.defaults.timeout = 12000;
axios.interceptors.request.use(async config => {
  if (isPlayerApi(config)) {
    const token=localStorage.getItem('token'),version=privateVersion,scoped=privateOperation(config);
    config.headers['Accept-Language'] = language();
    await identifyPayment(config,origin.pathname);
    if(scoped){
      if(version!==privateVersion||playerSessionIdentity(token)!==playerSessionIdentity(localStorage.getItem('token')))throw new CanceledError('Previous account request discarded',config);
      (config as ScopedConfig).playerSession={version,identity:playerSessionIdentity(token)};
      config.signal=config.signal?AbortSignal.any([config.signal as AbortSignal,privateController.signal]):privateController.signal;
    }
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});
axios.interceptors.response.use(response => {
  if (isPlayerApi(response.config)) {
    assertPrivateResponse(response.config);
    serverConnectionSucceeded();
    if(response.status>=200&&response.status<300)acknowledgePayment(response.config);
    const current = localStorage.getItem('token');
    if (current && String(response.config.headers?.Authorization) === `Bearer ${current}`) {
      acceptRenewal(current,response.headers['x-session-token']);
    }
  }
  return response;
}, async error => {
  const config = error.config;
  assertPrivateResponse(config);
  if(isPlayerApi(config)&&!axios.isCancel(error)&&(!error.response||[502,503,504].includes(error.response.status)))serverConnectionFailed();
  const token = localStorage.getItem('token');
  if(error.response?.status===403&&error.response?.data?.code==='ACCOUNT_ACCESS_BANNED'&&token&&isPlayerApi(config)&&String(config?.headers?.Authorization)===`Bearer ${token}`)window.dispatchEvent(new CustomEvent(PLAYER_ACCESS_CHANGED,{detail:error.response.data.access_ban}));
  if (error.response?.status === 401 && token && isPlayerApi(config) &&
      String(config.headers?.Authorization) === `Bearer ${token}` &&
      !/\/auth\/(login|register|logout)(?:\?|$)/.test(config.url) && !redirecting) {
    const canonical = new URL(config.url,config.baseURL || window.location.origin).pathname === origin.pathname + '/auth/me';
    const valid = canonical ? false : await confirmUserSession(token);
    if (valid === false && localStorage.getItem('token') === token && !redirecting) {
      redirecting = true;
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.replace('/login?reason=session-ended');
    }
  }
  return Promise.reject(error);
});

// Keep the saved login while the server/network is unavailable, including when
// returning to the app after a phone has slept. Requests share the auth check.
export async function restoreSavedSession<T>(load: () => Promise<T>, active: () => boolean): Promise<T | null> {
  while (active() && localStorage.getItem('token')) {
    try { return await load(); }
    catch {
      if (!active() || !localStorage.getItem('token')) return null;
      await new Promise(resolve => setTimeout(resolve,2000));
    }
  }
  return null;
}
