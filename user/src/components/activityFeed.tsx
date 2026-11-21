import {useLayoutEffect, useRef} from 'react';
import {FaDice, FaCoins, FaUserPlus, FaUndo, FaArrowDown, FaArrowUp, FaInfoCircle} from 'react-icons/fa';
import {translate, useLanguage} from '../i18n';
import {summarizeActivity} from '../utils/activitySummary';
import type {Transaction} from './streamerShared';

const animalEmoji:Record<string,string>={'ကျား':'🐯','ဆင်':'🐘','ငါး':'🐟','လိပ်':'🐢','ကြက်':'🐓','ပုဇွန်':'🦐','虎':'🐯','象':'🐘','鱼':'🐟','龟':'🐢','鸡':'🐓','虾':'🦐'};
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
  let fittedWidth=-1;
  const fitLines=(force=false)=>{
   const width=node.clientWidth;
   if(!force&&width===fittedWidth)return;
   fittedWidth=width;
   const lines=[...content.current?.querySelectorAll<HTMLElement>('.activity-line')??[]];
   for(const line of lines){line.style.setProperty('font-size','8.5px','important');const actor=line.querySelector<HTMLElement>('[data-activity-actor]');if(actor){actor.style.whiteSpace='nowrap';actor.style.width='max-content';}}
   const sizes=lines.map(line=>{
    const actor=line.querySelector<HTMLElement>('[data-activity-actor]'),detail=line.querySelector<HTMLElement>('[data-activity-detail]');
    const natural=actor&&detail?actor.getBoundingClientRect().width+detail.getBoundingClientRect().width+10:line.scrollWidth;
    return Math.max(7.5,Math.min(8.5,8.5*Math.max(1,line.clientWidth)/Math.max(1,natural)));
   });
   lines.forEach((line,index)=>{line.style.setProperty('font-size',`${sizes[index]}px`,'important');const actor=line.querySelector<HTMLElement>('[data-activity-actor]');if(actor){actor.style.whiteSpace='';actor.style.width='';}});
   // Actual inline shaping (especially emoji) can differ from the width estimate.
   // Fit ordinary entries; genuinely long names wrap at the readable lower bound.
   for(let pass=0;pass<4;pass++){
    const wrapped=lines.map((line,index)=>({line,index})).filter(({line,index})=>line.clientHeight>16&&sizes[index]>7.5);
    if(!wrapped.length)break;
    wrapped.forEach(({line,index})=>{sizes[index]=Math.max(7.5,sizes[index]-.25);line.style.setProperty('font-size',`${sizes[index]}px`,'important');});
   }
  };
  let frame = requestAnimationFrame(() => {
   fitLines();
   node.scrollTo({top:node.scrollHeight, behavior:initialized.current&&!reduced?'smooth':'auto'});
   initialized.current = true;
  });
  let observed = false;
  const observer = new ResizeObserver(() => {
   fitLines();
   if (!observed) {observed = true; return;}
   cancelAnimationFrame(frame);
   frame = requestAnimationFrame(() => {node.scrollTop = node.scrollHeight;});
  });
  observer.observe(content.current);
  const fontsReady=()=>{fitLines(true);node.scrollTop=node.scrollHeight;};
  document.fonts?.addEventListener('loadingdone',fontsReady);
  return () => {cancelAnimationFrame(frame);observer.disconnect();document.fonts?.removeEventListener('loadingdone',fontsReady);};
 }, [entries, open, language]);
 const occurrences = new Map<string, number>();
 return <div ref={viewport} data-feed-scroll className={`min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden ${dimmed?'opacity-20':'opacity-100'}`}>
  <div ref={content} data-feed-content className="flex min-h-full flex-col justify-end space-y-1 p-1">
   {entries.map(entry => {
    if(entry.type==='notification'&&(typeof entry.message!=='string'||!entry.message.trim()))return null;
    const key = entry.type==='bet'?'bet':entry.type==='recharge'?'recharge':'withdraw';
    const raw = typeof entry.message==='string'&&entry.message.trim()?entry.message:`${entry.username || ''} · ${translate(key,language)} ${entry.amount.toLocaleString('en-US')} ${translate('currency_short',language)}`;
    const summary = summarizeActivity(raw, language), kind=entry.type==='notification'?summary.kind:entry.type==='recharge'?'deposit':entry.type;
    const detail=summary.kind==='bet'?summary.detail?.replace(/ကျား|ဆင်|ငါး|လိပ်|ကြက်|ပုဇွန်|虎|象|鱼|龟|鸡|虾/gu,word=>animalEmoji[word]||word).replace(/\s*\+\s*/g,'+').replace(/\s*·\s*/g,' '):summary.detail;
    const money=detail?.match(/[0-9][0-9,]*(?:\.[0-9]+)? (?:ကျပ်|缅币)$/u)?.[0];
    const Icon = icons[kind];
    const fingerprint = `${entry.timestamp}:${raw}`;
    const occurrence = occurrences.get(fingerprint)||0; occurrences.set(fingerprint,occurrence+1);
    return <div key={`${fingerprint}:${occurrence}`} data-feed-entry data-activity-kind={summary.kind} className="activity-entry flex min-w-0 shrink-0 items-start gap-1 rounded bg-white/[.025] px-1 py-0.5 text-amber-200/85">
     <Icon aria-hidden="true" className="mt-0.5 h-2 w-2 shrink-0 opacity-65"/>
     <p className="activity-line min-w-0 flex-1" title={summary.original} aria-label={summary.text}>
      {summary.actor!==undefined?<><span data-activity-actor className="min-w-0">{summary.actor}</span><span aria-hidden="true" className="opacity-50">·</span><span data-activity-detail>{money?<>{detail?.slice(0,-money.length)}<span data-activity-money>{money}</span></>:detail}</span></>:summary.text}
     </p>
    </div>;
   })}
  </div>
 </div>;
}
