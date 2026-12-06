import {useRef,useState} from 'react';
import {formatDate} from '../i18n';
import {statusText} from '../utils/api';
import {Link} from 'react-router-dom';
import {FaRegClock,FaSync,FaHeadset} from 'react-icons/fa';
export interface PaymentRequestView {id:number;amount:number;method:string;status:string;acc_name?:string;acc_number?:string;created_at:string|null;updated_at?:string|null;reason?:unknown;cancel_reason?:unknown;transaction_number?:string;has_payout_receipt?:boolean;transfer_reference_last5?:string|null}
export function latestPaymentRequest(pending:PaymentRequestView[],history:PaymentRequestView[],submitted:PaymentRequestView|null):PaymentRequestView|null{
 if(pending.length)return pending[0];
 if(submitted)return history.find(row=>Number(row.id)===Number(submitted.id))??submitted;
 return history[0]??null;
}
export default function PaymentRequestStatus({request,t,onRefresh}:{request:PaymentRequestView;t:(key:string)=>string;onRefresh:()=>Promise<unknown>}){
 const checkingGuard=useRef(false),[checking,setChecking]=useState(false),[checkError,setCheckError]=useState(false);
 return <section id="wallet-latest-request" data-wallet-pending tabIndex={-1} aria-label={t('wallet_pending_title')} className="wallet-pending">
  <header><span className="wallet-pending-icon" aria-hidden="true"><FaRegClock/></span><div><h2>{t('wallet_pending_title')}</h2><p role="status">{statusText(request.status)} · #{request.id}</p></div></header>
  <p className="wallet-pending-amount"><strong>{Number(request.amount).toLocaleString('en-US')} {t('currency_short')}</strong><span>{request.method==='kpay'?'KBZ Pay':'WavePay'}</span></p>
  {request.created_at&&<time dateTime={request.created_at}>{formatDate(request.created_at,'datetime')}</time>}
  <p>{t('wallet_pending_wait')}</p><p className="wallet-pending-chat">{t('wallet_pending_chat')}</p>
  {checkError&&<p role="alert" className="wallet-field-error">{t('wallet_status_failed')}</p>}
  <div className="wallet-pending-actions"><button type="button" disabled={checking} onClick={async()=>{if(checkingGuard.current)return;checkingGuard.current=true;setChecking(true);setCheckError(false);try{const results=await onRefresh();if(results===false||(Array.isArray(results)&&results.some(value=>value===false)))setCheckError(true)}catch{setCheckError(true)}finally{checkingGuard.current=false;setChecking(false)}}}><FaSync aria-hidden="true"/>{t(checking?'wallet_checking_status':'wallet_check_status')}</button><Link to="/customer-service"><FaHeadset aria-hidden="true"/>{t('customer_service')}</Link></div>
  <details><summary>{t('wallet_request_details')}</summary><p>{request.acc_name} · {request.acc_number}</p></details>
 </section>;
}
