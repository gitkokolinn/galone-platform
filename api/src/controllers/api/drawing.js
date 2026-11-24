import {boundedInteger} from '../../lib/pagination.js'
'use strict'
import { fetchDrawing, fetchDrawingHistory, roundLabel } from "../../plugins/helpers.js"
import { tBoth } from "../../plugins/translations.js"
export async function getCurrentDrawing(request, reply) {
  const fastify = request.server
  const drawing = await fetchDrawing(fastify.mysql)
  return drawing || { message: '暂无开奖' }
}

// GET /drawing/history?limit=
export async function getDrawingHistory(request, reply) {
  const fastify = request.server
  const limit = boundedInteger(request.query.limit,10,200)
  const history = await fetchDrawingHistory(fastify.mysql, limit)
  return { history, count: history.length }
}


// GET /drawing/current-bets
export async function getCurrentDrawingBets(request, reply) {
  const fastify = request.server
  const viewerId = String(request.currentUser.user_id)

  const [[latest]] = await fastify.mysql.query('SELECT id FROM drawing ORDER BY id DESC LIMIT 1')
  if (!latest) return { message: '暂无开奖', bets: { one: [], two: [] } }
  const drawingId = latest.id

  const [oneBets] = await fastify.mysql.query(`
    SELECT id, amount, commision, status, created_at, resultOne
    FROM requestone WHERE play_id = ? AND user_id = ? ORDER BY created_at ASC
  `, [drawingId, viewerId])

  const [twoBets] = await fastify.mysql.query(`
    SELECT id, amount, commision, status, created_at, resultOne, resultTwo
    FROM requesttwo WHERE play_id = ? AND user_id = ? ORDER BY created_at ASC
  `, [drawingId, viewerId])

  return {
    message: 'success',
    bets: {
      one: oneBets.map(b => ({
        id: b.id, amount: Number(b.amount) || 0, commission: Number(b.commision) || 0,
        status: b.status, created_at: b.created_at ? b.created_at.toISOString() : null, result: b.resultOne
      })),
      two: twoBets.map(b => ({
        id: b.id, amount: Number(b.amount) || 0, commission: Number(b.commision) || 0,
        status: b.status, created_at: b.created_at ? b.created_at.toISOString() : null,
        resultOne: b.resultOne, resultTwo: b.resultTwo
      }))
    }
  }
}

// 'ပွဲစဉ်ပယ်ဖျက်' for auto/manual cancel (no အံစောင်း video/text); the real အံစောင်း keeps its existing style
function roundFlags(d) {
  const label = roundLabel(d)
  return {
    cancel_reason: d.cancel_reason || null,
    label, cancelled: label === 'round_cancelled', show_refund_video: label === 'an_sao',
    label_text: label === 'round_cancelled' ? tBoth('round_cancelled_label') : null
  }
}

// shared by bet-history and bet-betted-history — builds per-round stats for a set of drawings
export async function buildRoundsData(fastify, drawings, viewerId, { includeLossTotal = false } = {}) {
  const roundsData = []
  for (const drawing of drawings) {
    const [oneBets] = await fastify.mysql.query(`
      SELECT id, amount, commision, status, created_at, resultOne
      FROM requestone WHERE play_id = ? AND user_id = ? ORDER BY created_at ASC
    `, [drawing.id, viewerId])
    const [twoBets] = await fastify.mysql.query(`
      SELECT id, amount, commision, status, created_at, resultOne, resultTwo
      FROM requesttwo WHERE play_id = ? AND user_id = ? ORDER BY created_at ASC
    `, [drawing.id, viewerId])

    let totalBetAmount = 0, totalWonAmount = 0, totalLossAmount = 0, refundedAmount = 0
    const oneList = oneBets.map(bet => {
      const amount = Number(bet.amount) || 0
      const commission = Number(bet.commision) || 0
      totalBetAmount += amount
      if (bet.status === 'refund') refundedAmount += amount
      if (bet.status === 'true') totalWonAmount += commission
      else if (bet.status === 'false') totalLossAmount += amount
      return { id: bet.id, amount, commission, status: bet.status, created_at: bet.created_at ? bet.created_at.toISOString() : null, animal: bet.resultOne }
    })
    const twoList = twoBets.map(bet => {
      const amount = Number(bet.amount) || 0
      const commission = Number(bet.commision) || 0
      totalBetAmount += amount
      if (bet.status === 'refund') refundedAmount += amount
      if (bet.status === 'true') totalWonAmount += commission
      else if (bet.status === 'false') totalLossAmount += amount
      return { id: bet.id, amount, commission, status: bet.status, created_at: bet.created_at ? bet.created_at.toISOString() : null, animal1: bet.resultOne, animal2: bet.resultTwo }
    })

    roundsData.push({
      drawing_id: drawing.id,
      drawing_created_at: drawing.created_at ? drawing.created_at.toISOString() : null,
      drawing_status: drawing.status,
      result_one: drawing.resultOne, result_two: drawing.resultTwo, result_three: drawing.resultThree,
      ...roundFlags(drawing),
      total_bet_amount: totalBetAmount, total_won_amount: totalWonAmount, refunded_amount: refundedAmount,
      ...(includeLossTotal
        ? { total_loss_amount: totalLossAmount, net_profit_loss: totalWonAmount - (totalBetAmount - refundedAmount) }
        : { profit_loss: totalLossAmount }),
      bets: { one: oneList, two: twoList }
    })
  }
  return roundsData
}

// GET /drawing/bet-history?limit=&drawing_ids=
// Match the published rounds on screen, including the latest settled round.
export async function getBetHistory(request, reply) {
  const fastify = request.server
  const viewerId = String(request.currentUser.user_id)
  const limit = boundedInteger(request.query.limit,10,200)
  let ids
  if(request.query.drawing_ids!==undefined){
    const values=String(request.query.drawing_ids).split(',').map(Number)
    if(!values.length||values.length>200||values.some(id=>!Number.isSafeInteger(id)||id<1))return reply.code(400).send({detail:'Invalid round IDs'})
    ids=[...new Set(values)]
  }

  const [drawings] = await fastify.mysql.query(`
    SELECT id, created_at, status, resultOne, resultTwo, resultThree, refund_type, web_link, cancel_reason
    FROM drawing WHERE resultOne != 'none' AND resultTwo != 'none' AND resultThree != 'none'
    ${ids?'AND id IN (?)':''} ORDER BY id DESC LIMIT ?
  `, ids?[ids,ids.length]:[limit])
  if (!drawings.length) return { message: '暂无记录', rounds: [] }

  const rounds = await buildRoundsData(fastify, drawings, viewerId)
  return { message: 'success', rounds }
}

// GET /drawing/bet-betted-history?limit=  (only rounds the user actually bet on)
export async function getBetBettedHistory(request, reply) {
  const fastify = request.server
  const viewerId = String(request.currentUser.user_id)
  const limit = boundedInteger(request.query.limit,10)

  const [drawings] = await fastify.mysql.query(`
    SELECT DISTINCT d.id, d.created_at, d.status, d.resultOne, d.resultTwo, d.resultThree, d.refund_type, d.web_link, d.cancel_reason
    FROM drawing d
    WHERE d.resultOne != 'none' AND d.resultTwo != 'none' AND d.resultThree != 'none'
      AND (
        EXISTS (SELECT 1 FROM requestone r1 WHERE r1.play_id = d.id AND r1.user_id = ?)
        OR EXISTS (SELECT 1 FROM requesttwo r2 WHERE r2.play_id = d.id AND r2.user_id = ?)
      )
    ORDER BY d.id DESC LIMIT ?
  `, [viewerId, viewerId, limit])
  if (!drawings.length) return { message: '暂无记录', rounds: [] }

  const rounds = await buildRoundsData(fastify, drawings, viewerId, { includeLossTotal: true })
  return { message: 'success', rounds }
}

// GET /drawing/refund-videos?limit=
export async function getRefundVideos(request, reply) {
  const fastify = request.server
  const limit = Math.max(1,Math.min(50,parseInt(request.query.limit)||10))
  const drawingId = Math.max(0,parseInt(request.query.drawing_id)||0)

  const [videos] = await fastify.mysql.query(`
    SELECT id, web_link, created_at, status, resultOne, resultTwo, resultThree
    FROM drawing WHERE (cancel_reason='an_sao' OR (cancel_reason IS NULL AND refund_type='an_sao') OR (cancel_reason IS NULL AND refund_type IS NULL AND resultOne='refund' AND COALESCE(web_link,'')<>'')) AND (?=0 OR id=?)
    ORDER BY id DESC LIMIT ?
  `, [drawingId,drawingId,limit])

  const result = videos.map(v => ({
    drawing_id: v.id, web_link: v.web_link,
    created_at: v.created_at ? v.created_at.toISOString() : null, status: v.status,
    results: (v.resultOne !== 'none' && v.resultTwo !== 'none' && v.resultThree !== 'none')
      ? { resultOne: v.resultOne, resultTwo: v.resultTwo, resultThree: v.resultThree }
      : null
  }))

  return { success: true, videos: result, count: result.length }
}

// GET /drawing/results-with-status/:user_id
export async function getResultsWithStatus(request, reply) {
  const fastify = request.server
  const { user_id } = request.params
  if (!fastify.requireSelf(request, reply, user_id)) return

  const [drawingRows] = await fastify.mysql.query(`
    SELECT id, resultOne, resultTwo, resultThree, status FROM drawing
    WHERE resultOne != 'none' AND resultTwo != 'none' AND resultThree != 'none'
    ORDER BY id DESC LIMIT 1
  `)
  const drawing = drawingRows[0]
  if (!drawing) return { type: 'results_with_status', results: [], drawing_id: null, user: null }

  const [userRows] = await fastify.mysql.query(`
    SELECT user_id, username, balance, verified_betting_amount, verified_recharge_amount, commisionBalance
    FROM users WHERE user_id = ?
  `, [user_id])
  const user = userRows[0]
  if (!user) return reply.code(404).send({ detail: 'User not found' })

  const [lastRechargeRows] = await fastify.mysql.query(`
    SELECT amount FROM recharge_requests WHERE user_id = ? AND status = 'completed'
    ORDER BY updated_at DESC LIMIT 1
  `, [user_id])
  const lastRechargeAmount = lastRechargeRows[0] ? Number(lastRechargeRows[0].amount) : 0

  const [oneBetRows] = await fastify.mysql.query(`
    SELECT id, resultOne, amount, commision, status FROM requestone
    WHERE user_id = ? AND play_id = ? AND status IN ('true','false')
  `, [user_id, drawing.id])
  const oneBets = oneBetRows.map(b => {
    const amount = Number(b.amount) || 0
    const winAmount = b.status === 'true' ? Number(b.commision) || 0 : 0
    return {
      bet_id: b.id, animal: b.resultOne, amount, won: b.status === 'true', win_amount: winAmount,
      multiplier: amount > 0 ? Math.round((winAmount / amount) * 100) / 100 : 0
    }
  })

  const [twoBetRows] = await fastify.mysql.query(`
    SELECT id, resultOne, resultTwo, amount, commision, status FROM requesttwo
    WHERE user_id = ? AND play_id = ? AND status IN ('true','false')
  `, [user_id, drawing.id])
  const twoBets = twoBetRows.map(b => {
    const amount = Number(b.amount) || 0
    const winAmount = b.status === 'true' ? Number(b.commision) || 0 : 0
    return {
      bet_id: b.id, animal1: b.resultOne, animal2: b.resultTwo, amount, won: b.status === 'true', win_amount: winAmount,
      multiplier: amount > 0 ? Math.round((winAmount / amount) * 100) / 100 : 0
    }
  })

  const totalWon = [...oneBets, ...twoBets].reduce((sum, b) => sum + b.win_amount, 0)

  return {
    type: 'results_with_status',
    drawing_id: drawing.id,
    results: [drawing.resultOne, drawing.resultTwo, drawing.resultThree],
    timestamp: new Date().toISOString(),
    user: {
      user_id: String(user.user_id), username: user.username,
      balance: Number(user.balance) || 0,
      verified_betting_amount: Number(user.verified_betting_amount) || 0,
      verified_recharge_amount: Number(user.verified_recharge_amount) || 0,
      last_recharge_amount: lastRechargeAmount,
      commission_balance: Number(user.commisionBalance) || 0,
      total_won: totalWon, has_won: [...oneBets, ...twoBets].some(b => b.won),
      bets: { one_number: oneBets, two_number: twoBets }
    }
  }
}


