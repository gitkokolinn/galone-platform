import {USER_PUSH_BRANDING} from '../../../../shared/pushBranding.js';
import {validateSubscription} from '../../services/pushSubscriptions.js';
import {primarySiteOrigin} from '../../services/siteDomain.js';
'use strict'
import webpush from 'web-push'

const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY
const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY // ⚠️ Python's snippet never showed the public key being used server-side, but web-push needs it — set this in env
const VAPID_EMAIL = process.env.VAPID_SUBJECT || primarySiteOrigin
const INTERNAL_API_SECRET = process.env.INTERNAL_API_SECRET

if (VAPID_PUBLIC_KEY) {
  webpush.setVapidDetails(VAPID_EMAIL, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY)
}

// POST /push/subscribe
export async function subscribe(request, reply) {
  const fastify = request.server
  const validated=validateSubscription(request.body);
  const endpoint=validated.endpoint,subscription_keys=validated.keys
  const userId = request.currentUser.user_id

  const [[existing]] = await fastify.mysql.query(
    'SELECT id FROM push_subscriptions WHERE user_id = ? AND endpoint = ?', [userId, endpoint]
  )

  if (existing) {
    await fastify.mysql.query(
      `UPDATE push_subscriptions SET subscription_keys = ?, updated_at = NOW() WHERE user_id = ? AND endpoint = ?`,
      [JSON.stringify(subscription_keys), userId, endpoint]
    )
  } else {
    await fastify.mysql.query(
      `INSERT INTO push_subscriptions (user_id, endpoint, subscription_keys, created_at, updated_at)
       VALUES (?, ?, ?, NOW(), NOW())`,
      [userId, endpoint, JSON.stringify(subscription_keys)]
    )
  }

  await fastify.mysql.query('UPDATE users SET push_prompted_at = COALESCE(push_prompted_at, NOW()) WHERE user_id = ?', [userId])
  fastify.log.info(`Push subscription saved for user ${userId}`)

  fastify.broadcastToUser(userId, {
    type: 'private_notification', message: 'အသိပေးချက်များ လက်ခံရန် ဖွင့်ပြီးပါပြီ။',
    mode: 'success', timestamp: new Date().toISOString()
  })

  return { success: true, message: 'Subscription saved successfully' }
}

export async function sendToUser(request, reply) {
  const fastify = request.server
  const secret = request.headers['x-internal-secret']
  if (!INTERNAL_API_SECRET || secret !== INTERNAL_API_SECRET) {
    return reply.code(403).send({ detail: 'Forbidden' })
  }

  const { user_id, title = 'ဂလုံးဂလုံး', body = '', data = {} } = request.body
  if (!user_id || !body) {
    return reply.code(400).send({ detail: 'Missing user_id or body' })
  }

  const [[subscription]] = await fastify.mysql.query(
    'SELECT endpoint, subscription_keys FROM push_subscriptions WHERE user_id = ?', [user_id]
  )
  if (!subscription) {
    return { success: false, message: 'No subscription found for this user' }
  }

  const subscriptionKeys = JSON.parse(subscription.subscription_keys)
  const notificationData = {
    title, body, ...USER_PUSH_BRANDING,
    data: data || {}, vibrate: [200, 100, 200]
  }

  try {
    await webpush.sendNotification(
      { endpoint: subscription.endpoint, keys: subscriptionKeys },
      JSON.stringify(notificationData)
    )

    fastify.log.info(`Push notification sent to user ${user_id}`)
    await fastify.mysql.query(`
      INSERT INTO push_notifications (user_id, title, body, notification_data, sent_at, status)
      VALUES (?, ?, ?, ?, NOW(), 'sent')
    `, [user_id, title, body, data ? JSON.stringify(data) : null])

    return { success: true, message: 'Push notification sent successfully' }
  } catch (err) {
    if (err.statusCode === 410) {
      // subscription expired on the browser side — clean it up
      await fastify.mysql.query(
        'DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?', [user_id, subscription.endpoint]
      )
      fastify.log.info(`Removed expired subscription for user ${user_id}`)
      return { success: false, message: 'Subscription expired and removed' }
    }
    fastify.log.error(err, 'WebPush error')
    return { success: false, message: err.message }
  }
}

// DELETE /push/unsubscribe
export async function unsubscribe(request, reply) {
  const fastify = request.server
  await fastify.mysql.query('DELETE FROM push_subscriptions WHERE user_id = ?', [request.currentUser.user_id])
  fastify.log.info(`Push subscription removed for user ${request.currentUser.user_id}`)
  return { success: true, message: 'Unsubscribed successfully' }
}

// GET /push/subscription-status/:user_id
export async function getSubscriptionStatus(request, reply) {
  const fastify = request.server
  const { user_id } = request.params
  if (!fastify.requireSelf(request, reply, user_id)) return

  const endpointHash = request.query?.endpoint_hash
  if (endpointHash !== undefined && (typeof endpointHash !== 'string' || !/^[a-f0-9]{64}$/i.test(endpointHash))) {
    return reply.code(400).send({ detail: 'invalid_endpoint_hash' })
  }

  const [[sub]] = await fastify.mysql.query(
    'SELECT id, endpoint, created_at, updated_at FROM push_subscriptions WHERE user_id = ?' + (endpointHash ? ' AND SHA2(endpoint,256) = ?' : ''),
    endpointHash ? [user_id, endpointHash.toLowerCase()] : [user_id]
  )
  if (!sub) return { subscribed: false }

  return {
    subscribed: true, endpoint: sub.endpoint,
    created_at: sub.created_at ? sub.created_at.toISOString() : null,
    updated_at: sub.updated_at ? sub.updated_at.toISOString() : null
  }
}

export async function getAllSubscriptions(request, reply) {
  const fastify = request.server
  const [rows] = await fastify.mysql.query(`
    SELECT ps.id, ps.user_id, u.username, ps.endpoint, ps.created_at, ps.updated_at
    FROM push_subscriptions ps JOIN users u ON ps.user_id = u.user_id
    ORDER BY ps.created_at DESC
  `)
  const subscriptions = rows.map(s => ({
    id: s.id, user_id: s.user_id, username: s.username, endpoint: s.endpoint,
    created_at: s.created_at ? s.created_at.toISOString() : null,
    updated_at: s.updated_at ? s.updated_at.toISOString() : null
  }))
  return { subscriptions, count: subscriptions.length }
}

