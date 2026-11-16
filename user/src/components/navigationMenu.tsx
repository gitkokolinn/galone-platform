import VipMenuProgress from "./vipMenuProgress";
import VipBadge from "./vipBadge";
import {useRef} from 'react';
import {FaHome,FaCrown,FaUser,FaUsers,FaBookOpen,FaBell,FaHeadset,FaTimes,FaVolumeMute,FaVolumeUp} from 'react-icons/fa';
import {translate} from '../i18n';
import type {AppLanguage} from '../i18n';
import PaymentIcon from './paymentIcon';
type Account={name:string;userId:string;vipLevel?:number;balance:number};
type Props={id:string;open:boolean;language:AppLanguage;account?:Account;unread?:number;supportUnread?:number;vipTick?:number;walletTick?:number;muted:boolean;onClose:()=>void;onNavigate:(path:string)=>void;onMute:()=>void;onLogin?:()=>void;onRegister?:()=>void};
export default function NavigationMenu(p:Props){
 const t=(key:string)=>translate(key,p.language),first=useRef<HTMLButtonElement>(null),guest=!p.account;
 const close=()=>{p.onClose();first.current?.closest('header')?.querySelector<HTMLButtonElement>(`button[aria-controls="${p.id}"]`)?.focus()};
 const items=guest?[
  {key:'lobby',path:'/preview',Icon:FaHome},{key:'how_to_play_header',path:'/preview/how-to-play-preview',Icon:FaBookOpen},
  {key:'agent_info_title',path:'/preview/agent-info-preview',Icon:FaUsers},{key:'customer_service',path:'/preview/customer-service-preview',Icon:FaHeadset},
 ]:[
  {key:'lobby',path:'/',Icon:FaHome},{key:'profile',path:'/profile',Icon:FaUser},
  {key:'vip_page_title',path:'/vip',Icon:FaCrown},{key:'notifications',path:'/notifications',Icon:FaBell},
  {key:'agent_center',path:'/agent-center',Icon:FaUsers},{key:'agent_info_title',path:'/agent-info',Icon:FaBookOpen},
  {key:'how_to_play_header',path:'/how-to-play',Icon:FaBookOpen},{key:'customer_service',path:'/customer-service',Icon:FaHeadset},
 ];
 return <nav id={p.id} aria-label={t('ui_navigation')} data-navigation-menu aria-hidden={!p.open} inert={!p.open} className={`absolute right-0 top-full z-[100] mt-3 w-[min(21rem,calc(100vw-1rem))] origin-top-right overflow-hidden rounded-2xl border border-[var(--gold)]/30 bg-[#12110e] text-white shadow-[0_18px_60px_rgba(0,0,0,.65)] will-change-[opacity,transform] transition-[opacity,transform] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${p.open?'translate-y-0 scale-100 opacity-100':'-translate-y-1.5 scale-[0.985] opacity-0 pointer-events-none'}`} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();close()}}}>
  <div className="flex items-center justify-between gap-2 border-b border-white/5 px-3 py-1"><button data-menu-audio type="button" role="switch" aria-checked={!p.muted} aria-label={p.muted?t('unmute'):t('mute')} onClick={p.onMute} className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-[11px] font-bold ${p.muted?'bg-white/5 text-white/70':'bg-[var(--gold)]/10 text-[var(--gold)]'}`}>{p.muted?<FaVolumeMute aria-hidden="true"/>:<FaVolumeUp aria-hidden="true"/>}{p.muted?t('unmute'):t('mute')}<span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${p.muted?'bg-white/30':'bg-green-400'}`}/></button><button ref={first} type="button" onClick={close} aria-label={t('close')} className="flex h-11 w-11 items-center justify-center rounded-full text-white/70 hover:bg-white/10"><FaTimes aria-hidden="true"/></button></div>
  <div data-menu-scroll className="max-h-[calc(100dvh-var(--test-notice-height,0px)-10rem)] overflow-y-auto overscroll-contain p-3">
   {p.account?<div data-menu-account className="mb-2 rounded-xl border border-white/10 bg-black/25 p-2"><div className="flex items-center justify-between gap-2"><span className="truncate text-sm font-bold">{p.account.name}</span><VipBadge level={p.account.vipLevel} onClick={p.onClose}/></div><VipMenuProgress userId={p.account.userId} vipTick={p.vipTick??0} walletTick={p.walletTick??0} language={p.language} onClose={p.onClose}/></div>:<div className="mb-2 grid grid-cols-2 gap-2"><button type="button" onClick={()=>{p.onClose();p.onLogin?.()}} className="min-h-11 rounded-xl bg-[var(--gold)] px-2 text-xs font-bold text-black">{t('login')}</button><button type="button" onClick={()=>{p.onClose();p.onRegister?.()}} className="min-h-11 rounded-xl border border-[var(--gold)]/40 px-2 text-xs font-bold text-[var(--gold)]">{t('register_btn')}</button></div>}
   {!guest&&<div className="mb-2 grid grid-cols-2 gap-2">{(['recharge','withdraw'] as const).map((key)=><button key={key} type="button" onClick={()=>p.onNavigate('/'+key)} className={`flex min-h-12 items-center justify-center gap-2 rounded-xl border px-2 text-xs font-bold ${key==='recharge'?'border-green-400/25 bg-green-400/10 text-green-200':'border-[var(--gold)]/30 bg-[var(--gold)]/10 text-[var(--gold)]'}`}><PaymentIcon direction={key==='recharge'?'in':'out'} className="h-6 w-6 shrink-0"/><span>{t(key)}</span></button>)}</div>}
   <div data-menu-grid className="grid grid-cols-2 gap-2 border-t border-white/5 pt-2">{items.map(({key,path,Icon})=><button key={path} type="button" onClick={()=>p.onNavigate(path)} className="group relative flex min-h-12 w-full items-center gap-2 rounded-xl border border-white/5 bg-white/[0.02] px-2 py-2 text-left text-[10px] text-white/85 transition-colors hover:bg-[var(--gold)]/10 hover:text-[var(--gold)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--gold)]"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/5 text-[var(--gold)]"><Icon aria-hidden="true"/></span><span className="min-w-0 flex-1 leading-relaxed">{t(key)}</span>{key==='customer_service'&&!!p.supportUnread&&<span className="absolute right-1 top-1 rounded-full bg-red-500/20 px-1 text-[9px] text-red-200">{p.supportUnread>99?'99+':p.supportUnread}</span>}{key==='notifications'&&!!p.unread&&<span className="absolute right-1 top-1 rounded-full bg-red-500/20 px-1 text-[9px] text-red-200">{p.unread>99?'99+':p.unread}</span>}</button>)}</div>

  </div>
 </nav>;
}
