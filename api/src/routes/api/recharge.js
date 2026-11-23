import { createRechargeRequest, getPending, getHistory} from "../../controllers/api/recharge.js"
import {issueRecipient} from '../../services/depositReceivers.js';
import {getTranslation} from '../../plugins/translations.js';
export default async function rechargeRoutes(fastify, opts) {

  
  fastify.post('/recharge', { preHandler: [fastify.authenticate] },createRechargeRequest);
  fastify.get('/recharge/recipient',{preHandler:[fastify.authenticate]},async(req,reply)=>{reply.header('Cache-Control','no-store');try{return await issueRecipient(fastify,req.currentUser.user_id,req.query.method)}catch(error){if(error.public_code)return reply.code(error.statusCode).send({code:error.public_code,detail:getTranslation(req.currentUser.language==='ch'?'ch':'my',error.public_code==='payment_closed'?'deposit_service_closed':error.public_code)});throw error}});
  fastify.get('/recharge/pending/:user_id', { preHandler: [fastify.authenticate] }, getPending);
  fastify.get('/recharge/history/:user_id', { preHandler: [fastify.authenticate] }, getHistory);
}
