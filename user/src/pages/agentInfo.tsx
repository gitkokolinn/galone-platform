import "../styles/agentInformation.css";
import {Link,useLocation,useOutletContext} from 'react-router-dom';
import {useLanguage,translate} from '../i18n';
import {FaUsers} from 'react-icons/fa';
import AgentGuide from '../components/agentGuide';
import type {PreviewOutletContext} from './preview';
export default function AgentInfo(){
 const[language]=useLanguage(),t=(key:string)=>translate(key,language),guest=useLocation().pathname.startsWith('/preview');
 const context=useOutletContext<Partial<PreviewOutletContext>>();
 return <section id="agent-proposal" data-agent-info className="min-h-0 flex-1 overflow-y-auto p-4 text-white"><div className="a-content"><h1 className="flex items-center gap-2 text-lg font-bold text-[var(--gold)]"><FaUsers aria-hidden="true"/>{t('agent_info_title')}</h1><p className="a-page-intro">{t('agent_info_intro')}</p><AgentGuide language={language} hideTitle/>{guest?<div className="a-actions"><button type="button" onClick={()=>context?.openRegister?.()} className="a-primary">{t('agent_start_register')}</button><button type="button" onClick={()=>context?.openLogin?.()} className="min-h-11 w-full rounded-xl border border-[var(--gold)]/30 px-3 text-xs font-bold text-[var(--gold)]">{t('login')}</button></div>:<Link className="a-member-link" to="/agent-center">{t('agent_open_center')} →</Link>}</div></section>;
}
