import { subscribe, sendToUser, unsubscribe, getSubscriptionStatus, getAllSubscriptions} from "../../controllers/api/push.js"
export default async function pushRoutes(fastify, opts) {
  // That is great
  fastify.post('/push/subscribe', { preHandler: [fastify.authenticate] }, subscribe);
  fastify.post('/push/send-to-user', { preHandler: [] }, sendToUser);
  fastify.delete('/push/unsubscribe', { preHandler: [fastify.authenticate] }, unsubscribe);
  fastify.get('/push/subscription-status/:user_id', { preHandler: [fastify.authenticate] }, getSubscriptionStatus);
  fastify.get('/push/subscriptions/all', { preHandler: [fastify.authenticate] }, getAllSubscriptions);
}
