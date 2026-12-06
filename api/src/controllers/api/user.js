import {accessState} from '../../services/accountAccess.js';
import {publicPaymentState} from '../../plugins/payment-service.js'
'use strict'

import jwt from 'jsonwebtoken'
import { mmtDayBounds } from '../../lib/time.js'
import {
  fetchDrawing, fetchCurrentBets, fetchDrawingHistory, fetchRecentBets,
  fetchPendingWithdrawals, fetchWithdrawHistory, fetchPendingRecharges, fetchRechargeHistory,
  fetchPrivateNotifications, fetchPublicNotifications, fetchUserBonuses, fetchUnclaimedBonusCount,
  fetchSystemNotifications
} from '../../plugins/helpers.js'
import { LOGIN_SIGN_OPTIONS } from '../../plugins/auth.js'

const SECRET_KEY = process.env.JWT_SECRET

// GET /user/profile/:user_id
export async function getUserProfile(request, reply) {
  const fastify = request.server
  const { user_id } = request.params
  if (!fastify.requireSelf(request, reply, user_id)) return

  const day = mmtDayBounds()

  const [rows] = await fastify.mysql.query(`
    SELECT user_id, username, phone, balance, commisionBalance, commision,
           inviter_id, second_inviter_id, is_agent, role, created_at,
           verified_betting_amount, is_frozen, freeze_reason,account_restricted,account_review_version,access_ban,access_ban_version, vip_level, lifetime_deposit, withdraw_hold
    FROM users WHERE user_id = ?
  `, [user_id])
  const u = rows[0]
  if (!u) return reply.code(404).send({ detail: '用户不存在' })

  const [[{ v: todayDeposit }]] = await fastify.mysql.query(
    `SELECT COALESCE(SUM(amount),0) AS v FROM recharge_requests WHERE user_id=? AND status='completed' AND COALESCE(updated_at,created_at)>=? AND COALESCE(updated_at,created_at)<?`,
    [u.user_id, day.start, day.end]
  )
  const [[{ v: allDeposit }]] = await fastify.mysql.query(
    `SELECT COALESCE(SUM(amount),0) AS v FROM recharge_requests WHERE user_id=? AND status='completed'`, [u.user_id]
  )
  const [[{ v: todayWithdraw }]] = await fastify.mysql.query(
    `SELECT COALESCE(SUM(amount),0) AS v FROM withdraw_requests WHERE user_id=? AND status='completed' AND COALESCE(updated_at,created_at)>=? AND COALESCE(updated_at,created_at)<?`,
    [u.user_id, day.start, day.end]
  )
  const [[{ v: allWithdraw }]] = await fastify.mysql.query(
    `SELECT COALESCE(SUM(amount),0) AS v FROM withdraw_requests WHERE user_id=? AND status='completed'`, [u.user_id]
  )
  const [[{ v: todayBetAmount, c: todayBetCount }]] = await fastify.mysql.query(`
    SELECT COALESCE(SUM(amount),0) AS v, COUNT(*) AS c FROM (
      SELECT amount FROM requestone WHERE user_id=? AND created_at>=? AND created_at<?
      UNION ALL
      SELECT amount FROM requesttwo WHERE user_id=? AND created_at>=? AND created_at<?
    ) t
  `, [u.user_id, day.start, day.end, u.user_id, day.start, day.end])
  const [[{ v: allBetAmount, c: allBetCount }]] = await fastify.mysql.query(`
    SELECT COALESCE(SUM(amount),0) AS v, COUNT(*) AS c FROM (
      SELECT amount FROM requestone WHERE user_id=?
      UNION ALL
      SELECT amount FROM requesttwo WHERE user_id=?
    ) t
  `, [u.user_id, u.user_id])

  const [lastRechargeRows] = await fastify.mysql.query(`
    SELECT amount FROM recharge_requests WHERE user_id = ? AND status = 'completed'
    ORDER BY updated_at DESC LIMIT 1
  `, [u.user_id])
  const lastRechargeAmount = lastRechargeRows[0] ? Number(lastRechargeRows[0].amount) : 0

  let inviterUsername = null
  if (u.inviter_id) {
    const [[inv]] = await fastify.mysql.query('SELECT username FROM users WHERE user_id=?', [u.inviter_id])
    if (inv) inviterUsername = inv.username
  }
  let secondInviterUsername = null
  if (u.second_inviter_id) {
    const [[sinv]] = await fastify.mysql.query('SELECT username FROM users WHERE user_id=?', [u.second_inviter_id])
    if (sinv) secondInviterUsername = sinv.username
  }

  const [[{ c: directInvites }]] = await fastify.mysql.query('SELECT COUNT(*) AS c FROM users WHERE inviter_id=?', [u.user_id])
  const [[{ c: secondLevelInvites }]] = await fastify.mysql.query('SELECT COUNT(*) AS c FROM users WHERE second_inviter_id=?', [u.user_id])

  return {
    user_id: u.user_id, username: u.username, phone: u.phone,
    balance: Number(u.balance) || 0, commission_balance: Number(u.commisionBalance) || 0,
    all_time_commission: Number(u.commision) || 0, role: u.role || 'user',
    is_agent: Boolean(u.is_agent),
    created_at: u.created_at ? u.created_at.toISOString() : null,
    inviter_id: u.inviter_id, inviter_username: inviterUsername,
    second_inviter_id: u.second_inviter_id, second_inviter_username: secondInviterUsername,
    direct_invites: directInvites, second_level_invites: secondLevelInvites,
    activity_date: day.date, activity_timezone: 'Asia/Yangon',
    today_deposit: Number(todayDeposit), all_time_deposit: Number(allDeposit),
    today_withdraw: Number(todayWithdraw), all_time_withdraw: Number(allWithdraw),
    today_bet_amount: Number(todayBetAmount), today_bet_count: Number(todayBetCount),
    all_time_bet_amount: Number(allBetAmount), all_time_bet_count: Number(allBetCount),
    verified_betting_amount: Number(u.verified_betting_amount) || 0,
    last_recharge_amount: lastRechargeAmount,
    vip_level: Number(u.vip_level) || 1, lifetime_deposit: Number(u.lifetime_deposit) || 0,
    withdraw_hold: Number(u.withdraw_hold) || 0,
    access_ban:accessState(u),account_restricted:!!Number(u.account_restricted),account_review_version:Number(u.account_review_version||0),is_frozen: u.is_frozen === 'true', freeze_reason: u.freeze_reason
  }
}

// GET /user/:user_id
export async function getUser(request, reply) {
  const fastify = request.server
  const { user_id } = request.params
  if (!fastify.requireSelf(request, reply, user_id)) return

  const [rows] = await fastify.mysql.query(
    'SELECT user_id, username, balance, commisionBalance, is_frozen, freeze_reason,account_restricted,account_review_version,access_ban,access_ban_version FROM users WHERE user_id = ?',
    [user_id]
  )
  const u = rows[0]
  if (!u) return reply.code(404).send({ detail: '用户不存在' })

  return {
    user_id: u.user_id, username: u.username,
    balance: Number(u.balance) || 0, commission_balance: Number(u.commisionBalance) || 0,
    access_ban:accessState(u),account_restricted:!!Number(u.account_restricted),account_review_version:Number(u.account_review_version||0),is_frozen: u.is_frozen === 'true', freeze_reason: u.freeze_reason
  }
}

// GET /init/:user_id — full app-bootstrap payload, ported from Python's get_init_data
export async function getInitUser(request, reply) {
  const fastify = request.server
  const { user_id } = request.params
  if (!fastify.requireSelf(request, reply, user_id)) return

  const [userRows] = await fastify.mysql.query(`
    SELECT user_id, username, balance, commisionBalance, verified_betting_amount,
           verified_recharge_amount, is_frozen, freeze_reason,account_restricted,account_review_version,access_ban,access_ban_version, language, vip_level, lifetime_deposit, withdraw_hold
    FROM users WHERE user_id = ?
  `, [user_id])
  const u = userRows[0]
  if (!u) return reply.code(404).send({ detail: '用户不存在' })

  // is_frozen is stored as the string 'true'/'false', not a real boolean column
  const isFrozen = u.is_frozen === 'true'
  const freezeReason = u.freeze_reason || null

  if (isFrozen) {
    // frozen users get an early, minimal payload — no point querying bets/history/etc.
    // for an account that can't use them
    return {
      user: {
        user_id: u.user_id, username: u.username,
        balance: Number(u.balance) || 0, commission_balance: Number(u.commisionBalance) || 0,
        verified_betting_amount: Number(u.verified_betting_amount) || 0,
        verified_recharge_amount: Number(u.verified_recharge_amount) || 0,
        last_recharge_amount: 0, access_ban:accessState(u),is_frozen: true, freeze_reason: freezeReason
      },
      is_frozen: true, freeze_reason: freezeReason,
      drawing: null,
      current_bets: { drawing_id: null, bets: { one: [], two: [] }, total_bets: 0 },
      drawing_history: [], recent_bets: { one_bets: [], two_bets: [] },
      pending_withdrawals: [], withdraw_history: [],
      pending_recharges: [], recharge_history: [],
      private_notifications: [], unread_notification_count: 0,
      public_notifications: [], bonuses: [], unclaimed_bonus_count: 0,
      system_notifications: [], system_notifications_unread_count: 0
    }
  }

  const [lastRechargeRows] = await fastify.mysql.query(`
    SELECT amount FROM recharge_requests WHERE user_id = ? AND status = 'completed'
    ORDER BY updated_at DESC LIMIT 1
  `, [user_id])
  const lastRechargeAmount = lastRechargeRows[0] ? Number(lastRechargeRows[0].amount) : 0

  const drawing = await fetchDrawing(fastify.mysql)
  const drawingId = drawing ? drawing.id : null

  // run everything else in parallel — none of these queries depend on each other,
  // so there's no reason to await them one at a time like a waterfall
  const [
    currentBets, history, recentBets, pendingWithdrawals, withdrawHistory,
    pendingRecharges, rechargeHistory, [privateNotifications, unreadCount],
    publicNotifications, bonuses, unclaimedBonusCount, [systemNotifications, sysUnreadCount]
  ] = await Promise.all([
    drawingId
      ? fetchCurrentBets(fastify.mysql, drawingId, user_id)
      : Promise.resolve({ drawing_id: null, bets: { one: [], two: [] }, total_bets: 0 }),
    fetchDrawingHistory(fastify.mysql, 10),
    fetchRecentBets(fastify.mysql, user_id, 10),
    fetchPendingWithdrawals(fastify.mysql, user_id),
    fetchWithdrawHistory(fastify.mysql, user_id, 20),
    fetchPendingRecharges(fastify.mysql, user_id),
    fetchRechargeHistory(fastify.mysql, user_id, 20),
    fetchPrivateNotifications(fastify.mysql, user_id, 20, u.language === 'my' ? 'my' : 'ch'),
    fetchPublicNotifications(fastify.mysql, 20, u.language === 'my' ? 'my' : 'ch'),
    fetchUserBonuses(fastify.mysql, user_id, 20),
    fetchUnclaimedBonusCount(fastify.mysql, user_id),
    fetchSystemNotifications(fastify.mysql, user_id, 20)
  ])

  const payment = await fastify.paymentState()
  return {
    user: {
      user_id: u.user_id, username: u.username,
      balance: Number(u.balance) || 0, commission_balance: Number(u.commisionBalance) || 0,
      verified_betting_amount: Number(u.verified_betting_amount) || 0,
      verified_recharge_amount: Number(u.verified_recharge_amount) || 0,
      last_recharge_amount: lastRechargeAmount,access_ban:accessState(u),account_restricted:!!Number(u.account_restricted),account_review_version:Number(u.account_review_version||0), is_frozen: false, freeze_reason: null,
      vip_level: Number(u.vip_level) || 1, lifetime_deposit: Number(u.lifetime_deposit) || 0,
      withdraw_hold: Number(u.withdraw_hold) || 0
    },
    payment_open: payment.open, payment_status: publicPaymentState(payment), payment_services: publicPaymentState(payment).services,
    drawing, current_bets: currentBets, drawing_history: history, recent_bets: recentBets,
    pending_withdrawals: pendingWithdrawals, withdraw_history: withdrawHistory,
    pending_recharges: pendingRecharges, recharge_history: rechargeHistory,
    private_notifications: privateNotifications, unread_notification_count: unreadCount,
    public_notifications: publicNotifications, bonuses, unclaimed_bonus_count: unclaimedBonusCount,
    system_notifications: systemNotifications, system_notifications_unread_count: sysUnreadCount,
    is_frozen: false, freeze_reason: null
  }
}

// POST /user/change-language
export async function changeLanguage(request, reply) {
  const fastify = request.server
  const { language } = request.body
  if (!['ch', 'my'].includes(language)) {
    return reply.code(400).send({ detail: "Invalid language. Must be 'ch' or 'my'" })
  }

  await fastify.mysql.query('UPDATE users SET language = ? WHERE user_id = ?', [language, request.currentUser.user_id])
  // switch the user's open websockets too, so the activity feed changes language immediately
  fastify.setUserLanguage(request.currentUser.user_id, language)

  const newToken = jwt.sign(
    { user_id: request.currentUser.user_id, username: request.currentUser.username, language, auth_version: Number(request.currentUser.auth_version)||0 },
    SECRET_KEY,
    {...LOGIN_SIGN_OPTIONS}
  )

  return {
    success: true,
    message: language === 'ch' ? 'Language updated successfully' : 'ဘာသာစကား အောင်မြင်စွာ ပြောင်းလဲပြီး',
    language, token: newToken
  }
}
