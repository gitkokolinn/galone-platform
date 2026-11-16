'use strict'
import { getTranslation } from '../../plugins/translations.js'
import { vipConfig } from '../../plugins/vip.js'

const fmt = n => Math.trunc(Number(n) || 0).toLocaleString('en-US')

// GET /cashback/:user_id — unclaimed cashback by day + claim history
export async function getCashback(request, reply) {
  const fastify = request.server
  const { user_id } = request.params
  if (!fastify.requireSelf(request, reply, user_id)) return
  const lang = request.currentUser.language === 'my' ? 'my' : 'ch'

  const [rows] = await fastify.mysql.query(`
    SELECT id, date, net_loss, cashback_amount, rate, vip_level, created_at
      FROM daily_cashback WHERE user_id = ? AND status = 'pending' ORDER BY date ASC
  `, [user_id])
  const unclaimed = rows.map(r => ({
    id: r.id, date: String(r.date instanceof Date ? r.date.toISOString().slice(0, 10) : r.date).slice(0, 10),
    net_loss: Number(r.net_loss), amount: Number(r.cashback_amount), rate: Number(r.rate), vip_level: r.vip_level
  }))
  const total = unclaimed.reduce((s, r) => s + r.amount, 0)

  const [claims] = await fastify.mysql.query(
    `SELECT id, total_amount, days_count, details, claimed_at FROM cashback_claims WHERE user_id = ? ORDER BY id DESC LIMIT 50`, [user_id])
  const history = claims.map(c => ({
    id: c.id, total_amount: Number(c.total_amount), days_count: c.days_count,
    days: safeJson(c.details), claimed_at: c.claimed_at ? c.claimed_at.toISOString() : null
  }))

  const [[u]] = await fastify.mysql.query('SELECT vip_level FROM users WHERE user_id = ?', [user_id])
  return {
    unclaimed, unclaimed_total: total, count: unclaimed.length, history,
    current_rate: vipConfig(u?.vip_level).cashback_rate,
    expires: false, // no expiry
    message: total > 0 ? getTranslation(lang, 'cashback_available', { total: fmt(total) }) : getTranslation(lang, 'cashback_none')
  }
}

function safeJson(v) { try { return JSON.parse(v) } catch { return [] } }

// POST /cashback/claim-all — one click, no confirm. Safe against double click / retry:
// the rows are locked and flipped pending → credited inside one transaction, so a second call finds nothing.
export async function claimAllCashback(request, reply) {
  const fastify = request.server
  const userId = request.currentUser.user_id
  const lang = request.currentUser.language === 'my' ? 'my' : 'ch'

  const conn = await fastify.mysql.getConnection()
  let total = 0, days = [], claimId, newBalance
  try {
    await conn.beginTransaction()
    await conn.query('SELECT user_id FROM users WHERE user_id = ? FOR UPDATE', [userId])
    const [rows] = await conn.query(
      `SELECT id, date, cashback_amount FROM daily_cashback WHERE user_id = ? AND status = 'pending' ORDER BY date FOR UPDATE`, [userId])
    if (!rows.length) {
      await conn.rollback()
      // nothing pending: either never had any, or it was just claimed (double click / retry)
      const [[recent]] = await fastify.mysql.query(
        `SELECT id FROM cashback_claims WHERE user_id = ? AND claimed_at > NOW() - INTERVAL 2 MINUTE LIMIT 1`, [userId])
      return {
        status: 'nothing_to_claim', claimed: false, total_claimed: 0,
        already_claimed: Boolean(recent),
        message: getTranslation(lang, recent ? 'cashback_already' : 'cashback_none')
      }
    }
    days = rows.map(r => ({ date: String(r.date instanceof Date ? r.date.toISOString().slice(0, 10) : r.date).slice(0, 10), amount: Number(r.cashback_amount) }))
    total = days.reduce((s, d) => s + d.amount, 0)

    const [c] = await conn.query(
      `INSERT INTO cashback_claims (user_id, total_amount, days_count, details, claimed_at) VALUES (?, ?, ?, ?, NOW())`,
      [userId, total, days.length, JSON.stringify(days)])
    claimId = c.insertId
    const [upd] = await conn.query(
      `UPDATE daily_cashback SET status = 'credited', claimed_at = NOW(), claim_id = ? WHERE user_id = ? AND status = 'pending'`, [claimId, userId])
    if (upd.affectedRows !== rows.length) throw new Error('cashback rows changed while claiming')

    // Cashback adds NO turnover requirement (the deposit turnover stays whatever it was)
    await conn.query('UPDATE users SET balance = balance + ? WHERE user_id = ?', [total, userId])
    const [[u]] = await conn.query('SELECT username, balance FROM users WHERE user_id = ?', [userId])
    newBalance = Number(u.balance)
    await conn.query(
      `INSERT INTO transactions (user_id, username, amount, turnover, method, type, ref_type, ref_id, created_at)
       VALUES (?, ?, ?, '0', 'cashback', 'cashback', 'cashback_claim', ?, NOW())`, [String(userId), u.username, total, claimId])
    await conn.commit()
  } catch (err) {
    await conn.rollback().catch(() => {})
    fastify.log.error(err, 'claim-all cashback failed')
    return reply.code(500).send({ detail: err.message })
  } finally {
    conn.release()
  }

  fastify.broadcastToUser(userId, { type: 'balance_update', data: { balance: newBalance } })
  fastify.broadcastToUser(userId, { type: 'cashback_claimed', data: { total, days: days.length } })
  return {
    status: 'success', claimed: true, total_claimed: total, days, claim_id: claimId, new_balance: newBalance,
    message: getTranslation(lang, 'cashback_claimed', { total: fmt(total) })
  }
}

