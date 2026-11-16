'use strict'
import { getPagination, paginated } from './_shared.js'

function resolveRange(query) {
  const end = query.end ? new Date(query.end) : new Date()
  const start = query.start ? new Date(query.start) : new Date(end.getTime() - 13 * 86400000)
  return {
    startStr: start.toISOString().slice(0, 10),
    endStr: end.toISOString().slice(0, 10)
  }
}

// GET /api/admin/reports/summary?start=YYYY-MM-DD&end=YYYY-MM-DD
export async function getSummary(request, reply) {
  const fastify = request.server
  const { startStr, endStr } = resolveRange(request.query)

  const [[rechargeAgg]] = await fastify.mysql.query(`
    SELECT COALESCE(SUM(amount), 0) AS v FROM recharge_requests
    WHERE status = 'completed' AND DATE(updated_at) BETWEEN ? AND ?
  `, [startStr, endStr])
  const [[withdrawAgg]] = await fastify.mysql.query(`
    SELECT COALESCE(SUM(amount), 0) AS v FROM withdraw_requests
    WHERE status = 'completed' AND DATE(updated_at) BETWEEN ? AND ?
  `, [startStr, endStr])
  const [[bonusAgg]] = await fastify.mysql.query(`
    SELECT COALESCE(SUM(amount), 0) AS v FROM bonuses
    WHERE status='claimed' AND DATE(claimed_at) BETWEEN ? AND ?
  `, [startStr, endStr])
  const [[newUsersAgg]] = await fastify.mysql.query(`
    SELECT COUNT(*) AS c FROM users WHERE DATE(created_at) BETWEEN ? AND ?
  `, [startStr, endStr])

  return {
    range: { start: startStr, end: endStr },
    total_recharge: Number(rechargeAgg.v),
    total_withdraw: Number(withdrawAgg.v),
    net: Number(rechargeAgg.v) - Number(withdrawAgg.v),
    total_bonus_paid: Number(bonusAgg.v),
    new_users: newUsersAgg.c
  }
}

// GET /api/admin/reports/daily?start=YYYY-MM-DD&end=YYYY-MM-DD
export async function getDaily(request, reply) {
  const fastify = request.server
  const { page, limit, offset } = getPagination(request, 14, 90)
  const { startStr, endStr } = resolveRange(request.query)

  const [rows] = await fastify.mysql.query(`
    SELECT d.day,
      COALESCE(r.recharge, 0) AS recharge,
      COALESCE(w.withdraw, 0) AS withdraw,
      COALESCE(nu.new_users, 0) AS new_users,
      COALESCE(b.bonus_paid, 0) AS bonus_paid
    FROM (
      SELECT DATE(updated_at) AS day FROM recharge_requests WHERE status = 'completed' AND DATE(updated_at) BETWEEN ? AND ?
      UNION
      SELECT DATE(updated_at) AS day FROM withdraw_requests WHERE status = 'completed' AND DATE(updated_at) BETWEEN ? AND ?
    ) d
    LEFT JOIN (
      SELECT DATE(updated_at) AS day, SUM(amount) AS recharge FROM recharge_requests
      WHERE status = 'completed' AND DATE(updated_at) BETWEEN ? AND ? GROUP BY DATE(updated_at)
    ) r ON r.day = d.day
    LEFT JOIN (
      SELECT DATE(updated_at) AS day, SUM(amount) AS withdraw FROM withdraw_requests
      WHERE status = 'completed' AND DATE(updated_at) BETWEEN ? AND ? GROUP BY DATE(updated_at)
    ) w ON w.day = d.day
    LEFT JOIN (
      SELECT DATE(created_at) AS day, COUNT(*) AS new_users FROM users
      WHERE DATE(created_at) BETWEEN ? AND ? GROUP BY DATE(created_at)
    ) nu ON nu.day = d.day
    LEFT JOIN (
      SELECT DATE(created_at) AS day, SUM(amount) AS bonus_paid FROM bonuses
      WHERE DATE(created_at) BETWEEN ? AND ? GROUP BY DATE(created_at)
    ) b ON b.day = d.day
    ORDER BY d.day DESC
    LIMIT ? OFFSET ?
  `, [
    startStr, endStr, startStr, endStr,
    startStr, endStr, startStr, endStr,
    startStr, endStr, startStr, endStr,
    limit, offset
  ])

  const [[{ total }]] = await fastify.mysql.query(`
    SELECT COUNT(DISTINCT day) AS total FROM (
      SELECT DATE(updated_at) AS day FROM recharge_requests WHERE status = 'completed' AND DATE(updated_at) BETWEEN ? AND ?
      UNION
      SELECT DATE(updated_at) AS day FROM withdraw_requests WHERE status = 'completed' AND DATE(updated_at) BETWEEN ? AND ?
    ) t
  `, [startStr, endStr, startStr, endStr])

  const data = rows.map(r => ({
    date: r.day,
    recharge: Number(r.recharge),
    withdraw: Number(r.withdraw),
    newUsers: r.new_users,
    bonusPaid: Number(r.bonus_paid)
  }))

  return paginated(data, total, page, limit)
}

// GET /api/admin/reports/export?start=YYYY-MM-DD&end=YYYY-MM-DD
export async function exportCsv(request, reply) {
  const fastify = request.server
  const { startStr, endStr } = resolveRange(request.query)

  const [rows] = await fastify.mysql.query(`
    SELECT DATE(updated_at) AS day, SUM(amount) AS recharge
    FROM recharge_requests WHERE status = 'completed' AND DATE(updated_at) BETWEEN ? AND ?
    GROUP BY DATE(updated_at)
  `, [startStr, endStr])
  const [wRows] = await fastify.mysql.query(`
    SELECT DATE(updated_at) AS day, SUM(amount) AS withdraw
    FROM withdraw_requests WHERE status = 'completed' AND DATE(updated_at) BETWEEN ? AND ?
    GROUP BY DATE(updated_at)
  `, [startStr, endStr])

  const withdrawByDay = Object.fromEntries(wRows.map(r => [r.day, Number(r.withdraw)]))
  const byDay = rows.map(r => ({
    date: r.day,
    recharge: Number(r.recharge),
    withdraw: withdrawByDay[r.day] || 0
  }))

  const header = 'date,recharge,withdraw,net\n'
  const body = byDay
    .map(r => `${r.date},${r.recharge},${r.withdraw},${r.recharge - r.withdraw}`)
    .join('\n')

  reply
    .header('Content-Type', 'text/csv')
    .header('Content-Disposition', `attachment; filename="report-${startStr}-to-${endStr}.csv"`)
    .send(header + body)
}

// ---------------------------------------------------------------------------
// Date-form report
// ---------------------------------------------------------------------------
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const MAX_RANGE_DAYS = 366

function isValidDate(str) {
  if (typeof str !== 'string' || !DATE_RE.test(str)) return false
  const d = new Date(`${str}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === str
}

// GET  /api/admin/reports/by-date?date=YYYY-MM-DD            (single day)
// GET  /api/admin/reports/by-date?start=YYYY-MM-DD&end=YYYY-MM-DD
// POST /api/admin/reports/by-date   body: { date } or { start, end }
export async function getReportByDate(request, reply) {
  const fastify = request.server
  const input = { ...(request.query || {}), ...(request.body || {}) }

  const start = input.date || input.start
  const end = input.date || input.end || start

  if (!start) return reply.code(400).send({ detail: 'date (or start and end) is required, format YYYY-MM-DD' })
  if (!isValidDate(start) || !isValidDate(end)) {
    return reply.code(400).send({ detail: 'Invalid date, expected format YYYY-MM-DD' })
  }
  if (start > end) return reply.code(400).send({ detail: 'start must not be after end' })
  const days = (new Date(`${end}T00:00:00Z`) - new Date(`${start}T00:00:00Z`)) / 86400000 + 1
  if (days > MAX_RANGE_DAYS) {
    return reply.code(400).send({ detail: `Range too large (max ${MAX_RANGE_DAYS} days)` })
  }

  const q = (sql, params) => fastify.mysql.query(sql, params).then(([rows]) => rows)
  const range = [start, end]

  const [
    [recharge], [withdraw], [bonus], [newUsers],
    betsOne, betsTwo, dailyRecharge, dailyWithdraw, dailyNewUsers
  ] = await Promise.all([
    q(`SELECT COUNT(*) AS c, COALESCE(SUM(amount), 0) AS v FROM recharge_requests
       WHERE status = 'completed' AND DATE(updated_at) BETWEEN ? AND ?`, range),
    q(`SELECT COUNT(*) AS c, COALESCE(SUM(amount), 0) AS v FROM withdraw_requests
       WHERE status = 'completed' AND DATE(updated_at) BETWEEN ? AND ?`, range),
    q(`SELECT COUNT(*) AS c, COALESCE(SUM(amount), 0) AS v FROM bonuses
       WHERE status='claimed' AND DATE(claimed_at) BETWEEN ? AND ?`, range),
    q(`SELECT COUNT(*) AS c FROM users WHERE DATE(created_at) BETWEEN ? AND ?`, range),
    // won bets (status = 'true') carry the payout in `commision`
    q(`SELECT DATE(d.ended_at) AS day, COUNT(*) AS bets, COALESCE(SUM(b.amount), 0) AS staked,
              COALESCE(SUM(b.commision),0) AS payout
       FROM requestone b JOIN drawing d ON d.id=b.play_id WHERE b.status IN ('true','false') AND DATE(d.ended_at) BETWEEN ? AND ? GROUP BY DATE(d.ended_at)`, range),
    q(`SELECT DATE(d.ended_at) AS day, COUNT(*) AS bets, COALESCE(SUM(b.amount), 0) AS staked,
              COALESCE(SUM(b.commision),0) AS payout
       FROM requesttwo b JOIN drawing d ON d.id=b.play_id WHERE b.status IN ('true','false') AND DATE(d.ended_at) BETWEEN ? AND ? GROUP BY DATE(d.ended_at)`, range),
    q(`SELECT DATE(updated_at) AS day, SUM(amount) AS v FROM recharge_requests
       WHERE status = 'completed' AND DATE(updated_at) BETWEEN ? AND ? GROUP BY DATE(updated_at)`, range),
    q(`SELECT DATE(updated_at) AS day, SUM(amount) AS v FROM withdraw_requests
       WHERE status = 'completed' AND DATE(updated_at) BETWEEN ? AND ? GROUP BY DATE(updated_at)`, range),
    q(`SELECT DATE(created_at) AS day, COUNT(*) AS c FROM users
       WHERE DATE(created_at) BETWEEN ? AND ? GROUP BY DATE(created_at)`, range)
  ])

  const [[bettors]] = await fastify.mysql.query(`
    SELECT COUNT(DISTINCT user_id) AS c FROM (
      SELECT b.user_id FROM requestone b JOIN drawing d ON d.id=b.play_id WHERE b.status IN ('true','false') AND DATE(d.ended_at) BETWEEN ? AND ?
      UNION
      SELECT b.user_id FROM requesttwo b JOIN drawing d ON d.id=b.play_id WHERE b.status IN ('true','false') AND DATE(d.ended_at) BETWEEN ? AND ?
    ) t
  `, [start, end, start, end])

  const dayKey = d => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10))

  // one entry per calendar day in the range, zero-filled
  const perDay = new Map()
  for (let i = 0; i < days; i++) {
    const key = new Date(new Date(`${start}T00:00:00Z`).getTime() + i * 86400000).toISOString().slice(0, 10)
    perDay.set(key, { date: key, recharge: 0, withdraw: 0, newUsers: 0, bets: 0, betAmount: 0, betPayout: 0 })
  }
  for (const r of dailyRecharge) { const d = perDay.get(dayKey(r.day)); if (d) d.recharge = Number(r.v) }
  for (const r of dailyWithdraw) { const d = perDay.get(dayKey(r.day)); if (d) d.withdraw = Number(r.v) }
  for (const r of dailyNewUsers) { const d = perDay.get(dayKey(r.day)); if (d) d.newUsers = Number(r.c) }
  for (const r of [...betsOne, ...betsTwo]) {
    const d = perDay.get(dayKey(r.day))
    if (!d) continue
    d.bets += Number(r.bets)
    d.betAmount += Number(r.staked)
    d.betPayout += Number(r.payout)
  }

  const betTotals = [...betsOne, ...betsTwo].reduce(
    (a, r) => ({ count: a.count + Number(r.bets), amount: a.amount + Number(r.staked), payout: a.payout + Number(r.payout) }),
    { count: 0, amount: 0, payout: 0 }
  )

  return {
    range: { start, end, days },
    recharge: { count: recharge.c, amount: Number(recharge.v) },
    withdraw: { count: withdraw.c, amount: Number(withdraw.v) },
    net: Number(recharge.v) - Number(withdraw.v),
    bets: {
      count: betTotals.count,
      totalAmount: betTotals.amount,
      totalPayout: betTotals.payout,
      profit: betTotals.amount - betTotals.payout,
      bettors: bettors.c
    },
    bonus: { count: bonus.c, amount: Number(bonus.v) },
    newUsers: newUsers.c,
    daily: [...perDay.values()]
  }
}

