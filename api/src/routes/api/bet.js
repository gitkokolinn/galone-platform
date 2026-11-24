import {getBetSubmission} from '../../services/betSubmissions.js';
import {validBetAmount} from '../../services/betAmounts.js';
import { placeOneNumberBet, placeTwoNumberBet, placeThreeNumberBet, clearBet, clearAllBets, getUserRecentBets, checkBetResult} from "../../controllers/api/bet.js"
export default async function betRoutes(fastify, opts) {
  fastify.addHook('preValidation', async (request, reply) => {
    if (!request.url.match(/\/bet\/(one|two|three)(?:\?|$)/)) return;
    const b = request.body || {};
    const animals = [b.animal, b.animal1, b.animal2, b.animal3].filter(v => v !== undefined);
    const valid = ['ကြက်','ငါး','ကျား','ဆင်','လိပ်','ပုဇွန်'];
    const expected = request.url.split('?')[0].endsWith('/one') ? 1 : request.url.split('?')[0].endsWith('/two') ? 2 : 3;
    if (!validBetAmount(b.amount,expected) || animals.length !== expected || animals.some(v => !valid.includes(v)) || new Set(animals).size !== expected) {
      return reply.code(400).send({ detail:'လောင်းကြေးကို အနည်းဆုံး 500 ကျပ် ဂဏန်းပြည့်ဖြင့် ထည့်ပြီး မတူညီသော အကောင်များကို ရွေးပါ။' });
    }
  });
  fastify.get('/bet/submission/:id',{preHandler:[fastify.authenticate]},getBetSubmission);
  fastify.post('/bet/one', { preHandler: [fastify.authenticate] }, placeOneNumberBet );
  fastify.post('/bet/two', { preHandler: [fastify.authenticate] }, placeTwoNumberBet);
  fastify.post('/bet/three', { preHandler: [fastify.authenticate] }, placeThreeNumberBet);
  fastify.post('/bet/clear', { preHandler: [fastify.authenticate] }, clearBet);
  fastify.post('/bet/clear-all', { preHandler: [fastify.authenticate] }, clearAllBets);
  fastify.get('/bets/recent/:user_id', { preHandler: [fastify.authenticate] }, getUserRecentBets);
  fastify.get('/bet/check/:bet_type/:bet_id', { preHandler: [fastify.authenticate] }, checkBetResult);
}
