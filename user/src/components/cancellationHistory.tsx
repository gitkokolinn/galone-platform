import {Link} from "react-router-dom";
export type CancellationKind = 'an_sao' | 'manual' | 'timeout';

export function cancellationKind(reason?: string | null, label?: string | null, refunded = false): CancellationKind | null {
  if (reason === 'an_sao' || reason === 'manual' || reason === 'timeout') return reason;
  if (label === 'an_sao') return 'an_sao';
  return refunded || label === 'round_cancelled' ? 'manual' : null;
}

export default function CancellationHistory({kind,t,compact=false}: {
  kind: CancellationKind;
  t: (key: string) => string;
  compact?: boolean;
}) {
  const tone = kind === 'an_sao' ? 'border-amber-400/30 bg-amber-400/10 text-amber-300'
    : kind === 'timeout' ? 'border-orange-400/30 bg-orange-400/10 text-orange-300'
    : 'border-white/20 bg-white/5 text-white/80';
  const title = t(`history_cancel_${kind}`);
  return <div role="note" aria-label={title+". "+t("history_refund_completed")} title={title+". "+t("history_refund_completed")} data-cancel-reason={kind}
    className={`min-w-0 rounded-lg border ${compact ? 'flex h-11 items-center px-2 py-1' : 'px-3 py-2'} ${tone}`}>
    <div className="flex items-start gap-1.5">
      <span aria-hidden="true">{kind === 'an_sao' ? '⚠' : kind === 'timeout' ? '◷' : '⊘'}</span>
      <div className="min-w-0 text-left">
        <p className={`${compact ? "line-clamp-2 text-[10px] leading-relaxed" : "text-[0.65rem] leading-relaxed"} font-bold break-words`}>{title}</p>
        {!compact && <p className="mt-1 text-[0.55rem] leading-relaxed opacity-80">{t('history_refund_completed')}</p>}
      </div>
    </div>
  </div>;
}

export function ReplayLink({to,label}:{to:string;label:string}){
 return <Link data-replay-button to={to} title={label} aria-label={label} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--gold)]/40 bg-[var(--gold)]/10 text-[var(--gold)] hover:bg-[var(--gold)]/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--gold)]"><svg aria-hidden="true" className="h-6 w-6" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.5"/><path d="m10 8 6 4-6 4z" fill="currentColor"/></svg></Link>;
}
