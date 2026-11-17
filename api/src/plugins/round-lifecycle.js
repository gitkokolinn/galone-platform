import fp from 'fastify-plugin';
import {ensureRoundLifecycleSchema,lifecycleTick} from '../services/roundLifecycle.js';
export default fp(async function(fastify){
 await ensureRoundLifecycleSchema(fastify.mysql);
 let busy=false,timer;
 fastify.addHook('onReady',async()=>{
  timer=setInterval(async()=>{if(busy||fastify.operationsMaintenance)return;busy=true;try{await lifecycleTick(fastify);}catch(error){fastify.log.error(error,'round lifecycle tick failed');}finally{busy=false;}},1000);
  timer.unref();
 });
 fastify.addHook('onClose',async()=>clearInterval(timer));
});
