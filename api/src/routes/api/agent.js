import getAgentNetwork from "../../controllers/api/agent.js"
export default async function agentRoutes(fastify, opts) {
  // commented out is dude
  fastify.get('/agent/network/:user_id', { preHandler: [fastify.authenticate] }, getAgentNetwork );
}
