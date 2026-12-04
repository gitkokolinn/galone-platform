import AiCustomerService from './aiCustomerService';
import HumanCustomerService from './humanCustomerService';
import {useAiSupportChat} from '../hooks/useAiSupportChat';
import {useSupportChat} from '../hooks/useSupportChat';
import {useGame} from '../hooks/useGame';
import {useGuestSupport} from '../hooks/useGuestSupport';
import {useLanguage,translate} from '../i18n';
import {FaRobot} from 'react-icons/fa';
import '../supportChat.css';

export default function CustomerService(){
 const game=useGame(),[language]=useLanguage();
 const playerId=game.isAuthenticated?game.user?.user_id:undefined;
 const guestSession=useGuestSupport(!playerId&&!localStorage.getItem('token'),language);
 const uid=playerId||guestSession.guest?.owner_id;
 const isGuest=!playerId&&!!guestSession.guest;
 const ai=useAiSupportChat(uid,{enabled:!!uid});
 const support=useSupportChat(uid,isGuest);
 if(!uid||ai.error||ai.session?.state==='closed')return <HumanCustomerService/>;
 if(ai.loading||!ai.session)return <div className="user-support-shell"><div className="user-support-chat"><div className="support-welcome"><FaRobot aria-hidden="true"/><h2>{translate('ai_chat_loading',language)}</h2></div></div></div>;
 return <AiCustomerService chat={ai} support={support}/>;
}
