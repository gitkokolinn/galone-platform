import {formatMoney,translate} from '../i18n';
import type {AppLanguage} from '../i18n';
export default function AgentGuide({language}:{language:AppLanguage}){
 const t=(key:string)=>translate(key,language);
 return <div data-agent-guide className="space-y-3">
  <ol className="space-y-3">{[1,2,3].map(n=><li key={n} className="rounded-xl border border-[var(--gold)]/20 bg-black/25 p-4"><h2 className="flex items-start gap-2 text-sm font-bold text-[var(--gold)]"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--gold)]/15 text-xs">{n}</span><span className="leading-relaxed">{t('agent_info_step'+n)}</span></h2><p className="mt-2 text-xs leading-loose text-white/75">{t('agent_info_body'+n)}</p></li>)}</ol>
  <section className="rounded-xl border border-[var(--gold)]/25 bg-[var(--gold)]/5 p-4"><h2 className="mb-3 text-sm font-bold text-[var(--gold)]">{t('agent_example_title')}</h2><div className="grid gap-3 sm:grid-cols-2">{[{key:'agent_direct_short',rate:2,amount:20},{key:'agent_second_short',rate:1,amount:10}].map(row=><div key={row.key} className="rounded-lg border border-white/10 bg-black/25 p-3"><div className="flex items-center justify-between gap-2"><p className="text-xs leading-relaxed text-white/80">{t(row.key)}</p><strong className="text-lg text-[var(--gold)]">{row.rate}%</strong></div><p className="mt-2 text-xs text-white/60">{t('agent_earned_label')} <strong className="block pt-1 text-base text-[var(--gold)]">{formatMoney(row.amount,language)}</strong></p></div>)}</div></section>
  <p role="note" className="rounded-xl border border-amber-300/20 bg-amber-300/5 p-4 text-xs leading-loose text-amber-100/90">{t('agent_info_refund')}</p>
 </div>;
}
