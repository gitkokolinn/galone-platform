import {lazy, Suspense} from 'react';
import {createPortal} from 'react-dom';
import {useLocation, useNavigate} from 'react-router-dom';
import {useDialogFocus} from '../hooks/useDialogFocus';
import {translate, useLanguage} from '../i18n';
import {PageBoundary, PageLoading} from './pageRecovery';
import type {useGame} from '../hooks/useGame';
const Content = lazy(() => import('../pages/notifications').then(module => ({default: module.NotificationContent})));

export default function NotificationDrawer({game}: {game: ReturnType<typeof useGame>}) {
  const location = useLocation(), navigate = useNavigate(), [language] = useLanguage();
  const t = (key: string) => translate(key, language);
  const close = () => {
    if (location.state?.galoneNotice) navigate(-1);
    else {const params = new URLSearchParams(location.search); ['notice', 'notification', 'unread'].forEach(key => params.delete(key)); navigate({pathname: location.pathname, search: params.toString()}, {replace: true});}
  };
  const ref = useDialogFocus(true, close);
  return createPortal(<div ref={ref} role="dialog" aria-modal="true" aria-label={t('message_center')} data-notification-drawer className="fixed inset-0 z-[250] flex justify-end bg-black/60" style={{paddingTop: 'env(safe-area-inset-top, 0px)'}}>
    <div className="absolute inset-0" onClick={close} aria-hidden="true"/>
    <div className="relative flex h-full w-full max-w-xl flex-col border-l border-[var(--gold)]/30 bg-[#0e0d0a] shadow-2xl">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
        <button type="button" onClick={close} className="min-h-11 rounded-xl border border-[var(--gold)]/30 px-3 text-xs font-bold text-[var(--gold)]">← {t('ui_back_to_game')}</button>
        <button type="button" aria-label={t('close')} onClick={close} className="h-11 w-11 rounded-xl text-2xl text-white/80 hover:bg-white/10">×</button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain" style={{paddingBottom: 'env(safe-area-inset-bottom, 0px)'}}>
        <PageBoundary><Suspense fallback={<PageLoading/>}><Content game={game} embedded/></Suspense></PageBoundary>
      </div>
    </div>
  </div>, document.body);
}
