'use strict'
// Everything that decides "may this user request a withdraw right now?" (Tasks 05, 06).
import { syncUserTurnover, countUnsettledBets } from './turnover.js'
import { tBoth, pickText } from '../plugins/translations.js'
import {withdrawalWallet} from './withdrawalWallet.js'

export const MIN_WITHDRAW = 5000

// call on a connection that holds the user's row lock if you are inside a transaction
export async function evaluateGate(fastify, conn, userId) {
  const turnover = await syncUserTurnover(conn, userId)
  const wallet=await withdrawalWallet(conn,userId,turnover)
  const unsettled = await countUnsettledBets(conn, userId)
  const [[u]] = await conn.query('SELECT balance, withdraw_hold,account_restricted,access_ban FROM users WHERE user_id = ?', [userId])
  const [[pend]] = await conn.query(`SELECT id FROM withdraw_requests WHERE user_id = ? AND status = 'pending' LIMIT 1`, [userId])
  const payment = await fastify.paymentState(conn, 'withdraw')

  const reasons = [];if(u?.access_ban)reasons.push('account_banned');if(Number(u?.account_restricted))reasons.push('account_review')
  if (!payment.open) reasons.push('payment_closed')
  if (pend) reasons.push('pending_withdraw')
  // Stakes are already debited and funded from their original wallet bucket.
  // Pending results do not lock unrelated cleared cash or count as turnover.
  if (turnover.remaining > 0 && wallet.cleared < MIN_WITHDRAW)
    reasons.push(wallet.cleared>0?'cleared_below_minimum':'turnover_not_met')

  return {
    can_withdraw: reasons.length === 0,
    reasons,
    balance: Number(u?.balance) || 0,
    withdraw_hold: Number(u?.withdraw_hold) || 0,
    withdrawable_amount: wallet.cleared,
    restricted_amount: wallet.restricted,
    payment_open: payment.open,
    has_pending_withdraw: Boolean(pend),
    unsettled_bets: unsettled,
    has_qualifying_deposit: true, // legacy response field; a deposit is no longer mandatory
    turnover: { required: turnover.required, done: turnover.done, remaining: turnover.remaining, met: turnover.remaining <= 0 },
    pending_withdraw_id: pend ? pend.id : null
  }
}

const REASON_KEY = {
  account_banned:'account_access_banned',
  account_review:'account_review',
  payment_closed: 'withdraw_service_closed',
  pending_withdraw: 'withdraw_pending_exists',
  turnover_not_met: 'turnover_remaining',
  cleared_below_minimum: 'withdraw_cleared_below_minimum'
}

export function gateMessages(gate, lang) {
  const out = {}
  for (const code of gate.reasons) {
    const texts = tBoth(REASON_KEY[code], { remaining: Math.ceil(gate.turnover.remaining).toLocaleString('en-US'), amount:Math.floor(gate.withdrawable_amount).toLocaleString('en-US') })
    out[code] = { my: texts.my, ch: texts.ch, text: pickText(texts, lang) }
  }
  const turnoverTexts = gate.turnover.met
    ? tBoth('turnover_met')
    : tBoth('turnover_remaining', { remaining: Math.ceil(gate.turnover.remaining).toLocaleString('en-US') })
  out.turnover_status = { my: turnoverTexts.my, ch: turnoverTexts.ch, text: pickText(turnoverTexts, lang) }
  const availableTexts=tBoth('withdraw_available_limit',{amount:Math.floor(gate.withdrawable_amount).toLocaleString('en-US')})
  out.available_status={my:availableTexts.my,ch:availableTexts.ch,text:pickText(availableTexts,lang)}
  return out
}

