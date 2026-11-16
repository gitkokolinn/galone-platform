'use strict'
import { getPagination, paginated } from './_shared.js'

// Cashback is now generated daily at 12:00 Myanmar time into `daily_cashback` (status 'pending' = unclaimed by the user,
// 'credited' = claimed). Users claim it themselves with "Claim All", so there is nothing left for an admin to "mark paid".

// GET /api/admin/cashback?status=pending|credited
export async function listCashback(request, reply) {
  const fastify = request.server
  const { page, limit, offset } = getPagination(request, 10, 100)
  const status = request.query.status // omit = all
  const where = status ? 'WHERE c.status = ?' : ''
  const params = status ? [status] : []

  const [[{ total }]] = await fastify.mysql.query(`SELECT COUNT(*) AS total FROM daily_cashback c ${where}`, params)
  const [rows] = await fastify.mysql.query(`
    SELECT c.id, c.user_id, u.username, c.date, c.total_bet_amount, c.total_win_amount, c.net_loss, c.promo_excluded,
           c.rate, c.vip_level, c.cashback_amount, c.status, c.created_at, c.claimed_at
      FROM daily_cashback c JOIN users u ON u.user_id = c.user_id
      ${where} ORDER BY c.date DESC, c.id DESC LIMIT ? OFFSET ?
  `, [...params, limit, offset])

  const data = rows.map(r => ({
    id: r.id, userId: r.user_id, userName: r.username,
    periodDate: String(r.date instanceof Date ? r.date.toISOString().slice(0, 10) : r.date).slice(0, 10),
    turnover: Number(r.total_bet_amount), totalWin: Number(r.total_win_amount),
    netLoss: Number(r.net_loss), promoExcluded: Number(r.promo_excluded), rate: Number(r.rate), vipLevel: r.vip_level,
    amount: Number(r.cashback_amount),
    status: r.status === 'credited' ? 'paid' : 'pending', // kept for the old panel: paid = claimed by the user
    claimedAt: r.claimed_at ? r.claimed_at.toISOString() : null,
    createdAt: r.created_at ? r.created_at.toISOString() : null
  }))
  return paginated(data, total, page, limit)
}

// POST /api/admin/cashback/:id/mark-paid — retired: the user claims their own cashback
export async function markCashbackPaid(request, reply) {
  return reply.code(410).send({ detail: 'Cashback is claimed by the user ("Claim All"). Admins no longer mark it paid.' })
}

