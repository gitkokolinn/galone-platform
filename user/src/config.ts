// This package is a local test copy. Public VITE_* values must never contain secrets.
const localUrl = (value: string, protocols: string[]) => {
  const url = new URL(value);
  if (!['127.0.0.1', 'localhost'].includes(url.hostname) || !protocols.includes(url.protocol)) {
    throw new Error('Only localhost testing connections are allowed.');
  }
  return value.replace(/\/$/, '');
};
// Public testing builds use their own origin; arbitrary remote API URLs stay disabled.
const publicPreview = import.meta.env.VITE_PUBLIC_PREVIEW === 'true';
const previewOrigin = window.location.origin;
if (publicPreview && window.location.protocol !== 'https:' && !['127.0.0.1', 'localhost'].includes(window.location.hostname)) {
  throw new Error('The public testing preview requires HTTPS.');
}
export const TEST_API_BASE = publicPreview ? `${previewOrigin}/api` : localUrl(import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:4000/api', ['http:']);
export const TEST_SERVER_ORIGIN = new URL(TEST_API_BASE).origin;
export const TEST_WS_BASE = publicPreview ? `${previewOrigin.replace(/^http/, 'ws')}/ws` : localUrl(import.meta.env.VITE_WS_BASE_URL || 'ws://127.0.0.1:4000/ws', ['ws:']);
