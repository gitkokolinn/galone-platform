import PaymentIcon from "../paymentIcon";
import {useEffect,useState} from 'react';
import {useNavigate,useOutletContext} from 'react-router-dom';
import {useLanguage,translate,formatMoney,formatDate} from '../../i18n';
import {statusText} from '../../utils/api';
import {TEST_API_BASE} from '../../config';
import type {useGame} from '../../hooks/useGame';
export default function WalletPage(){
 const{game}=useOutletContext<{game:ReturnType<typeof useGame>}>();const navigate=useNavigate();const[language]=useLanguage();const t=(key:string)=>translate(key,language);
 const[stats,setStats]=useState<{withdrawableAmount:number;heldAmount:number}|null>(null);
 useEffect(()=>{if(!game.user?.user_id)return;const controller=new AbortController();void fetch(`${TEST_API_BASE}/withdraw/eligibility/${game.user.user_id}`,{signal:controller.signal,headers:{Authorization:`Bearer ${localStorage.getItem('token')||''}`}}).then(async r=>{if(!r.ok)throw Error('eligibility');return r.json()}).then(d=>setStats({withdrawableAmount:d.withdrawableAmount??0,heldAmount:d.heldAmount??0})).catch(()=>setStats(null));return()=>controller.abort()},[game.user?.user_id,game.walletTick]);
 const pending=[...(game.pendingRecharges??[]).map(r=>({...r,kind:'recharge'})),...(game.pendingWithdrawals??[]).map(r=>({...r,kind:'withdraw'}))].sort((a,b)=>new Date(b.created_at??0).getTime()-new Date(a.created_at??0).getTime());
 return <section data-wallet-overview aria-label={t('current_balance')} className="mx-auto w-full max-w-2xl space-y-3 p-3 text-white">
  <div className="rounded-xl border border-[var(--gold)]/30 bg-[var(--casino-green)]/15 p-4">
   <p className="text-sm text-white/70">{t('current_balance')}</p><p className="mt-1 text-2xl font-bold text-[var(--gold)]">{formatMoney(game.user?.balance??0,language)}</p>
   {stats&&<div className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-white/75"><p>{t('withdrawable_amount')}: {formatMoney(stats.withdrawableAmount,language)}</p>{stats.heldAmount>0&&<p>{t('held_amount')}: {formatMoney(stats.heldAmount,language)}</p>}</div>}
  </div>
  <div className="grid grid-cols-2 gap-3">{(['recharge','withdraw']as const).map(kind=><button key={kind} onClick={()=>navigate('/'+kind)} className={`min-h-16 rounded-xl border px-3 py-3 text-base font-bold ${kind==='recharge'?'border-[var(--casino-green)] bg-[var(--casino-green)]/30':'border-[var(--gold)]/50 bg-[var(--gold)]/10'}`}><PaymentIcon direction={kind==='recharge'?'in':'out'} className="mx-auto mb-1 h-6 w-6"/>{t(kind)}{pending.some(r=>r.kind===kind)&&<span className="mt-1 block text-xs font-normal text-amber-200">{t('pending')}</span>}</button>)}</div>
  {pending.length>0?<section className="rounded-xl border border-white/10 p-3"><h2 className="mb-2 text-sm font-bold text-[var(--gold)]">{t('pending_orders_title')} ({pending.length})</h2>{pending.map(r=><button key={r.kind+r.id} onClick={()=>navigate('/'+r.kind)} className="flex min-h-14 w-full items-center justify-between gap-2 border-t border-white/10 py-2 text-left"><span className="text-sm">{t(r.kind)} #{r.id}<span className="mt-1 block text-xs text-amber-200">{statusText(r.status,language)}</span></span><span className="text-right text-sm font-bold">{formatMoney(r.amount,language)}<span className="mt-1 block text-xs font-normal text-white/60">{r.created_at?formatDate(r.created_at):''}</span></span></button>)}</section>:<p className="py-2 text-center text-sm text-white/60">{t('no_pending_orders')}</p>}
 </section>;
}
