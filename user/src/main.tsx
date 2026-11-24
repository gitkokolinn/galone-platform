import LogoutConfirmation from './components/logoutConfirmation';
import {AppBoundary,PageBoundary,PageLoading,PageNotFound} from './components/pageRecovery';
import {loginUrl} from './utils/loginDestination';
import ViewportEffects from './components/ViewportEffects';
import NotificationBridge from './components/notificationBridge';
import {NoticeHost} from './components/noticePortal';
import { lazy, Suspense } from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import './ux.css';
import './feedback.css';
import './inbox.css';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import Preview from './pages/preview';
import { Provider } from 'react-redux';
import { store } from './store';
import { GameProvider } from './hooks/useGame';
import LanguageEffects from './components/LanguageEffects';

const loadCommoner=()=>import('./components/commoner');
const loadLobby=()=>import('./App');
const Commoner=lazy(loadCommoner);
function hasSavedSession(){try{return Boolean(localStorage.getItem('token'))}catch{return false}}
function SessionLayout(){
  const location=useLocation();
  return hasSavedSession()?<Commoner/>:<Navigate to={location.pathname==='/'?'/preview':location.pathname==='/customer-service'?'/preview/customer-service-preview':loginUrl(location)} replace/>;
}
// Public preview has no dependent chunk waterfall. Saved sessions warm the
// protected code in parallel; Commoner still validates them with the server.
if(hasSavedSession()){void loadCommoner().catch(()=>{});if(window.location.pathname==='/')void loadLobby().catch(()=>{})}
const VipPage = lazy(() => import("./pages/vip"));
const ProfilePage = lazy(() => import('./pages/profile'));
const HowToPlayPage = lazy(() => import('./pages/how'));
const RechargePage = lazy(() => import('./pages/recharge'));
const WithdrawPage = lazy(() => import('./pages/withdraw'));
const CustomerService = lazy(() => import('./pages/customerService'));
const NotificationsAndBonuses = lazy(() => import('./pages/notifications'));
const LoginPage = lazy(() => import('./pages/login'));
const RegisterPage = lazy(() => import('./pages/register'));
const AgentInfo = lazy(() => import("./pages/agentInfo"));
const AgentCenterPage = lazy(() => import('./pages/agentCenter'));
const ChangePasswordPage = lazy(() => import('./pages/changePassword'));
const RefundVideos = lazy(() => import('./pages/refundVideos'));

const root = ReactDOM.createRoot(
  document.getElementById('root') as HTMLElement
);
root.render(
  <AppBoundary>
  <Provider store={store}>
    <LanguageEffects />
    <ViewportEffects />
    <GameProvider>
      <NoticeHost/>
      <LogoutConfirmation/>
      <BrowserRouter>
        <NotificationBridge/>
        <PageBoundary><Suspense fallback={<PageLoading/>}>
          <Routes>
            <Route path="/" element={<SessionLayout />} >
              <Route index element={null} />
              <Route path="/vip" element={<VipPage />} />
              <Route path='/profile' element={<ProfilePage />} />
              <Route path='/notifications' element={<NotificationsAndBonuses />} />
              <Route path="/recharge" element={<RechargePage />} />
              <Route path="/withdraw" element={<WithdrawPage />} />
              <Route path="/agent-info" element={<AgentInfo />} />
              <Route path="/agent-center" element={<AgentCenterPage />} />
              <Route path="/change-password" element={<ChangePasswordPage />} />
              <Route path="/refundVideos" element={<RefundVideos />} />
              <Route path="customer-service" element={<CustomerService />} />
              <Route path="how-to-play" element={<HowToPlayPage />} />
            </Route>
            <Route path='/register' element={<RegisterPage />} />
            <Route path="/login" element={<LoginPage />}/>
            <Route path="/preview" element={<Preview />} >
              <Route index element={null} />
              <Route path="customer-service-preview" element={<CustomerService />} />
              <Route path="agent-info-preview" element={<AgentInfo />} />
              <Route path="how-to-play-preview" element={<HowToPlayPage />} />
              <Route path="refund-videos-preview" element={<RefundVideos />} />
            </Route>
            <Route path="*" element={<PageNotFound/>}/>
          </Routes>
        </Suspense></PageBoundary>
      </BrowserRouter>
    </GameProvider>
  </Provider>
  </AppBoundary>
);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((error) => {
      console.error('Service Worker registration failed: ', error);
    });
  });
}

