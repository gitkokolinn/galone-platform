'use strict'
import { getUserLanguage } from '../../plugins/translations.js'

import {
  fetchDrawing, fetchUnclaimedBonusCount, fetchPrivateNotifications,
  fetchUserBonuses, fetchSystemNotifications
}  from '../../plugins/helpers.js'


export default async function wsHandler(connection, request) {
  console.log(connection, 'is connection')
  console.log(request, "is request")
  const fastify = request.server
  const {user_id} = connection.params
  console.log(user_id, 'is user_id')
  const socket = connection.socket

  console.log(user_id, 'is user_id')
  if (!fastify.wsConnections.has(user_id)) fastify.wsConnections.set(user_id, new Set())
  fastify.wsConnections.get(user_id).add(socket)
  try {
    console.log(`WS connection establisehd for user ${user_id}`)
    const drawing = await fetchDrawing(fastify.mysql)
    if (drawing) fastify.broadcastToUser(user_id, { type: 'drawing_status', data: drawing })

    const [[userRow]] = await fastify.mysql.query('SELECT balance FROM users WHERE user_id = ?', [user_id])
    if (userRow) fastify.broadcastToUser(user_id, { type: 'balance_update', data: { balance: Number(userRow.balance) } })

    const unclaimed = await fetchUnclaimedBonusCount(fastify.mysql, user_id)
    if (unclaimed > 0) {
      fastify.broadcastToUser(user_id, { type: 'unclaimed_bonuses', count: unclaimed, timestamp: new Date().toISOString() })
    }
  } catch (err) {
    fastify.log.error(err, `WS init push failed for user ${user_id}`)
  }

  // ── inbound message loop ─────────────────────────────────────────────
  socket.on('message', async raw => {
    let message
    try {
      message = JSON.parse(raw.toString())
    } catch {
      fastify.log.error(`Invalid JSON from user ${user_id}`)
      return
    }

    try {
      switch (message.type) {
        case 'ping': {
          let onlineCount = 0
          for (const set of fastify.wsConnections.values()) onlineCount += set.size
          fastify.broadcastToUser(user_id, { type: 'pong', timestamp: new Date().toISOString(), online_users_count: onlineCount })
          break
        }

        case 'get_balance': {
          const [[row]] = await fastify.mysql.query('SELECT balance FROM users WHERE user_id = ?', [user_id])
          if (row) fastify.broadcastToUser(user_id, { type: 'balance_update', data: { balance: Number(row.balance) } })
          break
        }

        case 'get_drawing': {
          const drawing = await fetchDrawing(fastify.mysql)
          if (drawing) fastify.broadcastToUser(user_id, { type: 'drawing_status', data: drawing })
          break
        }

        case 'get_private_notifications': {
          const lang = await getUserLanguage(fastify.mysql, user_id)
          const [notifications, unreadCount] = await fetchPrivateNotifications(fastify.mysql, user_id, 20, lang)
          fastify.broadcastToUser(user_id, { type: 'private_notifications_history', notifications, unread_count: unreadCount })
          break
        }

        case 'mark_all_notifications_read': {
          await fastify.mysql.query('UPDATE notifications SET is_seen = 1 WHERE user_id = ? AND is_seen = 0', [user_id])
          fastify.broadcastToUser(user_id, { type: 'notifications_marked_read' })
          break
        }

        case 'get_bonuses': {
          const [bonuses, unclaimed] = await Promise.all([
            fetchUserBonuses(fastify.mysql, user_id, 20),
            fetchUnclaimedBonusCount(fastify.mysql, user_id)
          ])
          fastify.broadcastToUser(user_id, { type: 'bonuses_list', bonuses, unclaimed_count: unclaimed })
          break
        }

        case 'get_system_notifications': {
          const [items, unreadCount] = await fetchSystemNotifications(fastify.mysql, user_id, 20)
          fastify.broadcastToUser(user_id, { type: 'system_notifications_list', notifications: items, unread_count: unreadCount })
          break
        }

        case 'get_user_bets': {
          const drawingId = message.drawing_id
          if (!drawingId) break
          const [oneBets] = await fastify.mysql.query(
            `SELECT id, resultOne, amount, status, created_at FROM requestone WHERE user_id = ? AND play_id = ?`,
            [user_id, drawingId]
          )
          const [twoBets] = await fastify.mysql.query(
            `SELECT id, resultOne, resultTwo, amount, status, created_at FROM requesttwo WHERE user_id = ? AND play_id = ?`,
            [user_id, drawingId]
          )
          fastify.broadcastToUser(user_id, {
            type: 'user_bets',
            data: {
              drawing_id: drawingId,
              one_bets: oneBets.map(b => ({ id: b.id, animal: b.resultOne, amount: Number(b.amount), status: b.status, created_at: b.created_at ? b.created_at.toISOString() : null })),
              two_bets: twoBets.map(b => ({ id: b.id, animal1: b.resultOne, animal2: b.resultTwo, amount: Number(b.amount), status: b.status, created_at: b.created_at ? b.created_at.toISOString() : null }))
            }
          })
          break
        }

        default:
          break
      }
    } catch (err) {
      fastify.log.error(err, `Error processing message from user ${user_id}`)
    }
  })

  socket.on('close', () => {
    const set = fastify.wsConnections.get(user_id)
    if (set) {
      set.delete(socket)
      if (set.size === 0) fastify.wsConnections.delete(user_id)
    }
  })
}

