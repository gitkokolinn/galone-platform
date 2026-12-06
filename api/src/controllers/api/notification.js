import {boundedInteger} from '../../lib/pagination.js'
import {markSystemRead,notificationContext} from '../../services/notificationReads.js'
'use strict'

import  { fetchPrivateNotifications, fetchSystemNotifications } from '../../plugins/helpers.js'
import { getUserLanguage } from '../../plugins/translations.js'

// An old push link may refer to a row outside the latest list. Scope the
// lookup to the authenticated recipient; opening it does not mark it read.
export async function getNotificationItem(request, reply) {
  const { kind, id } = request.params
  if (!['private','system'].includes(kind) || !Number.isSafeInteger(Number(id)) || Number(id)<=0) return reply.code(400).send({detail:'invalid_notification'})
  const db=request.server.mysql, userId=request.currentUser.user_id
  if(kind==='private'){
    const [[row]]=await db.query('SELECT n.*,m.title_my,m.title_ch,m.action_url FROM notifications n LEFT JOIN owner_notification_meta m ON m.notification_id=n.id WHERE n.id=? AND n.user_id=?',[id,userId])
    if(!row)return reply.code(404).send({detail:'notification_not_found'})
    return {notification:{id:row.id,user_id:row.user_id,type:row.type,message:row.notification,myanmar_message:row.myanmar_notification,chinese_message:row.notification,title_my:row.title_my,title_ch:row.title_ch,action_url:row.action_url,context:notificationContext(row.notification_data),mode:row.mode,read:Boolean(row.is_seen),created_at:row.created_at?.toISOString()??null}}
  }
  const [[row]]=await db.query(`SELECT n.*,CASE WHEN n.user_id IS NULL THEN (r.notification_id IS NOT NULL) ELSE n.is_seen END AS seen
    FROM system_notifications n LEFT JOIN system_notification_reads r ON r.notification_id=n.id AND r.user_id=?
    WHERE n.id=? AND (n.user_id=? OR n.user_id IS NULL)`,[userId,id,userId])
  if(!row)return reply.code(404).send({detail:'notification_not_found'})
  return {notification:{id:row.id,user_id:row.user_id,title:row.title,message:row.message,notification_type:row.notification_type,read:Boolean(row.seen),created_at:row.created_at?.toISOString()??null}}
}

// GET /notifications/private/:user_id?limit=&unread_only=
export async function getPrivateNotifications(request, reply) {
  const fastify = request.server
  const { user_id } = request.params
  const limit = boundedInteger(request.query.limit,20)
  const unreadOnly = request.query.unread_only === 'true' || request.query.unread_only === true
  if (!fastify.requireSelf(request, reply, user_id)) return

  const beforeId=request.query.before_id===undefined?undefined:Number(request.query.before_id)
  if(beforeId!==undefined&&(!Number.isSafeInteger(beforeId)||beforeId<1))return reply.code(400).send({detail:'Invalid page cursor'})
  const lang=await getUserLanguage(fastify.mysql,user_id)
  const[rows,unreadCount,total]=await fetchPrivateNotifications(fastify.mysql,user_id,limit+1,lang,{unreadOnly,beforeId})
  const notifications=rows.slice(0,limit),hasMore=rows.length>limit
  return {notifications,unread_count:unreadCount,count:unreadOnly?unreadCount:total,has_more:hasMore,next_before:hasMore?notifications.at(-1).id:null}
}

// PUT /notifications/mark-seen/:notification_id
export async function markNotificationSeen(request, reply) {
  const fastify = request.server
  const { notification_id } = request.params
  const [result]=await fastify.mysql.query(
    'UPDATE notifications SET is_seen = 1 WHERE id = ? AND user_id = ? AND is_seen = 0',
    [notification_id, request.currentUser.user_id]
  )
  return { message: '通知已标记为已读',updated:result.affectedRows }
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
  const limit = boundedInteger(request.query.limit,20)
  if (!fastify.requireSelf(request, reply, user_id)) return

  const beforeId=request.query.before_id===undefined?undefined:Number(request.query.before_id)
  if(beforeId!==undefined&&(!Number.isSafeInteger(beforeId)||beforeId<1))return reply.code(400).send({detail:'Invalid page cursor'})
  const unreadOnly=request.query.unread_only==='true'
  const[rows,unreadCount,total]=await fetchSystemNotifications(fastify.mysql,user_id,limit+1,{unreadOnly,beforeId})
  const notifications=rows.slice(0,limit),hasMore=rows.length>limit
  return {notifications,unread_count:unreadCount,count:unreadOnly?unreadCount:total,has_more:hasMore,next_before:hasMore?notifications.at(-1).id:null}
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
