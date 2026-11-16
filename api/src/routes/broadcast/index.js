'use strict'

import * as drawing from '../../controllers/broadcast/drawing.js'
import * as notification from '../../controllers/broadcast/notification.js'
import * as transaction from '../../controllers/broadcast/transaction.js'
import * as bonus from '../../controllers/broadcast/bonus.js'
import * as youtube from '../../controllers/broadcast/youtube.js'

export default async function broadcastRoutes(fastify, opts) {
  // ── drawing lifecycle ──────────────────────────────────────────────
  fastify.post('/drawing-update', drawing.broadcastDrawingUpdate)
  fastify.post('/betting-status', drawing.broadcastBettingStatus)
  fastify.post('/change-stream', drawing.broadcastStreamLink)
  fastify.post('/betting-open', drawing.broadcastBettingOpen)
  fastify.post('/betting-closed', drawing.broadcastBettingClosed)
  fastify.post('/results-with-status', drawing.broadcastResultsWithStatus)
  fastify.post('/drawing-cancelled', drawing.broadcastDrawingCancelled)
  // staff draw / result workflow (route names must match the bot exactly — note the underscore)
  fastify.post('/long_refund', drawing.broadcastLongRefund)
  fastify.post('/draw-started', drawing.broadcastDrawStarted)
  fastify.post('/result-delayed', drawing.broadcastResultDelayed)
  fastify.post('/result-delay-cleared', drawing.broadcastResultDelayCleared)
  fastify.post('/closed-for-today', drawing.broadcastClosedForToday)
  fastify.post('/clear-bets', drawing.broadcastClearBets)
  fastify.post('/videoStatus', drawing.broadcastVideoStatus) 
  fastify.post('/youtube-countdown-start', youtube.youtubeCountdownStart)
  fastify.post('/youtube-countdown-end', youtube.youtubeCountdownEnd)
  // well it is great
  // ── notifications ───────────────────────────────────────────────────
  fastify.post('/public_noti', notification.broadcastPublicNoti)
  fastify.post('/system-notification/user', notification.sendSystemNotificationToUser)
  fastify.post('/system-notification/range', notification.sendSystemNotificationToRange)
  fastify.post('/system-notification/broadcast', notification.sendSystemNotificationBroadcast)
  fastify.post('/system-notification/by-role', notification.sendSystemNotificationByRole)

  // ── transactions (accepted / cancelled) ────────────────────────────
  fastify.post('/recharge-cancelled', transaction.broadcastRechargeCancelled)
  fastify.post('/withdraw-cancelled', transaction.broadcastWithdrawCancelled)
  fastify.post('/commission-withdraw-cancelled', transaction.broadcastCommissionWithdrawCancelled)
  fastify.post('/withdraw-accepted', transaction.broadcastWithdrawAccepted)
  fastify.post('/recharge-accepted', transaction.broadcastRechargeAccepted)
  fastify.post('/commission-withdraw-accepted', transaction.broadcastCommissionWithdrawAccepted)

  // ── bonus ────────────────────────────────────────────────────────────
  fastify.post('/send-bonus', bonus.sendBonusToUser)
  fastify.post('/send-bonus-range', bonus.sendBonusToRange)
  fastify.post('/send-bonus-by-role', bonus.sendBonusByRole)


}
