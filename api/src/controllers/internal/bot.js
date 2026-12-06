'use strict'
// Internal API for the Telegram bot. The bot does the chatting; THIS backend owns every money rule.
// Business outcomes (mismatch, already done, supervisor needed …) are HTTP 200 with { ok, result, staff_message }
// so the bot can simply show staff_message. HTTP 4xx = malformed request, 401 = bad key.

import crypto from 'node:crypto'
import {
  approveDeposit, editDeposit, approveDepositEdit, cancelDeposit,
  claimWithdraw, releaseWithdrawClaim, verifyWithdrawAmount, completeWithdraw, cancelWithdraw
} from '../../services/money.js'
import { reviewRisk, raiseRisk } from '../../services/risk.js'
import { STAFF } from '../../services/staffTexts.js'

export async function botAuth(request, reply) {
  const expected = process.env.STAFF_API_KEY || process.env.BOT_API_KEY || ''
  if (!expected) return reply.code(503).send({ detail: 'BOT_API_KEY is not configured on the server' })
  const given = String(request.headers['x-bot-key'] || '')
  const a = Buffer.from(given), b = Buffer.from(expected)
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return reply.code(401).send({ detail: 'Unauthorized' })
}

const actorOf = body => body?.actor ?? body?.staff ?? 'telegram-staff'
const idOf = request => Number(request.params.id)
function bad(reply, detail) { return reply.code(400).send({ ok: false, detail }) }

function supervisorIds() {
  return String(process.env.SUPERVISOR_TELEGRAM_IDS || '').split(',').map(s => s.trim()).filter(Boolean)
}

// ── lookup: reply-to message → request ───────────────────────────────
// GET /internal/requests/lookup?type=deposit|withdraw&chat_id=..&message_id=..   or   ?type=..&id=..
export async function lookupRequest(request, reply) {
  const fastify = request.server
  const { type, chat_id, message_id, id } = request.query
  const table = type === 'deposit' ? 'recharge_requests' : type === 'withdraw' ? 'withdraw_requests' : null
  if (!table) return bad(reply, "type must be 'deposit' or 'withdraw'")
  let row
  if (id) {
    ;[[row]] = await fastify.mysql.query(`SELECT * FROM ${table} WHERE id = ?`, [id])
  } else if (chat_id && message_id) {
    ;[[row]] = await fastify.mysql.query(`SELECT * FROM ${table} WHERE tg_chat_id = ? AND tg_message_id = ?`, [chat_id, message_id])
  } else return bad(reply, 'id, or chat_id + message_id, is required')
  if (!row) return { ok: true, found: false }
  return { ok: true, found: true, request: shape(type, row) }
}

function shape(type, r) {
  const base = {
    type, id: r.id, user_id: r.user_id, status: r.status, amount: Number(r.amount),
    method: r.method, acc_name: r.acc_name, acc_number: r.acc_number,
    processing_by: r.processing_by, created_at: r.created_at ? r.created_at.toISOString() : null,
    cancel_reason: r.cancel_reason
  }
  if (type === 'deposit') {
    return { ...base, original_amount: Number(r.original_amount ?? r.amount),
      pending_edit_amount: r.pending_edit_amount != null ? Number(r.pending_edit_amount) : null,
      transaction_number: r.transaction_number, bonus_amount: Number(r.bonus_amount) || 0 }
  }
  return { ...base, claimed_by: r.claimed_by, amount_verified: Boolean(r.amount_verified_at), hold_state: r.hold_state,transfer_reference_last5:r.transfer_reference_last5||null }
}

// ── deposit ──────────────────────────────────────────────────────────
// body: { amount, actor }   ← staff replied "+20000"
export async function depositApprove(request, reply) {
  const amount = Number(request.body?.amount)
  if (!Number.isFinite(amount) || amount <= 0) return bad(reply, 'amount is required')
  return approveDeposit(request.server, { id: idOf(request), replyAmount: Math.trunc(amount), actor: actorOf(request.body) })
}
// body: { amount, reason?, actor }   ← staff replied "edit 19000"
export async function depositEdit(request, reply) {
  return editDeposit(request.server, { id: idOf(request), newAmount: request.body?.amount, reason: request.body?.reason, actor: actorOf(request.body) })
}
// body: { supervisor_telegram_id, supervisor_name?, deny? }
export async function depositSupervisorApprove(request, reply) {
  const tid = String(request.body?.supervisor_telegram_id || '')
  if (!(request.staffGroupAdmin === true && /^\d+$/.test(tid)) && !supervisorIds().includes(tid)) return { ok: true, result: 'not_supervisor', staff_message: STAFF.notSupervisor }
  return approveDepositEdit(request.server, {
    id: idOf(request), deny: Boolean(request.body?.deny),
    supervisor: { telegram_id: tid, name: request.body?.supervisor_name }
  })
}
// body: { reason, actor }
export async function depositCancel(request, reply) {
  return cancelDeposit(request.server, { id: idOf(request), reason: request.body?.reason, actor: actorOf(request.body) })
}

// ── withdraw ─────────────────────────────────────────────────────────
export async function withdrawClaim(request) {
  return claimWithdraw(request.server, { id: idOf(request), actor: actorOf(request.body) })
}
export async function withdrawReleaseClaim(request) {
  return releaseWithdrawClaim(request.server, { id: idOf(request), actor: actorOf(request.body), force: Boolean(request.body?.force) })
}
// body: { amount, actor }  ← "-50000" reply. Returns result 'amount_ok' + the [Confirm][Cancel] prompt, or 'amount_mismatch'.
export async function withdrawVerifyAmount(request, reply) {
  const amount = Number(request.body?.amount)
  if (!Number.isFinite(amount) || amount <= 0) return bad(reply, 'amount is required')
  return verifyWithdrawAmount(request.server, { id: idOf(request), amount: Math.trunc(amount), actor: actorOf(request.body) })
}
// [Confirm] button
export async function withdrawComplete(request) {
  return completeWithdraw(request.server, { id: idOf(request), actor: actorOf(request.body), requireVerified: true,transferReference:request.body?.transfer_reference })
}
// body: { reason }  — reply "reject <reason>" → prepare (confirm prompt); [Confirm] → cancel
export async function withdrawRejectPrepare(request) {
  const reason = String(request.body?.reason || '').trim()
  if (!reason) return { ok: false, result: 'reason_required', staff_message: STAFF.rejectNoReason }
  const claim = await claimWithdraw(request.server, { id: idOf(request), actor: actorOf(request.body) })
  if (claim.result !== 'claimed') return claim
  return { ok: true, result: 'reject_confirm', reason, staff_message: STAFF.rejectConfirm(idOf(request), reason), buttons: ['Confirm', 'Cancel'] }
}
export async function withdrawCancel(request) {
  return cancelWithdraw(request.server, { id: idOf(request), reason: request.body?.reason, actor: actorOf(request.body) })
}

// ── payment service ──────────────────────────────────────────────────
export async function paymentStatus(request) {
  const s = await request.server.paymentState()
  return { ok: true, ...s }
}
export async function paymentSet(request) {
  const mode = request.params.mode // on | off | auto
  const map = { on: 'open', off: 'closed', auto: 'auto' }
  if (!map[mode]) return { ok: false, detail: 'mode must be on, off or auto' }
  const s = await request.server.setPaymentOverride(map[mode], actorOf(request.body))
  return { ok: true, ...s, staff_message: s.open ? STAFF.paymentOpen : STAFF.paymentClosed }
}

// ── risk ─────────────────────────────────────────────────────────────
// body: { reviewer, status: 'reviewed' | 'dismissed' }   ← inline button callback risk:<status>:<id>
export async function riskReview(request, reply) {
  return reply.code(410).send({ok:false,result:'dashboard_required',staff_message:'နောက်ဆုံးတွေ့ရှိချက်ကို Dashboard တွင် ဖွင့်ပြီး စစ်ဆေးမှတ်စုနှင့်အတူ သတ်မှတ်ပေးပါ။'})
}
// the bot can report its own risk events too. body: { user_id, risk_type, reason, refs, evidence, event_key }
export async function riskAlert(request, reply) {
  const b = request.body || {}
  if (!b.user_id || !b.risk_type || !b.reason || !b.event_key) return bad(reply, 'user_id, risk_type, reason, event_key are required')
  const r = await raiseRisk(request.server, null, {
    userId: b.user_id, eventType: b.event_type || 'other', riskType: b.risk_type, reason: b.reason,
    refs: b.refs || '', evidence: b.evidence || '', relatedUserIds: b.related_user_ids || [], eventKey: `bot:${b.event_key}`
  })
  return { ok: true, ...r }
}

// last 10 deposits / withdraws of a user (for the inline buttons on the withdraw message)
export async function userHistory(request, reply) {
  const fastify = request.server
  const { id } = request.params
  const type = request.query.type === 'withdraw' ? 'withdraw_requests' : 'recharge_requests'
  const [rows] = await fastify.mysql.query(
    `SELECT id, amount, method, status, cancel_reason, created_at FROM ${type} WHERE user_id = ? ORDER BY id DESC LIMIT 10`, [id])
  return { ok: true, items: rows.map(r => ({ ...r, amount: Number(r.amount), created_at: r.created_at ? r.created_at.toISOString() : null })) }
}

