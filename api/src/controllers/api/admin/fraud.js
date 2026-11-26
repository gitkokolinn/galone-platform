import {changeAccountFreeze} from '../../../services/accountFreeze.js';
'use strict'
import { getPagination, paginated, logAdminAction } from './_shared.js'

// `fraud_alerts` table: see sql/001_admin_panel.sql.
// Rows are written by checkAndReportFraud() in plugins/helpers.js (register / recharge / withdraw).

// mysql2 hands a JSON column back already parsed (array), while a TEXT/VARCHAR column comes back as a string
function parseIds(value) {
  if (Array.isArray(value)) return value
  if (typeof value === 'string' && value) {
    try {
      const parsed = JSON.parse(value)
      return Array.isArray(parsed) ? parsed : []
    } catch { return [] }
  }
  return []
}

// GET /api/admin/fraud
export async function listFraud(request, reply) {
  const fastify = request.server
  const { page, limit, offset } = getPagination(request, 10, 100)
  const resolved = request.query.resolved === 'true' ? 1 : 0 // default: unresolved only

  const [[{ total }]] = await fastify.mysql.query(
    `SELECT COUNT(*) AS total FROM fraud_alerts WHERE resolved = ?`, [resolved]
  )
  const [rows] = await fastify.mysql.query(`
    SELECT f.id, f.user_id, u.username, f.event_type, f.flag, f.related_user_ids,
           f.resolved, f.created_at, f.risk_type, f.reason, f.evidence, f.related_refs,
           f.review_status, f.reviewed_at, f.reviewed_by
    FROM fraud_alerts f
    JOIN users u ON u.user_id = f.user_id
    WHERE f.resolved = ?
    ORDER BY f.created_at DESC
    LIMIT ? OFFSET ?
  `, [resolved, limit, offset])

  const relatedIds = [...new Set(rows.flatMap(r => parseIds(r.related_user_ids)))]
  let relatedUsersById = {}
  if (relatedIds.length) {
    const [relatedRows] = await fastify.mysql.query(
      `SELECT user_id, username FROM users WHERE user_id IN (?)`, [relatedIds]
    )
    relatedUsersById = Object.fromEntries(relatedRows.map(u => [u.user_id, u.username]))
  }

  const data = rows.map(r => ({
    id: r.id,
    userId: r.user_id,
    userName: r.username,
    eventType: r.event_type,
    flag: r.flag,
    relatedAccounts: parseIds(r.related_user_ids).map(uid => ({
      id: uid, name: relatedUsersById[uid] || `#${uid}`
    })),
    resolved: Boolean(r.resolved),
    riskType: r.risk_type, reason: r.reason, evidence: r.evidence, relatedRefs: r.related_refs,
    reviewStatus: r.review_status, reviewedAt: r.reviewed_at ? r.reviewed_at.toISOString() : null, reviewedBy: r.reviewed_by,
    createdAt: r.created_at ? r.created_at.toISOString() : null
  }))

  return paginated(data, total, page, limit)
}

// POST /api/admin/fraud/:id/resolve
export async function resolveFraud(request, reply) {
  const fastify = request.server
  const { id } = request.params

  const [result] = await fastify.mysql.query(`
    UPDATE fraud_alerts SET resolved = 1, resolved_at = NOW(), resolved_by_admin_id = ?
    WHERE id = ? AND resolved = 0
  `, [request.currentAdmin.admin_id, id])

  if (result.affectedRows === 0) {
    return reply.code(400).send({ detail: 'Alert not found or already resolved' })
  }

  await logAdminAction(fastify, request.currentAdmin.admin_id, 'resolve_fraud', 'fraud_alert', id)
  await emitFraudResolved(fastify, id)
  return { success: true }
}

// POST /api/admin/fraud/:id/freeze-user
export async function freezeUserFromFraud(request, reply) {
  const fastify = request.server
  const { id } = request.params
  const { reason } = request.body || {}

  const [[alert]] = await fastify.mysql.query(
    'SELECT id, user_id, flag FROM fraud_alerts WHERE id = ?', [id]
  )
  if (!alert) return reply.code(404).send({ detail: 'Alert not found' })

  const freezeReason = reason || `Frozen from fraud alert: ${alert.flag}`

  await changeAccountFreeze(fastify, alert.user_id, true, freezeReason, 'owner#'+request.currentAdmin.admin_id)
  await fastify.mysql.query(`
    UPDATE fraud_alerts SET resolved = 1, resolved_at = NOW(), resolved_by_admin_id = ?
    WHERE id = ?
  `, [request.currentAdmin.admin_id, id])

  const sockets = fastify.wsConnections.get(String(alert.user_id))
  if (sockets) {
    for (const socket of sockets) {
      try { socket.close() } catch (e) { /* noop */ }
    }
    fastify.wsConnections.delete(String(alert.user_id))
  }

  await logAdminAction(fastify, request.currentAdmin.admin_id, 'freeze_user_from_fraud', 'user', alert.user_id, { fraud_alert_id: id, reason: freezeReason })
  await emitFraudResolved(fastify, id)
  fastify.broadcastToAdmins('user_updated', { user_id: alert.user_id })
  return { success: true }
}

async function emitFraudResolved(fastify, id) {
  try {
    const [[row]] = await fastify.mysql.query(`
      SELECT f.id, f.user_id, f.flag, u.username
      FROM fraud_alerts f LEFT JOIN users u ON u.user_id = f.user_id
      WHERE f.id = ?
    `, [id])
    if (row) {
      fastify.broadcastToAdmins('fraud_resolved', {
        id: row.id, userId: row.user_id, userName: row.username || null, flag: row.flag
      })
    }
  } catch (err) {
    fastify.log.error(err, 'Failed to emit fraud_resolved')
  }
}

