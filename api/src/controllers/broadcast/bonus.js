'use strict'
// controllers/broadcast/bonus.js — ESM

import { buildRoleWhere } from '../../plugins/broadcast-helpers.js'
import { tBoth } from '../../plugins/translations.js'

function validateRoleTarget(reply, role, target) {
  if (!['vip', 'user', 'all'].includes(role)) {
    reply.code(400).send({ detail: "role must be 'vip', 'user', or 'all'" })
    return false
  }
  if (!['agent', 'non_agent', 'all'].includes(target)) {
    reply.code(400).send({ detail: "target must be 'agent', 'non_agent', or 'all'" })
    return false
  }
  return true
}

// POST /send-bonus
export async function sendBonusToUser(request, reply) {
  const fastify = request.server
  const { user_id, amount, description } = request.body

  const [[user]] = await fastify.mysql.query('SELECT user_id, username FROM users WHERE user_id = ?', [user_id])
  if (!user) return reply.code(404).send({ detail: `User ${user_id} not found` })

  const [result] = await fastify.mysql.query(`
    INSERT INTO bonuses (user_id, amount, description, status, bonus_type, created_at)
    VALUES (?, ?, ?, 'pending', 'admin', NOW())
  `, [user_id, amount, description])
  const bonusId = result.insertId

  const bonusTexts = tBoth('notif_new_bonus', { amount: amount.toLocaleString('en-US'), description })
  await fastify.mysql.query(`
    INSERT INTO notifications (user_id, type, notification, myanmar_notification, created_at, is_seen)
    VALUES (?, 'bonus', ?, ?, NOW(), 0)
  `, [user_id, bonusTexts.ch, bonusTexts.my])

  fastify.broadcastToUser(user_id, {
    type: 'new_bonus', bonus_id: bonusId, amount, description,
    bonus_type: 'admin', timestamp: new Date().toISOString()
  })

  fastify.log.info(`Bonus #${bonusId} (${amount} MMK) sent to user ${user_id}`)
  return { status: 'success', bonus_id: bonusId, user_id, username: user.username, amount, description }
}

// POST /send-bonus-range
export async function sendBonusToRange(request, reply) {
  const fastify = request.server
  const { start_user_id, end_user_id, amount, description } = request.body
  if (start_user_id > end_user_id) {
    return reply.code(400).send({ detail: 'start_user_id must be ≤ end_user_id' })
  }

  const [users] = await fastify.mysql.query(
    'SELECT user_id, username FROM users WHERE user_id BETWEEN ? AND ? ORDER BY user_id',
    [start_user_id, end_user_id]
  )
  if (!users.length) return { status: 'success', message: '指定范围内未找到用户', users_count: 0 }

  const bonusRows = []
  for (const { user_id: uid, username } of users) {
    const [result] = await fastify.mysql.query(`
      INSERT INTO bonuses (user_id, amount, description, status, bonus_type, created_at)
      VALUES (?, ?, ?, 'pending', 'admin', NOW())
    `, [uid, amount, description])
    bonusRows.push({ uid, bonusId: result.insertId, username })

    const bonusTexts = tBoth('notif_new_bonus', { amount: amount.toLocaleString('en-US'), description })
    await fastify.mysql.query(`
      INSERT INTO notifications (user_id, type, notification, myanmar_notification, created_at, is_seen)
      VALUES (?, 'bonus', ?, ?, NOW(), 0)
    `, [uid, bonusTexts.ch, bonusTexts.my])
  }

  for (const { uid, bonusId } of bonusRows) {
    try {
      fastify.broadcastToUser(uid, {
        type: 'new_bonus', bonus_id: bonusId, amount, description,
        bonus_type: 'admin', timestamp: new Date().toISOString()
      })
    } catch (err) {
      fastify.log.warn(err, `Could not push bonus notification to user ${uid}`)
    }
  }

  fastify.log.info(`Bulk bonus (${amount} MMK) sent to ${bonusRows.length} users (range ${start_user_id}–${end_user_id})`)
  return {
    status: 'success', users_count: bonusRows.length, amount, description,
    start_user_id, end_user_id, bonus_ids: bonusRows.map(b => b.bonusId)
  }
}

// POST /send-bonus-by-role
export async function sendBonusByRole(request, reply) {
  const fastify = request.server
  const { amount, description, role = 'all', target = 'all' } = request.body
  const r = role.toLowerCase(), t = target.toLowerCase()
  if (!validateRoleTarget(reply, r, t)) return

  const whereClause = buildRoleWhere(r, t)
  const [users] = await fastify.mysql.query(`SELECT user_id, username FROM users WHERE ${whereClause} ORDER BY user_id`)
  if (!users.length) return { status: 'success', message: '没有用户符合角色/目标条件', users_count: 0 }

  const bonusRows = []
  for (const { user_id: uid } of users) {
    const [result] = await fastify.mysql.query(`
      INSERT INTO bonuses (user_id, amount, description, status, bonus_type, created_at)
      VALUES (?, ?, ?, 'pending', 'admin', NOW())
    `, [uid, amount, description])
    bonusRows.push({ uid, bonusId: result.insertId })

    const bonusTexts = tBoth('notif_new_bonus', { amount: amount.toLocaleString('en-US'), description })
    await fastify.mysql.query(`
      INSERT INTO notifications (user_id, type, notification, myanmar_notification, created_at, is_seen)
      VALUES (?, 'bonus', ?, ?, NOW(), 0)
    `, [uid, bonusTexts.ch, bonusTexts.my])
  }

  for (const { uid, bonusId } of bonusRows) {
    try {
      fastify.broadcastToUser(uid, {
        type: 'new_bonus', bonus_id: bonusId, amount, description,
        bonus_type: 'admin', timestamp: new Date().toISOString()
      })
    } catch (err) {
      fastify.log.warn(err, `Could not push bonus notification to user ${uid}`)
    }
  }

  fastify.log.info(`Role-based bonus (${amount} MMK, role=${r}, target=${t}) sent to ${bonusRows.length} users`)
  return {
    status: 'success', users_count: bonusRows.length, amount, description,
    role: r, target: t, bonus_ids: bonusRows.map(b => b.bonusId)
  }
}
