import {downloadPayoutReceipt} from '../../services/payoutReceipts.js';
import { fraudCheckTransaction, createWithdrawRequest, getPending, getHistory, checkEligibility , createCommissionWithdrawRequest , getCommissionPending, getCommissionHistory } from "../../controllers/api/withdraw.js";
export default async function withdrawRoutes(fastify, opts) {
  
  fastify.get('/withdraw/:type/:id/receipt',{preHandler:[fastify.authenticate]},(req,reply)=>downloadPayoutReceipt(fastify,req,reply,{userId:req.currentUser.user_id}));
  fastify.post('/withdraw', { preHandler: [fastify.authenticate] }, createWithdrawRequest);
  fastify.get('/withdraw/pending/:user_id', { preHandler: [fastify.authenticate] }, getPending);
  fastify.get('/withdraw/history/:user_id', { preHandler: [fastify.authenticate] }, getHistory);
  fastify.get('/withdraw/eligibility/:user_id', { preHandler: [fastify.authenticate] }, checkEligibility);
  fastify.post('/withdraw/commission', { preHandler: [fastify.authenticate] }, createCommissionWithdrawRequest);
  fastify.get('/withdraw/commission/pending/:user_id', { preHandler: [fastify.authenticate] }, getCommissionPending);
  fastify.get('/withdraw/commission/history/:user_id', { preHandler: [fastify.authenticate] }, getCommissionHistory);
}
