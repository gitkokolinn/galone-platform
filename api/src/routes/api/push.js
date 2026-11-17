import {runtimeInfo} from '../../services/runtime.js';
import { subscribe, unsubscribe, getSubscriptionStatus} from "../../controllers/api/push.js"
export default async function pushRoutes(fastify, opts) {
  // That is great
  fastify.post('/push/subscribe', { preHandler: [fastify.authenticate] }, subscribe);
  fastify.get('/push/public-key',async()=>({enabled:runtimeInfo().real_money&&Boolean(process.env.VAPID_PUBLIC_KEY),public_key:runtimeInfo().real_money?(process.env.VAPID_PUBLIC_KEY||null):null}));
  fastify.delete('/push/unsubscribe', { preHandler: [fastify.authenticate] }, unsubscribe);
  fastify.get('/push/subscription-status/:user_id', { preHandler: [fastify.authenticate] }, getSubscriptionStatus);
}
