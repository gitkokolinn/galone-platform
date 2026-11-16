'use strict'
import { vipSummary } from '../../plugins/vip.js'
import { mmtDateStr } from '../../lib/time.js'
import { getTranslation } from '../../plugins/translations.js'

// GET /vip/:user_id — current VIP, benefits, lifetime deposit, amount still needed for the next VIP
export async function getVip(request, reply) {
  const fastify = request.server
  const { user_id } = request.params
  if (!fastify.requireSelf(request, reply, user_id)) return
  const lang = request.currentUser.language === 'my' ? 'my' : 'ch'

  const [[u]] = await fastify.mysql.query('SELECT vip_level, lifetime_deposit FROM users WHERE user_id = ?', [user_id])
  if (!u) return reply.code(404).send({ detail: '用户不存在' })

  const [[today]] = await fastify.mysql.query(
    'SELECT amount, vip_level, rate FROM daily_deposit_bonus WHERE user_id = ? AND bonus_date = ?', [user_id, mmtDateStr()])
  const [ups] = await fastify.mysql.query(
    'SELECT from_level, to_level, lifetime_deposit, created_at FROM vip_upgrade_history WHERE user_id = ? ORDER BY id DESC LIMIT 20', [user_id])

  return {
    ...vipSummary(u.vip_level, u.lifetime_deposit),
    daily_bonus: {
      received_today: Boolean(today),
      today_amount: today ? Number(today.amount) : 0,
      message: today ? getTranslation(lang, 'daily_bonus_already') : null
    },
    upgrade_history: ups.map(x => ({
      from_level: x.from_level, to_level: x.to_level, lifetime_deposit: Number(x.lifetime_deposit),
      created_at: x.created_at ? x.created_at.toISOString() : null
    }))
  }
}

