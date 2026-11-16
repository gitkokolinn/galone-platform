'use strict'
import { getPagination, paginated, logAdminAction } from './_shared.js'
import { approveDeposit, cancelDeposit, approveDepositEdit } from '../../../services/money.js'

// GET /api/admin/recharge
export async function listRecharge(request, reply) {
  const fastify = request.server
  const { page, limit, offset } = getPagination(request, 10, 100)
  const status = request.query.status || 'pending'

  const [[{ total }]] = await fastify.mysql.query(
    `SELECT COUNT(*) AS total FROM recharge_requests WHERE status = ?`, [status]
  )
  const [rows] = await fastify.mysql.query(`
    SELECT r.id, r.user_id, u.username, u.phone, r.amount, r.method,
           r.acc_name, r.acc_number, r.transaction_number, r.status, r.created_at,
           r.original_amount, r.pending_edit_amount, r.cancel_reason, r.processing_by, r.bonus_amount
    FROM recharge_requests r
    JOIN users u ON u.user_id = r.user_id
    WHERE r.status = ?
    ORDER BY r.created_at ASC
    LIMIT ? OFFSET ?
  `, [status, limit, offset])

  const data = rows.map(r => ({
    id: r.id,
    userId: r.user_id,
    userName: r.username,
    phone: r.phone,
    amount: Number(r.amount),
    method: r.method,
    accName: r.acc_name,
    accNumber: r.acc_number,
    transactionNumber: r.transaction_number,
    status: r.status,
    originalAmount: r.original_amount != null ? Number(r.original_amount) : Number(r.amount),
    pendingEditAmount: r.pending_edit_amount != null ? Number(r.pending_edit_amount) : null,
    cancelReason: r.cancel_reason || null,
    processingBy: r.processing_by || null,
    bonusAmount: Number(r.bonus_amount) || 0,
    createdAt: r.created_at ? r.created_at.toISOString() : null
  }))

  return paginated(data, total, page, limit)
}

// POST /api/admin/recharge/:id/approve   (admin panel — same logic as Telegram: credit, VIP, daily bonus, turnover, notifications)
export async function approveRecharge(request, reply) {
  const fastify = request.server
  const { id } = request.params
  const adminName = `admin#${request.currentAdmin.admin_id}`
  const r = await approveDeposit(fastify, { id, replyAmount: null, actor: adminName })
  if (r.result === 'not_found') return reply.code(404).send({ detail: 'Recharge request not found' })
  if (r.result === 'already_processed') return reply.code(400).send({ detail: `Request already ${r.status || 'processed'}` })
  if (r.result === 'supervisor_required') return reply.code(409).send({ detail: 'A deposit amount edit is waiting for supervisor approval', code: 'supervisor_required' })
  if (!r.ok || r.result !== 'completed') return reply.code(400).send({ detail: r.result })
  await logAdminAction(fastify, request.currentAdmin.admin_id, 'approve_recharge', 'recharge_request', id, { amount: r.amount, user_id: r.user_id, bonus: r.bonus.amount })
  return { success: true, amount: r.amount, bonus: r.bonus, vip: r.vip }
}

// POST /api/admin/recharge/:id/supervisor-approve   (super_admin only) body: { deny?: boolean }
export async function supervisorApproveRecharge(request, reply) {
  const fastify = request.server
  const { id } = request.params
  const deny = Boolean(request.body?.deny)
  const r = await approveDepositEdit(fastify, { id, supervisor: `admin#${request.currentAdmin.admin_id}`, deny })
  if (r.result === 'not_found') return reply.code(404).send({ detail: 'Recharge request not found' })
  if (r.result === 'no_pending_edit') return reply.code(400).send({ detail: 'No amount edit is waiting for approval' })
  if (r.result === 'already_processed') return reply.code(400).send({ detail: 'Request already processed' })
  await logAdminAction(fastify, request.currentAdmin.admin_id, deny ? 'deny_deposit_edit' : 'approve_deposit_edit', 'recharge_request', id, { amount: r.request_amount })
  return { success: true, result: r.result, request_amount: r.request_amount }
}

export async function recentSuccessfulRecharges(request, reply) {
  const fastify = request.server

  const [rows] = await fastify.mysql.query(`
    SELECT
      r.id,
      r.user_id,
      u.username,
      u.phone,
      r.amount,
      r.method,
      r.acc_name,
      r.acc_number,
      r.transaction_number,
      r.status,
      r.created_at,
      r.updated_at
    FROM recharge_requests r
    JOIN users u ON u.user_id = r.user_id
    WHERE r.status = 'completed'
    ORDER BY r.updated_at DESC, r.id DESC
    LIMIT 50
  `)

  return rows.map(r => ({
    id: r.id,
    userId: r.user_id,
    userName: r.username,
    phone: r.phone,
    amount: Number(r.amount),
    method: r.method,
    accName: r.acc_name,
    accNumber: r.acc_number,
    transactionNumber: r.transaction_number,
    status: r.status,
    createdAt: r.created_at ? r.created_at.toISOString() : null,
    completedAt: r.updated_at ? r.updated_at.toISOString() : null
  }))
}

// POST /api/admin/recharge/:id/reject  → status becomes 'cancelled'
export async function rejectRecharge(request, reply) {
  const fastify = request.server
  const { id } = request.params
  const reason = String(request.body?.reason || '').trim()
  if (!reason) return reply.code(400).send({ detail: 'reason is required' })
  const r = await cancelDeposit(fastify, { id, reason, actor: `admin#${request.currentAdmin.admin_id}` })
  if (r.result === 'not_found') return reply.code(404).send({ detail: 'Recharge request not found' })
  if (r.result === 'already_processed') return reply.code(400).send({ detail: `Request already ${r.status || 'processed'}` })
  await logAdminAction(fastify, request.currentAdmin.admin_id, 'reject_recharge', 'recharge_request', id, { reason })
  return { success: true }
}

