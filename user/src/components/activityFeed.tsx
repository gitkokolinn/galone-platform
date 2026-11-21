import {useLayoutEffect, useRef} from 'react';
import {FaDice, FaCoins, FaUserPlus, FaUndo, FaArrowDown, FaArrowUp, FaInfoCircle} from 'react-icons/fa';
import {translate, useLanguage} from '../i18n';
import {summarizeActivity} from '../utils/activitySummary';
import type {Transaction} from './streamerShared';

const icons = {bet:FaDice, deposit:FaArrowDown, withdraw:FaArrowUp, commission:FaCoins, register:FaUserPlus, refund:FaUndo, notice:FaInfoCircle};

export default function ActivityFeed({entries, open, dimmed}: {entries:Transaction[]; open:boolean; dimmed:boolean}) {
 const [language] = useLanguage();
 const viewport = useRef<HTMLDivElement>(null), content = useRef<HTMLDivElement>(null);
 const initialized = useRef(false);
 useLayoutEffect(() => {
  if (!open || !viewport.current || !content.current) { initialized.current = false; return; }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const node = viewport.current;
  if (!initialized.current) node.scrollTop = node.scrollHeight;
  let frame = requestAnimationFrame(() => {
   node.scrollTo({top:node.scrollHeight, behavior:initialized.current&&!reduced?'smooth':'auto'});
   initialized.current = true;
  });
  let observed = false;
  const observer = new ResizeObserver(() => {
   if (!observed) {observed = true; return;}
   cancelAnimationFrame(frame);
   frame = requestAnimationFrame(() => {node.scrollTop = node.scrollHeight;});
  });
  observer.observe(content.current);
  return () => {cancelAnimationFrame(frame);observer.disconnect();};
 }, [entries, open]);
 const occurrences = new Map<string, number>();
 return <div ref={viewport} data-feed-scroll className={`min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden ${dimmed?'opacity-20':'opacity-100'}`}>
  <div ref={content} data-feed-content className="flex min-h-full flex-col justify-end space-y-1 p-1">
   {entries.map(entry => {
    if(entry.type==='notification'&&(typeof entry.message!=='string'||!entry.message.trim()))return null;
    const key = entry.type==='bet'?'bet':entry.type==='recharge'?'recharge':'withdraw';
    const raw = typeof entry.message==='string'&&entry.message.trim()?entry.message:`${entry.username || ''} · ${translate(key,language)} ${entry.amount.toLocaleString()} ${translate('currency_short',language)}`;
    const summary = summarizeActivity(raw, language), kind=entry.type==='notification'?summary.kind:entry.type==='recharge'?'deposit':entry.type;
    const Icon = icons[kind];
    const fingerprint = `${entry.timestamp}:${raw}`;
    const occurrence = occurrences.get(fingerprint)||0; occurrences.set(fingerprint,occurrence+1);
    return <div key={`${fingerprint}:${occurrence}`} data-feed-entry data-activity-kind={summary.kind} className="activity-entry flex min-w-0 shrink-0 items-start gap-1 rounded bg-white/[.025] px-1 py-1 text-amber-200/85">
     <Icon aria-hidden="true" className="mt-1 h-2.5 w-2.5 shrink-0 opacity-65"/>
     <p className="min-w-0 flex-1" title={summary.original}>{summary.text}</p>
    </div>;
   })}
  </div>
 </div>;
}
