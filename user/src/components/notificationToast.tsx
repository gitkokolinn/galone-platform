import {useEffect, useRef, useState} from 'react';
import {translate, useLanguage} from '../i18n';
import {openNotifications, type NoticeTab} from '../utils/notificationNavigation';
import NoticePortal from './noticePortal';
type Item = {id: number; kind: NoticeTab; message: string; myanmar_message?: string; chinese_message?: string};
export default function NotificationToast({userId, panelOpen}: {userId?: string; panelOpen: boolean}) {
  const [queue, setQueue] = useState<Item[]>([]), seen = useRef(new Set<string>()), [language] = useLanguage();
  const lastMessage = useRef<{body: string; kind: NoticeTab; at: number} | null>(null);
  const t = (key: string) => translate(key, language), item = queue[0];
  useEffect(() => {setQueue([]); seen.current.clear(); lastMessage.current = null;}, [userId]);
  useEffect(() => {
    const receive = (event: Event) => {
      const next = (event as CustomEvent<Item>).detail;
      if (!userId || panelOpen || !next?.id) return;
      const key = next.kind + ':' + next.id;
      if (seen.current.has(key)) return;
      seen.current.add(key); if (seen.current.size > 500) seen.current.delete(seen.current.values().next().value!);
      const body = next.myanmar_message || next.message;
      const last = lastMessage.current;
      // Some announcements are delivered to both inbox tabs. Collapse that
      // simultaneous pair, while allowing later, distinct receipts with the same text.
      if (last && last.kind !== next.kind && last.body === body && Date.now() - last.at < 3000) return;
      lastMessage.current = {body, kind: next.kind, at: Date.now()};
      setQueue(rows => [...rows, next].slice(0, 5));
    };
    window.addEventListener('galone:notice-received', receive);
    return () => window.removeEventListener('galone:notice-received', receive);
  }, [userId, panelOpen]);
  useEffect(() => {if (panelOpen) setQueue([]);}, [panelOpen]);
  useEffect(() => {if (!item) return; const timer = window.setTimeout(() => setQueue(rows => rows.slice(1)), 6000); return () => clearTimeout(timer);}, [item]);
  if (!item) return null;
  return <NoticePortal><div data-incoming-notice role="status" className="compact-action-notice pointer-events-auto flex items-center gap-2 rounded-xl border border-[var(--gold)]/25 bg-[#17130f]/90 px-3 py-2 text-white shadow-lg backdrop-blur-md">
    <button type="button" onClick={() => {openNotifications(item.kind, item.id); setQueue(rows => rows.slice(1));}} className="min-h-11 min-w-0 flex-1 text-left">
      <span className="block text-[11px] font-bold text-[var(--gold)]">{t('ui_new_notification')}</span>
      <span className="mt-0.5 block line-clamp-2 break-words text-[11px] leading-relaxed text-white/80">{language === 'my' ? item.myanmar_message || item.message : item.chinese_message || item.message}</span>
      <span className="sr-only">{t('view_details')}</span>
    </button>
    <button type="button" aria-label={t('close')} onClick={() => setQueue(rows => rows.slice(1))} className="h-11 w-9 shrink-0 rounded-lg text-xl text-white/70 hover:bg-white/10">×</button>
  </div></NoticePortal>;
}
