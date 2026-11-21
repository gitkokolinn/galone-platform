import PaymentIcon from "./paymentIcon";
import {FaHistory,FaDice,FaReceipt} from 'react-icons/fa';
import {translate} from '../i18n';
import type {AppLanguage} from '../i18n';
export type LobbyTab='betting'|'mybets'|'drawingHistory'|'wallet';
const tabs=[{id:'betting',key:'bet_tab',Icon:FaDice},{id:'mybets',key:'my_bets_tab',short:'my_bets_tab_short',Icon:FaReceipt},{id:'drawingHistory',key:'drawing_history_tab',Icon:FaHistory},{id:'wallet',key:'wallet_tab',short:'wallet_tab_short',Icon:PaymentIcon}]as const;
export default function LobbyTabs({activeTab,onChange,language}:{activeTab:LobbyTab;onChange:(tab:LobbyTab)=>void;language:AppLanguage}){
 return <div data-lobby-tabs className="sticky top-0 z-30 grid shrink-0 grid-cols-4 gap-0 border-b-2 border-[var(--casino-red-glow)] bg-gradient-to-r from-black via-[#a96060] to-black">{tabs.map(tab=>{const {id,key,Icon}=tab;return <button type="button" key={id} aria-label={translate(key,language)} title={translate(key,language)} aria-pressed={activeTab===id} onClick={()=>onChange(id)} className={`lobby-tab hit-area flex h-12 min-w-0 flex-col items-center justify-center gap-0.5 border-2 px-0.5 py-1 text-[0.5rem] font-bold uppercase transition-all duration-300 sm:text-xs ${activeTab===id?'border-[var(--gold)] bg-gradient-to-b from-[var(--casino-green)] to-[var(--casino-green-dark)] text-[var(--gold)] shadow-inner':'bg-sec border-[var(--casino-red-glow)] text-[var(--text-secondary)]'}`}><Icon className="h-4 w-4 shrink-0 text-[0.6rem] sm:text-sm"/><span className="lobby-tab-label">{translate('short' in tab?tab.short:key,language)}</span></button>})}</div>;
}
