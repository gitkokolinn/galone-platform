import {verifyMainAdmin} from '../../services/mainAdmin.js';
'use strict'
import jwt from 'jsonwebtoken'

// MUST match the secret authenticateAdmin() verifies with (routes/api/admin/admin-auth.js)
const ADMIN_SECRET_KEY = process.env.ADMIN_JWT_SECRET

function extractToken(req) {
  const authHeader = req.headers.authorization
  if (authHeader) {
    const parts = authHeader.split(' ')
    if (parts.length === 2 && parts[0].toLowerCase() === 'bearer') return parts[1]
  }
  // browsers cannot set headers on a WebSocket, so the panel passes ?token=
  if (req.query && req.query.token) return String(req.query.token)
  return req.cookies ? req.cookies.admin_token : null
}

// GET /ws/admin — live events for the admin panel.
// Registered under the '/ws' prefix. Static '/admin' wins over the '/:user_id' param route.
export default async function adminWsRoutes(fastify) {
  fastify.get('/admin', { websocket: true }, async (socket, req) => {
    const token = extractToken(req)
    let admin
    try {
      if (!token) throw new Error('missing token')
      admin = await verifyMainAdmin(fastify.mysql,token)
    } catch (err) {
      try { socket.close(4401, 'unauthorized') } catch { /* noop */ }
      return
    }

    const check=setInterval(async()=>{try{await verifyMainAdmin(fastify.mysql,token)}catch{socket.close(4401,'session expired')}},15000);check.unref();
    fastify.adminConnections.add(socket)
    fastify.log.info(`Admin ${admin.admin_id} connected to /ws/admin`)

    socket.on('message', raw => {
      let message
      try { message = JSON.parse(raw.toString()) } catch { return }
      if (message && message.type === 'ping') {
        try { socket.send(JSON.stringify({ type: 'pong', timestamp: new Date().toISOString() })) } catch { /* noop */ }
      }
    })

    const cleanup = () => {clearInterval(check);fastify.adminConnections.delete(socket)}
    socket.on('close', cleanup)
    socket.on('error', cleanup)
  })
}

