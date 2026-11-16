import {Link,useLocation} from 'react-router-dom';
import {FaBookOpen,FaUsers} from 'react-icons/fa';
import {useLanguage,translate} from '../i18n';
export function HeaderHelpLinks(){
 const[language]=useLanguage();const guest=useLocation().pathname.startsWith('/preview');
 return <nav data-header-help aria-label={translate('how_to_play_header',language)} className="grid shrink-0 grid-cols-2 border-b border-[var(--gold)]/20 bg-black/80 text-[var(--gold)]"><Link to={guest?'/preview/how-to-play-preview':'/how-to-play'} className="flex min-h-11 items-center justify-center gap-2 px-2 text-xs font-bold hover:bg-white/5"><FaBookOpen aria-hidden="true"/>{translate('how_to_play_header',language)}</Link><Link to={guest?'/preview/agent-info-preview':'/agent-info'} className="flex min-h-11 items-center justify-center gap-2 border-l border-white/10 px-2 text-xs font-bold hover:bg-white/5"><FaUsers aria-hidden="true"/>{translate('agent_info_title',language)}</Link></nav>;
}
