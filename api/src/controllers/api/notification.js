import {markSystemRead} from '../../services/notificationReads.js'
'use strict'

import  { fetchPrivateNotifications, fetchSystemNotifications } from '../../plugins/helpers.js'
import { getUserLanguage } from '../../plugins/translations.js'

// GET /notifications/private/:user_id?limit=&unread_only=
export async function getPrivateNotifications(request, reply) {
  const fastify = request.server
  const { user_id } = request.params
  const limit = Number(request.query.limit) || 20
  const unreadOnly = request.query.unread_only === 'true' || request.query.unread_only === true
  if (!fastify.requireSelf(request, reply, user_id)) return

  const lang = await getUserLanguage(fastify.mysql, user_id)
  let notifications, unreadCount
  if (unreadOnly) {
    const [rows] = await fastify.mysql.query(`
      SELECT id, user_id, type, notification, created_at, is_seen, mode, myanmar_notification
      FROM notifications WHERE user_id = ? AND is_seen = 0 ORDER BY id DESC LIMIT ?
    `, [user_id, limit])
    notifications = rows.map(n => ({
      id: n.id, user_id: n.user_id, type: n.type,
      message: lang === 'my' && n.myanmar_notification ? n.myanmar_notification : n.notification,
      created_at: n.created_at ? n.created_at.toISOString() : null,
      read: Boolean(n.is_seen), mode: n.mode, myanmar_message: n.myanmar_notification
    }))
    const [[{ cnt }]] = await fastify.mysql.query(
      'SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ? AND is_seen = 0', [user_id]
    )
    unreadCount = cnt || 0
  } else {
    [notifications, unreadCount] = await fetchPrivateNotifications(fastify.mysql, user_id, limit, lang)
  }

  const [[{ cnt: total }]] = await fastify.mysql.query('SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ?', [user_id])
  return { notifications, unread_count: unreadCount, count: total || 0 }
}

// PUT /notifications/mark-seen/:notification_id
export async function markNotificationSeen(request, reply) {
  const fastify = request.server
  const { notification_id } = request.params
  await fastify.mysql.query(
    'UPDATE notifications SET is_seen = 1 WHERE id = ? AND user_id = ?',
    [notification_id, request.currentUser.user_id]
  )
  return { message: '通知已标记为已读' }
}

// PUT /notifications/mark-all-seen
export async function markAllNotificationsSeen(request, reply) {
  const fastify = request.server
  const [result] = await fastify.mysql.query(
    'UPDATE notifications SET is_seen = 1 WHERE user_id = ? AND is_seen = 0',
    [request.currentUser.user_id]
  )
  return { message: '全部通知已标记为已读', updated: result.affectedRows }
}

// GET /notifications/system/:user_id
export async function getSystemNotifications(request, reply) {
  const fastify = request.server
  const { user_id } = request.params
  const limit = Number(request.query.limit) || 20
  if (!fastify.requireSelf(request, reply, user_id)) return

  const [items, unreadCount] = await fetchSystemNotifications(fastify.mysql, user_id, limit)
  return { notifications: items, unread_count: unreadCount, count: items.length }
}

// PUT /notifications/system/mark-seen/:notification_id
export async function markSystemNotificationSeen(request, reply) {
  const fastify = request.server
  const { notification_id } = request.params
  await markSystemRead(fastify.mysql,request.currentUser.user_id,notification_id)
  return { message: '系统通知已标记为已读' }
}

// PUT /notifications/system/mark-all-seen/:user_id
export async function markAllSystemNotificationsSeen(request, reply) {
  const fastify = request.server
  const { user_id } = request.params
  if (!fastify.requireSelf(request, reply, user_id)) return

  const updated=await markSystemRead(fastify.mysql,user_id)
  return { message: '全部系统通知已标记为已读', updated }
}
