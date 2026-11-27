'use strict'
import fp from 'fastify-plugin'
import {trackOwnerJob} from '../services/ownerOperations.js'
import { mmtDateStr, mmtMinuteOfDay, mmtDateSql } from '../lib/time.js'
import { vipConfig } from './vip.js'

// Daily loss cashback (Task 11).
// Every day at 12:00 Myanmar time → for YESTERDAY (Myanmar day) calculate
//     real-money net loss × the user's CURRENT VIP cashback rate
// and store it in daily_cashback as status 'pending' (= unclaimed). Nothing is credited automatically,
// there is no expiry, and the user takes everything with one "Claim All" (controllers/api/cashback.js).
//
// "Real-money" loss: bonus / promotion credit must not produce cashback. The balance is one pool, so we
// subtract the promo credit the user received on that day (claimed bonuses incl. the daily first-deposit
// bonus + claimed cashback) from the day's net loss, never below 0. (See notes: exact tracking would need a separate promo wallet.)

const RUN_AT_MIN = 12 * 60
const NOT_REFUNDED = `NOT (d.resultOne = 'refund' OR d.resultTwo = 'refund' OR d.resultThree = 'refund')`
const HAS_RESULT = `d.resultOne <> 'none' AND d.resultTwo <> 'none' AND d.resultThree <> 'none'`

function addDaysStr(dateStr, n) {
  const [y, m, d] = dateStr.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d + n))
  return t.toISOString().slice(0, 10)
}

export async function generateCashback(fastify, forDate) {
  const conn = await fastify.mysql.getConnection()
  let created = 0
  try {
    const bet = (table) => `
      SELECT b.user_id, b.amount AS bet, CASE WHEN b.status = 'true' THEN b.commision ELSE 0 END AS win
        FROM ${table} b JOIN drawing d ON d.id = b.play_id
       WHERE ${mmtDateSql('b.created_at')} = ? AND b.status IN ('true','false') AND ${HAS_RESULT} AND ${NOT_REFUNDED}`
    const [users] = await conn.query(`
      SELECT user_id, SUM(bet) AS total_bet, SUM(win) AS total_win FROM (${bet('requestone')} UNION ALL ${bet('requesttwo')}) t
       GROUP BY user_id HAVING SUM(bet) > SUM(win)
    `, [forDate, forDate])

    for (const row of users) {
      const totalBet = Number(row.total_bet), totalWin = Number(row.total_win)
      const netLoss = totalBet - totalWin

      const [[promoBonus]] = await conn.query(
        `SELECT COALESCE(SUM(amount),0) AS v FROM bonuses WHERE user_id = ? AND status = 'claimed' AND ${mmtDateSql('claimed_at')} = ?`,
        [row.user_id, forDate])
      const [[promoCb]] = await conn.query(
        `SELECT COALESCE(SUM(total_amount),0) AS v FROM cashback_claims WHERE user_id = ? AND ${mmtDateSql('claimed_at')} = ?`,
        [row.user_id, forDate])
      const promoExcluded = Math.min(netLoss, Number(promoBonus.v) + Number(promoCb.v))
      const realLoss = netLoss - promoExcluded

      const [[u]] = await conn.query('SELECT vip_level FROM users WHERE user_id = ?', [row.user_id])
      if (!u) continue
      const level = Number(u.vip_level) || 1
      const rate = vipConfig(level).cashback_rate // current VIP at calculation time
      const amount = Math.floor(realLoss * rate)
      if (amount <= 0) continue

      const [ins] = await conn.query(`
        INSERT IGNORE INTO daily_cashback
          (user_id, date, total_bet_amount, total_win_amount, net_loss, cashback_amount, status, rate, vip_level, promo_excluded, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, NOW(), NOW())
      `, [row.user_id, forDate, totalBet, totalWin, netLoss, amount, rate, level, promoExcluded])
      if (ins.affectedRows === 1) {
        created++
        fastify.broadcastToUser(row.user_id, { type: 'cashback_available', data: { date: forDate, amount }, timestamp: new Date().toISOString() })
      }
    }
  } finally {
    conn.release()
  }
  return { for_date: forDate, users_count: created }
}

export default fp(async function cashbackJob(fastify) {
  const status=trackOwnerJob(fastify,'cashback')
  if (String(process.env.CASHBACK_SCHEDULER || 'on').toLowerCase() === 'off') {
    fastify.log.info('Cashback scheduler disabled (CASHBACK_SCHEDULER=off)')
    return
  }
  let running = false

  async function tick() {
    if (running) return
    running = true
    let conn
    try {
      const now = new Date()
      if (mmtMinuteOfDay(now) < RUN_AT_MIN) return // before 12:00 Myanmar time
      const today = mmtDateStr(now)

      conn = await fastify.mysql.getConnection()
      const [[lock]] = await conn.query(`SELECT GET_LOCK('cashback_job', 0) AS got`)
      if (!lock.got) return
      try {
        const [[done]] = await conn.query('SELECT run_date FROM cashback_runs WHERE run_date = ?', [today])
        if (done) { status.success(); return }
        status.start()
        const forDate = addDaysStr(today, -1)
        const result = await generateCashback(fastify, forDate)
        await conn.query('INSERT IGNORE INTO cashback_runs (run_date, for_date, users_count, created_at) VALUES (?, ?, ?, NOW())', [today, forDate, result.users_count])
        status.success()
        fastify.log.info(result, 'Daily cashback generated')
        if (result.users_count > 0) fastify.broadcastToAdmins('cashback_created', { period_date: forDate, users_count: result.users_count })
      } finally {
        await conn.query(`SELECT RELEASE_LOCK('cashback_job')`)
      }
    } catch (err) {
      status.fail()
      fastify.log.error(err, 'Cashback job failed (will retry on the next tick)')
    } finally {
      if (conn) conn.release()
      running = false
      status.finish()
    }
  }

  const first = setTimeout(tick, 20_000)
  const timer = setInterval(tick, 60_000)
  first.unref?.(); timer.unref?.()
  fastify.decorate('runCashbackFor', generateCashback.bind(null, fastify))
  fastify.addHook('onClose', async () => { clearTimeout(first); clearInterval(timer) })
})

