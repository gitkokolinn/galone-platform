'use strict'
// controllers/broadcast/notification.js — ESM

import { buildRoleWhere }  from '../../plugins/broadcast-helpers.js'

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

export async function broadcastPublicNoti(request, reply) {
  const fastify = request.server
  const { user_id, message, myanmar_message } = request.body
  fastify.broadcastPublicNotification({ user_id, message, myanmar_message })
  return { status: 'success' }
}

// POST /system-notification/user
export async function sendSystemNotificationToUser(request, reply) {
  const fastify = request.server
  const { user_id, title, message, notification_type = 'info' } = request.body

  const [[user]] = await fastify.mysql.query('SELECT username FROM users WHERE user_id = ?', [user_id])
  if (!user) return reply.code(404).send({ detail: `User ${user_id} not found` })

  const [sysResult] = await fastify.mysql.query(`
    INSERT INTO system_notifications (user_id, title, message, notification_type, created_at, is_seen)
    VALUES (?, ?, ?, ?, NOW(), 0)
  `, [user_id, title, message, notification_type])
  const notifId = sysResult.insertId

  const [privResult] = await fastify.mysql.query(`
    INSERT INTO notifications (user_id, type, notification, mode, created_at, is_seen)
    VALUES (?, 'system', ?, ?, NOW(), 0)
  `, [user_id, message, title]) // title doubles as "mode", matches Python exactly
  const notificationId = privResult.insertId

  fastify.broadcastToUser(user_id, {
    type: 'system_notification', id: notifId, title, message,
    notification_type, timestamp: new Date().toISOString()
  })
  fastify.broadcastToUser(user_id, {
    type: 'private_notification', id: notificationId, user_id, message,
    mode: title, timestamp: new Date().toISOString()
  })
  fastify.broadcastToAll({
    type: 'system_notification', id: notifId, title, message,
    notification_type, timestamp: new Date().toISOString()
  })

  fastify.log.info(`System notification sent to user ${user_id}: ${title}`)
  return { status: 'success', notification_id: notifId, user_id, title }
}

// POST /system-notification/range
export async function sendSystemNotificationToRange(request, reply) {
  const fastify = request.server
  const { start_user_id, end_user_id, title, message, notification_type = 'info' } = request.body
  if (start_user_id > end_user_id) {
    return reply.code(400).send({ detail: 'start_user_id must be ≤ end_user_id' })
  }

  const [users] = await fastify.mysql.query(
    'SELECT user_id FROM users WHERE user_id BETWEEN ? AND ? ORDER BY user_id',
    [start_user_id, end_user_id]
  )
  if (!users.length) return { status: 'success', message: '范围内未找到用户', users_count: 0 }

  const notifIds = []
  for (const { user_id: uid } of users) {
    const [sysResult] = await fastify.mysql.query(`
      INSERT INTO system_notifications (user_id, title, message, notification_type, created_at, is_seen)
      VALUES (?, ?, ?, ?, NOW(), 0)
    `, [uid, title, message, notification_type])

    const [privResult] = await fastify.mysql.query(`
      INSERT INTO notifications (user_id, type, notification, mode, created_at, is_seen)
      VALUES (?, 'system', ?, ?, NOW(), 0)
    `, [uid, message, title])

    notifIds.push({ uid, notifId: sysResult.insertId, notificationId: privResult.insertId })
  }

  for (const { uid, notifId, notificationId } of notifIds) {
    try {
      fastify.broadcastToUser(uid, {
        type: 'system_notification', id: notifId, title, message,
        notification_type, timestamp: new Date().toISOString()
      })
      fastify.broadcastToUser(uid, {
        type: 'private_notification', id: notificationId, user_id: uid, message,
        mode: title, timestamp: new Date().toISOString()
      })
    } catch (err) {
      fastify.log.warn(err, `Could not push system notification to user ${uid}`)
    }
  }

  fastify.broadcastToAll({ type: 'system_notification', title, message, notification_type, timestamp: new Date().toISOString() })

  fastify.log.info(`System notification '${title}' sent to ${notifIds.length} users (range ${start_user_id}–${end_user_id})`)
  return { status: 'success', users_count: notifIds.length, start_user_id, end_user_id, title }
}

// POST /system-notification/broadcast — user_id = NULL row, means "everyone"
export async function sendSystemNotificationBroadcast(request, reply) {
  const fastify = request.server
  const { title, message, notification_type = 'info' } = request.body

  const [sysResult] = await fastify.mysql.query(`
    INSERT INTO system_notifications (user_id, title, message, notification_type, created_at, is_seen)
    VALUES (NULL, ?, ?, ?, NOW(), 0)
  `, [title, message, notification_type])
  const notifId = sysResult.insertId

  const [allUsers] = await fastify.mysql.query('SELECT user_id FROM users ORDER BY user_id')

  const notificationIds = []
  for (const { user_id: uid } of allUsers) {
    const [privResult] = await fastify.mysql.query(`
      INSERT INTO notifications (user_id, type, notification, mode, created_at, is_seen)
      VALUES (?, 'system', ?, ?, NOW(), 0)
    `, [uid, message, title])
    notificationIds.push({ uid, notificationId: privResult.insertId })
  }

  fastify.broadcastToAll({
    type: 'system_notification', id: notifId, title, message,
    notification_type, timestamp: new Date().toISOString()
  })

  for (const { uid, notificationId } of notificationIds) {
    try {
      fastify.broadcastToUser(uid, {
        type: 'private_notification', id: notificationId, user_id: uid, message,
        mode: title, timestamp: new Date().toISOString()
      })
    } catch (err) {
      fastify.log.warn(err, `Could not push private notification to user ${uid}`)
    }
  }

  fastify.log.info(`Broadcast system notification '${title}' (id=${notifId})`)
  return { status: 'success', notification_id: notifId, title, message }
}

// POST /system-notification/by-role
export async function sendSystemNotificationByRole(request, reply) {
  const fastify = request.server
  const { title, message, notification_type = 'info', role = 'all', target = 'all' } = request.body
  const r = role.toLowerCase(), t = target.toLowerCase()
  if (!validateRoleTarget(reply, r, t)) return

  const whereClause = buildRoleWhere(r, t)
  const [users] = await fastify.mysql.query(`SELECT user_id FROM users WHERE ${whereClause} ORDER BY user_id`)
  if (!users.length) return { status: 'success', message: '没有用户符合角色/目标条件', users_count: 0 }

  const notifIds = []
  for (const { user_id: uid } of users) {
    const [sysResult] = await fastify.mysql.query(`
      INSERT INTO system_notifications (user_id, title, message, notification_type, created_at, is_seen)
      VALUES (?, ?, ?, ?, NOW(), 0)
    `, [uid, title, message, notification_type])

    const [privResult] = await fastify.mysql.query(`
      INSERT INTO notifications (user_id, type, notification, mode, created_at, is_seen)
      VALUES (?, 'system', ?, ?, NOW(), 0)
    `, [uid, message, title])

    notifIds.push({ uid, notifId: sysResult.insertId, notificationId: privResult.insertId })
  }

  for (const { uid, notifId, notificationId } of notifIds) {
    try {
      fastify.broadcastToUser(uid, {
        type: 'system_notification', id: notifId, title, message,
        notification_type, timestamp: new Date().toISOString()
      })
      fastify.broadcastToUser(uid, {
        type: 'private_notification', id: notificationId, user_id: uid, message,
        mode: title, timestamp: new Date().toISOString()
      })
    } catch (err) {
      fastify.log.warn(err, `Could not push system notification to user ${uid}`)
    }
  }

  fastify.broadcastToAll({ type: 'system_notification', title, message, notification_type, timestamp: new Date().toISOString() })

  fastify.log.info(`Role-based system notification '${title}' (role=${r}, target=${t}) sent to ${notifIds.length} users`)
  return { status: 'success', users_count: notifIds.length, role: r, target: t, title }
}
