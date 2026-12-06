import {Link} from 'react-router-dom';
import {FaUserLock,FaHeadset} from 'react-icons/fa';
import type {AccessState} from '../../../shared/accountAccess.js';
export default function AccessBanNotice({state,t,language,compact=false}:{state:AccessState;t:(key:string)=>string;language:'my'|'ch';compact?:boolean}){
 if(!state.active)return null;
 return <section role="alert" data-access-ban className={compact?'access-ban compact':'access-ban'}>
  <FaUserLock className="access-ban-icon" aria-hidden="true"/>
  <div><h1>{t('access_ban_title')}</h1>{!compact&&<><p>{state[language]||t('access_ban_message')}</p><p>{t('access_ban_contact')}</p></>}</div>
  <Link to="/customer-service" className="auth-submit"><FaHeadset aria-hidden="true"/>{t('contact_customer_service')}</Link>
  {!compact&&<Link to="/profile" className="auth-help-link">{t('access_ban_history')}</Link>}
 </section>;
}
