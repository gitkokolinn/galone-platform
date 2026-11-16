import {Link,useLocation,useOutletContext} from 'react-router-dom';
import {useLanguage,translate} from '../i18n';
import {FaUsers} from 'react-icons/fa';
import AgentGuide from '../components/agentGuide';
import type {PreviewOutletContext} from './preview';
export default function AgentInfo(){
 const[language]=useLanguage(),t=(key:string)=>translate(key,language),guest=useLocation().pathname.startsWith('/preview');
 const context=useOutletContext<Partial<PreviewOutletContext>>();
 return <section data-agent-info className="min-h-0 flex-1 overflow-y-auto p-4 text-white"><div className="mx-auto max-w-2xl space-y-4 pb-8"><Link className="inline-flex min-h-11 items-center text-xs text-[var(--gold)]" to={guest?'/preview':'/'}>← {t('guide_home')}</Link><h1 className="flex items-center gap-2 text-lg font-bold text-[var(--gold)]"><FaUsers aria-hidden="true"/>{t('agent_info_title')}</h1><p className="text-xs leading-loose text-white/75">{t('agent_info_intro')}</p><AgentGuide language={language}/>{guest?<div className="space-y-2"><button type="button" onClick={()=>context?.openRegister?.()} className="min-h-11 w-full rounded-xl bg-[var(--gold)] px-3 py-3 text-xs font-bold text-black">{t('agent_start_register')}</button><button type="button" onClick={()=>context?.openLogin?.()} className="min-h-11 w-full rounded-xl border border-[var(--gold)]/30 px-3 text-xs font-bold text-[var(--gold)]">{t('login')}</button></div>:<Link className="flex min-h-11 items-center justify-center rounded-xl bg-[var(--gold)] px-4 py-3 text-xs font-bold text-black" to="/agent-center">{t('agent_open_center')} →</Link>}</div></section>;
}
