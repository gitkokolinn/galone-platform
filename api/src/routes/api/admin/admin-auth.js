import {verifyMainAdmin} from '../../../services/mainAdmin.js';
'use strict'
import fp from 'fastify-plugin'
import jwt from 'jsonwebtoken'

const ADMIN_SECRET_KEY = process.env.ADMIN_JWT_SECRET

export default fp(async function (fastify, opts) {
  function extractToken(request) {
    const authHeader = request.headers.authorization
    if (authHeader) {
      const parts = authHeader.split(' ')
      if (parts.length === 2 && parts[0].toLowerCase() === 'bearer') return parts[1]
    }
    return request.cookies ? request.cookies.admin_token : null
  }

  fastify.decorate('authenticateAdmin', async function (request, reply) {
    const token = extractToken(request)

    if (!token) {
      return reply.code(401).send({ detail: 'Not logged in' })
    }
    
    try {
      request.currentAdmin = await verifyMainAdmin(fastify.mysql,token)
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        console.log("Token expired")
        return reply.code(401).send({ detail: 'Admin session expired' })
      }
      console.log("Invalid token")
      return reply.code(401).send({ detail: 'Invalid admin credentials' })
    }
  })

  // convenience guard for the handful of actions that should be
  // super_admin-only (e.g. deleting/creating other admin accounts) —
  // use as a second preHandler alongside authenticateAdmin
  fastify.decorate('requireSuperAdmin', async function (request, reply) {
    if (!request.currentAdmin || request.currentAdmin.role !== 'super_admin') {
      return reply.code(403).send({ detail: 'Super admin access required' })
    }
  })
})

