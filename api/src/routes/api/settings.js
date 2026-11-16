import getSettings from "../../controllers/api/setting.js"
export default async function settingsRoutes(fastify, opts) {
  
  fastify.get('/settings', { preHandler: [] }, getSettings);
}


