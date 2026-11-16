import ViewportEffects from './components/ViewportEffects';
import { lazy, Suspense } from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import './ux.css';
import App from './App';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import Commoner from './components/commoner';
import { Provider } from 'react-redux';
import { store } from './store';
import { GameProvider } from './hooks/useGame';
import LanguageEffects from './components/LanguageEffects';

// Everything except the lobby shell is loaded on demand.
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
const Preview = lazy(() => import('./pages/preview'));
const AppPreview = lazy(() => import('./pages/AppPreview'));

const root = ReactDOM.createRoot(
  document.getElementById('root') as HTMLElement
);
root.render(
  <Provider store={store}>
    <LanguageEffects />
    <ViewportEffects />
    <GameProvider>
      <BrowserRouter>
        <Suspense fallback={<div style={{ position: 'fixed', inset: 0, background: '#000' }} />}>
          <Routes>
            <Route path="/" element={<Commoner />} >
              <Route index element={<App />} />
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
              <Route index element={<AppPreview />} />
              <Route path="customer-service-preview" element={<CustomerService />} />
              <Route path="agent-info-preview" element={<AgentInfo />} />
              <Route path="how-to-play-preview" element={<HowToPlayPage />} />
              <Route path="refund-videos-preview" element={<RefundVideos />} />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </GameProvider>
  </Provider>
);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((error) => {
      console.error('Service Worker registration failed: ', error);
    });
  });
}

