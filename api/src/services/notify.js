'use strict'
// One place that tells a user about something: in-app (notifications table + websocket) + web push.
// Used for: Submitted / Completed / Rejected, VIP bonus, VIP upgrade. (No "Processing" notification, ever.)

import {enqueueUserPush} from './pushDelivery.js'
import {shouldDeliverNotification} from './notificationPolicy.js'
import { tBoth, getTranslation, getUserLanguage, pickText } from '../plugins/translations.js'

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
    if(notificationId)await enqueueUserPush(fastify.mysql,userId,`notice:${notificationId}`,{title,body:pickText(texts,lang),language:lang,icon:'/brand-myanmar.webp',badge:'/favicon.png',data:{...data,type,notification_id:notificationId,url}}).catch(error=>fastify.log.error(error,'Queue push failed'));
  }
  return { id: notificationId, texts }
}

