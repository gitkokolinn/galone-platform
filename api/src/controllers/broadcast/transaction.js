'use strict'
// controllers/broadcast/transaction.js — ESM

import { getUserBalance, getUserVerifiedRechargeAmount, getUserBonuses }  from '../../plugins/broadcast-helpers.js'
import { publicNotificationTexts, tBoth } from '../../plugins/translations.js'

// ⚠️ DEPRECATED (Deposit/Withdraw update): the bot must call /api/internal/* instead — those endpoints do the
// balance change, the VIP/bonus/turnover rules, the hold, the notifications and the idempotency checks.
// These old callbacks only flipped a status and sent a notification, so using them now would bypass every new rule.
// They answer 410 unless you deliberately set ALLOW_LEGACY_TX_BROADCAST=1 during a rollout.
function legacyGuard(fn) {
  return async function (request, reply) {
    if (process.env.ALLOW_LEGACY_TX_BROADCAST !== '1') {
      return reply.code(410).send({ detail: 'Deprecated. Use /api/internal/deposit/* and /api/internal/withdraw/* (see TELEGRAM_BOT_INSTRUCTIONS.md)' })
    }
    return fn(request, reply)
  }
}

// ── cancelled flows (shared shape: notify + balance push, no public broadcast) ──

async function handleCancelled(request, reply, { idField, table, type, key, adminEvent }) {
  const fastify = request.server
  const { user_id, amount, message, mm_message } = request.body
  // explicit text from the caller wins; otherwise the default text in both languages
  const def = tBoth(key, { amount: Math.trunc(amount).toLocaleString('en-US') })
  const texts = { ch: message || def.ch, my: mm_message || def.my }

  const [[user]] = await fastify.mysql.query('SELECT username FROM users WHERE user_id = ?', [user_id])
  const username = user ? user.username : 'Unknown'

  const [result] = await fastify.mysql.query(`
    INSERT INTO notifications (user_id, type, notification, myanmar_notification, created_at, is_seen)
    VALUES (?, ?, ?, ?, NOW(), 0)
  `, [user_id, type, texts.ch, texts.my])
  const notificationId = result.insertId

  const balance = await getUserBalance(fastify, user_id)

  await fastify.sendPrivateNotification(user_id, texts, { id: notificationId, notification_type: type })
  if (balance !== null) {
    const verifiedRechargeAmount = await getUserVerifiedRechargeAmount(fastify, user_id)
    fastify.broadcastToUser(user_id, { type: 'balance_update', data: { balance, verified_recharge_amount: verifiedRechargeAmount } })
  }

  fastify.broadcastToAdmins(adminEvent, {
    id: request.body[idField], userId: user_id, userName: username, amount: Number(amount), status: 'rejected'
  })

  return { status: 'success', [idField]: request.body[idField], user_id, username, amount }
}

// POST /recharge-cancelled
async function broadcastRechargeCancelled_legacy(request, reply) {
  return handleCancelled(request, reply, {
    idField: 'recharge_id', type: 'recharge',
    key: 'notif_recharge_rejected', adminEvent: 'recharge_resolved'
  })
}

// POST /withdraw-cancelled
async function broadcastWithdrawCancelled_legacy(request, reply) {
  return handleCancelled(request, reply, {
    idField: 'withdraw_id', type: 'withdraw',
    key: 'notif_withdraw_rejected', adminEvent: 'withdraw_resolved'
  })
}

// POST /commission-withdraw-cancelled
export async function broadcastCommissionWithdrawCancelled(request, reply) {
  return handleCancelled(request, reply, {
    idField: 'withdraw_id', type: 'commission_withdraw',
    key: 'notif_commission_withdraw_rejected', adminEvent: 'commission_withdraw_resolved'
  })
}

// ── accepted flows (each has its own quirks — kept separate, not merged) ──

// POST /withdraw-accepted
async function broadcastWithdrawAccepted_legacy(request, reply) {
  const fastify = request.server
  const { withdraw_id, user_id, amount, message, mm_message } = request.body

  const [[user]] = await fastify.mysql.query('SELECT username FROM users WHERE user_id = ?', [user_id])
  const username = user ? user.username : 'Unknown'
  const def = tBoth('notif_withdraw_approved', { amount: amount.toLocaleString('en-US') })
  const texts = { ch: message || def.ch, my: mm_message || def.my }

  await fastify.mysql.query(`UPDATE withdraw_requests SET status = 'completed' WHERE id = ?`, [withdraw_id])

  const [result] = await fastify.mysql.query(`
    INSERT INTO notifications (user_id, type, notification, created_at, is_seen, myanmar_notification)
    VALUES (?, 'withdraw', ?, NOW(), 0, ?)
  `, [user_id, texts.ch, texts.my])
  const notificationId = result.insertId

  const pub = publicNotificationTexts('pub_withdraw', { username, amount: amount.toLocaleString('en-US') })
  await fastify.mysql.query(`
    INSERT INTO public_notifications (user_id, message, myanmar_message, created_at) VALUES (?, ?, ?, NOW())
  `, [user_id, pub.message, pub.myanmar_message])

  const balance = await getUserBalance(fastify, user_id)

  await fastify.sendPrivateNotification(user_id, texts, { id: notificationId, notification_type: 'withdraw' })
  if (balance !== null) {
    const verifiedRechargeAmount = await getUserVerifiedRechargeAmount(fastify, user_id)
    fastify.broadcastToUser(user_id, { type: 'balance_update', data: { balance, verified_recharge_amount: verifiedRechargeAmount } })
  }
  fastify.broadcastPublicNotification({ user_id, ...pub })

  fastify.broadcastToAdmins('withdraw_resolved', { id: withdraw_id, userId: user_id, userName: username, amount: Number(amount), status: 'completed' })
  fastify.broadcastToAdmins('user_updated', { user_id })

  return { status: 'success', user_id, username, amount }
}

// POST /recharge-accepted
// Slightly more involved than withdraw-accepted: also pushes the user's full
// bonus list after a successful recharge, since a recharge is often what
// unlocks/qualifies pending bonuses on this platform.
async function broadcastRechargeAccepted_legacy(request, reply) {
  const fastify = request.server
  const { recharge_id, user_id, amount, message, mm_message } = request.body

  const [[user]] = await fastify.mysql.query('SELECT username FROM users WHERE user_id = ?', [user_id])
  const username = user ? user.username : 'Unknown'
  const def = tBoth('notif_recharge_approved', { amount: amount.toLocaleString('en-US') })
  const texts = { ch: message || def.ch, my: mm_message || def.my }

  const [result] = await fastify.mysql.query(`
    INSERT INTO notifications (user_id, type, notification, created_at, is_seen, myanmar_notification)
    VALUES (?, 'recharge', ?, NOW(), 0, ?)
  `, [user_id, texts.ch, texts.my])
  const notificationId = result.insertId

  const pub = publicNotificationTexts('pub_recharge', { username, amount: amount.toLocaleString('en-US') })
  await fastify.mysql.query(`
    INSERT INTO public_notifications (user_id, message, myanmar_message, created_at) VALUES (?, ?, ?, NOW())
  `, [user_id, pub.message, pub.myanmar_message])

  const balance = await getUserBalance(fastify, user_id)
  const verifiedRechargeAmount = await getUserVerifiedRechargeAmount(fastify, user_id)
  const allBonuses = await getUserBonuses(fastify, user_id)

  await fastify.sendPrivateNotification(user_id, texts, { id: notificationId, notification_type: 'recharge' })
  if (balance !== null) {
    fastify.broadcastToUser(user_id, { type: 'balance_update', data: { balance, verified_recharge_amount: verifiedRechargeAmount } })
  }
  fastify.broadcastToUser(user_id, {
    type: 'bonus_update',
    data: {
      bonuses: allBonuses,
      total_pending: allBonuses.filter(b => b.status === 'pending').reduce((s, b) => s + b.amount, 0),
      total_claimed: allBonuses.filter(b => b.status === 'claimed').reduce((s, b) => s + b.amount, 0),
      timestamp: new Date().toISOString()
    }
  })
  fastify.broadcastPublicNotification({ user_id, ...pub })

  fastify.broadcastToAdmins('recharge_resolved', { id: recharge_id, userId: user_id, userName: username, amount: Number(amount), status: 'completed' })
  fastify.broadcastToAdmins('user_updated', { user_id })

  return { status: 'success', user_id, username, amount }
}

// POST /commission-withdraw-accepted
export async function broadcastCommissionWithdrawAccepted(request, reply) {
  const fastify = request.server
  const { withdraw_id, user_id, amount, message, mm_message } = request.body

  const [[user]] = await fastify.mysql.query('SELECT username FROM users WHERE user_id = ?', [user_id])
  const username = user ? user.username : 'Unknown'
  const def = tBoth('notif_commission_withdraw_approved', { amount: amount.toLocaleString('en-US') })
  const texts = { ch: message || def.ch, my: mm_message || def.my }

  await fastify.mysql.query(`UPDATE commission_withdraw_requests SET status = 'completed' WHERE id = ?`, [withdraw_id])

  const [result] = await fastify.mysql.query(`
    INSERT INTO notifications (user_id, type, notification, created_at, is_seen, myanmar_notification)
    VALUES (?, 'commission_withdraw', ?, NOW(), 0, ?)
  `, [user_id, texts.ch, texts.my])
  const notificationId = result.insertId

  const pub = publicNotificationTexts('pub_commission_withdraw', { username, amount: amount.toLocaleString('en-US') })
  await fastify.mysql.query(`
    INSERT INTO public_notifications (user_id, message, myanmar_message, created_at) VALUES (?, ?, ?, NOW())
  `, [user_id, pub.message, pub.myanmar_message])

  const balance = await getUserBalance(fastify, user_id)

  await fastify.sendPrivateNotification(user_id, texts, { id: notificationId, notification_type: 'commission_withdraw' })
  if (balance !== null) {
    const verifiedRechargeAmount = await getUserVerifiedRechargeAmount(fastify, user_id)
    fastify.broadcastToUser(user_id, { type: 'balance_update', data: { balance, verified_recharge_amount: verifiedRechargeAmount } })
  }
  fastify.broadcastPublicNotification({ user_id, ...pub })

  fastify.broadcastToAdmins('commission_withdraw_resolved', { id: withdraw_id, userId: user_id, userName: username, amount: Number(amount), status: 'completed' })
  fastify.broadcastToAdmins('user_updated', { user_id })

  return { status: 'success', user_id, username, amount }
}

export const broadcastRechargeCancelled = legacyGuard(broadcastRechargeCancelled_legacy)
export const broadcastWithdrawCancelled = legacyGuard(broadcastWithdrawCancelled_legacy)
export const broadcastWithdrawAccepted = legacyGuard(broadcastWithdrawAccepted_legacy)
export const broadcastRechargeAccepted = legacyGuard(broadcastRechargeAccepted_legacy)

