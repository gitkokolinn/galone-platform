import {FaTrophy,FaMinus,FaCheckCircle,FaArrowDown,FaRegClock} from 'react-icons/fa';
import {animalLabel} from '../i18n';
import type {PersonalResult} from '../hooks/useGame';
import {RefundNotice} from './drawWait';
import '../roundResult.css';
import {useLayoutEffect,useRef} from 'react';
type ResultSnapshot=Pick<PersonalResult,'has_won'|'total_won'|'bets'>;
export default function RoundResultOverlay({results,roundNumber,countdown,t,images,personal,pendingPersonal=false,reason}: {
 results:string[];roundNumber:number|null;countdown:number;t:(key:string)=>string;
 images:Record<string,string>;personal:ResultSnapshot|null;pendingPersonal?:boolean;reason?:string|null;
}) {
 const refunded=results.includes('refund'),bets=personal?[...personal.bets.one_number,...personal.bets.two_number]:[];
 const winning=bets.filter(bet=>bet.won),totalStake=bets.reduce((sum,bet)=>sum+Number(bet.amount),0),payout=Number(personal?.total_won??0),net=payout-totalStake,played=bets.length>0;
 const areaRef=useRef<HTMLDivElement>(null),stackRef=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{
  const area=areaRef.current,stack=stackRef.current;if(!area||!stack)return;
  let frame=0,active=true;
  const fit=()=>{
   if(!active)return;
   const style=getComputedStyle(area),available=area.clientHeight-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom);
   const scale=stack.offsetHeight>0?Math.min(1,Math.max(0,available)/stack.offsetHeight):1;
   stack.style.setProperty('--result-fit',String(scale));
  };
  const schedule=()=>{if(!active)return;cancelAnimationFrame(frame);frame=requestAnimationFrame(fit);};
  const observer=new ResizeObserver(schedule);observer.observe(area);observer.observe(stack);
  fit();void document.fonts.ready.then(schedule);document.fonts.addEventListener('loadingdone',schedule);
  return()=>{active=false;cancelAnimationFrame(frame);observer.disconnect();document.fonts.removeEventListener('loadingdone',schedule);};
 },[]);
 // Repeated bets on the same choice share one result row when the list is long.
 // Keep every amount in the totals and show the original number of bets.
 const rows=winning.map(bet=>({key:String(bet.bet_id),animals:[bet.animal,bet.animal1,bet.animal2].filter((a):a is string=>!!a),amount:Number(bet.amount),payout:Number(bet.win_amount),count:1}));
 const grouped=new Map<string,typeof rows[number]>();
 if(rows.length>6)for(const row of rows){const key=JSON.stringify([...row.animals].sort()),previous=grouped.get(key);if(previous){previous.amount+=row.amount;previous.payout+=row.payout;previous.count++;}else grouped.set(key,{...row,key});}
 const visibleRows=rows.length>6?[...grouped.values()]:rows;
 const outcome=played?(net>0?'won':net<0?'lost':'even'):'not-played',OutcomeIcon=outcome==='won'?FaTrophy:outcome==='lost'?FaArrowDown:FaMinus;
 const money=(n:number)=>`${n.toLocaleString('en-US')} ${t('currency_short')}`;
 return <section data-round-results="main" data-result-tone={refunded?'refund':outcome} role="status" aria-label={t(refunded?'history_round_cancelled':'drawing_results_title')} className="round-result">
  <header className="round-result-header"><span>{t('round')} #{roundNumber}</span><span>{t(refunded?'history_round_cancelled':'drawing_results_title')}</span></header>
  <div ref={areaRef} className="round-result-content"><div ref={stackRef} className="round-result-stack">
   {refunded?<RefundNotice reason={reason} t={t}/>:<>
    {personal?<div data-personal-outcome={outcome} className="round-outcome">
     <div className="round-outcome-heading"><span className="round-outcome-icon" aria-hidden="true"><OutcomeIcon/></span><p>{t(played?(outcome==='won'?'round_won':outcome==='lost'?'round_lost':'round_even'):'round_not_played')}</p></div>
     {played&&<>
      <div className="round-net-summary"><span className="round-net-label">{t('round_net_result')}</span><p data-round-net aria-label={t('round_net_result')} className="round-net">{net>0?'+':''}{money(net)}</p></div>
      <dl className="round-result-money"><div><dt>{t('round_stake')}</dt><dd data-round-stake>{money(totalStake)}</dd></div><div><dt>{t('round_payout')}</dt><dd data-round-payout>{money(payout)}</dd></div></dl>
     </>}
    </div>:pendingPersonal?<p data-personal-pending className="round-result-pending">{t('round_result_loading')}</p>:null}
    <div data-result-animals className="round-result-animals">{results.map((animal,index)=><div key={index}><b className="round-animal-order" aria-hidden="true">{index+1}</b><img src={images[animal]} alt={animalLabel(animal)}/><span>{animalLabel(animal)}</span></div>)}</div>
    {winning.length>0&&<section data-winning-bets className="round-winning"><h3><FaCheckCircle aria-hidden="true"/>{t('round_winning_count').replace('{count}',String(winning.length))}</h3>{visibleRows.map((row,i)=>{
     const {animals}=row;
     return <div data-winning-bet data-winning-count={row.count} key={`${row.key}:${i}`} className="round-winning-row"><div className="round-winning-choice"><span className="round-winning-thumbs">{animals.map((animal,index)=><img key={index} src={images[animal]} alt=""/>)}</span><span>{animals.map(a=>animalLabel(a)).join(' + ')}{row.count>1&&<small className="round-winning-repeat"> ×{row.count}</small>}</span></div><div className="round-winning-money"><span>{money(row.amount)}</span><strong>+{money(row.payout)}</strong></div></div>;
    })}</section>}
   </>}
  </div></div>
  <footer className="round-result-footer"><span><FaRegClock aria-hidden="true"/>{t(refunded?'round_refund_countdown':'round_next_countdown').replace('{seconds}',String(Math.max(0,countdown)))}</span><div><div style={{width:`${Math.min(100,Math.max(0,countdown)*10)}%`}}/></div></footer>
 </section>;
}
