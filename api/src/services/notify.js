import {USER_PUSH_BRANDING} from '../../../shared/pushBranding.js';
'use strict'
// One place that tells a user about something: in-app (notifications table + websocket) + web push.
// Used for: Submitted / Completed / Rejected, VIP bonus, VIP upgrade. (No "Processing" notification, ever.)

import {enqueueUserPush} from './pushDelivery.js'
import {shouldDeliverNotification} from './notificationPolicy.js'
import { tBoth, getTranslation, getUserLanguage, pickText } from '../plugins/translations.js'

// Financial status changes can store their inbox entry and push jobs in the
// same database transaction. No network delivery happens before the commit.
export async function prepareUserNotification(db,userId,key,params,{type,data={}}){
  const texts=tBoth(key,params);
  const[r]=await db.query('INSERT INTO notifications(user_id,type,notification,myanmar_notification,notification_data,created_at,is_seen) VALUES(?,?,?,?,?,NOW(),0)',[String(userId),type,texts.ch,texts.my,JSON.stringify(data)]);
  const id=r.insertId,language=await getUserLanguage(db,userId);
  await enqueueUserPush(db,userId,`notice:${id}`,{title:getTranslation(language,'push_title'),body:pickText(texts,language),language,...USER_PUSH_BRANDING,data:{...data,type,notification_id:id,url:`/notifications?tab=private&notification=${id}`}});
  return {id,texts,type,context:data};
}
export async function publishPreparedNotification(app,userId,notice){
  try{await app.sendPrivateNotification(userId,notice.texts,{id:notice.id,notification_type:notice.type,context:notice.context})}
  catch(error){app.log?.error(error,'Prepared notification socket delivery failed; inbox and push remain stored')}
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
      INSERT INTO notifications (user_id, type, notification, myanmar_notification, notification_data, created_at, is_seen)
      VALUES (?, ?, ?, ?, ?, NOW(), 0)
    `, [String(userId), type, texts.ch, texts.my,JSON.stringify(data)])
    notificationId = r.insertId
  } catch (err) {
    fastify.log.error(err, 'notifyUser: insert failed')
  }

  try {
    await fastify.sendPrivateNotification(userId, texts, { id: notificationId, notification_type: type,context:data })
  } catch (err) {
    fastify.log.error(err, 'notifyUser: websocket failed')
  }

  if (push) {
    const lang = await getUserLanguage(fastify.mysql, userId)
    const title = getTranslation(lang, 'push_title')
    const url = notificationId ? `/notifications?tab=private&notification=${notificationId}` : '/notifications';
    if(notificationId)await enqueueUserPush(fastify.mysql,userId,`notice:${notificationId}`,{title,body:pickText(texts,lang),language:lang,...USER_PUSH_BRANDING,data:{...data,type,notification_id:notificationId,url}}).catch(error=>fastify.log.error(error,'Queue push failed'));
  }
  return { id: notificationId, texts }
}

