import {commissionGate,commissionGateText} from '../../../services/commissionGate.js'
'use strict'
import { getPagination, paginated, logAdminAction } from './_shared.js'
import { completeWithdraw, cancelWithdraw } from '../../../services/money.js'

// GET /api/admin/withdraw
export async function listWithdraw(request, reply) {
  const fastify = request.server
  const { page, limit, offset } = getPagination(request, 10, 100)
  const status = request.query.status || 'pending'

  const [[{ total }]] = await fastify.mysql.query(
    `SELECT COUNT(*) AS total FROM withdraw_requests WHERE status = ?`, [status]
  )
  const [rows] = await fastify.mysql.query(`
    SELECT w.id, w.user_id, u.username, u.phone, w.amount, w.method,
           w.acc_name, w.acc_number, w.status, w.created_at, w.claimed_by, w.cancel_reason, w.hold_state
    FROM withdraw_requests w
    JOIN users u ON u.user_id = w.user_id
    WHERE w.status = ?
    ORDER BY w.created_at ASC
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
    status: r.status,
    claimedBy: r.claimed_by || null,
    cancelReason: r.cancel_reason || null,
    holdState: r.hold_state,
    createdAt: r.created_at ? r.created_at.toISOString() : null
  }))

  return paginated(data, total, page, limit)
}

// POST /api/admin/withdraw/:id/approve
// The requested amount was already moved into withdraw_hold when the user asked; completing finalizes that hold once.
export async function approveWithdraw(request, reply) {
  const fastify = request.server
  const { id } = request.params
  const r = await completeWithdraw(fastify, { id, actor: `admin#${request.currentAdmin.admin_id}`, requireVerified: false, checkClaim: false })
  if (r.result === 'not_found') return reply.code(404).send({ detail: 'Withdraw request not found' })
  if (r.result === 'already_processed') return reply.code(400).send({ detail: `Request already ${r.status || 'processed'}` })
  if (r.result === 'insufficient_balance') return reply.code(400).send({ detail: 'User no longer has sufficient balance for this withdrawal' })
  if (r.result !== 'completed') return reply.code(400).send({ detail: r.result })
  await logAdminAction(fastify, request.currentAdmin.admin_id, 'approve_withdraw', 'withdraw_request', id, { amount: r.amount })
  return { success: true }
}


// GET /api/admin/withdraw/recent
export async function recentSuccessfulWithdraws(request, reply) {
  const fastify = request.server

  const [rows] = await fastify.mysql.query(`
    SELECT
      w.id,
      w.user_id,
      u.username,
      u.phone,
      w.amount,
      w.method,
      w.acc_name,
      w.acc_number,
      w.status,
      w.created_at,
      w.updated_at
    FROM withdraw_requests w
    JOIN users u ON u.user_id = w.user_id
    WHERE w.status = 'completed'
    ORDER BY w.updated_at DESC, w.id DESC
    LIMIT 5
  `)

  return rows.map(w => ({
    id: w.id,
    userId: w.user_id,
    userName: w.username,
    phone: w.phone,
    amount: Number(w.amount),
    method: w.method,
    accName: w.acc_name,
    accNumber: w.acc_number,
    status: w.status,
    createdAt: w.created_at ? w.created_at.toISOString() : null,
    completedAt: w.updated_at ? w.updated_at.toISOString() : null
  }))
}


// POST /api/admin/withdraw/:id/reject → status 'cancelled', held money released once
export async function rejectWithdraw(request, reply) {
  const fastify = request.server
  const { id } = request.params
  const reason = String(request.body?.reason || '').trim()
  if (!reason) return reply.code(400).send({ detail: 'reason is required' })
  const r = await cancelWithdraw(fastify, { id, reason, actor: `admin#${request.currentAdmin.admin_id}`, checkClaim: false })
  if (r.result === 'not_found') return reply.code(404).send({ detail: 'Withdraw request not found' })
  if (r.result === 'already_processed') return reply.code(400).send({ detail: `Request already ${r.status || 'processed'}` })
  await logAdminAction(fastify, request.currentAdmin.admin_id, 'reject_withdraw', 'withdraw_request', id, { reason })
  return { success: true }
}

// GET /api/admin/withdraw/commission
export async function listCommissionWithdraw(request, reply) {
  const fastify = request.server
  const { page, limit, offset } = getPagination(request, 10, 100)
  const status = request.query.status || 'pending'

  const [[{ total }]] = await fastify.mysql.query(
    `SELECT COUNT(*) AS total FROM commission_withdraw_requests WHERE status = ?`, [status]
  )
  const [rows] = await fastify.mysql.query(`
    SELECT c.id, c.user_id, u.username, u.phone, c.amount, c.method,
           c.acc_name, c.acc_number, c.status, c.created_at,c.updated_at
    FROM commission_withdraw_requests c
    JOIN users u ON u.user_id = c.user_id
    WHERE c.status = ?
    ORDER BY ${status==='pending'?'c.created_at':'COALESCE(c.updated_at,c.created_at)'} ${status==='pending'?'ASC':'DESC'},c.id ${status==='pending'?'ASC':'DESC'}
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
    status: r.status,
    createdAt: r.created_at ? r.created_at.toISOString() : null,
    updatedAt:r.updated_at?r.updated_at.toISOString():null
  }))

  return paginated(data, total, page, limit)
}

// POST /api/admin/withdraw/commission/:id/approve
export async function approveCommissionWithdraw(request, reply) {
  const fastify = request.server
  const { id } = request.params

  const conn = await fastify.mysql.getConnection()
  try {
    await conn.beginTransaction()

    const [[req]] = await conn.query(
      `SELECT id, user_id, amount, status FROM commission_withdraw_requests WHERE id = ? FOR UPDATE`, [id]
    )
    if (!req) { await conn.rollback(); return reply.code(404).send({ detail: 'Commission withdraw request not found' }) }
    if (req.status !== 'pending') {
      await conn.rollback()
      return reply.code(400).send({ detail: `Request already ${req.status}` })
    }

    const [[user]] = await conn.query('SELECT commisionBalance FROM users WHERE user_id = ? FOR UPDATE', [req.user_id])
    const gate=await commissionGate(fastify,conn,req.user_id,{checkPending:false,checkPayment:false});
    if(gate){await conn.rollback();return reply.code(gate.status).send({code:gate.code,detail:['commission_unsettled','account_review'].includes(gate.code)?commissionGateText(gate.code):gate.code==='payment_closed'?'ငွေသွင်း/ငွေထုတ် ဝန်ဆောင်မှု ပိတ်ထားပါတယ်။':commissionGateText(gate.code)})}
    if (!user || Number(user.commisionBalance) < Number(req.amount)) {
      await conn.rollback()
      return reply.code(400).send({ detail: 'User no longer has sufficient commission balance' })
    }

    await conn.query(
      `UPDATE commission_withdraw_requests SET status = 'completed', updated_at = NOW() WHERE id = ?`, [id]
    )
    await conn.query('UPDATE users SET commisionBalance = commisionBalance - ? WHERE user_id = ?', [req.amount, req.user_id])

    await conn.commit()

    fastify.broadcastToUser(req.user_id, { type: 'commission_withdraw_approved', data: { id, amount: Number(req.amount) } })

    await logAdminAction(fastify, request.currentAdmin.admin_id, 'approve_commission_withdraw', 'commission_withdraw_request', id, { amount: req.amount, user_id: req.user_id })
    await fastify.emitAdminTx('commission_withdraw_resolved', { id: Number(id), userId: req.user_id, amount: Number(req.amount), status: 'completed' })
    fastify.broadcastToAdmins('user_updated', { user_id: req.user_id })
    return { success: true }
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
}

// POST /api/admin/withdraw/commission/:id/reject
export async function rejectCommissionWithdraw(request, reply) {
  const fastify = request.server
  const { id } = request.params
  const { reason = null } = request.body || {}

  const conn=await fastify.mysql.getConnection();let req;
  try{await conn.beginTransaction();[[req]]=await conn.query('SELECT id,user_id,amount,status FROM commission_withdraw_requests WHERE id=? FOR UPDATE',[id]);
    if(!req){await conn.rollback();return reply.code(404).send({detail:'Commission withdraw request not found'})}
    if(req.status!=='pending'){await conn.rollback();return reply.code(400).send({detail:`Request already ${req.status}`})}
    await conn.query("UPDATE commission_withdraw_requests SET status='declined',updated_at=NOW() WHERE id=? AND status='pending'",[id]);await conn.commit();
  }catch(error){await conn.rollback();throw error}finally{conn.release()}

  fastify.broadcastToUser(req.user_id, {
    type: 'commission_withdraw_rejected',
    data: { id, amount: Number(req.amount), reason }
  })

  await logAdminAction(fastify, request.currentAdmin.admin_id, 'reject_commission_withdraw', 'commission_withdraw_request', id, { reason, user_id: req.user_id })
  await fastify.emitAdminTx('commission_withdraw_resolved', { id: Number(id), userId: req.user_id, amount: Number(req.amount), status: 'rejected' })
  return { success: true }
}


export async function getCommissionWithdraw(request,reply){
 const id=Number(request.params.id);if(!Number.isSafeInteger(id)||id<1)return reply.code(400).send({detail:'တောင်းဆိုချက်အမှတ် မမှန်ပါ။'});
 const[[r]]=await request.server.mysql.query('SELECT c.*,u.username,u.phone FROM commission_withdraw_requests c JOIN users u ON u.user_id=c.user_id WHERE c.id=?',[id]);
 if(!r)return reply.code(404).send({detail:'တောင်းဆိုချက်ကို ရှာမတွေ့ပါ။'});
 return{id:r.id,userId:r.user_id,userName:r.username,phone:r.phone,amount:Number(r.amount),method:r.method,accName:r.acc_name,accNumber:r.acc_number,status:r.status,createdAt:r.created_at?.toISOString(),updatedAt:r.updated_at?.toISOString()||null};
}
