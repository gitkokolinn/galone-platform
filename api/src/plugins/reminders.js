'use strict'
import fp from 'fastify-plugin'
import { tgSend, GROUPS, CHATS } from '../services/telegram.js'
import { STAFF } from '../services/staffTexts.js'

// Deposit + Withdraw staff reminders (Tasks 01 & 06) — owned by the MAIN backend, not the bot.
//  • 3 min reminder, 5 min reminder, 10 min escalation (each ONCE per request; stored in reminder_N_at)
//  • reading / claiming / "processing" does NOT stop them — only status completed/cancelled does
//  • survives restarts (state is in the DB). After downtime only the latest due message is sent.
//  • no new timer is ever started by "payment closed": requests can't be created while closed; open ones keep going.

const TICK_MS = 15_000
const KINDS = [
  { kind: 'deposit', table: 'recharge_requests', chat: () => GROUPS.RECHARGE },
  { kind: 'withdraw', table: 'withdraw_requests', chat: () => GROUPS.WITHDRAW }
]

export default fp(async function reminders(fastify) {
  let running = false

  async function tick() {
    if (running||fastify.operationsMaintenance) return
    running = true
    try {
      for (const { kind, table, chat } of KINDS) {
        const [rows] = await fastify.mysql.query(`
          SELECT id, user_id, amount, tg_chat_id, tg_message_id,
                 TIMESTAMPDIFF(SECOND, created_at, NOW()) AS age
            FROM ${table}
           WHERE status = 'pending' AND reminder_10_at IS NULL
             AND created_at > NOW() - INTERVAL 7 DAY
             AND (? IS NULL OR created_at >= ?)
             AND TIMESTAMPDIFF(SECOND, created_at, NOW()) >= 180
        `, [process.env.NOTIFICATIONS_SINCE?new Date(process.env.NOTIFICATIONS_SINCE):null,process.env.NOTIFICATIONS_SINCE?new Date(process.env.NOTIFICATIONS_SINCE):null])
        for (const r of rows) {
          const minutes = r.age >= 600 ? 10 : r.age >= 300 ? 5 : 3
          const col = `reminder_${minutes}_at`
          // claim the slot atomically: only the process that flips NULL → NOW() may send (no duplicates, even with 2 instances)
          const [upd] = await fastify.mysql.query(`
            UPDATE ${table} SET ${col} = NOW(),
                   reminder_3_at = COALESCE(reminder_3_at, NOW()),
                   reminder_5_at = IF(${minutes} >= 5, COALESCE(reminder_5_at, NOW()), reminder_5_at)
             WHERE id = ? AND status = 'pending' AND ${col} IS NULL
          `, [r.id])
          if (upd.affectedRows !== 1) continue

          const text = STAFF.reminder(kind, r.id, r.user_id, r.amount, minutes)
          const replyTo = r.tg_message_id && String(r.tg_chat_id) === String(chat()) ? r.tg_message_id : null
          await tgSend(chat(), text, { replyTo })
          if (minutes === 10 && CHATS.ESCALATION) await tgSend(CHATS.ESCALATION, text)
          fastify.broadcastToAdmins?.('request_reminder', { kind, id: r.id, minutes })
        }
      }
    } catch (err) {
      fastify.log.error(err, 'reminder tick failed')
    } finally {
      running = false
    }
  }

  const timer = setInterval(tick, TICK_MS)
  timer.unref?.()
  fastify.addHook('onReady', async () => { setTimeout(tick, 5000).unref?.() })
  fastify.addHook('onClose', async () => clearInterval(timer))
})

