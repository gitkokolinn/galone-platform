'use strict'
// One place that tells a user about something: in-app (notifications table + websocket) + web push.
// Used for: Submitted / Completed / Rejected, VIP bonus, VIP upgrade. (No "Processing" notification, ever.)

import webpush from 'web-push'
import {shouldDeliverNotification} from './notificationPolicy.js'
import '../controllers/api/push.js' // side effect: configures VAPID details when VAPID_PUBLIC_KEY is set
import { tBoth, getTranslation, getUserLanguage, pickText } from '../plugins/translations.js'

async function pushToUser(fastify, userId, title, body, data = {}) {
  if (process.env.GALONE_TESTING === 'true') return 0
  if (!process.env.VAPID_PUBLIC_KEY) return 0
  let sent = 0
  try {
    const [subs] = await fastify.mysql.query(
      'SELECT id, endpoint, subscription_keys FROM push_subscriptions WHERE user_id = ?', [userId]
    )
    for (const sub of subs) {
      try {
        const keys = typeof sub.subscription_keys === 'string' ? JSON.parse(sub.subscription_keys) : sub.subscription_keys
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys },
          JSON.stringify({ title, body, icon: '/brand-myanmar.webp', badge: '/favicon.png', data, vibrate: [200, 100, 200] })
        )
        sent++
      } catch (err) {
        if (err.statusCode === 404 || err.statusCode === 410) {
          await fastify.mysql.query('DELETE FROM push_subscriptions WHERE id = ?', [sub.id]).catch(() => {})
        } else {
          fastify.log.error(err, `WebPush failed for user ${userId}`)
        }
      }
    }
    if (sent > 0) {
      await fastify.mysql.query(
        `INSERT INTO push_notifications (user_id, title, body, notification_data, sent_at, status)
         VALUES (?, ?, ?, ?, NOW(), 'sent')`,
        [userId, title, body, JSON.stringify(data)]
      ).catch(() => {})
    }
  } catch (err) {
    fastify.log.error(err, 'pushToUser failed')
  }
  return sent
}

/**
 * @param key     translation key (both languages are rendered)
 * @param params  values for {placeholders}
 * @param opts    { type: notifications.type, push: true|false, data: {...push payload} }
 */
export async function notifyUser(fastify, userId, key, params = {}, opts = {}) {
  const { type = 'system', push = true, data = {} } = opts
  const texts = tBoth(key, params)
  if(!shouldDeliverNotification(key))return {id:null,texts,suppressed:true}
  let notificationId = null
  try {
    const [r] = await fastify.mysql.query(`
      INSERT INTO notifications (user_id, type, notification, myanmar_notification, created_at, is_seen)
      VALUES (?, ?, ?, ?, NOW(), 0)
    `, [String(userId), type, texts.ch, texts.my])
    notificationId = r.insertId
  } catch (err) {
    fastify.log.error(err, 'notifyUser: insert failed')
  }

  try {
    await fastify.sendPrivateNotification(userId, texts, { id: notificationId, notification_type: type })
  } catch (err) {
    fastify.log.error(err, 'notifyUser: websocket failed')
  }

  if (push) {
    const lang = await getUserLanguage(fastify.mysql, userId)
    const title = getTranslation(lang, 'push_title')
    const url = notificationId ? `/notifications?tab=private&notification=${notificationId}` : '/notifications';
    pushToUser(fastify, userId, title, pickText(texts, lang), { ...data, type, notification_id: notificationId, url }) // not awaited: never slow a money flow
  }
  return { id: notificationId, texts }
}

