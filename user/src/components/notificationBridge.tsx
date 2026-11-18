import {useEffect} from 'react';
import {useLocation, useNavigate} from 'react-router-dom';
import {noticeTab} from '../utils/notificationNavigation';
import BackHome from './backHome';

// Search-only navigation leaves the current Live player and draft mounted.
export default function NotificationBridge() {
  const location = useLocation(), navigate = useNavigate();
  useEffect(() => {
    const open = (detail: {tab?: string; id?: number; unread?: boolean}) => {
      const params = new URLSearchParams(location.search);
      params.set('notice', noticeTab(detail.tab ?? null));
      params.delete('notification'); params.delete('unread');
      if (Number.isSafeInteger(detail.id) && Number(detail.id) > 0) params.set('notification', String(detail.id));
      if (detail.unread) params.set('unread', '1');
      const saved = Boolean(localStorage.getItem('token'));
      const path = saved && !['/preview', '/login', '/register'].some(p => location.pathname.startsWith(p)) ? location.pathname : '/';
      navigate({pathname: path, search: params.toString()}, {replace: new URLSearchParams(location.search).has('notice'), state: {...location.state, galoneNotice: true}});
    };
    const custom = (event: Event) => open((event as CustomEvent).detail ?? {});
    const push = (event: MessageEvent) => {
      if (event.data?.type !== 'galone:open-notification') return;
      try {
        const url = new URL(event.data.url, window.location.origin);
        if (url.origin !== window.location.origin) return;
        if (url.pathname === '/notifications') open({tab: url.searchParams.get('tab') ?? 'private', id: Number(url.searchParams.get('notification')) || undefined});
        else if (['/', '/recharge', '/withdraw', '/customer-service'].includes(url.pathname)) navigate(url.pathname + url.search);
        else return;
        event.ports?.[0]?.postMessage({handled: true});
      } catch { /* Ignore malformed push targets. */ }
    };
    window.addEventListener('galone:open-notifications', custom);
    navigator.serviceWorker?.addEventListener('message', push);
    return () => {window.removeEventListener('galone:open-notifications', custom); navigator.serviceWorker?.removeEventListener('message', push);};
  }, [location.pathname, location.search, location.state, navigate]);
  const pathname = location.pathname.replace(/\/+$/, '') || '/';
  return ['/login', '/register'].includes(pathname) ? <div className="fixed left-0 top-0 z-40 max-w-[calc(100vw-90px)]" style={{paddingTop: 'env(safe-area-inset-top, 0px)'}}><BackHome guest/></div> : null;
}
