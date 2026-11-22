import {Component, useEffect, useState} from 'react';
import type {ReactNode} from 'react';
import {useLocation} from 'react-router-dom';
import {translate, useLanguage} from '../i18n';
function RecoveryCard({mode}:{mode:'loading'|'error'|'missing'}) {
  const [language]=useLanguage(),t=(key:string)=>translate(key,language);
  const [slow,setSlow]=useState(false);
  useEffect(()=>{const timer=setTimeout(()=>setSlow(true),12000);return()=>clearTimeout(timer)},[]);
  return <main className="page-recovery" aria-busy={mode==='loading'}><section role={mode==='error'?'alert':'status'}>
    {mode==='loading'&&<span className="page-recovery-spinner" aria-hidden="true"/>}
    <h1>{t('page_'+mode+'_title')}</h1><p>{t(mode==='loading'&&slow?'page_loading_slow':'page_'+mode+'_help')}</p>
    <div>{mode!=='missing'&&(mode!=='loading'||slow)&&<button type="button" onClick={()=>window.location.reload()}>{t('page_retry')}</button>}
    {mode==='missing'&&window.history.length>1&&<button type="button" onClick={()=>window.history.back()}>{t('page_back')}</button>}
    <a href="/">{t('page_home')}</a></div>
  </section></main>;
}
class RouteBoundary extends Component<{children:ReactNode},{failed:boolean}> {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true}}
  render(){return this.state.failed?<RecoveryCard mode="error"/>:this.props.children}
}
export function PageBoundary({children}:{children:ReactNode}){const location=useLocation();return <RouteBoundary key={location.pathname}>{children}</RouteBoundary>}
export const PageLoading=()=> <RecoveryCard mode="loading"/>;
export const PageNotFound=()=> <RecoveryCard mode="missing"/>;
