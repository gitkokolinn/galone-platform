'use strict'
// controllers/broadcast/drawing.js — ESM

import {
  getLastDrawings, getUserVerifiedRechargeAmount,
  getResultDelay, setResultDelay, clearResultDelayState,
  getDrawWait, setDrawWait, clearWaitState, nowSec, elapsedSince
} from   '../../plugins/broadcast-helpers.js'
import { getBettingState} from "../../plugins/helpers.js"
import { getTranslation, tBoth } from "../../plugins/translations.js"


// POST /drawing-update
export async function broadcastDrawingUpdate(request, reply) {
  const fastify = request.server
  const { drawing_id, status, resultOne = 'none', resultTwo = 'none', resultThree = 'none', operation = 'continue' } = request.body

  const bettingState = getBettingState(status, resultOne, resultTwo, resultThree, operation)
  fastify.broadcastToAll({
    type: 'drawing_update',
    data: { id: drawing_id, status, resultOne, resultTwo, resultThree, operation, betting_state: bettingState },
    timestamp: new Date().toISOString()
  })
  fastify.broadcastToAdmins('drawing_status', { id: drawing_id, status, resultOne, resultTwo, resultThree, operation, betting_state: bettingState })

  return { status: 'success', drawing_id }
}

// POST /betting-status
export async function broadcastBettingStatus(request, reply) {
  const fastify = request.server
  const status = String(request.body.betting_status).toLowerCase()
  if (!['open', 'close'].includes(status)) {
    return reply.code(400).send({ detail: "betting_status must be 'open' or 'close'" })
  }

  await fastify.mysql.query('UPDATE settings SET betting_status = ?', [status])

  fastify.broadcastToAll({ type: 'betting_status_changed', betting_status: status, timestamp: new Date().toISOString() })

  fastify.log.info(`Betting status changed to '${status}' and broadcasted`)
  let onlineCount = 0
  for (const set of fastify.wsConnections.values()) onlineCount += set.size

  return { status: 'success', betting_status: status, users_notified: onlineCount }
}

// POST /change-stream
export async function broadcastStreamLink(request, reply) {
  const fastify = request.server
  const url = String(request.body.url)

  await fastify.mysql.query('UPDATE settings SET video = ? , video_status = ?', [url, 'resume'])
  fastify.broadcastToAll({ type: 'stream_changed', video: url, timestamp: new Date().toISOString() })

  fastify.log.info(`Stream URL changed to '${url}' and broadcasted`)
  let onlineCount = 0
  for (const set of fastify.wsConnections.values()) onlineCount += set.size


  const payload = JSON.stringify({
    type: 'video_status',
    status: "resume",
    timestamp: new Date().toISOString()
  })

  // Send to every connected client
  let sent = 0
  for (const client of fastify.websocketServer.clients) {
    if (client.readyState === 1) { // OPEN
      client.send(payload)
      sent++
    }
  }
  return { status: 'success', video: url, users_notified: onlineCount }
}

// POST /betting-open
export async function broadcastBettingOpen(request, reply) {
  console.log('betting is opened')
  const fastify = request.server
  const { drawing_id, message } = request.body

  clearWaitState() // a new round means any late-result banner is stale
  const history = await getLastDrawings(fastify, 10)
  fastify.broadcastToAll({
    type: 'betting_opened',
    message: message || `🎲 ပွဲစဉ် ${drawing_id} စတင်ပါပြီ။`,
    drawing_id, last_10_drawings: history, timestamp: new Date().toISOString()
  })
  console.log('broadcasted')
  fastify.broadcastToAdmins('drawing_created', { id: drawing_id, drawing_id })
  return { status: 'success', drawing_id, last_10_count: history.length }
}

// POST /betting-closed
export async function broadcastBettingClosed(request, reply) {
  const fastify = request.server
  const { drawing_id, message } = request.body

  // start the "waiting for the draw" clock at the moment betting closes (kept if this drawing already has one)
  const existingWait = getDrawWait()
  if (!existingWait || String(existingWait.drawing_id) !== String(drawing_id)) {
    setDrawWait({ drawing_id: Number(drawing_id), closed_at: nowSec(), draw_started: false })
  }
  const wait = getDrawWait()

  const history = await getLastDrawings(fastify, 10)
  fastify.broadcastToAll({
    type: 'betting_closed',
    message: message || `⏰ ပွဲစဉ် ${drawing_id} လောင်းကြေးပိတ်သွားပါပြီ။`,
    drawing_id, closed_at: wait.closed_at, elapsed_sec: elapsedSince(wait.closed_at), wait_text: tBoth('phase_waiting'),
    last_10_drawings: history, timestamp: new Date().toISOString()
  })
  fastify.broadcastToAdmins('drawing_status', {
    id: drawing_id, status: 'closed', betting_state: getBettingState('closed', 'none', 'none', 'none', 'continue')
  })

  return { status: 'success', drawing_id, last_10_count: history.length }
}

export async function broadcastResultsWithStatus(request, reply) {
  const fastify = request.server
  const { drawing_id, resultOne, resultTwo, resultThree, message } = request.body
  const drawResults = [resultOne, resultTwo, resultThree]

  clearWaitState() // result delivered; frontend hides the banner on results_announced
  fastify.broadcastToAll({
    type: 'results_announced',
    message: message || `✅ ပွဲစဉ် ${drawing_id} ရလဒ်များ: ${resultOne}, ${resultTwo}, ${resultThree}`,
    results: drawResults, drawing_id, timestamp: new Date().toISOString()
  })
  // before the "no users connected" early return below — the panel needs this either way
  fastify.broadcastToAdmins('drawing_status', {
    id: drawing_id, status: 'closed', resultOne, resultTwo, resultThree,
    betting_state: getBettingState('closed', resultOne, resultTwo, resultThree, 'continue')
  })
  fastify.broadcastToAdmins('drawing_ended', { id: drawing_id, drawing_id, results: drawResults })

  const connectedUserIds = [...fastify.wsConnections.keys()]
  if (!connectedUserIds.length) {
    fastify.log.info('No users connected for personalized results')
    return { status: 'success', message: '暂无在线用户', users_sent: 0 }
  }

  // fire-and-forget — don't block the HTTP response on this
  sendPersonalizedResults(fastify, drawing_id, drawResults, connectedUserIds).catch(err => {
    fastify.log.error(err, 'sendPersonalizedResults failed')
  })

  return { status: 'success', users_sent: connectedUserIds.length, drawing_id }
}

async function sendPersonalizedResults(fastify, drawingId, drawResults, connectedUserIds) {
  const conn = await fastify.mysql.getConnection()
  const usersData = []

  try {
    for (const userId of connectedUserIds) {
      const [[user]] = await conn.query(`
        SELECT user_id, username, balance, verified_betting_amount, verified_recharge_amount, language
        FROM users WHERE user_id = ?
      `, [userId])
      if (!user) continue

      const [[lastRecharge]] = await conn.query(`
        SELECT amount FROM recharge_requests WHERE user_id = ? AND status = 'completed'
        ORDER BY updated_at DESC LIMIT 1
      `, [userId])
      const lastRechargeAmount = lastRecharge ? Number(lastRecharge.amount) : 0

      const [oneBetRows] = await conn.query(`
        SELECT id, resultOne, amount, commision, status FROM requestone
        WHERE user_id = ? AND play_id = ? AND status IN ('true','false')
      `, [userId, drawingId])
      const oneBets = oneBetRows.map(b => {
        const amount = Number(b.amount) || 0, winAmount = b.status === 'true' ? Number(b.commision) || 0 : 0
        return { bet_id: b.id, animal: b.resultOne, amount, won: b.status === 'true', win_amount: winAmount, multiplier: Math.round((winAmount / (amount || 1)) * 100) / 100 }
      })

      const [twoBetRows] = await conn.query(`
        SELECT id, resultOne, resultTwo, amount, commision, status FROM requesttwo
        WHERE user_id = ? AND play_id = ? AND status IN ('true','false')
      `, [userId, drawingId])
      const twoBets = twoBetRows.map(b => {
        const amount = Number(b.amount) || 0, winAmount = b.status === 'true' ? Number(b.commision) || 0 : 0
        return { bet_id: b.id, animal1: b.resultOne, animal2: b.resultTwo, amount, won: b.status === 'true', win_amount: winAmount, multiplier: Math.round((winAmount / (amount || 1)) * 100) / 100 }
      })

      const totalWon = [...oneBets, ...twoBets].reduce((s, b) => s + b.win_amount, 0)
      const hasWon = [...oneBets, ...twoBets].some(b => b.won)
      const currentBalance = Number(user.balance) || 0
      const verifiedRechargeAmount = Number(user.verified_recharge_amount) || 0

      // won but still below the recharge-verification threshold → nudge them
      if (hasWon && currentBalance >= 10000 && verifiedRechargeAmount < 10000) {
        // system_notifications has a single text column -> stored in the user's language;
        // notifications has both columns -> stored in both
        const userLang = user.language === 'my' ? 'my' : 'ch'
        const notificationTitle = getTranslation(userLang, 'notif_withdraw_restriction_title')
        const notificationMessage = getTranslation(userLang, 'notif_withdraw_restriction')
        const restrictionTexts = tBoth('notif_withdraw_restriction')

        const [sysResult] = await conn.query(`
          INSERT INTO system_notifications (user_id, title, message, notification_type, created_at, is_seen)
          VALUES (?, ?, ?, 'warning', NOW(), 0)
        `, [String(user.user_id), notificationTitle, notificationMessage])
        const notifId = sysResult.insertId

        await conn.query(`
          INSERT INTO notifications (user_id, type, notification, myanmar_notification, created_at, is_seen)
          VALUES (?, 'system', ?, ?, NOW(), 0)
        `, [String(user.user_id), restrictionTexts.ch, restrictionTexts.my])

        fastify.broadcastToUser(String(user.user_id), {
          type: 'system_notification', id: notifId, title: notificationTitle,
          message: notificationMessage, notification_type: 'warning', timestamp: new Date().toISOString()
        })
      }

      usersData.push({
        user_id: user.user_id, username: user.username, balance: currentBalance,
        verified_betting_amount: Number(user.verified_betting_amount) || 0,
        verified_recharge_amount: verifiedRechargeAmount, last_recharge_amount: lastRechargeAmount,
        one_bets: oneBets, two_bets: twoBets, total_won: totalWon, has_won: hasWon
      })
    }
  } finally {
    conn.release()
  }

  for (const ud of usersData) {
    try {
      fastify.broadcastToUser(String(ud.user_id), {
        type: 'results_with_status', drawing_id: drawingId, results: drawResults,
        timestamp: new Date().toISOString(),
        user: {
          user_id: String(ud.user_id), username: ud.username, balance: ud.balance,
          verified_betting_amount: ud.verified_betting_amount, last_recharge_amount: ud.last_recharge_amount,
          verified_recharge_amount: ud.verified_recharge_amount, total_won: ud.total_won, has_won: ud.has_won,
          bets: { one_number: ud.one_bets, two_number: ud.two_bets }
        }
      })
    } catch (err) {
      fastify.log.error(err, `Failed to send results to user ${ud.user_id}`)
    }
  }

  fastify.broadcastToAll({ type: 'clear_drawing_bets', play_id: drawingId, timestamp: new Date().toISOString() })
  fastify.log.info(`Sent personalized results to ${usersData.length} users`)
}

// pushes each connected user's fresh balance after a cancel / refund (bets were already refunded in the DB)
async function pushRefundBalances(fastify, drawing_id) {
  const connectedUserIds = [...fastify.wsConnections.keys()]

  for (const userId of connectedUserIds) {
    try {
      const [[row]] = await fastify.mysql.query('SELECT balance FROM users WHERE user_id = ?', [Number(userId)])
      if (row) {
        const verifiedRechargeAmount = await getUserVerifiedRechargeAmount(fastify, userId)
        fastify.broadcastToUser(userId, {
          type: 'balance_update',
          data: { balance: Number(row.balance), drawing_id, verified_recharge_amount: verifiedRechargeAmount }
        })
      }
    } catch {
      // one user's failed lookup shouldn't abort the loop
    }
  }
  return connectedUserIds.length
}

// POST /drawing-cancelled   (normal manual cancel by staff)
export async function broadcastDrawingCancelled(request, reply) {
  const fastify = request.server
  const { drawing_id, message } = request.body

  clearWaitState()
  fastify.broadcastToAdmins('drawing_status', {
    id: drawing_id, status: 'closed', resultOne: 'refund', resultTwo: 'refund', resultThree: 'refund',
    betting_state: getBettingState('closed', 'refund', 'refund', 'refund', 'continue')
  })
  fastify.broadcastToAdmins('drawing_ended', { id: drawing_id, drawing_id, cancelled: true })

  const notified = await pushRefundBalances(fastify, drawing_id)

  fastify.broadcastToAll({
    type: 'drawing_cancelled', message: message || `⚠️ ပွဲစဉ် ${drawing_id} ပယ်ဖျက်လိုက်ပါသည်။`,
    reason: 'manual', label: 'round_cancelled', label_text: tBoth('round_cancelled_label'), user_text: tBoth('round_cancelled_user'),
    show_refund_video: false, show_an_sao: false, next_round_auto_start: true,
    drawing_id, timestamp: new Date().toISOString()
  })
  fastify.broadcastToAll({ type: 'clear_drawing_bets', play_id: drawing_id, timestamp: new Date().toISOString() })

  return { status: 'success', users_notified: notified, drawing_id }
}

const LONG_REFUND_CLOSE_DELAY_MS = 4000

// POST /long_refund   body: { drawing_id }
// Staff never pressed the draw button within 3 minutes; the bot already refunded every bet in the DB
// and paused the game. Treated like drawing-cancelled for History, but flagged as paused and with no refund video.
export async function broadcastLongRefund(request, reply) {
  const fastify = request.server
  const drawing_id = Number(request.body?.drawing_id)
  if (!Number.isInteger(drawing_id) || drawing_id <= 0) {
    return reply.code(400).send({ detail: 'drawing_id is required' })
  }
  const message = request.body?.message

  clearWaitState()

  // Step 1 (immediately): refund drawing status -> everyone sees "cancelled / refund"
  const refundState = getBettingState('closed', 'refund', 'refund', 'refund', 'continue')
  fastify.broadcastToAll({
    type: 'drawing_update',
    data: {
      id: drawing_id, status: 'closed', resultOne: 'refund', resultTwo: 'refund', resultThree: 'refund',
      operation: 'continue', betting_state: refundState
    },
    timestamp: new Date().toISOString()
  })
  fastify.broadcastToAdmins('drawing_status', {
    id: drawing_id, status: 'closed', resultOne: 'refund', resultTwo: 'refund', resultThree: 'refund',
    operation: 'continue', betting_state: refundState
  })

  // Step 2 (after 4 s): close status + cancel notice + balances. Scheduled, so the HTTP reply isn't held for 4 s.
  setTimeout(async () => {
    try {
      fastify.broadcastToAdmins('drawing_status', {
        id: drawing_id, status: 'closed', resultOne: 'refund', resultTwo: 'refund', resultThree: 'refund',
        operation: 'long_refund',
        betting_state: getBettingState('closed', 'refund', 'refund', 'refund', 'long_refund')
      })
      fastify.broadcastToAdmins('drawing_ended', { id: drawing_id, drawing_id, cancelled: true, reason: 'long_refund' })

      await pushRefundBalances(fastify, drawing_id)

      fastify.broadcastToAll({
        type: 'drawing_cancelled',
        message: message || `⚠️ ပွဲစဉ် ${drawing_id} ပယ်ဖျက်လိုက်ပါသည်။`,
        reason: 'long_refund', label: 'round_cancelled', label_text: tBoth('round_cancelled_label'), user_text: tBoth('round_cancelled_user'),
        show_refund_video: false, show_an_sao: false, game_paused: true, next_round_auto_start: false,
        drawing_id, timestamp: new Date().toISOString()
      })
      fastify.broadcastToAll({ type: 'clear_drawing_bets', play_id: drawing_id, timestamp: new Date().toISOString() })
    } catch (err) {
      fastify.log.error(err, `long_refund close step failed for drawing ${drawing_id}`)
    }
  }, LONG_REFUND_CLOSE_DELAY_MS)

  let notified = 0
  for (const set of fastify.wsConnections.values()) notified += set.size

  return { status: 'success', users_notified: notified, drawing_id }
}

// POST /result-delayed   body: { drawing_id, closed_at (epoch seconds), message }
// Staff pressed the draw button but no result arrived within 30 s → "result is late" banner.
// The frontend timer counts UP from closed_at. Idempotent: a repeat for the same drawing changes nothing.
export async function broadcastResultDelayed(request, reply) {
  const fastify = request.server
  const drawing_id = Number(request.body?.drawing_id)
  let closed_at = Number(request.body?.closed_at)
  const message = request.body?.message || null

  if (!Number.isInteger(drawing_id) || drawing_id <= 0) {
    return reply.code(400).send({ detail: 'drawing_id is required' })
  }
  if (!Number.isFinite(closed_at) || closed_at <= 0) {
    return reply.code(400).send({ detail: 'closed_at (epoch seconds) is required' })
  }
  if (closed_at > 1e11) closed_at = Math.floor(closed_at / 1000) // tolerate milliseconds

  const existing = getResultDelay()
  if (existing && existing.drawing_id === drawing_id) {
    return { status: 'success', drawing_id, already_active: true }
  }

  const state = { drawing_id, closed_at, message, started_at: new Date().toISOString() }
  setResultDelay(state)
  const dw = getDrawWait()
  if (!dw || dw.drawing_id !== drawing_id) setDrawWait({ drawing_id, closed_at, draw_started: true })
  else dw.draw_started = true

  const payload = { drawing_id, closed_at, elapsed_sec: elapsedSince(closed_at), message }
  fastify.broadcastToAll({ type: 'result_delayed', ...payload, text: tBoth('phase_delayed'), timestamp: new Date().toISOString() })
  fastify.broadcastToAdmins('result_delayed', payload)

  return { status: 'success', drawing_id, already_active: false }
}

// POST /draw-started   body: { drawing_id, closed_at? (epoch seconds) }
// Staff pressed [အလုံးစဆွဲမည်] before the 3-minute limit → flag changes to "drawing…", timer keeps counting.
// The bot must call this when the button is pressed. Idempotent.
export async function broadcastDrawStarted(request, reply) {
  const fastify = request.server
  const drawing_id = Number(request.body?.drawing_id)
  let closed_at = Number(request.body?.closed_at)
  if (!Number.isInteger(drawing_id) || drawing_id <= 0) {
    return reply.code(400).send({ detail: 'drawing_id is required' })
  }

  let dw = getDrawWait()
  if (!dw || dw.drawing_id !== drawing_id) {
    if (Number.isFinite(closed_at) && closed_at > 1e11) closed_at = Math.floor(closed_at / 1000)
    dw = { drawing_id, closed_at: Number.isFinite(closed_at) && closed_at > 0 ? closed_at : nowSec(), draw_started: false }
    setDrawWait(dw)
  }
  if (dw.draw_started) return { status: 'success', drawing_id, already_started: true }
  dw.draw_started = true

  const payload = { drawing_id, closed_at: dw.closed_at, elapsed_sec: elapsedSince(dw.closed_at) }
  fastify.broadcastToAll({ type: 'draw_started', ...payload, message: tBoth('phase_drawing'), timestamp: new Date().toISOString() })
  fastify.broadcastToAdmins('draw_started', payload)
  return { status: 'success', drawing_id, already_started: false }
}

// POST /result-delay-cleared   body: { drawing_id }
// Result delivered, drawing cancelled, or a new round opened → hide banner + timer.
// Always clears (the bot may send the NEW round's id here); safe to call repeatedly.
export async function broadcastResultDelayCleared(request, reply) {
  const fastify = request.server
  const drawing_id = request.body?.drawing_id != null ? Number(request.body.drawing_id) : null

  const had = clearWaitState()
  fastify.broadcastToAll({ type: 'result_delay_cleared', drawing_id, timestamp: new Date().toISOString() })
  fastify.broadcastToAdmins('result_delay_cleared', { drawing_id })

  return { status: 'success', drawing_id, was_active: Boolean(had) }
}

// POST /closed-for-today
export async function broadcastClosedForToday(request, reply) {
  const fastify = request.server
  const { message } = request.body || {}
  fastify.broadcastToAll({
    type: 'closed_for_today', message: message || '🔴 ယနေ့အတွက် ကစားပွဲများပြီးဆုံးပါပြီ။',
    timestamp: new Date().toISOString()
  })
  return { status: 'success' }
}

// POST /clear-bets
export async function broadcastClearBets(request, reply) {
  const fastify = request.server
  const { drawing_id } = request.body
  fastify.broadcastToAll({ type: 'clear_drawing_bets', play_id: drawing_id, timestamp: new Date().toISOString() })
  return { status: 'success', drawing_id }
}


// POST /api/broadcast/videoStatus   body: { status: "pause" | "resume" }
export async function broadcastVideoStatus(request, reply) {
  const fastify = request.server
  const status = String(request.body?.status || '').trim().toLowerCase()

  if (!['pause', 'resume'].includes(status)) {
    return reply.code(400).send({ detail: "status must be 'pause' or 'resume'" })
  }

  try {
    await fastify.mysql.query(
      'UPDATE settings SET video_status = ? WHERE id = 1',
      [status]
    )
  } catch (err) {
    request.log.error(err)
    return reply.code(500).send({ detail: 'Failed to update video status' })
  }

  const payload = JSON.stringify({
    type: 'video_status',
    status,
    timestamp: new Date().toISOString()
  })

  // Send to every connected client
  let sent = 0
  for (const client of fastify.websocketServer.clients) {
    if (client.readyState === 1) { // OPEN
      client.send(payload)
      sent++
    }
  }
// hiyaSorry must be removed
  return { success: true, status, clients_notified: sent }
}
