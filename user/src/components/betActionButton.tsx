import {FaCoins,FaLock,FaRegClock,FaMoon,FaFlagCheckered,FaSpinner,FaHandPointer,FaPen,FaExclamationCircle,FaWallet} from 'react-icons/fa';
import {MIN_BET,MAX_BET} from '../utils/betLimits';

type Props={disabled:boolean;placing?:boolean;systemOpen:boolean;canBet:boolean;roundState?:string;restricted?:boolean;selected:number;amountText:string;total:number;balance?:number;editing:boolean;t:(key:string)=>string;onClick:()=>void};

export default function BetActionButton(p:Props){
 const amount=Number(p.amountText);
 // The notice/history describes a cancelled round; the action explains why
 // betting is unavailable while the game waits for staff to start another.
 const state=p.placing?'placing'
  :p.roundState==='closed_for_today'?'night'
  :p.roundState==='results_announced'?'result'
  :p.roundState==='game_paused'||p.roundState==='cancelled_refund'||!p.systemOpen?'paused'
  :!p.canBet?'closed'
  :p.restricted?'restricted'
  :!p.amountText?'amount'
  :!Number.isSafeInteger(amount)||!Number.isSafeInteger(p.total)||amount<MIN_BET||amount>MAX_BET?'invalid'
  :p.balance!==undefined&&p.total>p.balance?'balance'
  :!p.selected?'select'
  :p.editing?'editing':'ready';
 const view={
  placing:{key:'betting',Icon:FaSpinner},night:{key:'closed_for_today',Icon:FaMoon},result:{key:'results_announced',Icon:FaFlagCheckered},
  paused:{key:'system_paused',Icon:FaLock},closed:{key:'betting_closed',Icon:FaRegClock},restricted:{key:'need_recharge',Icon:FaExclamationCircle},
  amount:{key:'bet_action_enter_amount',Icon:FaPen},invalid:{key:'bet_action_check_amount',Icon:FaExclamationCircle},balance:{key:'insufficient_balance',Icon:FaWallet},select:{key:'select_animals',Icon:FaHandPointer},
  editing:{key:'bet',Icon:FaPen},ready:{key:'bet',Icon:FaCoins},
 }[state];
 const active=state==='ready'||state==='editing',label=p.t(view.key),money=`${p.total.toLocaleString('en-US')} ${p.t('currency_short')}`,Icon=view.Icon;
 return <button type="button" data-place-bet data-bet-action data-bet-state={state} aria-busy={!!p.placing} aria-label={active?`${label} · ${money}${p.selected===3?` · ${p.t('three_combinations')}`:''}`:label} disabled={p.disabled} onClick={p.onClick} className="bet-action-button">
  <span className="bet-action-icon" aria-hidden="true"><Icon/></span>
  <span className="bet-action-label">{label}</span>
  {active&&<strong data-bet-action-total className="bet-action-total">{money}</strong>}
 </button>;
}
