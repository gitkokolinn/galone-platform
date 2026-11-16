'use strict'
import fp from 'fastify-plugin'

// Live-event channel for the admin panel (/ws/admin).
//   fastify.adminConnections                    Set<socket>   (kept apart from wsConnections so
//                                                              admins never count as "online users")
//   fastify.broadcastToAdmins(type, data)       sends { type, data, timestamp } to every admin socket
//   fastify.emitAdminTx(type, payload)          same, but fills in payload.userName from users.username
//                                               when only userId is known. Never throws.
export default fp(async function (fastify) {
  const adminSockets = new Set()
  fastify.decorate('adminConnections', adminSockets)

  fastify.decorate('broadcastToAdmins', function (type, data = {}) {
    if (!adminSockets.size) return 0
    const message = JSON.stringify({ type, data, timestamp: new Date().toISOString() })
    let sent = 0
    for (const socket of adminSockets) {
      if (socket.readyState !== 1) { adminSockets.delete(socket); continue }
      try {
        socket.send(message)
        sent++
      } catch (err) {
        adminSockets.delete(socket)
        fastify.log.error(err, 'Error sending to admin socket')
      }
    }
    return sent
  })

  fastify.decorate('emitAdminTx', async function (type, payload = {}) {
    try {
      const data = { ...payload }
      if (data.userName === undefined && data.userId !== undefined && data.userId !== null) {
        const [[row]] = await fastify.mysql.query('SELECT username FROM users WHERE user_id = ?', [data.userId])
        data.userName = row ? row.username : null
      }
      fastify.broadcastToAdmins(type, data)
    } catch (err) {
      fastify.log.error(err, `emitAdminTx(${type}) failed`)
    }
  })
})

