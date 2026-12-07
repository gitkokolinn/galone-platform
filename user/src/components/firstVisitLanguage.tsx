import type {ReactNode} from 'react';
import {FaArrowRight} from 'react-icons/fa';
import {setLanguage,translate,useHasSelectedLanguage,type AppLanguage} from '../i18n';
import {pendingReferral} from '../utils/referralCode';
import {loginDestination} from '../utils/loginDestination';
import '../languageWelcome.css';

export default function FirstVisitLanguage({children}:{children:ReactNode}) {
 const selected=useHasSelectedLanguage();
 function choose(language:AppLanguage){
  let signedIn=false;try{signedIn=!!localStorage.getItem('token')}catch{}
  if(!signedIn){
   const params=new URLSearchParams(window.location.search);
   pendingReferral(params);
   if(!params.has('next')){
    const destination=loginDestination(window.location.pathname+window.location.search+window.location.hash);
    if(destination!=='/')params.set('next',destination);
   }
   const search=params.toString();
   const state=window.history.state;
   window.history.replaceState({...state,usr:{...state?.usr,firstVisitPreview:true}},'', '/preview'+(search?'?'+search:'')+window.location.hash);
  }
  setLanguage(language);
 }
 if(selected)return children;
 return <main className="language-welcome" data-language-welcome>
  <section className="language-welcome-card" aria-labelledby="language-welcome-title">
   <img className="language-welcome-logo" src="/brand-myanmar-96.webp" width="64" height="64" alt="" decoding="async"/>
   <h1 id="language-welcome-title"><span lang="my">{translate('language_welcome_title','my')}</span><span lang="zh-CN">{translate('language_welcome_title','ch')}</span></h1>
   <p id="language-welcome-instruction"><span lang="my">{translate('language_welcome_instruction','my')}</span><span lang="zh-CN">{translate('language_welcome_instruction','ch')}</span></p>
   <div className="language-welcome-options" role="group" aria-labelledby="language-welcome-instruction">
    <button type="button" lang="my" onClick={()=>choose('my')}><span className="language-welcome-symbol" aria-hidden="true">က</span><span>မြန်မာဘာသာ</span><FaArrowRight aria-hidden="true"/></button>
    <button type="button" lang="zh-CN" onClick={()=>choose('ch')}><span className="language-welcome-symbol" aria-hidden="true">文</span><span>中文</span><FaArrowRight aria-hidden="true"/></button>
   </div>
  </section>
 </main>;
}
