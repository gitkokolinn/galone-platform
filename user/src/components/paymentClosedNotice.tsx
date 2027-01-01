import {useId,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {FaHeadset,FaRegClock,FaSync} from 'react-icons/fa';
import {formatDate,translate,useLanguage} from '../i18n';
import type {PaymentStatus} from '../utils/api';

type Props={
 status:PaymentStatus|null;
 kind?:'deposit'|'withdraw';
 checking?:boolean;
 onRefresh?:()=>Promise<unknown>|unknown;
 fallback?:string;
};

export default function PaymentClosedNotice({status,kind,checking=false,onRefresh}:Props){
 const [language]=useLanguage(),titleId=useId(),[refreshing,setRefreshing]=useState(false),refreshGuard=useRef(false);
 const t=(key:string)=>translate(key,language),pending=checking||refreshing;
 if(status?.open!==false&&status!==null)return null;
 const unknown=status===null,manual=!unknown&&(status.mode==='MANUAL'||status.mode!=='AUTO'&&status.reason==='manual_closed');
 const titleKey=unknown
  ?pending?'payment_service_checking_title':'payment_service_unavailable_title'
  :kind?`payment_${kind}_${manual?'temporarily_closed':'outside_hours'}_title`
  :manual?'payment_temporarily_closed_title':'payment_outside_hours_title';
 // The server supplies the next opening for scheduled and temporary closures.
 const nextOpen=!unknown&&status.next_open_at&&Number.isFinite(Date.parse(status.next_open_at))?status.next_open_at:null;
 async function refresh(){
  if(!onRefresh||refreshGuard.current||checking)return;
  refreshGuard.current=true;setRefreshing(true);
  try{await onRefresh()}catch{/* The status remains unconfirmed; keep the retry card visible. */}
  finally{refreshGuard.current=false;setRefreshing(false)}
 }
 return <section
  data-payment-closed-notice={unknown?undefined:true}
  data-wallet-service-closed={unknown?undefined:true}
  data-wallet-service-checking={unknown?true:undefined}
  data-payment-service-kind={kind}
  role="status" aria-labelledby={titleId} aria-atomic="true"
  className="wallet-service-closed"
 >
  <header><span className="wallet-service-icon" aria-hidden="true"><FaRegClock/></span><h2 id={titleId}>{t(titleKey)}</h2></header>
  <p className="wallet-service-reason">{t(unknown?(pending?'payment_service_checking_reason':'payment_service_unavailable_reason'):manual?'payment_temporarily_closed_reason':'payment_outside_hours_reason')}</p>
  {!unknown&&<div className="wallet-service-time">
   {nextOpen?<><span>{t('payment_reopens_at')}</span><time dateTime={nextOpen}>{formatDate(nextOpen)}</time><p>{t('payment_service_hours_detail')}</p></>:<p>{t('payment_service_hours_detail')}</p>}
  </div>}
  {!unknown&&<p className="wallet-service-history">{t('wallet_service_game_note')}</p>}
  {!unknown&&<p className="wallet-service-history">{t('payment_pending_still_visible')}</p>}
  {unknown&&onRefresh&&<div className="wallet-service-actions"><button type="button" disabled={pending} aria-busy={pending} onClick={()=>void refresh()}><FaSync aria-hidden="true"/>{t(pending?'payment_service_checking_action':'payment_service_retry')}</button></div>}
  {manual&&<div className="wallet-service-actions"><Link to="/customer-service"><FaHeadset aria-hidden="true"/>{t('customer_service')}</Link></div>}
 </section>;
}
export {PaymentClosedNotice};
