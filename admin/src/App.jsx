import RegistrationReviews from './owner/RegistrationReviews';
import {AlertProvider} from '../shared/AlertProvider';
import {OwnerDashboard,StaffManagement,OwnerAudit,SupportOverview} from './pages/OwnerControl';
import { useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route, useLocation, useNavigate,useParams, Link, Navigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { I18nProvider, useI18n } from './lib/i18n.jsx'
import { selectIsAuthenticated,selectCurrentAdmin } from './features/auth/authSlice'
import { socketInitRequested } from './app/socketMiddleware'
import ProtectedRoute from './components/ProtectedRoute'
import Sidebar from './components/Sidebar'
import TopBar from './components/TopBar'
import Login from './pages/Login'
import Users from './pages/Users'
import UserDetail from './pages/UserDetail'
import RechargeRequests from './pages/RechargeRequests'
import WithdrawRequests from './pages/WithdrawRequests'
import Cashback from './pages/Cashback'
import Fraud from './pages/Fraud'
import Drawings from './pages/Drawings'
import DrawingDetail from './pages/DrawingDetail'
import RequestReview from './pages/RequestReview'
import ToastHost from './components/ToastHost'
import Announcements from './pages/Announcements'
import Settings from './pages/Settings'
import Audit from './owner/Audit'
import Money from './owner/Money'
import Rewards from './owner/Rewards'
import Agents,{AgentDetail} from './owner/Agents'
import Campaigns,{CampaignNew,CampaignDetail} from './owner/Campaigns'

function OwnerMoneyRedirect({section,children}){const actor=useSelector(selectCurrentAdmin);return actor?.role==='super_admin'?<Navigate replace to={'/money?section='+section}/>:children}
function CashbackRoute(){const actor=useSelector(selectCurrentAdmin);return actor?.role==='super_admin'?<Navigate replace to="/rewards?kind=cashback"/>:<Cashback/>}
function ReviewRoute(){const actor=useSelector(selectCurrentAdmin),{kind,userId,requestId}=useParams(),section={recharge:'deposit',withdraw:'withdraw',commission:'commission'}[kind];return actor?.role==='super_admin'&&section?<Navigate replace to={'/money?section='+section+'&user_id='+encodeURIComponent(userId)+'&review_type='+section+'&review_id='+encodeURIComponent(requestId)}/>:<RequestReview/>}
function Shell() {
  const [menuOpen, setMenuOpen] = useState(false)
  useEffect(() => {
    if (!menuOpen) return
    const close = (event) => { if (event.key === 'Escape') { setMenuOpen(false); document.getElementById('admin-menu-toggle')?.focus() } }
    window.addEventListener('keydown', close)
    document.getElementById('admin-navigation')?.querySelector('a')?.focus()
    return () => window.removeEventListener('keydown', close)
  }, [menuOpen])
  const { pathname } = useLocation()
  const { t } = useI18n()

  const TITLES = {
    '/': [t('dashboard'), t('dashboard_sub')],
    '/drawings': [t('drawings'), t('drawings_sub')],
    '/users': [t('users'), t('users_sub')],
    '/recharge': [t('recharge_requests'), t('recharge_sub')],
    '/withdraw': [t('withdraw_requests'), t('withdraw_sub')],
    '/cashback': [t('cashback'), t('cashback_sub')],
    '/fraud': [t('fraud_alerts'), t('fraud_sub')],
    '/announcements': [t('announcements'), t('announcements_sub')],
    '/reports': [t('reports'), t('reports_sub')],
    '/settings': [t('settings'), t('settings_sub')],
    '/staff':['ဝန်ထမ်းများ','တာဝန်နှင့် ဝင်ခွင့် စီမံရန်'],
    '/audit':['လုပ်ဆောင်မှု မှတ်တမ်း',"စီမံခန့်ခွဲသူ လုပ်ဆောင်ချက်များ"],
    '/support-overview':["ကစားသူဝန်ဆောင်မှု",'စကားဝိုင်းများ စောင့်ကြည့်ရန်'],
    '/money':['ငွေသွင်း / ငွေထုတ်','တောင်းဆိုချက်များ စစ်ဆေးဆောင်ရွက်ရန်'],
    '/registration-reviews':['အကောင့်ဖွင့်ခွင့်','Admin အတည်ပြုချက် လိုအပ်သော တောင်းဆိုမှုများ'],
    '/alerts':['သတိပေးချက်များ','စစ်ဆေးရန်လိုအပ်သော အချက်များ'],
    '/rewards':['ဆုကြေးမှတ်တမ်း','ပေးထားသောဆုကြေးနှင့် ကစားသူရယူမှု'],
    '/agents':['အေးဂျင့်များ','မိတ်ဆက်မှု၊ မိတ်ဆက်ခနှင့် ပန်းတိုင်ဆုကြေး'],
    '/campaigns':['အသိပေးစာနှင့် ဆုကြေး','လက်ခံသူ၊ ပို့ချိန်နှင့် ပေးပို့မှုမှတ်တမ်း'],
  }

  const isUserDetail = pathname.startsWith('/users/')
  const isDrawingDetail = pathname.startsWith('/drawings/')
  const isReview = pathname.startsWith('/review/')
  const key = isUserDetail ? '/users' : pathname.startsWith('/agents/')?'/agents':pathname.startsWith('/campaigns/')?'/campaigns':pathname
  const [title, subtitle] = TITLES[key] || ['စာမျက်နှာ မတွေ့ပါ', '']
  const detailTitle = isUserDetail ? [t('user_detail'), '']
    : isDrawingDetail ? [t('drawing_detail'), '']
    : isReview ? [t('request_review'), t('request_review_sub')]
    : null
  const [shownTitle, shownSubtitle] = detailTitle || [title, subtitle]

  return (
    <div className="admin-shell flex min-h-screen bg-ink">
      {menuOpen && <button className="admin-nav-backdrop" aria-label="လမ်းညွှန်စာရင်း ပိတ်ရန်" onClick={() => setMenuOpen(false)} />}
      <Sidebar open={menuOpen} onNavigate={() => { setMenuOpen(false); document.getElementById('admin-menu-toggle')?.focus() }} />
      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar title={shownTitle} subtitle={shownSubtitle} menuOpen={menuOpen} onToggleMenu={() => setMenuOpen(value => !value)} />
        <main id="admin-content" tabIndex={-1} className="admin-content flex-1 p-3 sm:p-6">
          <Routes>
            <Route path="/" element={<OwnerDashboard />} />
            <Route path="/drawings" element={<Drawings />} />
            <Route path="/drawings/:id" element={<DrawingDetail />} />
            <Route path="/users" element={<Users />} />
            <Route path="/users/:id" element={<UserDetail />} />
            <Route path="/money" element={<Money key="money"/>}/>
            <Route path="/registration-reviews" element={<RegistrationReviews/>}/>
            <Route path="/alerts" element={<Money key="alerts"/>}/>
            <Route path="/rewards" element={<Rewards/>}/>
            <Route path="/agents" element={<Agents />} />
            <Route path="/agents/:id" element={<AgentDetail />} />
            <Route path="/campaigns" element={<Campaigns />} />
            <Route path="/campaigns/new" element={<CampaignNew />} />
            <Route path="/campaigns/:id" element={<CampaignDetail />} />
            <Route path="/review/:kind/:userId/:requestId" element={<ReviewRoute />} />
            <Route path="/recharge" element={<OwnerMoneyRedirect section="deposit"><RechargeRequests/></OwnerMoneyRedirect>} />
            <Route path="/withdraw" element={<OwnerMoneyRedirect section="withdraw"><WithdrawRequests/></OwnerMoneyRedirect>} />
            <Route path="/cashback" element={<CashbackRoute/>} />
            <Route path="/fraud" element={<OwnerMoneyRedirect section="alerts"><Fraud/></OwnerMoneyRedirect>} />
            <Route path="/announcements" element={<Announcements />} />
            <Route path="/reports" element={<Navigate to="/" replace/>} />
            <Route path="/activity" element={<Navigate to="/" replace/>} />
            <Route path="/staff" element={<StaffManagement />} />
            <Route path="/audit" element={<Audit />} />
            <Route path="/support-overview" element={<SupportOverview />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </main>
      </div>
      <ToastHost />
    </div>
  )
}

function NotFound() {
  const navigate = useNavigate()
  const hasPrevious = (window.history.state?.idx ?? 0) > 0
  return <section className="oc-card" data-admin-not-found aria-labelledby="not-found-title">
    <p className="oc-eyebrow">404</p>
    <h2 id="not-found-title">ဒီစာမျက်နှာကို မတွေ့ပါ</h2>
    <p className="oc-note">လင့်ခ်မှားနေခြင်း သို့မဟုတ် စာမျက်နှာနေရာ ပြောင်းထားခြင်း ဖြစ်နိုင်ပါသည်။ ပင်မစာမျက်နှာမှ ဆက်သွားနိုင်ပါသည်။</p>
    <div className="oc-actions">
      <Link className="oc-primary" to="/">ပင်မစာမျက်နှာသို့</Link>
      {hasPrevious && <button type="button" className="oc-button" onClick={() => navigate(-1)}>နောက်ပြန်သွားမည်</button>}
    </div>
  </section>
}

function AppRoutes() {
  const dispatch = useDispatch()
  const isAuthenticated = useSelector(selectIsAuthenticated)

  // reconnect the live socket automatically on a hard refresh if a session
  // already exists in localStorage — login itself triggers the socket too
  // (see socketMiddleware, which listens for the credentialsSet action)
  useEffect(() => {
    if (isAuthenticated) dispatch(socketInitRequested())
  }, [isAuthenticated, dispatch])

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        path="/*"
        element={
          <ProtectedRoute>
            <Shell />
          </ProtectedRoute>
        }
      />
    </Routes>
  )
}

export default function App() {
  return (
    <AlertProvider><I18nProvider>
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <AppRoutes />
      </BrowserRouter>
    </I18nProvider></AlertProvider>
  )
}

