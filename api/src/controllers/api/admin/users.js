'use strict'
import {
  fetchPendingWithdrawals, fetchWithdrawHistory,
  fetchPendingRecharges, fetchRechargeHistory,
  fetchUserBonuses, fetchPrivateNotifications, fetchRecentBets,
  createBonusForUser
} from '../../../plugins/helpers.js'
import { getPagination, paginated, logAdminAction } from './_shared.js'

// GET /api/admin/users
export async function listUsers(request, reply) {
  const fastify = request.server
  const { page, limit, offset } = getPagination(request, 10, 100)
  const { q, filter } = request.query

  const where = []
  const params = []

  if (q) {
    where.push('(username LIKE ? OR phone LIKE ? OR user_id = ?)')
    params.push(`%${q}%`, `%${q}%`, Number(q) || 0)
  }
  if (filter === 'agent') where.push('is_agent = 1')
  if (filter === 'frozen') where.push(`is_frozen = 'true'`)

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : ''

  const [[{ total }]] = await fastify.mysql.query(
    `SELECT COUNT(*) AS total FROM users ${whereSql}`, params
  )
  const [rows] = await fastify.mysql.query(`
    SELECT user_id, username, phone, balance, commisionBalance, is_agent, is_frozen, created_at
    FROM users ${whereSql}
    ORDER BY user_id DESC
    LIMIT ? OFFSET ?
  `, [...params, limit, offset])

  // const data = rows.map(u => ({
  //   id: u.user_id,
  //   name: u.username,
  //   phone: u.phone,
  //   balance: Number(u.balance) || 0,
  //   commissionBalance: Number(u.commisionBalance) || 0,
  //   isAgent: Boolean(u.is_agent),
  //   isFrozen: u.is_frozen === 'true',
  //   createdAt: u.created_at ? u.created_at.toISOString() : null
  // }))
  const data = rows.map(u => ({
  id: u.user_id,
  name: u.username,
  phone: u.phone,
  balance: Number(u.balance) || 0,
  commissionBalance: Number(u.commisionBalance) || 0,
  isAgent: Boolean(u.is_agent),
  isFrozen: u.is_frozen === 'true',
  isOnline: fastify.wsConnections.has(String(u.user_id)),   // ← add this line
  createdAt: u.created_at ? u.created_at.toISOString() : null
}))

  return paginated(data, total, page, limit)
}

// GET /api/admin/users/:id
export async function getUserDetail(request, reply) {
  const fastify = request.server
  const { id } = request.params

  const [rows] = await fastify.mysql.query(`
    SELECT user_id, username, phone, balance, commisionBalance, commision,
           inviter_id, second_inviter_id, is_agent, is_frozen, freeze_reason,
           verified_betting_amount, created_at
    FROM users WHERE user_id = ?
  `, [id])
  const u = rows[0]
  if (!u) return reply.code(404).send({ detail: 'User not found' })

  const [
    pendingRecharge, pendingWithdraw,
    rechargeHistory, withdrawHistory,
    bonusHistory, [notificationHistory], betHistory
  ] = await Promise.all([
    fetchPendingRecharges(fastify.mysql, id),
    fetchPendingWithdrawals(fastify.mysql, id),
    fetchRechargeHistory(fastify.mysql, id, 20),
    fetchWithdrawHistory(fastify.mysql, id, 20),
    fetchUserBonuses(fastify.mysql, id, 20),
    fetchPrivateNotifications(fastify.mysql, id, 20),
    fetchRecentBets(fastify.mysql, id, 20)
  ])

  return {
    id: u.user_id,
    name: u.username,
    phone: u.phone,
    balance: Number(u.balance) || 0,
    commissionBalance: Number(u.commisionBalance) || 0,
    allTimeCommission: Number(u.commision) || 0,
    isAgent: Boolean(u.is_agent),
    isFrozen: u.is_frozen === 'true',
    freezeReason: u.freeze_reason || null,
    verifiedBettingAmount: Number(u.verified_betting_amount) || 0,
    inviterId: u.inviter_id,
    secondInviterId: u.second_inviter_id,
    createdAt: u.created_at ? u.created_at.toISOString() : null,
    pendingRecharge,
    pendingWithdraw,
    rechargeHistory,
    withdrawHistory,
    bonusHistory,
    notificationHistory,
    betHistory: [...betHistory.one_bets, ...betHistory.two_bets]
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
  }
}

// PATCH /api/admin/users/:id
export async function updateUser(request, reply) {
  const fastify = request.server
  const { id } = request.params
  const { username, phone } = request.body

  const fields = []
  const params = []
  if (username !== undefined) { fields.push('username = ?'); params.push(username) }
  if (phone !== undefined) { fields.push('phone = ?'); params.push(phone) }

  if (!fields.length) return reply.code(400).send({ detail: 'No editable fields provided' })

  params.push(id)
  await fastify.mysql.query(`UPDATE users SET ${fields.join(', ')} WHERE user_id = ?`, params)

  await logAdminAction(fastify, request.currentAdmin.admin_id, 'update_user', 'user', id, { username, phone })
  fastify.broadcastToAdmins('user_updated', { user_id: Number(id) })
  return { success: true }
}

// DELETE /api/admin/users/:id
export async function deleteUser(request, reply) {
  const fastify = request.server
  const { id } = request.params

  try {
    await fastify.mysql.query('DELETE FROM users WHERE user_id = ?', [id])
  } catch (err) {
    // most likely a foreign-key constraint (bets/recharge/withdraw rows referencing this user) —
    // freezing is almost always the right move instead of a hard delete on a betting platform
    fastify.log.error(err, `Failed to delete user ${id}`)
    return reply.code(409).send({
      detail: 'This user has related records (bets, transactions, etc.) and cannot be deleted. Consider freezing the account instead.'
    })
  }

  await logAdminAction(fastify, request.currentAdmin.admin_id, 'delete_user', 'user', id)
  fastify.broadcastToAdmins('user_updated', { user_id: Number(id) })
  return { success: true }
}

// POST /api/admin/users/:id/freeze
export async function freezeUser(request, reply) {
  const fastify = request.server
  const { id } = request.params
  const { reason = null } = request.body || {}

  await fastify.mysql.query(
    `UPDATE users SET is_frozen = 'true', freeze_reason = ? WHERE user_id = ?`,
    [reason, id]
  )

  forceLogoutSockets(fastify, id)
  await logAdminAction(fastify, request.currentAdmin.admin_id, 'freeze_user', 'user', id, { reason })
  fastify.broadcastToAdmins('user_updated', { user_id: Number(id) })
  return { success: true }
}

// POST /api/admin/users/:id/unfreeze
export async function unfreezeUser(request, reply) {
  const fastify = request.server
  const { id } = request.params

  await fastify.mysql.query(
    `UPDATE users SET is_frozen = 'false', freeze_reason = NULL WHERE user_id = ?`,
    [id]
  )

  await logAdminAction(fastify, request.currentAdmin.admin_id, 'unfreeze_user', 'user', id)
  fastify.broadcastToAdmins('user_updated', { user_id: Number(id) })
  return { success: true }
}

// POST /api/admin/users/:id/force-logout
export async function forceLogout(request, reply) {
  const fastify = request.server
  const { id } = request.params

  await fastify.mysql.query('UPDATE users SET auth_version=auth_version+1 WHERE user_id=?',[id])
  const closed = forceLogoutSockets(fastify, id)

  await logAdminAction(fastify, request.currentAdmin.admin_id, 'force_logout', 'user', id, { sockets_closed: closed })
  return { success: true, sockets_closed: closed }
}

function forceLogoutSockets(fastify, userId) {
  const sockets = fastify.wsConnections.get(String(userId))
  if (!sockets) return 0
  let closed = 0
  for (const socket of sockets) {
    try {
      socket.send(JSON.stringify({ type: 'force_logout', reason: 'Session ended by admin' }))
      socket.close()
      closed++
    } catch (e) {
      fastify.log.error(e, `Failed to close socket for user ${userId}`)
    }
  }
  fastify.wsConnections.delete(String(userId))
  return closed
}

// POST /api/admin/users/:id/adjust-balance
export async function adjustBalance(request, reply) {
  const fastify = request.server
  const { id } = request.params
  const { amount, reason } = request.body

  if (!amount || Number(amount) === 0) {
    return reply.code(400).send({ detail: 'amount is required and must be non-zero' })
  }
  if (!reason) {
    return reply.code(400).send({ detail: 'reason is required for a manual balance adjustment' })
  }

  const conn = await fastify.mysql.getConnection()
  try {
    await conn.beginTransaction()

    const [[user]] = await conn.query('SELECT balance FROM users WHERE user_id = ? FOR UPDATE', [id])
    if (!user) { await conn.rollback(); return reply.code(404).send({ detail: 'User not found' }) }

    const newBalance = Number(user.balance) + Number(amount)
    if (newBalance < 0) {
      await conn.rollback()
      return reply.code(400).send({ detail: 'Adjustment would take balance below zero' })
    }

    await conn.query('UPDATE users SET balance = ? WHERE user_id = ?', [newBalance, id])
    await conn.query(
      `INSERT INTO transactions (user_id, type, amount, turnover, created_at)
       VALUES (?, 'admin_adjustment', ?, 0, NOW())`,
      [id, amount]
    )
    await conn.query(
      `INSERT INTO notifications (user_id, type, notification, myanmar_notification, created_at, is_seen)
       VALUES (?, 'admin_adjustment', ?, ?, NOW(), 0)`,
      [
        id,
        `Your balance was adjusted by ${Number(amount).toLocaleString('en-US')} MMK. Reason: ${reason}`,
        `သင့်လက်ကျန်ငွေကို ${Number(amount).toLocaleString('en-US')} MMK ချိန်ညှိလိုက်ပါသည်။ အကြောင်းအရင်း: ${reason}`
      ]
    )

    await conn.commit()

    fastify.broadcastToUser(id, { type: 'balance_update', data: { balance: newBalance } })
    await logAdminAction(fastify, request.currentAdmin.admin_id, 'adjust_balance', 'user', id, { amount, reason, new_balance: newBalance })
    fastify.broadcastToAdmins('user_updated', { user_id: Number(id) })

    return { success: true, new_balance: newBalance }
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
}

// POST /api/admin/users/:id/bonus
export async function sendBonus(request, reply) {
  const fastify = request.server
  const { id } = request.params
  const { amount, reason } = request.body

  if (!amount || Number(amount) <= 0) {
    return reply.code(400).send({ detail: 'amount must be a positive number' })
  }

  const bonusId = await createBonusForUser(fastify.mysql, id, amount, reason || 'Admin bonus', 'admin')

  fastify.broadcastToUser(id, {
    type: 'bonus_received',
    data: { amount: Number(amount), reason: reason || 'Admin bonus' }
  })

  await logAdminAction(fastify, request.currentAdmin.admin_id, 'send_bonus', 'user', id, { amount, reason, bonus_id: bonusId })
  return { success: true, bonus_id: bonusId }
}

// POST /api/admin/users/:id/notification
export async function sendNotification(request, reply) {
  const fastify = request.server
  const { id } = request.params
  const { title, message } = request.body

  if (!message) return reply.code(400).send({ detail: 'message is required' })

  const [result] = await fastify.mysql.query(
    `INSERT INTO notifications (user_id, type, notification, myanmar_notification, created_at, is_seen)
     VALUES (?, 'admin', ?, ?, NOW(), 0)`,
    [id, message, message]
  )

  fastify.broadcastToUser(id, {
    type: 'private_notification',
    data: { title: title || null, message }
  })

  await logAdminAction(fastify, request.currentAdmin.admin_id, 'send_notification', 'user', id, { title, message })
  return { success: true, notification_id: result.insertId }
}

