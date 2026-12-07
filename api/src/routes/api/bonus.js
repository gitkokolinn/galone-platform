import { getUserBonuses, claimBonus} from "../../controllers/api/bonus.js"
import {welcomeCheck} from '../../services/welcomeProtection.js';
import {getTranslation} from '../../plugins/translations.js';
export default async function bonusRoutes(fastify, opts) {
  fastify.post('/bonus/protection/:bonus_id',{preHandler:[fastify.authenticate],bodyLimit:2048},async(req,reply)=>{
    const detail=getTranslation(req.currentUser.language||'my','bonus_not_found');
    const id=Number(req.params.bonus_id);if(!Number.isSafeInteger(id)||id<1)return reply.code(400).send({detail});
    const[[bonus]]=await fastify.mysql.query("SELECT id,status FROM bonuses WHERE id=? AND user_id=? AND bonus_type='register'",[id,req.currentUser.user_id]);
    if(!bonus)return reply.code(404).send({code:'WELCOME_BONUS_UNAVAILABLE',detail});
    if(bonus.status!=='pending')return{required:false,already_claimed:bonus.status==='claimed'};
    return welcomeCheck(req,reply,{userId:Number(req.currentUser.user_id),bonusId:id});
  });

  
  fastify.get('/bonuses/:user_id', { preHandler: [fastify.authenticate] }, getUserBonuses);
  fastify.post('/bonus/claim/:bonus_id', { preHandler: [fastify.authenticate] }, claimBonus);
}
