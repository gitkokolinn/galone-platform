import {useState} from 'react';
import {Link,useLocation} from 'react-router-dom';
import {useLanguage,translate,animalLabel,formatMoney} from '../i18n';
const ANIMALS=[{name:'ကျား',image:'tiger.png'},{name:'ဆင်',image:'elephant.png'},{name:'ငါး',image:'fish.png'},{name:'လိပ်',image:'tortoise.png'},{name:'ကြက်',image:'chicken.png'},{name:'ပုဇွန်',image:'shrimp.png'}];
type Mode=1|2|3;
export default function HowToPlayPage(){
 const[language]=useLanguage(),[mode,setMode]=useState<Mode>(1),[amount,setAmount]=useState(500);
 const location=useLocation();const home=location.pathname.startsWith('/preview')?'/preview':'/';
 const g=(key:string)=>translate('guide_'+key,language),t=(key:string)=>translate(key,language),money=(n:number)=>formatMoney(n,language);
 const chosen=ANIMALS.slice(0,mode),pairs=[[ANIMALS[0],ANIMALS[1]],[ANIMALS[0],ANIMALS[2]],[ANIMALS[1],ANIMALS[2]]],total=amount*(mode===3?3:1);
 const modes={1:t('single_bet'),2:t('double_bet'),3:t('triple_bet')};
 const rows=mode===1?[
  {label:g('zero_hits'),result:[1,2,4],returned:0},
  {label:g('one_hit'),result:[0,2,4],returned:amount*2},
  {label:g('two_hits'),result:[0,0,4],returned:amount*3},
  {label:g('three_hits'),result:[0,0,0],returned:amount*4},
 ]:mode===2?[
  {label:g('both_hit'),result:[0,1,2],returned:amount*6},
  {label:g('pair_missing'),result:[0,2,4],returned:0},
 ]:[
  {label:g('three_pairs_hit'),result:[0,1,2],returned:amount*18},
  {label:g('one_pair_hit'),result:[0,1,4],returned:amount*6},
  {label:g('zero_pairs_hit'),result:[0,4,4],returned:0},
 ];
 const faqs=['button','records','cancel','refund','wallet','withdraw','network','limits'];
 return <div data-play-guide className="mx-auto w-full max-w-4xl space-y-4 bg-black p-3 pb-10 text-white sm:p-5">
  <header className="space-y-2 border-b border-[var(--gold)]/20 pb-3"><h1 className="text-xl font-bold text-[var(--gold)]">{g('title')}</h1><p className="text-sm leading-relaxed text-white/85">{g('intro')}</p></header>
  <section aria-label={g('animals')} className="grid grid-cols-6 gap-1">{ANIMALS.map(a=><div key={a.name} className="rounded-lg border border-[var(--gold)]/20 bg-white/[0.03] p-1 text-center"><img src={'/'+a.image} alt="" className="mx-auto aspect-square w-full max-w-14 rounded-lg"/><p className="mt-1 text-xs leading-relaxed text-white/90">{animalLabel(a.name,language)}</p></div>)}</section>
  <section aria-labelledby="guide-steps" className="space-y-3"><h2 id="guide-steps" className="text-lg font-bold text-[var(--gold)]">{g('steps_title')}</h2><ol className="grid gap-2 sm:grid-cols-2">{['time','pick','amount','confirm'].map((step,i)=><li key={step} className="flex items-start gap-3 rounded-xl border border-white/10 bg-[#15120e] p-3"><span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--gold)]/15 font-bold text-[var(--gold)]">{new Intl.NumberFormat(language==='my'?'my-MM':'zh-CN').format(i+1)}</span><div className="min-w-0"><h3 className="text-sm font-bold">{g('step_'+step+'_title')}</h3><p className="mt-1 text-sm leading-relaxed text-white/80">{g('step_'+step)}</p>{step==='time'&&<div className="mt-2 flex flex-wrap gap-2 text-xs"><span className="rounded-md border border-emerald-400/30 bg-emerald-400/10 px-2 py-1 text-emerald-200">● {g('open')}</span><span className="rounded-md border border-red-400/30 bg-red-400/10 px-2 py-1 text-red-200">■ {g('closed')}</span></div>}</div></li>)}</ol></section>
  <section data-guide-demo aria-labelledby="guide-example" className="space-y-3 rounded-xl border border-[var(--gold)]/35 bg-[#17130f] p-3 sm:p-4">
   <header><h2 id="guide-example" className="text-lg font-bold text-[var(--gold)]">{g('demo_title')}</h2><p className="mt-1 text-sm leading-relaxed text-white/80">{g('demo_only')}</p></header>
   <div role="group" aria-label={g('choose_mode')} className="grid grid-cols-3 gap-2">{([1,2,3]as Mode[]).map(n=><button type="button" key={n} aria-pressed={mode===n} onClick={()=>setMode(n)} className={`min-h-12 rounded-lg border px-2 py-2 text-sm font-bold ${mode===n?'border-[var(--gold)] bg-[var(--gold)]/15 text-[var(--gold)]':'border-white/15 text-white/80'}`}>{modes[n]}</button>)}</div>
   <p className="text-sm leading-relaxed text-white/90">{g(mode===1?'one_description':mode===2?'two_description':'three_description')}</p>
   <div className="flex flex-wrap items-center justify-center gap-3 py-1" aria-label={g('selected')}>
    {chosen.map(a=><div key={a.name} className="text-center"><img src={'/'+a.image} alt="" className="mx-auto h-12 w-12 rounded-lg border border-[var(--gold)]/30"/><p className="mt-1 text-sm">{animalLabel(a.name,language)}</p></div>)}
   </div>
   <div><p id="guide-amount" className="mb-2 text-sm font-bold">{g(mode===3?'amount_per_pair':'amount_label')}</p><div role="group" aria-labelledby="guide-amount" className="grid grid-cols-2 gap-2">{[500,1000].map(n=><button type="button" key={n} aria-pressed={amount===n} onClick={()=>setAmount(n)} className={`min-h-11 rounded-lg border px-3 text-sm ${amount===n?'border-[var(--gold)] bg-[var(--gold)]/15 font-bold text-[var(--gold)]':'border-white/15 text-white/85'}`}>{money(n)}</button>)}</div></div>
   {mode===3&&<div className="space-y-2 rounded-lg bg-black/25 p-3"><p className="text-sm font-bold">{g('three_pairs')}</p>{pairs.map(pair=><div key={pair[0].name+pair[1].name} className="flex flex-wrap justify-between gap-2 text-sm text-white/85"><span>{pair.map(a=>animalLabel(a.name,language)).join(' + ')}</span><span>{money(amount)}</span></div>)}</div>}
   <div className="rounded-lg border border-[var(--gold)]/30 bg-black/25 p-3"><p className="text-sm text-white/80">{g('total_cost')}</p><p data-guide-total role="status" aria-live="polite" className="mt-1 text-2xl font-bold text-[var(--gold)]">{money(total)}</p><p className="mt-1 text-sm leading-relaxed text-white/80">{mode===3?g('three_cost_note'):g('cost_note')}</p></div>
   <details className="rounded-lg border border-white/15 p-3"><summary className="cursor-pointer py-2 text-sm font-bold text-[var(--gold)]">{g('payout_title')} ▾</summary><p className="my-2 text-sm leading-relaxed text-white/85">{g('return_explained')}</p>
    <div className="overflow-x-auto"><table data-guide-payout className="w-full table-fixed text-left text-xs sm:text-sm"><caption className="mb-2 text-left text-xs text-white/75">{g('example_cost')}: {money(total)}</caption><thead><tr className="border-b border-white/20"><th scope="col" className="w-[42%] py-2 pr-2 font-bold">{g('result_column')}</th><th scope="col" className="px-1 py-2 font-bold">{g('return_column')}</th><th scope="col" className="py-2 pl-1 font-bold">{g('net_column')}</th></tr></thead><tbody>{rows.map(row=><tr key={row.label} className="border-b border-white/10"><th scope="row" className="py-3 pr-2 font-normal"><p className="leading-relaxed">{row.label}</p><div className="mt-1 flex flex-wrap gap-1">{row.result.map((index,i)=><img key={i} src={'/'+ANIMALS[index].image} alt={animalLabel(ANIMALS[index].name,language)} className="h-6 w-6 rounded-md"/>)}</div></th><td className="break-words px-1 py-3 align-top text-white">{money(row.returned)}</td><td className={`break-words py-3 pl-1 align-top ${row.returned-total>0?'text-emerald-200':'text-red-200'}`}>{row.returned-total>0?'+':''}{money(row.returned-total)}</td></tr>)}</tbody></table></div>
    <p className="mt-2 text-xs leading-relaxed text-white/75">{g('settlement_note')}</p>
   </details>
  </section>
  <section aria-labelledby="guide-after" className="space-y-2 rounded-xl border border-white/10 bg-[#15120e] p-3"><h2 id="guide-after" className="text-lg font-bold text-[var(--gold)]">{g('after_title')}</h2><p className="text-sm leading-relaxed text-white/85">{g('after_submit')}</p><p className="text-sm leading-relaxed text-white/85">{g('after_result')}</p></section>
  <section aria-labelledby="guide-questions" className="space-y-2"><h2 id="guide-questions" className="text-lg font-bold text-[var(--gold)]">{g('faq_title')}</h2>{faqs.map(key=><details key={key} className="rounded-xl border border-white/10 bg-[#15120e] px-3"><summary className="cursor-pointer py-3 text-sm font-bold leading-relaxed">{g('faq_'+key+'_title')}</summary><p className="pb-3 text-sm leading-relaxed text-white/85">{g('faq_'+key)}</p></details>)}</section>
  <Link to={home} className="flex min-h-12 items-center justify-center rounded-lg border border-[var(--gold)]/40 px-3 text-sm font-bold text-[var(--gold)]">{g('home')}</Link>
 </div>;
}
