import {animalLabel} from '../i18n';
import type {PersonalResult} from '../hooks/useGame';
import {RefundNotice} from './drawWait';
type ResultSnapshot=Pick<PersonalResult,'has_won'|'total_won'|'bets'>;
export default function RoundResultOverlay({results,roundNumber,countdown,t,images,personal,pendingPersonal=false,reason}: {
 results:string[];roundNumber:number|null;countdown:number;t:(key:string)=>string;
 images:Record<string,string>;personal:ResultSnapshot|null;pendingPersonal?:boolean;reason?:string|null;
}) {
 const refunded=results.includes('refund');
 const bets=personal?[...personal.bets.one_number,...personal.bets.two_number]:[];
 const winning=bets.filter(bet=>bet.won),totalStake=bets.reduce((sum,bet)=>sum+Number(bet.amount),0);
 const won=!!personal?.has_won,played=bets.length>0;
 const money=(n:number)=>`${n.toLocaleString()} ${t('currency_short')}`;
 return <section data-round-results="main" role="status" aria-label={t('drawing_results_title')}
  className="absolute inset-0 z-[60] flex min-h-0 flex-col bg-[#100908]/95 text-white p-2 sm:p-3">
  <header className="shrink-0 text-center text-[11px] font-bold text-[var(--gold)]">
   {t('round')} #{roundNumber} · {t('drawing_results_title')}
  </header>
  <div className="min-h-0 flex-1 overflow-y-auto flex flex-col items-center gap-1 py-1" style={{justifyContent:'safe center'}}>
   {refunded ? <RefundNotice reason={reason} t={t}/> : <>
    {personal?<div data-personal-outcome={played?(won?'won':'lost'):'not-played'} className="w-full max-w-sm shrink-0 rounded-lg border border-white/10 bg-white/[.04] p-1.5 text-center">
     <p className={`text-xs font-bold leading-relaxed ${won?'text-green-300':played?'text-rose-200':'text-white/70'}`}>{t(played?(won?'round_won':'round_lost'):'round_not_played')}</p>
     {played&&<>
      <dl className="mt-1 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[10px] leading-relaxed">
       <div className="flex min-w-0 flex-wrap items-baseline justify-center gap-x-1"><dt className="text-white/55">{t('round_stake')}</dt><dd data-round-stake className="font-semibold text-white">{money(totalStake)}</dd></div>
       <div className="flex min-w-0 flex-wrap items-baseline justify-center gap-x-1"><dt className="text-white/55">{t('round_payout')}</dt><dd data-round-payout className={`font-bold ${won?'text-green-300':'text-white'}`}>{money(Number(personal.total_won))}</dd></div>
      </dl>

     </>}
    </div>:pendingPersonal?<p data-personal-pending className="text-center text-[10px] text-white/65">{t('round_result_loading')}</p>:null}
    <div className="grid w-full max-w-xs shrink-0 grid-cols-3 justify-center gap-2" data-result-animals>
     {results.map((animal,index)=><div key={index} className="min-w-0 text-center">
      <img src={images[animal]} alt={animalLabel(animal)} className="mx-auto aspect-square h-auto w-full max-w-[48px] rounded-lg object-cover ring-1 ring-amber-400/40"/>
      <p className="sr-only">{animalLabel(animal)}</p>
     </div>)}
    </div>
      {winning.length>0&&<div data-winning-bets className="w-full max-w-sm shrink-0 space-y-1 border-t border-white/10 pt-1 text-left text-[10px] leading-relaxed">
       <p className="text-amber-200/80">{t('round_winning_bets')}</p>
       {winning.map((bet,i)=><div key={`${bet.bet_id}:${i}`} className="flex flex-wrap justify-between gap-x-2"><span>{[bet.animal,bet.animal1,bet.animal2].filter((a):a is string=>!!a).map(a=>animalLabel(a)).join(' + ')} · {money(Number(bet.amount))}</span><span className="font-semibold text-green-300">→ {money(Number(bet.win_amount))}</span></div>)}
      </div>}
   </>}
  </div>
  <footer className="shrink-0 text-center text-[10px] text-amber-100">
   {countdown} {t('seconds')}
   <div className="mt-1 h-0.5 rounded bg-white/10 overflow-hidden"><div className="h-full bg-amber-400" style={{width:`${Math.max(0,countdown)*10}%`,transition:'width 1s linear'}}/></div>
  </footer>
 </section>;
}
