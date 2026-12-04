import type {ReactNode} from 'react';
import {FaArrowRight} from 'react-icons/fa';
import {setLanguage,translate,useHasSelectedLanguage} from '../i18n';
import '../languageWelcome.css';

export default function FirstVisitLanguage({children}:{children:ReactNode}) {
 const selected=useHasSelectedLanguage();
 if(selected)return children;
 return <main className="language-welcome" data-language-welcome>
  <section className="language-welcome-card" aria-labelledby="language-welcome-title">
   <img className="language-welcome-logo" src="/brand-myanmar-96.webp" width="64" height="64" alt="" decoding="async"/>
   <h1 id="language-welcome-title"><span lang="my">{translate('language_welcome_title','my')}</span><span lang="zh-CN">{translate('language_welcome_title','ch')}</span></h1>
   <p id="language-welcome-instruction"><span lang="my">{translate('language_welcome_instruction','my')}</span><span lang="zh-CN">{translate('language_welcome_instruction','ch')}</span></p>
   <div className="language-welcome-options" role="group" aria-labelledby="language-welcome-instruction">
    <button type="button" lang="my" onClick={()=>setLanguage('my')}><span className="language-welcome-symbol" aria-hidden="true">က</span><span>မြန်မာဘာသာ</span><FaArrowRight aria-hidden="true"/></button>
    <button type="button" lang="zh-CN" onClick={()=>setLanguage('ch')}><span className="language-welcome-symbol" aria-hidden="true">文</span><span>中文</span><FaArrowRight aria-hidden="true"/></button>
   </div>
  </section>
 </main>;
}
