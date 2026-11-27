import {useSyncExternalStore} from 'react';
import {FaWifi,FaSyncAlt} from 'react-icons/fa';
import {translate,useLanguage} from '../i18n';
import {subscribeConnection,connectionSnapshot} from '../utils/connectionStatus';
import '../connectionStatus.css';

export default function ConnectionStatus(){
 const state=useSyncExternalStore(subscribeConnection,connectionSnapshot),[language]=useLanguage();
 if(state==='online')return null;
 const message=translate(state==='offline'?'connection_offline':'connection_checking',language);
 return <div className={'app-connection-status '+state} role="status" aria-live="polite" data-connection-state={state} title={message}>
  {state==='offline'?<FaWifi aria-hidden="true"/>:<FaSyncAlt className="app-connection-spin" aria-hidden="true"/>}<span>{message}</span>
 </div>;
}
