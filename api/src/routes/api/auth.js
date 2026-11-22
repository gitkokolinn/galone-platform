import {normalizePhoneInput,validPhoneInput} from '../../services/accountIdentity.js';
import { login, register, logout, getMe, changePassword, telegramInit, telegramConfirm, telegramPoll, telegramExchange} from "../../controllers/api/auth.js"
import {getTranslation} from '../../plugins/translations.js'
import {normalizeUsername,validUsername,validUserPassword} from '../../services/userCredentials.js';




export default async function authRoutes(fastify, opts) {
  fastify.addHook('preValidation', async (request,reply) => {
    if (!request.url.match(/\/auth\/(login|register)(?:\?|$)/)) return;
    const b=request.body || {};
    const language=b.language==='ch'?'ch':'my';
    if(!validUserPassword(b.password) || typeof b.phone!=='string' || !b.phone.trim() || Array.from(b.phone).length>100) {
      return reply.code(400).send({detail:getTranslation(language,'auth_input_invalid')});
    }
    b.phone=b.phone.trim().normalize('NFC');
    if(request.url.split('?')[0].endsWith('/register')){b.username=normalizeUsername(b.username);b.phone=normalizePhoneInput(b.phone);if(!validPhoneInput(b.phone))return reply.code(400).send({detail:getTranslation(language,'phone_input_invalid')});}
    if(request.url.split('?')[0].endsWith('/register') && !validUsername(b.username)) {
      return reply.code(400).send({detail:getTranslation(language,'username_input_invalid')});
    }
  });
  
  fastify.post('/auth/register', { preHandler: [] }, register );
  fastify.post('/auth/login', { preHandler: [] }, login );
  fastify.post('/auth/logout', { preHandler: [fastify.optionalAuthenticate] }, logout );
  fastify.get('/auth/me', { preHandler: [fastify.authenticate] }, getMe );
  fastify.post('/auth/change-password', { preHandler: [fastify.authenticate] }, changePassword );
  fastify.post('/auth/telegram/init', { preHandler: [] }, telegramInit );
  fastify.post('/auth/telegram/confirm', { preHandler: [] }, telegramConfirm );
  fastify.post('/auth/telegram/poll', { preHandler: [] }, telegramPoll );
  fastify.post('/auth/telegram/exchange', { preHandler: [] }, telegramExchange );
}
