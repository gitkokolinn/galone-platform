'use strict'
// Everything that decides "may this user request a withdraw right now?" (Tasks 05, 06).
import { syncUserTurnover, countUnsettledBets } from './turnover.js'
import { tBoth, pickText } from '../plugins/translations.js'

export const MIN_WITHDRAW = 5000
// Owner-approved: at least one completed deposit of 5,000 or more.
export const MIN_DEPOSIT_FOR_WITHDRAW = Number(process.env.MIN_DEPOSIT_FOR_WITHDRAW ?? 5000)

// call on a connection that holds the user's row lock if you are inside a transaction
export async function evaluateGate(fastify, conn, userId) {
  const turnover = await syncUserTurnover(conn, userId)
  const unsettled = await countUnsettledBets(conn, userId)
  const [[u]] = await conn.query('SELECT balance, withdraw_hold FROM users WHERE user_id = ?', [userId])
  const [[pend]] = await conn.query(`SELECT id FROM withdraw_requests WHERE user_id = ? AND status = 'pending' LIMIT 1`, [userId])
  let hasQualifyingDeposit = true
  if (MIN_DEPOSIT_FOR_WITHDRAW > 0) {
    const [[q]] = await conn.query(
      `SELECT 1 AS ok FROM recharge_requests WHERE user_id = ? AND status = 'completed' AND amount >= ? LIMIT 1`,
      [userId, MIN_DEPOSIT_FOR_WITHDRAW])
    hasQualifyingDeposit = Boolean(q)
  }
  const payment = await fastify.paymentState(conn, 'withdraw')

  const reasons = []
  if (!payment.open) reasons.push('payment_closed')
  if (pend) reasons.push('pending_withdraw')
  if (unsettled > 0) reasons.push('bet_unsettled')
  if (turnover.remaining > 0) reasons.push('turnover_not_met')
  if (!hasQualifyingDeposit) reasons.push('no_qualifying_deposit')

  return {
    can_withdraw: reasons.length === 0,
    reasons,
    balance: Number(u?.balance) || 0,
    withdraw_hold: Number(u?.withdraw_hold) || 0,
    payment_open: payment.open,
    has_pending_withdraw: Boolean(pend),
    unsettled_bets: unsettled,
    has_qualifying_deposit: hasQualifyingDeposit,
    turnover: { required: turnover.required, done: turnover.done, remaining: turnover.remaining, met: turnover.remaining <= 0 },
    pending_withdraw_id: pend ? pend.id : null
  }
}

const REASON_KEY = {
  payment_closed: 'withdraw_service_closed',
  pending_withdraw: 'withdraw_pending_exists',
  bet_unsettled: 'bet_unsettled',
  turnover_not_met: 'turnover_remaining',
  no_qualifying_deposit: 'min_deposit_for_withdraw'
}

export function gateMessages(gate, lang) {
  const out = {}
  for (const code of gate.reasons) {
    const texts = tBoth(REASON_KEY[code], { remaining: Math.ceil(gate.turnover.remaining).toLocaleString('en-US') })
    out[code] = { my: texts.my, ch: texts.ch, text: pickText(texts, lang) }
  }
  const turnoverTexts = gate.turnover.met
    ? tBoth('turnover_met')
    : tBoth('turnover_remaining', { remaining: Math.ceil(gate.turnover.remaining).toLocaleString('en-US') })
  out.turnover_status = { my: turnoverTexts.my, ch: turnoverTexts.ch, text: pickText(turnoverTexts, lang) }
  return out
}

