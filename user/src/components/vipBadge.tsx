import {Link} from 'react-router-dom';
import {FaCrown} from 'react-icons/fa';
import {translate,useLanguage} from '../i18n';
import {vipAppearance} from '../utils/vipAppearance';
export default function VipBadge({level,compact=false,imageOnly=false,headerOnly=false,onClick}:{level?:number;compact?:boolean;imageOnly?:boolean;headerOnly?:boolean;onClick?:()=>void}){
 const[language]=useLanguage(),look=vipAppearance(level);
 if(imageOnly)return <Link data-vip-badge data-vip-image to="/vip" onClick={onClick} aria-label={`${translate('vip_view',language)}${level?' · VIP '+level:''}`} title={level?`VIP ${level}`:translate('vip_view',language)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--gold)]/50 bg-black/60 shadow-[0_0_12px_rgba(212,175,55,.15)] hover:border-[var(--gold)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--gold)] sm:h-12 sm:w-12">{level?<picture>{headerOnly&&<source media="(max-width:399px)" srcSet="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs="/>}<img src={look.badgeImage} width={44} height={44} alt="" className="h-10 w-10 rounded-full sm:h-11 sm:w-11"/></picture>:<FaCrown aria-hidden="true" className="text-[var(--gold)]"/>}<span className="sr-only">{level?`VIP ${level}`:'VIP'}</span></Link>;
 return <Link data-vip-badge to="/vip" onClick={onClick} aria-label={`${translate('vip_view',language)}${level?' · VIP '+level:''}`} className={`inline-flex shrink-0 items-center justify-center gap-1 rounded-full border border-[var(--gold)]/40 bg-gradient-to-r from-[var(--gold)]/15 to-black/50 font-bold text-[var(--gold)] transition-colors hover:border-[var(--gold)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--gold)] ${compact?'min-h-5 px-2 text-[10px] leading-none':'min-h-11 px-3 text-xs'}`}>
  {compact?<FaCrown aria-hidden="true" className="text-[10px]"/>:<img src={look.badgeImage} alt="" className="h-7 w-7 rounded-full"/>}{level?`VIP ${level}`:'VIP'}<span aria-hidden="true" className="opacity-60">›</span>
 </Link>;
}
