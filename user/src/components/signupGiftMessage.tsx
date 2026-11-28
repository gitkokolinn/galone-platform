import {translate,useLanguage} from '../i18n';
import './signupGiftMessage.css';

export default function SignupGiftMessage(){
 const [language]=useLanguage();
 const [before,after]=translate('signup_gift_message',language).split('{amount}');
 return <span className="signup-gift-copy">{before}<strong>2,000 {translate('currency_short',language)}</strong>{after}</span>;
}
