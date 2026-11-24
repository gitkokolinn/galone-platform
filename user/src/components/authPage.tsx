import {useEffect} from 'react';
import {Link,useNavigate,useSearchParams} from 'react-router-dom';
import {FaArrowLeft,FaHeadset,FaCheckCircle,FaGift} from 'react-icons/fa';
import {translate,useLanguage} from '../i18n';
import {useGame} from '../hooks/useGame';
import {loginDestination} from '../utils/loginDestination';
import AuthForm,{type AuthMode} from './authForm';
import AuthLanguageMenu from './authLanguageMenu';

export default function AuthPage({mode}:{mode:AuthMode}){
 const [language]=useLanguage(),t=(key:string)=>translate(key,language),game=useGame(),navigate=useNavigate(),[params]=useSearchParams();
 const destination=loginDestination(params.get('next'));
 useEffect(()=>{let active=true;void game.checkAuth().then(ready=>{if(active&&ready)navigate(destination,{replace:true})});return()=>{active=false}},[]);
 return <main data-auth-page={mode} className="auth-page legacy-auth">
  <div className="auth-page-scroll"><nav className="auth-toolbar" aria-label={t('auth_navigation')}><Link to="/preview" className="auth-back"><FaArrowLeft aria-hidden="true"/>{t('ui_back_home')}</Link><AuthLanguageMenu/></nav>
   <div className="auth-layout"><aside className="auth-hero"><picture><source media="(max-width:899px)" srcSet="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs="/><img data-brand-logo width={144} height={144} src={t('logo_src')} alt={t('brand_name')}/></picture><p className="auth-eyebrow">{t('brand_name')}</p><h2>{t('auth_hero_title')}</h2><p>{t('auth_hero_intro')}</p><div className="auth-hero-points"><p><FaCheckCircle aria-hidden="true"/>{t('auth_hero_account')}</p><p><FaGift aria-hidden="true"/>{t('auth_hero_reward')}</p><Link to="/preview/customer-service-preview"><FaHeadset aria-hidden="true"/>{t('auth_hero_support')}</Link></div></aside><AuthForm key={mode} mode={mode}/></div>
   <footer className="auth-page-footer"><span>{t('brand_name')}</span><span aria-hidden="true">·</span><Link to="/preview/customer-service-preview">{t('customer_service')}</Link></footer>
  </div>
 </main>;
}
