'use strict'
import { fetchDrawing } from '../../../plugins/helpers.js'

// GET /api/admin/dashboard
export async function getDashboardSnapshot(request, reply) {
  const fastify = request.server

  const drawing = await fetchDrawing(fastify.mysql)

  let onlineCount = 0
  for (const sockets of fastify.wsConnections.values()) onlineCount += sockets.size

  const [[rechargeAgg]] = await fastify.mysql.query(`
    SELECT COUNT(*) AS c, COALESCE(SUM(amount), 0) AS v
    FROM recharge_requests WHERE status = 'pending'
  `)
  const [[withdrawAgg]] = await fastify.mysql.query(`
    SELECT COUNT(*) AS c, COALESCE(SUM(amount), 0) AS v
    FROM withdraw_requests WHERE status = 'pending'
  `)

  // fraud_alerts doesn't exist yet in this codebase — see closing notes.
  // Guarded so the dashboard still loads before that table is added.
  let pendingFraud = 0
  try {
    const [[fraudAgg]] = await fastify.mysql.query(
      `SELECT COUNT(*) AS c FROM fraud_alerts WHERE resolved = 0`
    )
    pendingFraud = fraudAgg.c
  } catch (e) {
    fastify.log.warn('fraud_alerts table not found — returning 0 pending fraud alerts')
  }

  const todayStr = new Date().toISOString().slice(0, 10)
  const [[{ v: todayRecharge }]] = await fastify.mysql.query(`
    SELECT COALESCE(SUM(amount), 0) AS v FROM recharge_requests
    WHERE status = 'completed' AND DATE(updated_at) = ?
  `, [todayStr])
  const [[{ v: todayWithdraw }]] = await fastify.mysql.query(`
    SELECT COALESCE(SUM(amount), 0) AS v FROM withdraw_requests
    WHERE status = 'completed' AND DATE(updated_at) = ?
  `, [todayStr])

  return {
    online_count: onlineCount,
    drawing,
    pending_recharge: { count: rechargeAgg.c, amount: Number(rechargeAgg.v) },
    pending_withdraw: { count: withdrawAgg.c, amount: Number(withdrawAgg.v) },
    pending_fraud_count: pendingFraud,
    today: { recharge: Number(todayRecharge), withdraw: Number(todayWithdraw) }
  }
}

