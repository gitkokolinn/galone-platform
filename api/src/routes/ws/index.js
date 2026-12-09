import {trackPlayerPresence} from '../../services/playerPresence.js';
import {publicPaymentState} from '../../plugins/payment-service.js'
import {sessionMatches} from '../../services/authSessions.js'
import {verifyUserSession} from '../../services/userSessions.js'
'use strict'
import { getUserLanguage } from '../../plugins/translations.js'
import { drawWaitSnapshot } from '../../plugins/broadcast-helpers.js'

import {
  fetchDrawing,
  fetchUnclaimedBonusCount,
  fetchPrivateNotifications,
  fetchUserBonuses,
  fetchSystemNotifications
} from '../../plugins/helpers.js'

export default async function wsRoutes(fastify, opts) {
  // Public preview has its own identity and never runs private account queries.
  fastify.get('/guest', { websocket: true }, (socket,req) => {
    const guests = fastify.wsConnections.get('guest') || new Set()
    fastify.wsConnections.set('guest', guests)
    guests.add(socket)
    socket.lang = req.query?.lang==='ch'?'ch':'my'
    fetchDrawing(fastify.mysql).then(data => {
      if (socket.readyState === 1) socket.send(JSON.stringify({type:'drawing_update',data}))
    }).catch(err => fastify.log.error(err))
    socket.on('message', raw => {
      try { if (JSON.parse(raw.toString()).type === 'ping') socket.send(JSON.stringify({type:'pong'})) } catch {}
    })
    socket.on('close', () => { guests.delete(socket); if (!guests.size) fastify.wsConnections.delete('guest') })
  })
  fastify.get('/:user_id', { websocket: true }, async (socket, req) => {
    const request = req
    const fastify = request.server
    const { user_id } = request.params
    try {
      const token = String(req.query?.token || '')
      const identity = verifyUserSession(token, process.env.JWT_SECRET)
      if (String(identity.user_id) !== String(user_id)) throw new Error('wrong identity')
      const[[account]]=await fastify.mysql.query('SELECT auth_version FROM users WHERE user_id=?',[user_id])
      if(!sessionMatches(identity,account))throw new Error('session revoked')
    } catch {
      socket.close(4401, 'unauthorized')
      return
    }

    await trackPlayerPresence(fastify,socket,request,user_id)
    if(socket.readyState!==1)return
    console.log(user_id, 'is user_id')

    if (!user_id) {
      fastify.log.error('No user_id found in request params')
      socket.close()
      return
    }
    console.log("in 24")

    if (!fastify.wsConnections.has(user_id)) {
      fastify.wsConnections.set(user_id, new Set())
    }
    console.log("hello rom 28")
    fastify.wsConnections.get(user_id).add(socket)
    const[[review]]=await fastify.mysql.query('SELECT account_restricted,account_review_version FROM users WHERE user_id=?',[user_id]);
    if(socket.readyState===1)socket.send(JSON.stringify({type:'account_review',data:{account_restricted:!!Number(review?.account_restricted),account_review_version:Number(review?.account_review_version||0)}}))

    // language for public notifications: ?lang=ch|my from the browser wins,
    // otherwise it is read from users.language just below
    const queryLang = ['ch', 'my'].includes(request.query?.lang) ? request.query.lang : null
    socket.lang = queryLang || 'my'
    try {
        socket.send(JSON.stringify({ type: 'online_count', count: fastify.getOnlineCount() }))
    } catch {}
    fastify.scheduleOnlineCountBroadcast()


    try {
      console.log(`WS connection established for user ${user_id}`)

      if (!queryLang) {
        const [[langRow]] = await fastify.mysql.query(
          'SELECT language FROM users WHERE user_id = ?',
          [user_id]
        )
        if (langRow && langRow.language === 'my') socket.lang = 'my'
      }

      const drawing = await fetchDrawing(fastify.mysql)
         
      if (drawing) {
        fastify.broadcastToUser(user_id, {
          type: 'drawing_status',
          data: drawing
        })
      }

      // restore the waiting flag for a client that connects/reloads while a draw is pending
      const wait = drawWaitSnapshot()
      if (wait) {
        fastify.broadcastToUser(user_id, { type: 'draw_wait', ...wait, timestamp: new Date().toISOString() })
      }

      try {
        const pay = await fastify.paymentState()
        fastify.broadcastToUser(user_id, {type:'payment_status',...publicPaymentState(pay),timestamp:pay.server_time || new Date().toISOString()})
      } catch {}

      const [[userRow]] = await fastify.mysql.query(
        'SELECT balance FROM users WHERE user_id = ?',
        [user_id]
      )

      if (userRow) {
        fastify.broadcastToUser(user_id, {
          type: 'balance_update',
          data: {
            balance: Number(userRow.balance)
          }
        })
      }

      const unclaimed = await fetchUnclaimedBonusCount(
        fastify.mysql,
        user_id
      )

      if (unclaimed > 0) {
        fastify.broadcastToUser(user_id, {
          type: 'unclaimed_bonuses',
          count: unclaimed,
          timestamp: new Date().toISOString()
        })
      }
    } catch (err) {
      fastify.log.error(
        err,
        `WS init push failed for user ${user_id}`
      )
    }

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

            for (const set of fastify.wsConnections.values()) {
              onlineCount += set.size
            }

            fastify.broadcastToUser(user_id, {
              type: 'pong',
              timestamp: new Date().toISOString(),
              online_users_count: onlineCount
            })
            fastify.broadcastToUser(user_id, {
                type: 'online_count',
                count: fastify.getOnlineCount()
              })

            break
          }

          case 'get_balance': {
            const [[row]] = await fastify.mysql.query(
              'SELECT balance FROM users WHERE user_id = ?',
              [user_id]
            )

            if (row) {
              fastify.broadcastToUser(user_id, {
                type: 'balance_update',
                data: {
                  balance: Number(row.balance)
                }
              })
            }

            break
          }

          case 'get_drawing': {
            const drawing = await fetchDrawing(fastify.mysql)

            if (drawing) {
              fastify.broadcastToUser(user_id, {
                type: 'drawing_status',
                data: drawing
              })
            }

            break
          }

          case 'get_private_notifications': {
            const lang = await getUserLanguage(fastify.mysql, user_id)
            const [notifications, unreadCount] =
              await fetchPrivateNotifications(
                fastify.mysql,
                user_id,
                20,
                lang
              )

            fastify.broadcastToUser(user_id, {
              type: 'private_notifications_history',
              notifications,
              unread_count: unreadCount
            })

            break
          }

          case 'mark_all_notifications_read': {
            await fastify.mysql.query(
              'UPDATE notifications SET is_seen = 1 WHERE user_id = ? AND is_seen = 0',
              [user_id]
            )

            fastify.broadcastToUser(user_id, {
              type: 'notifications_marked_read'
            })

            break
          }

          case 'get_bonuses': {
            const [bonuses, unclaimed] = await Promise.all([
              fetchUserBonuses(fastify.mysql, user_id, 20),
              fetchUnclaimedBonusCount(fastify.mysql, user_id)
            ])

            fastify.broadcastToUser(user_id, {
              type: 'bonuses_list',
              bonuses,
              unclaimed_count: unclaimed
            })

            break
          }

          case 'get_system_notifications': {
            const [items, unreadCount] =
              await fetchSystemNotifications(
                fastify.mysql,
                user_id,
                20
              )

            fastify.broadcastToUser(user_id, {
              type: 'system_notifications_list',
              notifications: items,
              unread_count: unreadCount
            })

            break
          }

          case 'get_user_bets': {
            const drawingId = message.drawing_id

            if (!drawingId) break

            const [oneBets] = await fastify.mysql.query(
              `SELECT id, resultOne, amount, status, created_at
               FROM requestone
               WHERE user_id = ? AND play_id = ?`,
              [user_id, drawingId]
            )

            const [twoBets] = await fastify.mysql.query(
              `SELECT id, resultOne, resultTwo, amount, status, created_at
               FROM requesttwo
               WHERE user_id = ? AND play_id = ?`,
              [user_id, drawingId]
            )

            fastify.broadcastToUser(user_id, {
              type: 'user_bets',
              data: {
                drawing_id: drawingId,

                one_bets: oneBets.map(b => ({
                  id: b.id,
                  animal: b.resultOne,
                  amount: Number(b.amount),
                  status: b.status,
                  created_at: b.created_at
                    ? b.created_at.toISOString()
                    : null
                })),

                two_bets: twoBets.map(b => ({
                  id: b.id,
                  animal1: b.resultOne,
                  animal2: b.resultTwo,
                  amount: Number(b.amount),
                  status: b.status,
                  created_at: b.created_at
                    ? b.created_at.toISOString()
                    : null
                }))
              }
            })

            break
          }

          case 'set_language': {
            if (['ch', 'my'].includes(message.language)) {
              socket.lang = message.language
            }

            break
          }

          default:
            break
        }
      } catch (err) {
        fastify.log.error(
          err,
          `Error processing message from user ${user_id}`
        )
      }
    })

    socket.on('close', () => {
      const set = fastify.wsConnections.get(user_id)

      if (set) {
        set.delete(socket)

        if (set.size === 0) {
          fastify.wsConnections.delete(user_id)
        }
      }
        fastify.scheduleOnlineCountBroadcast()      
    })
  })
}
// COmmentedin server testing
