import {agentCodesEnabled,ensureAgentCode} from '../../services/agentCodes.js';
import getAgentNetwork from "../../controllers/api/agent.js"
export default async function agentRoutes(fastify, opts) {
  fastify.get('/agent/code/:user_id',{preHandler:[fastify.authenticate]},async(request,reply)=>{
    if(!agentCodesEnabled())return reply.code(503).send({detail:'Points-only feature is unavailable in this runtime'});
    if(!fastify.requireSelf(request,reply,request.params.user_id))return;
    const[[user]]=await fastify.mysql.query('SELECT user_id FROM users WHERE user_id=?',[request.params.user_id]);
    if(!user)return reply.code(404).send({detail:'Account not found'});
    return {code:await ensureAgentCode(fastify.mysql,user.user_id)};
  });
  fastify.get('/agent/network/:user_id', { preHandler: [fastify.authenticate] }, getAgentNetwork );
}
