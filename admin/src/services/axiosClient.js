import {adminRequestError} from '../lib/adminText';
import axios from 'axios'

// NOTE: Vite only exposes env vars prefixed with VITE_ to client code.
// `import.meta.env.ADMIN_URL` is always undefined, so set VITE_ADMIN_URL instead.
const publicTesting = import.meta.env.VITE_PUBLIC_PREVIEW === 'true'
export const API_BASE = publicTesting ? `${window.location.origin}/api` :
  import.meta.env.VITE_ADMIN_URL || 'http://127.0.0.1:4000/api'
if (!publicTesting && !['127.0.0.1', 'localhost'].includes(new URL(API_BASE).hostname)) throw new Error('Only local testing APIs are allowed');
if(publicTesting && window.location.protocol !== 'https:' && !['127.0.0.1','localhost'].includes(window.location.hostname)) throw new Error('Testing admin requires HTTPS');

// strip the trailing /api so the WS middleware can build ws(s)://host/ws/admin
export const SERVER_ORIGIN = API_BASE.replace(/\/api\/?$/, '')

export const axiosClient = axios.create({
  baseURL: API_BASE,
  headers: { 'Content-Type': 'application/json' },
  timeout: 12000,
})

// the token lives in the redux store; store.js calls this once at startup so
// axios can read it without importing the store (avoids a circular import)
let getToken = () => null
export function registerTokenGetter(fn) {
  getToken = fn
}

axiosClient.interceptors.request.use((config) => {
  const token = getToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// Valid legacy sessions receive a non-expiring token without asking for another login.
let onSessionToken = () => {}
export function registerSessionTokenHandler(fn) { onSessionToken = fn }
let onUnauthorized = () => {}
export function registerUnauthorizedHandler(fn) {
  onUnauthorized = fn
}

axiosClient.interceptors.response.use(
  (response) => {
    const renewed=response.headers['x-session-token'],current=getToken()
    if(typeof renewed==='string'&&current&&String(response.config.headers?.Authorization)===`Bearer ${current}`)onSessionToken(renewed)
    return response
  },
  (error) => {
    // A lost response does not establish whether a write was applied. Keep the
    // original Axios response/code/config for callers that reconcile actions.
    const detail = adminRequestError(error)
    error.message = detail
    if (error.response?.data && typeof error.response.data === 'object' && !(error.response.data instanceof Blob)) error.response.data.detail = detail
    if (error.response?.status === 401 && getToken() && String(error.config?.headers?.Authorization)===`Bearer ${getToken()}` && !String(error.config?.url||'').split('?')[0].endsWith('/admin/auth/login')) onUnauthorized()
    return Promise.reject(error)
  }
)

// Triggers a real file download for GET /admin/reports/export, which returns
// raw CSV rather than JSON. Kept out of RTK Query deliberately — caching a
// binary blob buys nothing and the response isn't a normalizable resource.
export async function downloadReportCsv({ start, end }) {
  const response = await axiosClient.get('/admin/reports/export', {
    params: { start, end },
    responseType: 'blob',
  })
  const url = URL.createObjectURL(response.data)
  const a = document.createElement('a')
  a.href = url
  a.download = `report-${start}-to-${end}.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

