import {useLocation,useNavigate} from 'react-router-dom';
export default function AccountReviewNotice({active,t}:{active:boolean;t:(key:string)=>string}){
 const navigate=useNavigate(),location=useLocation();
 if(!active)return null;
 return <section role="alert" className="account-review-notice"><div><strong>{t('account_review_title')}</strong><p>{t('account_review_message')}</p></div>{location.pathname!=='/customer-service'&&<button type="button" onClick={()=>navigate('/customer-service')}>{t('contact_customer_service')}</button>}</section>;
}
