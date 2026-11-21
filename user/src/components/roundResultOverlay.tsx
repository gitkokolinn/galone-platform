import {animalLabel} from '../i18n';
import {RefundNotice} from './drawWait';
export default function RoundResultOverlay({results,roundNumber,countdown,t,images,totalWon=0,reason}: {
 results:string[];roundNumber:number|null;countdown:number;t:(key:string)=>string;
 images:Record<string,string>;totalWon?:number;reason?:string|null;
}) {
 const refunded=results.includes('refund');
 return <section data-round-results="main" role="status" aria-label={t('drawing_results_title')}
  className="absolute inset-0 z-[60] flex min-h-0 flex-col bg-[#100908] text-white p-2 sm:p-3">
  <header className="shrink-0 text-center text-[clamp(10px,2vw,14px)] font-bold text-[var(--gold)]">
   {t('round')} #{roundNumber} · {t('drawing_results_title')}
  </header>
  <div className="min-h-0 flex-1 overflow-y-auto flex flex-col items-center gap-2 py-2" style={{justifyContent:'safe center'}}>
   {refunded ? <RefundNotice reason={reason} t={t}/> : <>
    <div className="grid w-full grid-cols-3 justify-center gap-2 sm:gap-3" data-result-animals>
     {results.map((animal,index)=><div key={index} className="min-w-0 text-center">
      <img src={images[animal]} alt={animalLabel(animal)} className="mx-auto aspect-square h-auto w-full max-w-[76px] rounded-lg object-cover ring-1 ring-amber-400/40"/>
      <p className="mt-1 text-[clamp(10px,2vw,14px)] font-bold text-amber-200">{animalLabel(animal)}</p>
     </div>)}
    </div>
    {totalWon>0 && <p className="text-center text-[clamp(12px,3vw,20px)] font-bold text-green-300">🎉 {t('won')} +{totalWon.toLocaleString()} {t('currency_short')}</p>}
   </>}
  </div>
  <footer className="shrink-0 text-center text-[clamp(10px,2vw,13px)] text-amber-100">
   {countdown} {t('seconds')}
   <div className="mt-1 h-1 rounded bg-white/10 overflow-hidden"><div className="h-full bg-amber-400" style={{width:`${Math.max(0,countdown)*10}%`,transition:'width 1s linear'}}/></div>
  </footer>
 </section>;
}
