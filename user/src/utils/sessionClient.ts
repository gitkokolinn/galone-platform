import axios from 'axios';
import {identifyPayment,acknowledgePayment} from './paymentSubmission';
import type {AxiosRequestConfig} from 'axios';
import {TEST_API_BASE} from '../config';

const origin = new URL(TEST_API_BASE);
const language = () => localStorage.getItem('language') === 'ch' ? 'zh-CN' : 'my';
const isPlayerApi = (config?: AxiosRequestConfig) => {
  if (!config?.url) return false;
  const url = new URL(config.url, config.baseURL || window.location.origin);
  return url.origin === origin.origin && (url.pathname === origin.pathname || url.pathname.startsWith(origin.pathname + '/'));
};
const sessionTransport = axios.create({timeout:12000,withCredentials:true});
const confirmations = new Map<string, Promise<boolean | null>>();
let redirecting = false;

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
    config.headers['Accept-Language'] = language();
    await identifyPayment(config,origin.pathname);
    const token = localStorage.getItem('token');
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});
axios.interceptors.response.use(response => {
  if (isPlayerApi(response.config)) {
    if(response.status>=200&&response.status<300)acknowledgePayment(response.config);
    const current = localStorage.getItem('token');
    if (current && String(response.config.headers?.Authorization) === `Bearer ${current}`) {
      acceptRenewal(current,response.headers['x-session-token']);
    }
  }
  return response;
}, async error => {
  const config = error.config;
  const token = localStorage.getItem('token');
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
