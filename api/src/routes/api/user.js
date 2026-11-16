import { getUserProfile, getUser, changeLanguage, getInitUser} from "../../controllers/api/user.js"
export default async function userRoutes(fastify, opts) {

  fastify.get('/init/:user_id', { preHandler: [fastify.authenticate] }, getInitUser);
  fastify.get('/user/profile/:user_id', { preHandler: [fastify.authenticate] }, getUserProfile);
  fastify.get('/user/:user_id', { preHandler: [fastify.authenticate] }, getUser);
  fastify.post('/user/change-language', { preHandler: [fastify.authenticate] }, changeLanguage);
}
