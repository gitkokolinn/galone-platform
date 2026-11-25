import {Fragment,useId,useState} from 'react';
import {ArrowDownLeft,ArrowUpRight,Dices,Gift,UserRound,ShieldCheck,ChevronDown,ChevronUp,Clock3} from 'lucide-react';
import {ledgerTime,mmk,statusLabel} from '../src/lib/format';
import {betSummary} from '../src/lib/playerHistory';
import PlayerEventDetails from './PlayerEventDetails';
const labels={registered:'အကောင့် ဖွင့်ခဲ့သည်',deposit_requested:'ငွေသွင်း တောင်းဆိုခဲ့သည်',deposit_completed:'ငွေသွင်း အတည်ပြုပြီး',deposit_cancelled:'ငွေသွင်း ပယ်ဖျက်ပြီး',withdraw_requested:'ငွေထုတ် တောင်းဆိုခဲ့သည်',withdraw_completed:'ငွေထုတ် ပေးပြီး',withdraw_cancelled:'ငွေထုတ် ပယ်ဖျက်ပြီး',commission_requested:'မိတ်ဆက်ခ ထုတ်ရန် တောင်းဆိုခဲ့သည်',commission_completed:'မိတ်ဆက်ခ ထုတ်ပေးပြီး',commission_cancelled:'မိတ်ဆက်ခ ထုတ်ရန် ပယ်ဖျက်ပြီး',bet_placed:'လောင်းကြေး တင်ခဲ့သည်',bet_settled:'ပွဲရလဒ် ထွက်ပြီး',bet_refund:'လောင်းကြေး ပြန်အမ်းပြီး',bonus_awarded:'ဆုကြေး သတ်မှတ်ပေးခဲ့သည်',bonus_claimed:'ဆုကြေး လက်ကျန်ထဲ ထည့်ပြီး'};
const icons={deposit:ArrowDownLeft,withdraw:ArrowUpRight,commission:ArrowUpRight,bet:Dices,bonus:Gift,account:UserRound,staff:ShieldCheck};
const dayOf=value=>ledgerTime(value).slice(0,10);
export default function PlayerHistoryLedger({rows}){
 const[expanded,setExpanded]=useState(null),uid=useId();
 return <div className="ph-timeline"><div className="ph-table-scroll" role="region" aria-label="လုပ်ဆောင်မှုမှတ်တမ်း စာရင်း" tabIndex={0}><table className="ph-ledger"><caption>လုပ်ဆောင်မှု၊ ပမာဏနှင့် အနိုင်အရှုံးမှတ်တမ်း · မြန်မာစံတော်ချိန်</caption><thead><tr><th scope="col">အချိန်</th><th scope="col">လုပ်ဆောင်မှု / အခြေအနေ</th><th scope="col" className="ph-money-cell">ပမာဏ</th><th scope="col" className="ph-money-cell">ပြန်ရငွေ</th><th scope="col" className="ph-money-cell">အသားတင်နိုင်/ရှုံး</th><th scope="col">အသေးစိတ်</th></tr></thead><tbody>{rows.map((row,i)=>{
  const Icon=icons[row.category]||Clock3,open=expanded===row.event_id,detailId=uid+'-'+i,state=row.category==='bet'?betSummary({status:row.state,amount:row.amount,payout:row.returned}).status:row.state;
  return <Fragment key={row.event_id}>{(i===0||dayOf(rows[i-1].happened_at)!==dayOf(row.happened_at))&&<tr className="ph-date-row"><td colSpan={6} className="ph-day">{dayOf(row.happened_at)}</td></tr>}<tr className="ph-ledger-row" data-player-event={row.event_id} data-expanded={open}>
   <td className="ph-ledger-time" data-label="အချိန်"><time dateTime={row.happened_at}>{ledgerTime(row.happened_at)}</time>{row.round_id&&<small>ပွဲ #{row.round_id}</small>}</td>
   <td className="ph-ledger-operation"><div className="ph-operation-heading"><span className={'ph-event-icon '+row.category}><Icon size={17}/></span><strong>{row.title||labels[row.action]||row.action}</strong></div><div className="ph-operation-meta"><span className={'ph-state '+state}>{statusLabel(state)}</span>{row.method&&<span>{row.method==='kpay'?'KPay':'Wave Money'}</span>}{row.detail?.animals&&<span>{row.detail.animals}</span>}</div>{row.reference&&<p className="ph-reference">ငွေလွှဲအမှတ် · <span>{row.reference}</span></p>}</td>
   <td className="ph-money-cell" data-label="ပမာဏ">{row.amount==null?'—':mmk(row.amount)}</td><td className="ph-money-cell" data-label="ပြန်ရငွေ">{row.returned==null?'—':mmk(row.returned)}</td><td className={'ph-money-cell '+(row.net==null||row.net===0?'':row.net<0?'ph-negative':'ph-positive')} data-label="အသားတင်နိုင်/ရှုံး">{row.net==null?'—':(row.net>0?'+':'')+mmk(row.net)}</td>
   <td className="ph-ledger-action"><button type="button" aria-expanded={open} aria-controls={detailId} onClick={()=>setExpanded(open?null:row.event_id)}>{open?'ပိတ်မည်':'ကြည့်မည်'}{open?<ChevronUp size={15}/>:<ChevronDown size={15}/>}</button></td>
  </tr>{open&&<tr className="ph-detail-row" id={detailId}><td colSpan={6}><PlayerEventDetails row={row} expanded/></td></tr>}</Fragment>;
 })}</tbody></table></div></div>;
}
