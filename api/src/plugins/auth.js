import {sessionMatches} from '../services/authSessions.js'
import {SESSION_SIGN_OPTIONS,upgradeLegacySession} from '../services/sessionPolicy.js'
'use strict'
import fp from "fastify-plugin"
import jwt from 'jsonwebtoken'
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
      return reply.code(401).send({ detail: text('auth_required') })
    }
    try {
      const decoded = jwt.verify(token, SECRET_KEY, { algorithms: ['HS256'] })
      const [[account]] = await fastify.mysql.query('SELECT user_id, is_frozen, auth_version, language FROM users WHERE user_id = ?', [decoded.user_id])
      if (!account) return reply.code(401).send({detail:text('account_unavailable')})
      if(!sessionMatches(decoded,account))return reply.code(401).send({detail:text('session_expired')})
      if (account.is_frozen === 'true' && request.method !== 'GET') return reply.code(403).send({detail:getTranslation(decoded.language||language,'account_frozen')})
      decoded.language=['ch','my'].includes(account.language)?account.language:(decoded.language||'my')

      const upgraded=request.url.split('?')[0]==='/api/auth/logout'?null:upgradeLegacySession(decoded,SECRET_KEY)
      if(upgraded)reply.header('X-Session-Token',upgraded.token).header('Cache-Control','no-store')
      request.currentUser = upgraded?.identity || decoded
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        return reply.code(401).send({ detail: text('session_expired') })
      }
      if(err.name==='JsonWebTokenError'||err.name==='NotBeforeError')return reply.code(401).send({ detail: text('session_invalid') })
      throw err
    }
  })

  fastify.decorate('optionalAuthenticate', async function (request, reply) {
    const token = extractToken(request)
    if (!token) return
    try {
      const identity=jwt.verify(token, SECRET_KEY, { algorithms: ['HS256'] })
      const[[account]]=await fastify.mysql.query('SELECT auth_version FROM users WHERE user_id=?',[identity.user_id])
      if(sessionMatches(identity,account))request.currentUser=identity
    } catch {
      // ignore — optional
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
