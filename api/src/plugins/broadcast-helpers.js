'use strict'
import {createHash} from 'node:crypto'
import { tBoth } from './translations.js'


// ── "result is late" banner state ──────────────────────────────────────
// Set by POST /api/broadcast/result-delayed, cleared by result-delay-cleared (and
// automatically when a result / cancel / new round is broadcast). Kept so a client that
// connects or reloads mid-delay can restore the banner (the bot does not re-send it).
// In memory only: a backend restart forgets it.
let resultDelay = null   // { drawing_id, closed_at (epoch seconds), message, started_at }

export function getResultDelay() { return resultDelay }
export function setResultDelay(state) { resultDelay = state }
export function clearResultDelayState() {
  const had = resultDelay
  resultDelay = null
  return had
}

// ── "waiting for the draw" state (drives the flag on the stream) ───────
// closed_at = epoch SECONDS when betting closed (server clock). draw_started flips when the bot reports
// that staff pressed the draw button. Phase seen by clients: waiting → drawing → delayed (result-delayed).
let drawWait = null   // { drawing_id, closed_at, draw_started }

export function nowSec() { return Date.now() / 1000 }
export function elapsedSince(closedAt) {
  return Math.max(0, Math.round((nowSec() - closedAt) * 10) / 10)
}
export function getDrawWait() { return drawWait }
export function setDrawWait(state) { drawWait = state }

// forget everything about the current wait (new round, result, cancel…)
export function clearWaitState() {
  drawWait = null
  return clearResultDelayState()
}

// what a client needs to rebuild the flag, or null
export function drawWaitSnapshot() {
  const d = drawWait
  const delay = resultDelay
  if (!d && !delay) return null
  const drawing_id = d ? d.drawing_id : delay.drawing_id
  const closed_at = d ? d.closed_at : delay.closed_at
  const phase = delay ? 'delayed' : (d && d.draw_started ? 'drawing' : 'waiting')
  // the three approved waiting texts. They live in the Game Status area; ONE timer counting up from the betting-close time.
  const key = phase === 'delayed' ? 'phase_delayed' : phase === 'drawing' ? 'phase_drawing' : 'phase_waiting'
  return { drawing_id, closed_at, phase, elapsed_sec: elapsedSince(closed_at), message: tBoth(key) }
}

export async function getLastDrawings(fastify, limit = 10) {
  const [rows] = await fastify.mysql.query(`
    SELECT id, resultOne, resultTwo, resultThree, created_at
    FROM drawing
    WHERE resultOne != 'none' AND resultTwo != 'none'
      AND resultThree != 'none' AND resultOne != 'refund'
    ORDER BY id DESC LIMIT ?
  `, [limit])
  return rows.map(r => ({
    id: r.id, resultOne: r.resultOne, resultTwo: r.resultTwo, resultThree: r.resultThree,
    created_at: r.created_at ? r.created_at.toISOString() : null
  }))
}

export async function getUserBalance(fastify, userId) {
  const [[row]] = await fastify.mysql.query('SELECT balance FROM users WHERE user_id = ?', [userId])
  return row ? Number(row.balance) : null
}

export async function getUserVerifiedRechargeAmount(fastify, userId) {
  const [[row]] = await fastify.mysql.query('SELECT verified_recharge_amount FROM users WHERE user_id = ?', [userId])
  return row ? Number(row.verified_recharge_amount) : null
}

export async function getUserBonuses(fastify, userId) {
  const [rows] = await fastify.mysql.query(`
    SELECT id, amount, description, status, bonus_type, created_at, claimed_at
    FROM bonuses WHERE user_id = ? ORDER BY created_at DESC
  `, [userId])
  return rows.map(b => ({
    id: b.id, amount: Number(b.amount), description: b.description,
    status: b.status, bonus_type: b.bonus_type,
    created_at: b.created_at ? b.created_at.toISOString() : null,
    claimed_at: b.claimed_at ? b.claimed_at.toISOString() : null
  }))
}

// Serialize and coalesce display snapshots. HTTP bet acknowledgements must not
// wait for a global fan-out, and a final update must survive a short burst.
const betBroadcasts = new WeakMap()
export async function broadcastDrawingBets(fastify, playId) {
  let states = betBroadcasts.get(fastify)
  if (!states) { states = new Map(); betBroadcasts.set(fastify, states) }
  let state = states.get(playId)
  if (!state) {
    state = { dirty: false, timer: null, running: false, hash: null, lastSent: 0 }
    states.set(playId, state)
    // Retain only a bounded recent cache; never cancel a pending final update.
    if (states.size > 32) for (const [id, cached] of states) {
      if (states.size <= 32) break
      if (id !== playId && !cached.timer && !cached.running) states.delete(id)
    }
  }
  state.dirty = true
  if (state.timer || state.running) return
  const flush = async () => {
    state.timer = null; state.running = true; state.dirty = false
    try { await pushDrawingBets(fastify, playId, state) }
    catch (error) { fastify.log.error(error, 'Could not refresh drawing bets') }
    finally {
      state.running = false; state.lastSent = Date.now()
      if (state.dirty) { state.timer = setTimeout(flush, 2000); state.timer.unref() }
    }
  }
  state.timer = setTimeout(flush, Math.max(250, state.lastSent + 2000 - Date.now())); state.timer.unref()
}
async function pushDrawingBets(fastify, playId, state) {
  const [oneRows] = await fastify.mysql.query(`
    SELECT r.id, r.user_id, u.username, r.resultOne, r.amount, r.status, r.created_at
    FROM requestone r JOIN users u ON r.user_id = u.user_id
    WHERE r.play_id = ? ORDER BY r.created_at DESC
  `, [playId])
  const oneBets = oneRows.map(b => ({
    id: b.id, user_id: String(b.user_id), username: b.username,
    animal: b.resultOne, amount: Number(b.amount), status: b.status,
    created_at: b.created_at ? b.created_at.toISOString() : null
  }))

  const [twoRows] = await fastify.mysql.query(`
    SELECT r.id, r.user_id, u.username, r.resultOne, r.resultTwo, r.amount, r.status, r.created_at
    FROM requesttwo r JOIN users u ON r.user_id = u.user_id
    WHERE r.play_id = ? ORDER BY r.created_at DESC
  `, [playId])
  const twoBets = twoRows.map(b => ({
    id: b.id, user_id: String(b.user_id), username: b.username,
    animal1: b.resultOne, animal2: b.resultTwo, amount: Number(b.amount), status: b.status,
    created_at: b.created_at ? b.created_at.toISOString() : null
  }))

  const totalAmount = [...oneBets, ...twoBets].reduce((sum, b) => sum + b.amount, 0)
  const totalCount = oneBets.length + twoBets.length

  // simple content hash to skip redundant broadcasts — doesn't need to be
  // cryptographic, just cheap and stable for the same inputs
  const dataHash = createHash('sha256').update(JSON.stringify([oneBets, twoBets])).digest('hex')
  if (state.hash === dataHash) return
  state.hash = dataHash

  fastify.broadcastToAll({
    type: 'drawing_bets_update',
    play_id: playId,
    data: { one_bets: oneBets, two_bets: twoBets, total_bets_count: totalCount, total_bets_amount: totalAmount },
    timestamp: new Date().toISOString()
  })

  fastify.log.info(`Broadcasted bets for drawing ${playId} (${totalCount} bets, ${totalAmount.toFixed(0)} MMK)`)
}

// builds the WHERE clause for role/target-scoped bonus + notification broadcasts
export function buildRoleWhere(role, target) {
  const conditions = []
  if (role === 'vip') conditions.push("role = 'vip'")
  else if (role === 'user') conditions.push("role = 'user'")

  if (target === 'agent') conditions.push('is_agent = 1')
  else if (target === 'non_agent') conditions.push('is_agent = 0')

  return conditions.length ? conditions.join(' AND ') : '1=1'
}

// mirrors insert_public_notification from the auth/bet file, but this module's
// Python version doesn't take a `type` param — it always does the direct
// public broadcast, never the bet-specific fan-out. Keep the two insert
// helpers separate rather than merging them, since they genuinely diverge.
export async function insertPublicNotification(fastify, conn, userId, message, myanmarMessage = null) {
  await conn.query(
    'INSERT INTO public_notifications (user_id, message, myanmar_message, created_at) VALUES (?, ?, ?, NOW())',
    [userId, message, myanmarMessage]
  )
  fastify.broadcastPublicNotification({ user_id: userId, message, myanmar_message: myanmarMessage })
}
