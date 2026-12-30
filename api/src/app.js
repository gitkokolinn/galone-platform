import {ensurePlayerPresence} from './services/playerPresence.js';
import {ensurePlayerLocations,installPlayerLocations} from './services/playerLocations.js';
import ownerReporting from './plugins/owner-reporting.js';
import ownerFinanceRoutes from './routes/api/admin/financeReport.js';
import {ensureOwnerFinance} from './services/ownerFinanceSchema.js';
import {ensurePlayerDevices} from './services/playerDevices.js';
import {ensureRegistrationDevices} from './services/registrationDevices.js';
import {ensureWelcomeProtection,cleanupWelcomeProtection} from './services/welcomeProtection.js';
import {ensureAccountAccess} from './services/accountAccess.js';
import {ensureRegistrationApprovals} from './services/registrationApprovals.js';
import registrationReviewRoutes from './routes/api/admin/registration-review.js';
import {ensureOwnerAnalytics} from './services/ownerAnalytics.js';
import ownerInsightsRoutes from './routes/api/admin/insights.js';
import ownerCampaignRoutes from './routes/api/admin/campaigns.js';
import {ensureAccountFreezeSchema} from './services/accountFreeze.js';
import {ensureAccountReviewSchema} from './services/accountReview.js';
import {createSupportTranslationSettings} from './services/supportTranslationSettings.js';
import adminSupportTranslationRoutes from './routes/api/admin/support-translation.js';
import guestSupportRoutes from './routes/api/support-guest.js';
import userAutomation from './plugins/user-automation.js';
import {ensureBetSubmissions} from './services/betSubmissions.js';
import {ensureBettingPauseSchema} from './services/bettingPause.js';
import {ensureWelcomeTurnoverSchema} from './services/turnover.js';
import {ensureWithdrawalWalletSchema} from './services/withdrawalWallet.js';
import {ensurePaymentSubmissions} from './services/paymentSubmissions.js';
import {ensureAdminManualActions} from './services/adminManualActions.js';
import {runtimeHealth} from '../../preview/health-state.mjs';
import '../runtime/boot.js';
import {runtimeInfo} from './services/runtime.js';
import operationsRoutes from './routes/api/admin/operations.js';
import {maintenanceState,rootReadOnly} from './services/operations.js';
import {ensureMainAdmin} from './services/mainAdmin.js';
import mainControlRoutes from './routes/api/admin/control.js';
import {ensureAuthSessions} from './services/authSessions.js'
import {ensureDepositReceiverSchema} from './services/depositReceivers.js';
import {ensureBetActivitySchema} from './services/activityFeed.js';
import {reportError,installProcessErrorHandlers} from './services/errorAlerts.js';
import depositReceiverRoutes from './routes/api/admin/deposit-receivers.js';
import {ensureNotificationReads} from './services/notificationReads.js'
import multipart from '@fastify/multipart'
import cookie from '@fastify/cookie'
import Fastify from 'fastify'
import cors from '@fastify/cors'
import youtubeMonitorPlugin from './plugins/youtube-monitor.js'
// ── 1. Plugins Import ──────────────────────────────────────────────────
import envPlugin from './plugins/env.js'
import dbPlugin from './plugins/database.js'
import authPlugin from './plugins/auth.js'
import wsPlugin from './plugins/websocket.js'
import wsConnPlugin from './plugins/ws-connections.js'
import adminEventsPlugin from './plugins/admin-events.js'
import cashbackJobPlugin from './plugins/cashback-job.js'
import paymentServicePlugin from './plugins/payment-service.js'
import remindersPlugin from './plugins/reminders.js'
import testingRoutes from '../testing/routes.js'
import roundLifecycle from './plugins/round-lifecycle.js'
import staffRoutes from './routes/api/staff.js'
import liveStaffRoutes from './routes/api/live-staff.js'
import liveRecoveryRoutes from './routes/api/live-recovery.js'
import financeStaffRoutes from './routes/api/finance-staff.js'
import {initSupportEvents} from './services/supportChat.js'
import supportRoutes from './routes/api/support.js'
import supportStaffRoutes from './routes/api/support-staff.js'
import announcementsPlugin from './plugins/announcements.js'

// ── 2. Public / API Routes Import ──────────────────────────────────────
import authRoutes from './routes/api/auth.js'
import userRoutes from './routes/api/user.js'
import drawingRoutes from './routes/api/drawing.js'
import betRoutes from './routes/api/bet.js'
import withdrawRoutes from './routes/api/withdraw.js'
import rechargeRoutes from './routes/api/recharge.js'
import notificationRoutes from './routes/api/notification.js'
import bonusRoutes from './routes/api/bonus.js'
import agentRoutes from './routes/api/agent.js'
import settingsRoutes from './routes/api/settings.js'
import pushRoutes from './routes/api/push.js'
import otherRoutes from './routes/api/other.js'
import newFeatureRoutes from './routes/api/announcements.js'
import internalRoutes from './routes/internal/index.js'

// ── 3. Admin Routes Direct Import (index.js မလိုတော့ပါ) ────────────────
import adminAuthRoutes from './routes/api/admin/admin-auth.js'
import adminAdminsRoutes from './routes/api/admin/admins.js'
import adminAuthBaseRoutes from './routes/api/admin/auth.js'
import adminCashbackRoutes from './routes/api/admin/cashback.js'
import adminDashboardRoutes from './routes/api/admin/dashboard.js'
import adminFraudRoutes from './routes/api/admin/fraud.js'
import adminRechargeRoutes from './routes/api/admin/recharge.js'
import adminReportsRoutes from './routes/api/admin/reports.js'
import adminSettingsRoutes from './routes/api/admin/settings.js'
import adminUsersRoutes from './routes/api/admin/users.js'
import adminWithdrawRoutes from './routes/api/admin/withdraw.js'
import adminDrawingsRoutes from './routes/api/admin/drawings.js'
import adminAnnouncementRoutes from './routes/api/admin/announcements.js'

// ── 4. WS & Broadcast Routes Import ────────────────────────────────────
import wsRoutes from './routes/ws/index.js'
import adminWsRoutes from './routes/ws/admin.js'
import broadcastRoutes from './routes/broadcast/index.js'

const fastify = Fastify({ trustProxy: ['127.0.0.1','::1'], logger: { redact: ['req.headers.authorization', 'req.headers.cookie', 'req.headers.x-staff-key', 'req.headers.x-bot-key'], serializers: { req(req) { return {method:req.method, url:req.url?.split('?')[0], hostname:req.hostname}; } } } })
installProcessErrorHandlers()
fastify.setErrorHandler((error,request,reply)=>{
 if(error.welcomeProtection){if(error.retry_after)reply.header('Retry-After',String(error.retry_after));return reply.code(error.statusCode).send({code:error.code,detail:error.message,...(error.retry_after?{retry_after:error.retry_after}:{})})}
 const status=error.statusCode>=400&&error.statusCode<500?error.statusCode:500;
 if(status===500){request.log.error({err:error},'Request failed');void reportError(error,{source:'api',method:request.method,route:request.url?.split('?')[0]})}
 const chinese=request.currentUser?.language==='ch'||request.headers['accept-language']?.startsWith('zh');
 if(error.code==='ACCOUNT_ACCESS_BANNED')return reply.code(403).send({code:error.code,detail:chinese?'您的账户使用权限已受限，请联系客服。':'သင့်အကောင့်အသုံးပြုခွင့်ကို ကန့်သတ်ထားပါသည်။ ဖောက်သည်ဝန်ဆောင်မှုကို ဆက်သွယ်ပေးပါ။',access_ban:error.access_ban});
 reply.code(status).send({detail:status===500?(chinese?'暂时无法完成，请稍后重试。':'လောလောဆယ် ဆောင်ရွက်မရပါ။ ခဏနေရင် ထပ်စမ်းပေးပါ။'):error.message});
});
fastify.get('/health/live',async()=>{await fastify.mysql.query('SELECT 1');return{status:'ok'}});
fastify.get('/health',async(req,reply)=>{const state=await runtimeHealth({db:fastify.mysql});if(state.status!=='ok')reply.code(503);return{...state,mode:runtimeInfo().real_money?'production':'local-testing',real_money:runtimeInfo().real_money}});
fastify.addHook('onRequest', async (request, reply) => {
  if (request.url.startsWith('/api/auth/telegram/') || (process.env.GALONE_TESTING==='true' && request.url.startsWith('/api/push/') && !['/api/push/prompt','/api/push/prompt/claim','/api/push/public-key'].includes(request.url.split('?')[0]))) {
    return reply.code(503).send({detail:'ဤဝန်ဆောင်မှုကို လောလောဆယ် အသုံးပြု၍ မရပါ။'})
  }
})

const configuredOrigins=(process.env.CORS_ORIGINS||'').split(',').map(value=>value.trim().replace(/\/$/,'')).filter(Boolean)
const allowedOrigins = ['http://127.0.0.1:5173','http://127.0.0.1:5174','http://localhost:5173','http://localhost:5174','http://127.0.0.1:5175','http://localhost:5175','http://127.0.0.1:5176','http://localhost:5176','http://127.0.0.1:5177','http://localhost:5177','http://127.0.0.1:5179','http://localhost:5179',...configuredOrigins]
function isLocalTestingOrigin(origin){
  if(process.env.GALONE_TESTING!=='true')return false
  try{const url=new URL(origin);if(url.protocol!=='http:')return false;if(!['5173','5174','5175','5176','5177','5179'].includes(url.port))return false;return ['localhost','127.0.0.1'].includes(url.hostname)||/^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(url.hostname)}catch{return false}
}

// ── Fastify CORS Registration ──────────────────────────────────────────
await fastify.register(cors, {
  origin: (origin, cb) => {
    if (!origin) return cb(null, true)
    const cleanOrigin = origin.replace(/\/$/, '')
    if (allowedOrigins.includes(cleanOrigin)||isLocalTestingOrigin(cleanOrigin)) {
      return cb(null, true)
    }
    return cb(null, false) // Exception မတက်ဘဲ ဘေးကင်းစွာ reject လုပ်ခြင်း
  },
  credentials: true,
  exposedHeaders: ['X-Session-Token'],
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Live-Staff-CSRF'],
})


// ── Register Core Plugins ──────────────────────────────────────────────
await fastify.register(cookie)
await fastify.register(multipart)
await fastify.register(envPlugin)
const translationSettings=await createSupportTranslationSettings();
fastify.decorate('supportTranslationSettings',translationSettings);
fastify.decorate('supportTranslationConfig',()=>translationSettings.config());
await fastify.register(dbPlugin)
await ensurePaymentSubmissions(fastify.mysql)
await ensureBetSubmissions(fastify.mysql)
await ensureBettingPauseSchema(fastify.mysql)
await ensureAdminManualActions(fastify.mysql)
await ensureNotificationReads(fastify.mysql)
await ensureMainAdmin(fastify.mysql)
await ensureAuthSessions(fastify.mysql)
await ensureAccountReviewSchema(fastify.mysql)
await ensureAccountFreezeSchema(fastify.mysql)
await ensureAccountAccess(fastify.mysql)
await ensureRegistrationApprovals(fastify.mysql)
await ensureDepositReceiverSchema(fastify.mysql)
await ensureBetActivitySchema(fastify.mysql)
await ensureWelcomeTurnoverSchema(fastify.mysql)
await ensureWithdrawalWalletSchema(fastify.mysql)
const initialMaintenance=await maintenanceState();
fastify.decorate('operationsMaintenance',initialMaintenance.enabled===true);
fastify.decorate('setOperationsMaintenance',value=>{fastify.operationsMaintenance=value===true});
fastify.addHook('onRequest',async(req,reply)=>{if(fastify.operationsMaintenance&&!['GET','HEAD','OPTIONS'].includes(req.method)&&!/^\/api\/(?:admin\/(?:auth\/login|operations\/)|(?:auth|live-staff|finance-staff|support-staff)\/login)/.test(req.url))return reply.code(503).send({detail:'စနစ်ပြောင်းရွှေ့နေပါသည်။ ခဏအကြာ ပြန်ဝင်ပေးပါ။'})});
fastify.addHook('onReady',async()=>{if(fastify.operationsMaintenance)await rootReadOnly(true)});
await fastify.register(roundLifecycle)
await fastify.register(authPlugin)
await fastify.register(wsPlugin)
await fastify.register(wsConnPlugin)
await fastify.register(adminEventsPlugin)
await fastify.register(youtubeMonitorPlugin)
await fastify.register(paymentServicePlugin)   // deposit/withdraw service hours + manual override
await fastify.register(cashbackJobPlugin)      // daily loss cashback at 12:00 Myanmar time
await fastify.register(remindersPlugin)        // deposit/withdraw staff reminders (3/5/10 min)
await fastify.register(userAutomation)
await fastify.register(ownerReporting)
await fastify.register(announcementsPlugin)    // ticker + live-area scheduler
// ── Register Public API Routes ──────────────────────────────────────────
await fastify.register(async function apiGroup(fastify) {
  fastify.register(authRoutes, { prefix: '/api' })
  fastify.register(userRoutes, { prefix: '/api' })
  fastify.register(drawingRoutes, { prefix: '/api' })
  fastify.register(betRoutes, { prefix: '/api' })
  fastify.register(withdrawRoutes, { prefix: '/api' })
  fastify.register(rechargeRoutes, { prefix: '/api' })
  fastify.register(notificationRoutes, { prefix: '/api' })
  fastify.register(bonusRoutes, { prefix: '/api' })
  fastify.register(agentRoutes, { prefix: '/api' })
  fastify.register(settingsRoutes, { prefix: '/api' })
  fastify.register(pushRoutes, { prefix: '/api' })
  fastify.register(liveRecoveryRoutes, { prefix: '/api' })
  fastify.register(otherRoutes, { prefix: '/api' })
  fastify.register(newFeatureRoutes, { prefix: '/api' })
})

// ── Internal API for the Telegram bot (x-bot-key) ──────────────────────
// Internal bot routes are unavailable in this local-only distribution.
// await fastify.register(internalRoutes, { prefix: '/api/internal' })

// ── Register Admin Routes ──────────────────────────────────────────────
await fastify.register(async function adminGroup(fastify) {
  fastify.register(adminAuthRoutes, { prefix: '/api' })
  fastify.register(mainControlRoutes, {prefix:'/api'})
  fastify.register(ownerInsightsRoutes, {prefix:'/api'})
  fastify.register(ownerFinanceRoutes, {prefix:'/api'})
  fastify.register(ownerCampaignRoutes, {prefix:'/api'})
  fastify.register(financeStaffRoutes, {prefix:'/api/admin/finance',owner:true})
  fastify.register(operationsRoutes, {prefix:'/api'})
  fastify.register(adminAdminsRoutes, { prefix: '/api' })
  fastify.register(adminAuthBaseRoutes, { prefix: '/api' })
  fastify.register(adminCashbackRoutes, { prefix: '/api' })
  fastify.register(adminDashboardRoutes, { prefix: '/api' })
  fastify.register(adminFraudRoutes, { prefix: '/api' })
  fastify.register(adminRechargeRoutes, { prefix: '/api' })
  fastify.register(adminReportsRoutes, { prefix: '/api' })
  fastify.register(adminSettingsRoutes, { prefix: '/api' })
  fastify.register(adminSupportTranslationRoutes, { prefix: '/api' })
  fastify.register(depositReceiverRoutes, { prefix: '/api' })
  fastify.register(adminUsersRoutes, { prefix: '/api' })
  fastify.register(registrationReviewRoutes, {prefix:'/api'})
  fastify.register(adminWithdrawRoutes, { prefix: '/api' })
  fastify.register(adminDrawingsRoutes, { prefix: '/api' })
  fastify.register(adminAnnouncementRoutes, { prefix: '/api' })
  fastify.register(testingRoutes, { prefix: '/api/testing' })
})

await fastify.register(async function websocketGroup(fastify) {
  fastify.register(adminWsRoutes, { prefix: '/ws' })
  fastify.register(wsRoutes, { prefix: '/ws' })
})

await fastify.register(staffRoutes, {prefix: '/api/staff'})
await fastify.register(liveStaffRoutes, {prefix: '/api/live-staff'})
await fastify.register(financeStaffRoutes, {prefix: '/api/finance-staff'})
// History indexes depend on the finance audit tables, including on a fresh install.
await ensurePlayerDevices(fastify.mysql)
await ensurePlayerLocations(fastify.mysql)
installPlayerLocations(fastify)
await ensurePlayerPresence(fastify.mysql)
await ensureRegistrationDevices(fastify.mysql)
await ensureWelcomeProtection(fastify.mysql)
const welcomeCleanup=setInterval(()=>{void cleanupWelcomeProtection(fastify.mysql).catch(error=>fastify.log.error(error,'Welcome protection cleanup delayed'))},3600000);welcomeCleanup.unref();
fastify.addHook('onClose',async()=>clearInterval(welcomeCleanup));
await ensureOwnerAnalytics(fastify.mysql)
await ensureOwnerFinance(fastify.mysql)
initSupportEvents(fastify)
await fastify.register(supportRoutes, {prefix:'/api/support'})
await fastify.register(guestSupportRoutes, {prefix:'/api/support/guest'})
await fastify.register(supportStaffRoutes, {prefix:'/api/support-staff'})

// Legacy bot broadcast routes are deliberately not registered for local testing.

// ── Start Server ───────────────────────────────────────────────────────
const start = async () => {
  try {
    console.log("Starting Server...")
    await fastify.ready()
    const port = fastify.config ? fastify.config.PORT : (process.env.PORT || 3000)
    await fastify.listen({ port: Number(port), host: '127.0.0.1' })
    console.log(`Server is running on port ${port}`)
  } catch (err) {
    fastify.log.error(err)
    await reportError(err, {source: 'api-startup'})
    process.exit(1)
  }
}

start()

export default fastify;
