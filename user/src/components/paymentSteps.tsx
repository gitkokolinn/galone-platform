export default function PaymentSteps({t}:{t:(key:string)=>string}){
 return <ol aria-label={t('wallet_deposit_steps')} className="grid grid-cols-3 gap-1">{['wallet_step_method','wallet_step_transfer','wallet_step_submit'].map((key,i)=><li key={key} className="flex flex-col items-start gap-1 rounded-lg border border-[var(--gold)]/20 bg-white/[0.03] p-2 text-xs leading-relaxed"><span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--gold)]/15 font-bold text-[var(--gold)]">{i+1}</span><span>{t(key)}</span></li>)}</ol>;
}
