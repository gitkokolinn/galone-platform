'use strict'
import { getPagination, paginated } from './_shared.js'

// Bets live in two tables:
//   requestone (user_id, play_id, resultOne, amount, commision, status, created_at)             one animal
//   requesttwo (user_id, play_id, resultOne, resultTwo, amount, commision, status, created_at)  two animals
// For a settled bet, status = 'true' (won) and `commision` holds the payout (same reading as
// sendPersonalizedResults() in controllers/broadcast/drawing.js). While pending, requesttwo.commision
// holds the *potential* payout, so a payout is only ever reported for won bets.
//
// Unified bet row: bet_type, id, user_id, play_id, animal, a1, a2, amount, status, commision, created_at
// `animal` is the animal for one-animal bets and 'A+B' for two-animal bets.
// function betsUnion(where = '') {
//   const w = where ? `WHERE ${where}` : ''
//   return `(
//     SELECT 'one' AS bet_type, r.id, r.user_id, r.play_id, r.resultOne AS animal,
//            r.resultOne AS a1, NULL AS a2, r.amount, r.status, r.commision, r.created_at
//     FROM requestone r ${w}
//     UNION ALL
//     SELECT 'two' AS bet_type, r.id, r.user_id, r.play_id, CONCAT(r.resultOne, '+', r.resultTwo) AS animal,
//            r.resultOne AS a1, r.resultTwo AS a2, r.amount, r.status, r.commision, r.created_at
//     FROM requesttwo r ${w}
//   )`
// }
function betsUnion(where = '') {
  const w = where ? `WHERE ${where}` : ''
  const C = 'utf8mb4_unicode_ci' // any collation works, as long as both branches use the same one
  return `(
    SELECT 'one' AS bet_type, r.id, r.user_id, r.play_id,
           CONVERT(r.resultOne USING utf8mb4) COLLATE ${C} AS animal,
           CONVERT(r.resultOne USING utf8mb4) COLLATE ${C} AS a1,
           CAST(NULL AS CHAR CHARACTER SET utf8mb4) COLLATE ${C} AS a2,
           r.amount,
           CONVERT(r.status USING utf8mb4) COLLATE ${C} AS status,
           r.commision, r.created_at
    FROM requestone r ${w}
    UNION ALL
    SELECT 'two' AS bet_type, r.id, r.user_id, r.play_id,
           CONCAT(CONVERT(r.resultOne USING utf8mb4), '+', CONVERT(r.resultTwo USING utf8mb4)) COLLATE ${C} AS animal,
           CONVERT(r.resultOne USING utf8mb4) COLLATE ${C} AS a1,
           CONVERT(r.resultTwo USING utf8mb4) COLLATE ${C} AS a2,
           r.amount,
           CONVERT(r.status USING utf8mb4) COLLATE ${C} AS status,
           r.commision, r.created_at
    FROM requesttwo r ${w}
  )`
}

// the panel talks 'active' | 'completed'; the drawing table uses 'active' | 'closed'
function toPanelStatus(dbStatus) {
  if (dbStatus === 'closed') return 'completed'
  return dbStatus
}
function toDbStatus(panelStatus) {
  if (panelStatus === 'completed') return 'closed'
  return panelStatus
}

// drawing has no documented "ended at" column — use one if the table has it, else null
let endedColumn // undefined = not looked up yet, null = looked up and none exists
async function getEndedColumn(fastify) {
  if (endedColumn !== undefined) return endedColumn
  try {
    const [cols] = await fastify.mysql.query('SHOW COLUMNS FROM drawing')
    const names = new Set(cols.map(c => c.Field))
    endedColumn = ['ended_at', 'closed_at', 'updated_at'].find(c => names.has(c)) || null
  } catch (err) {
    fastify.log.warn(err, 'Could not inspect drawing columns — endedAt will be null')
    return null // do not cache a failure
  }
  return endedColumn
}

function drawingSelect(endedCol) {
  return `SELECT id, status, resultOne, resultTwo, resultThree, created_at${endedCol ? `, ${endedCol} AS ended_at` : ''} FROM drawing`
}

function iso(value) {
  return value ? new Date(value).toISOString() : null
}

function shapeDrawing(d, agg) {
  const a = agg || {}
  return {
    id: d.id,
    status: toPanelStatus(d.status),
    resultOne: d.resultOne,
    resultTwo: d.resultTwo,
    resultThree: d.resultThree,
    totalBets: Number(a.total_bets) || 0,
    totalAmount: Number(a.total_amount) || 0,
    totalPayout: Number(a.total_payout) || 0,
    bettorCount: Number(a.bettor_count) || 0,
    createdAt: iso(d.created_at),
    endedAt: d.status === 'active' ? null : iso(d.ended_at)
  }
}

async function loadAggregates(fastify, ids) {
  if (!ids.length) return new Map()
  const [rows] = await fastify.mysql.query(`
    SELECT t.play_id,
           COUNT(*) AS total_bets,
           COALESCE(SUM(t.amount), 0) AS total_amount,
           COALESCE(SUM(CASE WHEN t.status = 'true' THEN t.commision ELSE 0 END), 0) AS total_payout,
           COUNT(DISTINCT t.user_id) AS bettor_count
    FROM ${betsUnion('r.play_id IN (?)')} t
    GROUP BY t.play_id
  `, [ids, ids])
  return new Map(rows.map(r => [r.play_id, r]))
}

function parseDrawingId(request, reply) {
  const id = Number(request.params.id)
  if (!Number.isInteger(id) || id <= 0) {
    reply.code(404).send({ detail: 'Drawing not found' })
    return null
  }
  return id
}

// GET /api/admin/drawings?page=&limit=&status=active|completed
export async function listDrawings(request, reply) {
  const fastify = request.server
  const { page, limit, offset } = getPagination(request, 10, 100)
  const status = request.query.status ? toDbStatus(String(request.query.status)) : null

  const where = status ? 'WHERE status = ?' : ''
  const params = status ? [status] : []
  const endedCol = await getEndedColumn(fastify)

  const [[{ total }]] = await fastify.mysql.query(`SELECT COUNT(*) AS total FROM drawing ${where}`, params)
  const [rows] = await fastify.mysql.query(
    `${drawingSelect(endedCol)} ${where} ORDER BY id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  )

  const aggs = await loadAggregates(fastify, rows.map(r => r.id))
  return paginated(rows.map(d => shapeDrawing(d, aggs.get(d.id))), total, page, limit)
}

// GET /api/admin/drawings/:id
export async function getDrawing(request, reply) {
  const fastify = request.server
  const id = parseDrawingId(request, reply)
  if (id === null) return

  const endedCol = await getEndedColumn(fastify)
  const [rows] = await fastify.mysql.query(`${drawingSelect(endedCol)} WHERE id = ?`, [id])
  if (!rows[0]) return reply.code(404).send({ detail: 'Drawing not found' })

  const aggs = await loadAggregates(fastify, [id])
  const [splitRows] = await fastify.mysql.query(`
    SELECT t.animal, COUNT(*) AS cnt, COALESCE(SUM(t.amount), 0) AS amount
    FROM ${betsUnion('r.play_id = ?')} t
    GROUP BY t.animal
    ORDER BY amount DESC
  `, [id, id])

  return {
    ...shapeDrawing(rows[0], aggs.get(id)),
    split: splitRows.map(s => ({ animal: s.animal, count: Number(s.cnt), amount: Number(s.amount) }))
  }
}

// GET /api/admin/drawings/:id/bets?page=&limit=&animal=&status=pending|won|lost
export async function listDrawingBets(request, reply) {
  const fastify = request.server
  const id = parseDrawingId(request, reply)
  if (id === null) return

  const { page, limit, offset } = getPagination(request, 20, 100)
  const { animal, status } = request.query

  const [[exists]] = await fastify.mysql.query('SELECT id FROM drawing WHERE id = ?', [id])
  if (!exists) return reply.code(404).send({ detail: 'Drawing not found' })

  const where = []
  const params = []
  if (animal) {
    // matches the exact label ('tiger' or 'tiger+elephant') or any bet that includes the animal
    where.push('(t.animal = ? OR t.a1 = ? OR t.a2 = ?)')
    params.push(animal, animal, animal)
  }
  if (status) {
    const dbStatus = { pending: 'pending', won: 'true', lost: 'false' }[String(status)]
    if (!dbStatus) return reply.code(400).send({ detail: "status must be 'pending', 'won' or 'lost'" })
    where.push('t.status = ?')
    params.push(dbStatus)
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : ''
  const union = betsUnion('r.play_id = ?')

  const [[{ total }]] = await fastify.mysql.query(
    `SELECT COUNT(*) AS total FROM ${union} t ${whereSql}`, [id, id, ...params]
  )
  const [rows] = await fastify.mysql.query(`
    SELECT t.bet_type, t.id, t.user_id, u.username, u.phone, t.animal, t.amount, t.status, t.commision, t.created_at
    FROM ${union} t
    LEFT JOIN users u ON u.user_id = t.user_id
    ${whereSql}
    ORDER BY t.created_at DESC, t.id DESC
    LIMIT ? OFFSET ?
  `, [id, id, ...params, limit, offset])

  const data = rows.map(r => {
    const won = r.status === 'true'
    return {
      id: r.id,
      betType: r.bet_type, // requestone / requesttwo ids can collide — key on (betType, id)
      userId: r.user_id,
      userName: r.username || null,
      phone: r.phone || null,
      animal: r.animal,
      amount: Number(r.amount) || 0,
      status: won ? 'won' : r.status === 'false' ? 'lost' : r.status,
      payout: won ? Number(r.commision) || 0 : 0,
      createdAt: iso(r.created_at)
    }
  })

  return paginated(data, total, page, limit)
}

