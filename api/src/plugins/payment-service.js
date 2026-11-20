'use strict'
import fp from 'fastify-plugin'
import { toMmt, mmtMinuteOfDay, mmtWallToUtc, formatMmt, dateToDbStr, dbStrToDate } from '../lib/time.js'
import { STAFF } from '../services/staffTexts.js'

// ── Payment service hours (Task 08) ──────────────────────────────────────
// Deposit/withdraw service: AUTO open 11:30 → 00:30 (next day) Myanmar time.
// (The GAME hours 12:00 PM–12:00 AM are NOT handled here; they stay in the bot.)
// Manual /payment_on and /payment_off beat the schedule, and are reset at the next payment cycle:
//   manual OPEN   → stays open until the end of the current/next scheduled window (00:30 close), or a manual close
//   manual CLOSED → stays closed until the next scheduled window starts (11:30), or a manual open

const OPEN_MIN = 11 * 60 + 30
const CLOSE_MIN = 30

function ymd(d) { const m = toMmt(d); return [m.getUTCFullYear(), m.getUTCMonth() + 1, m.getUTCDate()] }
function addDays([y, m, d], n) {
  const t = new Date(Date.UTC(y, m - 1, d + n))
  return [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()]
}
function windowFrom(startYmd) {
  const [y, m, d] = startYmd
  return { start: mmtWallToUtc(y, m, d, 11, 30), end: mmtWallToUtc(...addDays(startYmd, 1), 0, 30) }
}

export function scheduleInfo(now = new Date()) {
  const min = mmtMinuteOfDay(now)
  const today = ymd(now)
  if (min >= OPEN_MIN) return { inside: true, current: windowFrom(today), next: windowFrom(addDays(today, 1)) }
  if (min < CLOSE_MIN) return { inside: true, current: windowFrom(addDays(today, -1)), next: windowFrom(today) }
  return { inside: false, current: null, next: windowFrom(today) }
}

export function overrideUntilFor(mode, now = new Date()) {
  const s = scheduleInfo(now)
  if (mode === 'open') return s.inside ? s.current.end : s.next.end
  return s.next.start // 'closed'
}

export function computePaymentState(row, now = new Date()) {
  const sched = scheduleInfo(now)
  const override = row?.payment_override || 'none'
  const until = dbStrToDate(row?.payment_override_until)
  const manualActive = override !== 'none' && until && now < until
  const open = manualActive ? override === 'open' : sched.inside
  const mode = manualActive ? 'MANUAL' : 'AUTO'
  const myanmarTime = formatMmt(now)
  return {
    open,
    mode,
    override: manualActive ? override : 'none',
    override_until: manualActive ? until.toISOString() : null,
    override_by: manualActive ? (row.payment_override_by || null) : null,
    reason: open ? null : manualActive ? 'manual_closed' : 'outside_service_hours',
    next_open_at: open ? null : (manualActive ? until : sched.next.start).toISOString(),
    closes_at: open ? (manualActive ? until : sched.current.end).toISOString() : null,
    scheduled_open: sched.inside,
    schedule: { open: '11:30', close: '00:30', timezone: 'Asia/Yangon (UTC+06:30)' },
    myanmar_time: myanmarTime,
    status_line: STAFF.paymentStatusLine(open, mode, myanmarTime)
  }
}

function actorLabel(actor) {
  if (!actor) return 'system'
  if (typeof actor === 'string') return actor.slice(0, 100)
  const id = actor.telegram_id || actor.id || ''
  return `${actor.name || actor.username || ''}${id ? `(${id})` : ''}`.slice(0, 100) || 'unknown'
}

export default fp(async function paymentService(fastify) {
  async function readRow(connection = fastify.mysql) {
    const [[row]] = await connection.query(
      'SELECT payment_override, payment_override_until, payment_override_by, payment_override_at FROM settings LIMIT 1'
    )
    return row || null
  }

  async function paymentState(connection = fastify.mysql) {
    return computePaymentState(await readRow(connection))
  }

  // mode: 'open' | 'closed' | 'auto'
  async function setPaymentOverride(mode, actor = 'system') {
    const now = new Date()
    let until = null
    if (mode === 'open' || mode === 'closed') until = overrideUntilFor(mode, now)
    const override = mode === 'auto' ? 'none' : mode
    await fastify.mysql.query(`
      UPDATE settings SET payment_override = ?, payment_override_until = ?, payment_override_by = ?, payment_override_at = NOW()
    `, [override, until ? dateToDbStr(until) : null, actorLabel(actor)])
    await fastify.mysql.query(
      `INSERT INTO payment_events (action, actor, until_at, created_at) VALUES (?, ?, ?, NOW())`,
      [mode === 'auto' ? 'auto' : (mode === 'open' ? 'on' : 'off'), actorLabel(actor), until ? dateToDbStr(until) : null]
    ).catch(() => {})
    const state = await paymentState()
    announce(state)
    return state
  }

  let lastOpen = null
  function announce(state) {
    lastOpen = state.open
    const payload = { type: 'payment_status', open: state.open, mode: state.mode, timestamp: new Date().toISOString() }
    fastify.broadcastToAll(payload)
    fastify.broadcastToAdmins('payment_status', { open: state.open, mode: state.mode, myanmar_time: state.myanmar_time })
  }

  fastify.decorate('paymentState', paymentState)
  fastify.decorate('setPaymentOverride', setPaymentOverride)

  // detects AUTO open/close transitions (so the website updates without a refresh) and clears expired overrides
  async function tick() {
    try {
      const row = await readRow()
      if (!row) return
      const now = new Date()
      const until = dbStrToDate(row.payment_override_until)
      if (row.payment_override !== 'none' && (!until || now >= until)) {
        await fastify.mysql.query(`UPDATE settings SET payment_override = 'none', payment_override_until = NULL`)
        fastify.log.info('Payment manual override expired → back to AUTO schedule')
        row.payment_override = 'none'
      }
      const state = computePaymentState(row, now)
      if (lastOpen === null) { lastOpen = state.open; return }
      if (state.open !== lastOpen) announce(state)
    } catch (err) {
      fastify.log.error(err, 'payment tick failed')
    }
  }

  const timer = setInterval(tick, 20_000)
  timer.unref?.()
  fastify.addHook('onReady', async () => { await tick() })
  fastify.addHook('onClose', async () => clearInterval(timer))
})

