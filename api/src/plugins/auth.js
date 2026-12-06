import {observePlayerDevice} from '../services/playerDevices.js';
import {accessState,accessDenied} from '../services/accountAccess.js';
import {accessMutationAllowed} from '../../../shared/accountAccess.js';
import {sessionMatches} from '../services/authSessions.js'
import {SESSION_SIGN_OPTIONS} from '../services/sessionPolicy.js'
import {verifyUserSession,upgradeUserSession} from '../services/userSessions.js'
'use strict'
import fp from "fastify-plugin"
import {getTranslation} from './translations.js'
const SECRET_KEY = process.env.JWT_SECRET // ⚠️ move this to env var, Python had it hardcoded too
export const LOGIN_SIGN_OPTIONS = SESSION_SIGN_OPTIONS
export default fp(async function (fastify, opts) {
  function extractToken(request) {
    const authHeader = request.headers.authorization
    if (authHeader) {
      const parts = authHeader.split(' ')
      if (parts.length === 2 && parts[0].toLowerCase() === 'bearer') return parts[1]
    }
    return request.cookies ? request.cookies.token : null
  }
  fastify.decorate('authenticate', async function (request, reply) {
    const token = extractToken(request)
    const language=request.headers['accept-language']?.startsWith('zh')?'ch':'my'
    const text=key=>getTranslation(language,key)
    if (!token) {
      return reply.code(401).send({ code:'AUTH_REQUIRED', detail: text('auth_required') })
    }
    try {
      const decoded = verifyUserSession(token, SECRET_KEY)
      const [[account]] = await fastify.mysql.query('SELECT user_id, is_frozen, auth_version, language,account_restricted,access_ban,access_ban_version FROM users WHERE user_id = ?', [decoded.user_id])
      if (!account) return reply.code(401).send({code:'AUTH_ACCOUNT_UNAVAILABLE',detail:text('account_unavailable')})
      if(!sessionMatches(decoded,account))return reply.code(401).send({code:'AUTH_SESSION_REVOKED',detail:text('session_revoked')})
      if(accessState(account).active&&!accessMutationAllowed(request.method,request.url))return reply.code(403).send({...accessDenied(account),detail:getTranslation(account.language||language,'account_access_banned')});
      if (account.is_frozen === 'true' && request.method !== 'GET') return reply.code(403).send({detail:getTranslation(decoded.language||language,'account_frozen')})
      decoded.language=['ch','my'].includes(account.language)?account.language:(decoded.language||'my')
      if(Number(account.account_restricted)&&request.method==='POST'&&/^\/api\/(?:bet\/(?:one|two|three)|withdraw(?:\/commission)?)(?:\?|$)/.test(request.url))return reply.code(403).send({code:'account_review',detail:getTranslation(decoded.language,'account_review')})

      const upgraded=request.url.split('?')[0]==='/api/auth/logout'?null:upgradeUserSession(decoded,SECRET_KEY)
      if(upgraded)reply.header('X-Session-Token',upgraded.token).header('Cache-Control','no-store')
      request.currentUser = upgraded?.identity || decoded
      await observePlayerDevice(request,reply,decoded.user_id)
    } catch (err) {
      if(err.name==='JsonWebTokenError'||err.name==='NotBeforeError')return reply.code(401).send({ code:'AUTH_INVALID_TOKEN', detail: text('session_invalid') })
      throw err
    }
  })

  fastify.decorate('optionalAuthenticate', async function (request, reply) {
    const token = extractToken(request)
    if (!token) return
    try {
      const identity=verifyUserSession(token, SECRET_KEY)
      const[[account]]=await fastify.mysql.query('SELECT auth_version FROM users WHERE user_id=?',[identity.user_id])
      if(sessionMatches(identity,account)){
        const upgraded=request.url.split('?')[0]==='/api/auth/logout'?null:upgradeUserSession(identity,SECRET_KEY)
        if(upgraded)reply.header('X-Session-Token',upgraded.token).header('Cache-Control','no-store')
        request.currentUser=upgraded?.identity||identity
      }
    } catch (err) {
      // Invalid credentials are optional; database failures cannot be reported
      // as a successful session revocation.
      if(!['JsonWebTokenError','NotBeforeError','TokenExpiredError'].includes(err.name))throw err;
    }
  })
  fastify.decorate('wsConnections', new Map())
  // Small helper for the extremely common "if (current_user.user_id != user_id) 403" pattern
  fastify.decorate('requireSelf', function (request, reply, userId) {
    if (String(request.currentUser.user_id) !== String(userId)) {
      reply.code(403).send({ detail: getTranslation(request.currentUser.language||'my','access_denied') })
      return false
    }
    return true
  })
})
