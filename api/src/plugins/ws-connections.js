'use strict'
import fp from 'fastify-plugin'
import { getUserLanguage, pickText } from './translations.js'

export default fp(async function (fastify, opts) {
  const connections = new Map() 



    // number of OPEN websocket connections right now
  function countOnline() {
    let n = 0
    for (const sockets of fastify.wsConnections.values()) {
      for (const socket of sockets) if (socket.readyState === 1) n++
    }
    return n
  }
  fastify.decorate('getOnlineCount', countOnline)

  // push { type: 'online_count' } to everyone, at most once per second
  let onlineTimer = null
  fastify.decorate('scheduleOnlineCountBroadcast', function () {
    if (onlineTimer) return
    onlineTimer = setTimeout(() => {
      onlineTimer = null
      fastify.broadcastToAll({ type: 'online_count', count: countOnline() })
    }, 1000)
  })
  fastify.addHook('onClose', async () => { if (onlineTimer) clearTimeout(onlineTimer) })
  if (!fastify.hasDecorator('wsConnections')) {
    fastify.decorate('wsConnections', new Map())
  }

  fastify.decorate('broadcastToUser', function (userId, payload) {
    const sockets = fastify.wsConnections.get(String(userId))
    if (!sockets) return
    const message = JSON.stringify(payload)
    for (const socket of sockets) {
      if (socket.readyState === 1) socket.send(message) // 1 = OPEN
    }
  })

  fastify.decorate('broadcastToAll', function (payload) {
  const message = JSON.stringify(payload)
  let sentCount = 0
  let failedCount = 0

  for (const sockets of fastify.wsConnections.values()) {
    for (const socket of sockets) {
      if (socket.readyState !== 1) continue
      if (socket.bufferedAmount > 1048576) { socket.terminate(); continue } // skip sockets that aren't OPEN
      try {
        socket.send(message)
        sentCount++
      } catch (error) {
        failedCount++
        fastify.log.error(error, 'Error sending to socket')
      }
    }
  }

  return { sent: sentCount, failed: failedCount }
})

  // The public ticker shows the newest bet. Keep every entry in SQL, while
  // coalescing this display update so a busy round does not fan out N² messages.
  let betTickerTimer = null, latestBetTicker = null
  fastify.decorate('queueBetPublicNotification', function (payload) {
    latestBetTicker = payload
    if (betTickerTimer) return
    betTickerTimer = setTimeout(() => {
      betTickerTimer = null
      fastify.broadcastPublicNotification(latestBetTicker)
    }, 250)
    betTickerTimer.unref()
  })
  fastify.addHook('onClose', async () => { if (betTickerTimer) clearTimeout(betTickerTimer) })

  // language of each socket ('ch' | 'my'). Set by the websocket route on connect,
  // and kept in sync when the user changes language.
  fastify.decorate('setUserLanguage', function (userId, lang) {
    const sockets = fastify.wsConnections.get(String(userId))
    if (!sockets) return
    for (const socket of sockets) socket.lang = lang === 'my' ? 'my' : 'ch'
  })

  // public_not.
  // Falls back to the Chinese message when there is no Myanmar text.
  fastify.decorate('broadcastPublicNotification', function ({ user_id, message, myanmar_message }) {
    const base = { type: 'public_notification', timestamp: new Date().toISOString() }
    if (user_id !== undefined && user_id !== null) base.user_id = user_id
    const chPayload = JSON.stringify({ ...base, message })
    const myPayload = JSON.stringify({ ...base, message: myanmar_message || message })

    let sentCount = 0
    let failedCount = 0
    for (const sockets of fastify.wsConnections.values()) {
      for (const socket of sockets) {
        if (socket.readyState !== 1) continue
      if (socket.bufferedAmount > 1048576) { socket.terminate(); continue }
        try {
          socket.send(socket.lang === 'my' ? myPayload : chPayload)
          sentCount++
        } catch (error) {
          failedCount++
          fastify.log.error(error, 'Error sending public notification')
        }
      }
    }
    return { sent: sentCount, failed: failedCount }
  })

  // private (per-user) notification. `texts` = { ch, my }.
  // The user gets `message` in THEIR language (users.language); `myanmar_message` is always included.
  fastify.decorate('sendPrivateNotification', async function (userId, texts, extra = {}) {
    const lang = await getUserLanguage(fastify.mysql, userId)
    fastify.broadcastToUser(userId, {
      type: 'private_notification',
      user_id: userId,
      ...extra,
      message: pickText(texts, lang),
      myanmar_message: texts.my || null,
      timestamp: new Date().toISOString()
    })
  })

  fastify.decorate('broadcastToUsers', function (userIds, payload) {
    const message = JSON.stringify(payload)
    for (const id of userIds) {
      const sockets = fastify.wsConnections.get(String(id))
      if (!sockets) continue
      for (const socket of sockets) {
        if (socket.readyState === 1) socket.send(message)
      }
    }
  })
})
