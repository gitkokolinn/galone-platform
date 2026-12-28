import {lazy,Suspense} from 'react';
import ReactDOM from 'react-dom/client';
import {AppBoundary,PageLoading} from './components/pageRecovery';
import FirstVisitLanguage from './components/firstVisitLanguage';
import LanguageEffects from './components/LanguageEffects';
import './index.css';
import './utils/consoleWarning';import './ux.css';
import './feedback.css';
import './inbox.css';

const Application=lazy(()=>import('./application'));
ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
 <AppBoundary><LanguageEffects/><FirstVisitLanguage><Suspense fallback={<PageLoading/>}><Application/></Suspense></FirstVisitLanguage></AppBoundary>
);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).catch((error) => {
      console.error('Service Worker registration failed: ', error);
    });
  });
}

