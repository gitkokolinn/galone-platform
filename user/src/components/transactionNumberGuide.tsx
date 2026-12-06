export default function TransactionNumberGuide({method,t,image=true}:{method:'kpay'|'wave';t:(key:string)=>string;image?:boolean}){
 return <section data-transaction-number-guide className="space-y-3 text-sm leading-7">
  <h3 className="font-bold text-[var(--gold)]">{method==='kpay'?'KBZPay':'WavePay'} · {t('how_to_find_tx_id')}</h3>
  <ol className="list-decimal space-y-2 pl-5">
   <li>{t(method==='kpay'?'tx_guide_open_kpay':'tx_guide_open_wave')}</li>
   <li>{t('tx_guide_open_record')}</li>
   <li>{t('tx_guide_enter_last5')}</li>
  </ol>
  <p className="rounded-lg border border-white/15 bg-black/25 px-3 py-2"><span>{t('tx_guide_example')} </span><strong dir="ltr" className="whitespace-nowrap">…00123 → 00123</strong><br/>{t('tx_guide_keep_zero')}</p>
  <p className="rounded-lg border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-amber-100">{t('tx_guide_no_second_transfer')}</p>
  {image&&method==='kpay'&&<a className="wallet-guide-image" href="/kk.jpg" target="_blank" rel="noopener noreferrer" aria-label={t('tx_guide_image')}><img loading="lazy" decoding="async" src="/kk.jpg" alt={t('tx_guide_image')}/></a>}
 </section>;
}
