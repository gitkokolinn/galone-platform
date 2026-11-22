const protectedPaths = new Set(['/', '/vip', '/profile', '/notifications', '/recharge', '/withdraw', '/agent-info', '/agent-center', '/change-password', '/refundVideos', '/customer-service', '/how-to-play']);
export function loginDestination(value: string | null): string {
  if (value === 'customer-service') return '/customer-service';
  if (!value || !value.startsWith('/') || value.startsWith('//') || /[\\\r\n]/.test(value)) return '/';
  try { const url = new URL(value, window.location.origin); return url.origin === window.location.origin && protectedPaths.has(url.pathname) ? url.pathname + url.search + url.hash : '/'; } catch { return '/'; }
}
export function loginUrl(location: {pathname:string;search:string;hash:string}): string {
  return '/login?next=' + encodeURIComponent(loginDestination(location.pathname + location.search + location.hash));
}
