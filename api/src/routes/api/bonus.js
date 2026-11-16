import { getUserBonuses, claimBonus} from "../../controllers/api/bonus.js"
export default async function bonusRoutes(fastify, opts) {

  
  fastify.get('/bonuses/:user_id', { preHandler: [fastify.authenticate] }, getUserBonuses);
  fastify.post('/bonus/claim/:bonus_id', { preHandler: [fastify.authenticate] }, claimBonus);
}
