import { getNotificationItem, getPrivateNotifications, markNotificationSeen, markAllNotificationsSeen, getSystemNotifications, markSystemNotificationSeen, markAllSystemNotificationsSeen} from "../../controllers/api/notification.js"
export default async function notificationRoutes(fastify, opts) {
  fastify.get('/notifications/item/:kind/:id', { preHandler: [fastify.authenticate] }, getNotificationItem);
   
  fastify.get('/notifications/private/:user_id', { preHandler: [fastify.authenticate] }, getPrivateNotifications);
  fastify.put('/notifications/mark-seen/:notification_id', { preHandler: [fastify.authenticate] }, markNotificationSeen);
  fastify.put('/notifications/mark-all-seen', { preHandler: [fastify.authenticate] }, markAllNotificationsSeen);
  fastify.get('/notifications/system/:user_id', { preHandler: [fastify.authenticate] }, getSystemNotifications);
  fastify.put('/notifications/system/mark-seen/:notification_id', { preHandler: [fastify.authenticate] }, markSystemNotificationSeen);
  fastify.put('/notifications/system/mark-all-seen/:user_id', { preHandler: [fastify.authenticate] }, markAllSystemNotificationsSeen);
}
