import {runtimeInfo} from '../src/services/runtime.js';
import {createRound,closeRound,startDraw,settleRound,requestDayClose} from '../src/services/roundLifecycle.js';
export default async function testingRoutes(fastify){
 fastify.addHook('preHandler',fastify.authenticateAdmin);fastify.addHook('preHandler',fastify.requireSuperAdmin);
 const run=fn=>async(request,reply)=>{try{return await fn(request);}catch(error){if(error.statusCode)return reply.code(error.statusCode).send({detail:error.message});throw error;}};
 fastify.post('/drawings/new',run(async request=>({success:true,id:await createRound(fastify,{actor:request.currentAdmin.admin_id})})));
 fastify.post('/restart',run(async request=>({success:true,id:await createRound(fastify,{restart:true,actor:request.currentAdmin.admin_id})})));
 fastify.post('/finish',run(async()=>{await requestDayClose(fastify);return{success:true,waiting_for_final_result:true};}));
 fastify.get('/staff-events',async()=>{const[events]=await fastify.mysql.query('SELECT * FROM staff_round_events ORDER BY id DESC LIMIT 30');const[[control]]=await fastify.mysql.query('SELECT mode,close_requested FROM game_control WHERE id=1');return{events,control,delivery:runtimeInfo().real_money?'staff bot connected':'preview-only; no external group messages sent'};});
 fastify.post('/drawings/:id/close',run(async request=>{await closeRound(fastify,request.params.id);return{success:true};}));
 fastify.post('/drawings/:id/start-draw',run(async request=>{await startDraw(fastify,request.params.id);return{success:true};}));
 fastify.post('/drawings/:id/settle',run(async request=>{await settleRound(fastify,request.params.id,{results:request.body?.results,actor:request.currentAdmin.admin_id});return{success:true,testing_only:!runtimeInfo().real_money};}));
 fastify.post('/drawings/:id/cancel',run(async request=>{const reason=request.body?.reason||'manual';if(reason==='timeout'){const error=new Error('Timeout cancellation is controlled by the server clock.');error.statusCode=400;throw error;}await settleRound(fastify,request.params.id,{reason,actor:request.currentAdmin.admin_id});return{success:true,testing_only:!runtimeInfo().real_money};}));
}
