import {observePlayerDevice} from '../../services/playerDevices.js';
import {registrationDeviceStatus} from '../../services/registrationDevices.js';
import {createRegistrationApproval,readRegistrationApproval} from '../../services/registrationApprovals.js';
import {normalizePhoneInput,validPhoneInput} from '../../services/accountIdentity.js';
import { login, register, logout, getMe, changePassword, telegramInit, telegramConfirm, telegramPoll, telegramExchange} from "../../controllers/api/auth.js"
import {getTranslation} from '../../plugins/translations.js'
import {normalizeUsername,validUsername,validUserPassword} from '../../services/userCredentials.js';
import {welcomeCheck,solveWelcomeChallenge} from '../../services/welcomeProtection.js';




export default async function authRoutes(fastify, opts) {
  fastify.addHook('onSend',async(request,reply,payload)=>{
    const route=request.url.split('?')[0];if(!route.startsWith('/api/auth/'))return payload;
    if(reply.statusCode===401&&route.endsWith('/login')&&request.playerAttemptUserId)await observePlayerDevice(request,reply,request.playerAttemptUserId,'login_failed');
    if(reply.statusCode<400){let data;try{data=JSON.parse(typeof payload==='string'?payload:String(payload))}catch{return payload}
      if(data.token&&data.user_id&&/\/auth\/(?:login|register|telegram\/(?:poll|exchange))$/.test(route))await observePlayerDevice(request,reply,data.user_id,route.endsWith('/register')?'registered':'login');
      else if(route.endsWith('/logout')&&request.currentUser?.user_id)await observePlayerDevice(request,reply,request.currentUser.user_id,'logout');
      else if(route.endsWith('/change-password')&&request.currentUser?.user_id)await observePlayerDevice(request,reply,request.currentUser.user_id,'password_changed');
    }return payload;
  });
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
  fastify.post('/auth/welcome-check',{bodyLimit:2048},welcomeCheck);
  fastify.post('/auth/welcome-challenge',{bodyLimit:2048},solveWelcomeChallenge);
  fastify.get('/auth/registration-device',registrationDeviceStatus);
  const reviewAttempts=new Map();
  const reviewLimit=async(req,reply)=>{reply.header('Cache-Control','no-store');const now=Date.now(),old=reviewAttempts.get(req.ip);const state=old&&old.until>now?old:{n:0,until:now+60000};reviewAttempts.set(req.ip,state);if(++state.n>30)return reply.code(429).send({detail:'ခဏနားပြီး ပြန်ကြိုးစားပေးပါ။'});if(reviewAttempts.size>10000)for(const[key,value]of reviewAttempts)if(value.until<now)reviewAttempts.delete(key)};
  fastify.post('/auth/registration-review',{preHandler:reviewLimit,bodyLimit:2048},createRegistrationApproval);
  fastify.get('/auth/registration-review',{preHandler:reviewLimit},readRegistrationApproval);
  fastify.post('/auth/login', { preHandler: [] }, login );
  fastify.post('/auth/logout', { preHandler: [fastify.optionalAuthenticate] }, logout );
  fastify.get('/auth/me', { preHandler: [fastify.authenticate] }, getMe );
  fastify.post('/auth/change-password', { preHandler: [fastify.authenticate] }, changePassword );
  fastify.post('/auth/telegram/init', { preHandler: [] }, telegramInit );
  fastify.post('/auth/telegram/confirm', { preHandler: [] }, telegramConfirm );
  fastify.post('/auth/telegram/poll', { preHandler: [] }, telegramPoll );
  fastify.post('/auth/telegram/exchange', { preHandler: [] }, telegramExchange );
}
