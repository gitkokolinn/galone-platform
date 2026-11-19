'use strict'
// Risk alerts (Task 12). Alerts go to the Owner/Admin risk Telegram group with [Reviewed] [Dismissed].
// Rules this file keeps:
//  • a shared KPay/WavePay account is NOT fraud by itself → alert only, never block / freeze / cancel a bonus
//  • an alert never says "fraud confirmed" — status line is always "needs review (not confirmed)"
//  • one alert per EVENT (event_key is UNIQUE) — retries / duplicate bot calls never re-send it
//  • the buttons only write review_status + time. They never touch a user account or a balance.

import { tgSend, tgEdit, CHATS, esc } from './telegram.js'

const RISK_LABELS = {
  shared_ip: 'Multi-Account / Shared IP',
  shared_payment_account: 'Shared Payment Account',
  duplicate_transaction_id: 'Duplicate Transaction ID',
  bonus_abuse_pattern: 'Bonus Abuse Pattern',
  irregular_amount_edit: 'Irregular Deposit Amount Edit',
  irregular_request: 'Irregular Deposit/Withdraw'
}

export function riskKeyboard(alertId) {
  return {
    inline_keyboard: [[
      { text: 'Reviewed', callback_data: `risk:reviewed:${alertId}` },
      { text: 'Dismissed', callback_data: `risk:dismissed:${alertId}` }
    ]]
  }
}

function buildText({ userId, riskType, reason, refs, evidence, reviewLine = null }) {
  const lines = [
    '⚠️ <b>ဂလုံးဂလုံး Risk Alert</b>',
    `User ID: ${esc(userId)}`,
    `အမျိုးအစား: ${esc(RISK_LABELS[riskType] || riskType)}`,
    `အကြောင်းပြချက်: ${esc(reason)}`,
    `သက်ဆိုင်ရာ Request / Account: ${esc(refs || '—')}`,
    `တွေ့ရှိချက်: ${esc(evidence || '—')}`,
    'အခြေအနေ: စစ်ဆေးရန်လိုအပ် (အတည်မပြုရသေး)'
  ]
  if (reviewLine) lines.push('', reviewLine)
  return lines.join('\n')
}

/**
 * Creates (once) and sends one risk alert.
 * @returns {Promise<{created:boolean, id?:number}>}
 */
export async function raiseRisk(fastify, db, {
  userId, username = null, eventType = 'other', riskType, reason, refs = '', evidence = '',
  relatedUserIds = [], eventKey
}) {
  const conn = db || fastify.mysql
  const flag = `${RISK_LABELS[riskType] || riskType}: ${reason}`.slice(0, 250)
  const [r] = await conn.query(`
    INSERT IGNORE INTO fraud_alerts
      (user_id, event_type, flag, related_user_ids, resolved, created_at,
       event_key, risk_type, reason, evidence, related_refs, review_status)
    VALUES (?, ?, ?, ?, 0, NOW(), ?, ?, ?, ?, ?, 'open')
  `, [userId, eventType, flag, JSON.stringify(relatedUserIds), String(eventKey).slice(0, 190),
      riskType, String(reason).slice(0, 500), evidence, String(refs).slice(0, 500)])
  if (r.affectedRows === 0) return { created: false }

  const alertId = r.insertId
  if (fastify?.broadcastToAdmins) {
    fastify.broadcastToAdmins('fraud_created', {
      id: alertId, userId, userName: username, eventType, flag, relatedUserIds
    })
  }
  const sent = await tgSend(CHATS.RISK, buildText({ userId, riskType, reason, refs, evidence }), { keyboard: riskKeyboard(alertId) })
  if (sent.ok) {
    await conn.query('UPDATE fraud_alerts SET tg_chat_id = ?, tg_message_id = ? WHERE id = ?', [sent.chat_id, sent.message_id, alertId])
  }
  return { created: true, id: alertId }
}

// [Reviewed] / [Dismissed]. First press wins; pressing again changes nothing.
export async function reviewRisk(fastify, alertId, status, reviewer) {
  if (!['reviewed', 'dismissed'].includes(status)) return { ok: false, result: 'bad_status' }
  const [r] = await fastify.mysql.query(`
    UPDATE fraud_alerts SET review_status = ?, reviewed_at = NOW(), reviewed_by = ?
     WHERE id = ? AND review_status = 'open'
  `, [status, String(reviewer || 'staff').slice(0, 100), alertId])

  const [[row]] = await fastify.mysql.query('SELECT * FROM fraud_alerts WHERE id = ?', [alertId])
  if (!row) return { ok: false, result: 'not_found' }
  if (r.affectedRows === 0) {
    return { ok: true, result: 'already_reviewed', review_status: row.review_status,
      staff_message: row.review_status === 'reviewed'
        ? '✅ ဒီ Risk Alert ကို စစ်ဆေးပြီးအဖြစ် မှတ်သားထားပါပြီ။'
        : 'ℹ️ ဒီ Risk Alert ကို ပယ်ထားပြီး မှတ်တမ်းသိမ်းထားပါပြီ။' }
  }

  const message = status === 'reviewed'
    ? '✅ ဒီ Risk Alert ကို စစ်ဆေးပြီးအဖြစ် မှတ်သားထားပါပြီ။'
    : 'ℹ️ ဒီ Risk Alert ကို ပယ်ထားပြီး မှတ်တမ်းသိမ်းထားပါပြီ။'

  // remove the buttons and show who/when on the original message
  if (row.tg_chat_id && row.tg_message_id) {
    const line = `${status === 'reviewed' ? '✅ Reviewed' : 'ℹ️ Dismissed'} — ${esc(reviewer || 'staff')}`
    tgEdit(row.tg_chat_id, row.tg_message_id,
      buildText({ userId: row.user_id, riskType: row.risk_type, reason: row.reason || row.flag,
        refs: row.related_refs, evidence: row.evidence, reviewLine: line })
    ).catch(() => {})
  }
  fastify.broadcastToAdmins?.('fraud_reviewed', { id: alertId, review_status: status })
  return { ok: true, result: status, review_status: status, staff_message: message }
}

// ── automatic checks ──────────────────────────────────────────────────────
// Called fire-and-forget from register / deposit / withdraw. `requestId` makes the alert specific to ONE event.
export async function checkAndReportFraud(conn, { userId, username, ipAddress, eventType, phoneNumber = null, method = null, requestId = null }, fastify = null) {
  const scope = requestId ? `${eventType}#${requestId}` : `${eventType}@user${userId}`

  if (ipAddress) {
    const bareIp = String(ipAddress).split(' ')[0]
    if (bareIp) {
      const [ipMatches] = await conn.query(
        `SELECT user_id, username FROM users
          WHERE (ip_address = ? OR ip_address LIKE CONCAT(?, ' %')) AND user_id != ? LIMIT 10`,
        [bareIp, bareIp, userId]
      )
      if (ipMatches.length) {
        const ids = ipMatches.map(m => m.user_id)
        await raiseRisk(fastify, conn, {
          userId, username, eventType: eventType === 'register' ? 'register' : eventType,
          riskType: 'shared_ip',
          reason: `Same IP address as ${ids.length} other account(s)`,
          refs: `${requestId ? `${eventType} #${requestId}; ` : ''}Users: ${ids.join(', ')}`,
          evidence: `IP ${bareIp} also used by: ${ipMatches.map(m => `${m.user_id} (${m.username})`).join(', ')}`,
          relatedUserIds: ids,
          eventKey: `shared_ip:${scope}:${bareIp}:${[...ids].sort().join(',')}`
        })
      }
    }
  }

  if (phoneNumber && (eventType === 'recharge' || eventType === 'withdraw')) {
    const table = eventType === 'recharge' ? 'recharge_requests' : 'withdraw_requests'
    const [matches] = await conn.query(`
      SELECT DISTINCT u.user_id, u.username FROM ${table} r
        JOIN users u ON r.user_id = u.user_id
       WHERE r.acc_number = ? AND r.user_id != ? LIMIT 10
    `, [phoneNumber, userId])
    if (matches.length) {
      const ids = matches.map(m => m.user_id)
      await raiseRisk(fastify, conn, {
        userId, username, eventType,
        riskType: 'shared_payment_account',
        reason: `${method || 'Payment'} account ${phoneNumber} is also used by ${ids.length} other user(s) — allowed, flagged for review only`,
        refs: `${eventType === 'recharge' ? 'Deposit' : 'Withdraw'} #${requestId ?? '?'}; Account ${phoneNumber}; Users: ${ids.join(', ')}`,
        evidence: matches.map(m => `${m.user_id} (${m.username})`).join(', '),
        relatedUserIds: ids,
        eventKey: `shared_acct:${scope}:${phoneNumber}:${[...ids].sort().join(',')}`
      })
    }
  }
}

// After a deposit bonus was paid: do other users with the SAME payment account also collect daily bonuses?
// Alert only. Each user's bonus is judged on its own and is never touched.
export async function checkBonusAbuse(fastify, { userId, username, requestId, accNumber, bonusDate }) {
  if (!accNumber) return
  const [rows] = await fastify.mysql.query(`
    SELECT DISTINCT d.user_id FROM daily_deposit_bonus d
      JOIN recharge_requests r ON r.user_id = d.user_id AND r.acc_number = ? AND r.status = 'completed'
     WHERE d.bonus_date >= DATE_SUB(?, INTERVAL 2 DAY) AND d.user_id != ?
     LIMIT 10
  `, [accNumber, bonusDate, userId])
  if (!rows.length) return
  const ids = rows.map(r => r.user_id)
  await raiseRisk(fastify, null, {
    userId, username, eventType: 'bonus', riskType: 'bonus_abuse_pattern',
    reason: `Payment account ${accNumber} was used by ${ids.length + 1} users who all received the daily first-deposit bonus in the last 3 days — no action taken`,
    refs: `Deposit #${requestId}; Account ${accNumber}; Users: ${ids.join(', ')}`,
    evidence: `Each user's bonus was paid normally. Pattern only; not confirmed.`,
    relatedUserIds: ids, eventKey: `bonus_abuse:deposit#${requestId}`
  })
}

