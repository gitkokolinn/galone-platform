import {Link} from 'react-router-dom';
import {useVipInfo} from '../hooks/useVipInfo';
import {translate,formatMoney} from '../i18n';
import type {AppLanguage} from '../i18n';
import {vipAppearance} from '../utils/vipAppearance';
export default function VipMenuProgress({userId,vipTick,walletTick,language,onClose}:{userId:string;vipTick:number;walletTick:number;language:AppLanguage;onClose:()=>void}){
 const{vip,busy,error}=useVipInfo(userId,vipTick,walletTick),t=(key:string)=>translate(key,language);
 if(busy)return <p role="status" className="mt-2 flex min-h-[94px] items-center justify-center border-t border-white/10 pt-2 text-[10px] text-white/60">{t('loading')}</p>;
 if(error||!vip)return <Link to="/vip" onClick={onClose} className="mt-2 flex min-h-[94px] items-center border-t border-white/10 text-xs text-[var(--gold)]">{t('vip_view')} →</Link>;
 const next=vip.next_level,progress=next?Math.min(100,Math.max(0,vip.lifetime_deposit/next.required_deposit*100)):100;
 return <section data-menu-vip-progress className="mt-2 min-h-[94px] border-t border-[var(--gold)]/20 pt-2">
  <div data-menu-vip-benefits role="group" aria-label={`${t('vip_menu_benefits')} · VIP ${vip.level}`} className="mb-2 grid grid-cols-2 gap-1.5">{[{key:'vip_menu_daily',value:vip.benefits.daily_first_deposit_bonus_pct},{key:'vip_menu_cashback',value:vip.benefits.loss_cashback_pct}].map(row=><p key={row.key} className="flex min-h-7 items-center justify-between gap-1 rounded-lg bg-[var(--gold)]/10 px-2 py-1 text-[9px] leading-relaxed text-white/70"><span>{t(row.key)}</span><strong className="shrink-0 text-[11px] text-[var(--gold)]">{row.value}%</strong></p>)}</div>
  {next?<><Link to="/vip" onClick={onClose} className="flex min-h-9 items-center gap-2"><img src={vipAppearance(next.level).image} alt="" className="h-7 w-7 shrink-0 rounded-full"/><p data-menu-vip-remaining className="min-w-0 flex-1 text-[10px] leading-relaxed text-white/80">{t('vip_menu_remaining').replace('{level}',String(next.level)).replace('{amount}',formatMoney(next.remaining,language))}</p><span aria-hidden="true" className="text-xs text-[var(--gold)]">›</span></Link><div role="progressbar" aria-label={t('vip_upgrade_progress')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)} aria-valuetext={`${formatMoney(vip.lifetime_deposit,language)} / ${formatMoney(next.required_deposit,language)}`} className="mt-1 h-1 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-[var(--gold-dim)] to-[var(--gold)]" style={{width:progress+'%'}}/></div></>:<Link to="/vip" onClick={onClose} className="flex min-h-9 items-center gap-2 text-[10px] font-bold text-[var(--gold)]"><img src={vipAppearance(vip.level).image} alt="" className="h-7 w-7 rounded-full"/>{t('vip_max_level')} ›</Link>}
 </section>;
}
