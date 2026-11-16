'use strict'

import { login, logout, getMe } from '../../../controllers/api/admin/auth.js'

export default async function adminAuthRoutes(fastify) {
  const attempts=new Map();
  const cleanup=setInterval(()=>{for(const[k,v]of attempts)if(v.until<Date.now())attempts.delete(k)},60000);cleanup.unref();fastify.addHook('onClose',async()=>clearInterval(cleanup));
  const loginOpts = {
    method: 'POST',
    url: '/admin/auth/login',
    schema: {},
    handler: async (request, reply) => {
      let a=attempts.get(request.ip);if(!a||a.until<Date.now()){a={n:0,until:Date.now()+600000};attempts.set(request.ip,a)}
      if(++a.n>15)return reply.code(429).send({detail:'ခဏနားပြီး ပြန်ဝင်ပေးပါ။'})
      return login(request, reply)
    }
  }
  fastify.route(loginOpts)

  const logoutOpts = {
    method: 'POST',
    url: '/admin/auth/logout',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => {
      return logout(request, reply)
    }
  }
  fastify.route(logoutOpts)

  const meOpts = {
    method: 'GET',
    url: '/admin/auth/me',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => {
      return getMe(request, reply)
    }
  }
  fastify.route(meOpts)
}

