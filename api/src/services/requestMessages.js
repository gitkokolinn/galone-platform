'use strict'
// Keeps the ORIGINAL staff Telegram message of a deposit/withdraw request up to date
// (status, original vs edited amount, edit history, supervisor state, who claimed it).
// The base text is stored when the request is posted (tg_base_text); only the status block is rebuilt.

import { tgSend, tgEdit, GROUPS, esc } from './telegram.js'
import { formatMmt, fmtKs } from '../lib/time.js'

const TABLE = { deposit: 'recharge_requests', withdraw: 'withdraw_requests' }

export function withdrawKeyboard(userId) {
  return {
    inline_keyboard: [
      [{ text: 'နောက်ဆုံးငွေသွင်း ၁၀ခု', callback_data: `last_deposits:${userId}` }],
      [{ text: 'နောက်ဆုံးငွေထုတ် ၁၀ခု', callback_data: `last_withdraws:${userId}` }]
    ]
  }
}

// posts the request message to the staff group and remembers chat/message id so replies can be mapped back
export async function postRequestMessage(fastify, type, id, userId, baseText) {
  const chat = type === 'deposit' ? GROUPS.RECHARGE : GROUPS.WITHDRAW
  const initial = baseText + '\n\n' + statusBlock({ status: 'pending', amount: null })
  const sent = await tgSend(chat, initial, { keyboard: type === 'withdraw' ? withdrawKeyboard(userId) : null })
  await fastify.mysql.query(
    `UPDATE ${TABLE[type]} SET tg_base_text = ?, tg_chat_id = ?, tg_message_id = ? WHERE id = ?`,
    [baseText, sent.ok ? sent.chat_id : null, sent.ok ? sent.message_id : null, id]
  )
  return sent
}

function statusBlock(r, edits = []) {
  if (r.status === 'completed') return `✅ <b>အခြေအနေ: ပြီးစီး</b>${r.completed_by ? ` — ${esc(r.completed_by)}` : ''}`
  if (r.status === 'cancelled') return `❌ <b>အခြေအနေ: ပယ်ချ</b>${r.cancel_reason ? `\nအကြောင်းပြချက်: ${esc(r.cancel_reason)}` : ''}`
  const lines = ['⏳ <b>အခြေအနေ: စောင့်ဆိုင်းနေသည်</b>']
  if (r.processing_by) lines.push(`🛠 ကိုင်တွယ်နေသူ: ${esc(r.processing_by)}`)
  return lines.join('\n')
}

export async function refreshRequestMessage(fastify, type, id) {
  const [[r]] = await fastify.mysql.query(`SELECT * FROM ${TABLE[type]} WHERE id = ?`, [id])
  if (!r || !r.tg_chat_id || !r.tg_message_id || !r.tg_base_text) return
  const lines = [r.tg_base_text, '']

  if (type === 'deposit') {
    const original = Number(r.original_amount ?? r.amount)
    const current = Number(r.amount)
    lines.push(`💵 မူလတောင်းဆိုမှု: <b>${fmtKs(original)} Ks</b>`)
    if (current !== original) lines.push(`✏️ ပြင်ထားသောပမာဏ: <b>${fmtKs(current)} Ks</b>`)
    if (r.pending_edit_amount != null) lines.push(`🔒 Supervisor ခွင့်ပြုချက်စောင့်နေသည်: <b>${fmtKs(r.pending_edit_amount)} Ks</b>`)
    if (r.status === 'completed' && Number(r.bonus_amount) > 0) lines.push(`🎁 VIP Bonus: <b>${fmtKs(r.bonus_amount)} Ks</b>`)
    const [edits] = await fastify.mysql.query(
      `SELECT old_amount, new_amount, reason, edited_by, needs_supervisor, status, supervisor_approved_by, created_at
         FROM request_amount_edits WHERE request_id = ? ORDER BY id`, [id])
    if (edits.length) {
      lines.push('', '📜 <b>Edit History</b>')
      edits.forEach((e, i) => {
        const sup = e.needs_supervisor
          ? ` | Supervisor: ${e.status === 'applied' ? `✔ ${esc(e.supervisor_approved_by || '')}` : e.status === 'denied' ? '✖ ငြင်းပယ်' : e.status === 'superseded' ? '— အစားထိုး' : '⏳ စောင့်နေ'}`
          : ' | Supervisor: မလို'
        lines.push(`${i + 1}. ${fmtKs(e.old_amount)} → ${fmtKs(e.new_amount)} | ${esc(e.reason || '-')} | ${esc(e.edited_by || '-')} | ${formatMmt(new Date(e.created_at))}${sup}`)
      })
    }
    lines.push('')
  } else {
    if (r.claimed_by) lines.push(`🔒 Claim: ${esc(r.claimed_by)}`)
    if (r.amount_verified_at) lines.push('☑️ ပမာဏ စစ်ပြီး — Confirm စောင့်နေသည်')
    lines.push('')
  }
  lines.push(statusBlock(r))

  await tgEdit(r.tg_chat_id, r.tg_message_id, lines.join('\n'),
    type === 'withdraw' && r.status === 'pending' ? withdrawKeyboard(r.user_id) : null)
}

