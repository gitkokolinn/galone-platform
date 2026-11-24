import { getNotificationItem, getPrivateNotifications, markNotificationSeen, markAllNotificationsSeen, getSystemNotifications, markSystemNotificationSeen, markAllSystemNotificationsSeen} from "../../controllers/api/notification.js"
import {fetchPublicNotifications} from '../../plugins/helpers.js';
export default async function notificationRoutes(fastify, opts) {
  // The same public activity already broadcast to visitors over /ws/guest.
  // No account identifiers or private notification fields are returned.
  fastify.get('/activity',async request=>({notifications:(await fetchPublicNotifications(fastify.mysql,20,request.query.language==='ch'?'ch':'my')).map(({id,message,timestamp})=>({id,message,timestamp})),server_time:new Date().toISOString()}));
  fastify.get('/notifications/item/:kind/:id', { preHandler: [fastify.authenticate] }, getNotificationItem);
   
  fastify.get('/notifications/private/:user_id', { preHandler: [fastify.authenticate] }, getPrivateNotifications);
  fastify.put('/notifications/mark-seen/:notification_id', { preHandler: [fastify.authenticate] }, markNotificationSeen);
  fastify.put('/notifications/mark-all-seen', { preHandler: [fastify.authenticate] }, markAllNotificationsSeen);
  fastify.get('/notifications/system/:user_id', { preHandler: [fastify.authenticate] }, getSystemNotifications);
  fastify.put('/notifications/system/mark-seen/:notification_id', { preHandler: [fastify.authenticate] }, markSystemNotificationSeen);
  fastify.put('/notifications/system/mark-all-seen/:user_id', { preHandler: [fastify.authenticate] }, markAllSystemNotificationsSeen);
}
