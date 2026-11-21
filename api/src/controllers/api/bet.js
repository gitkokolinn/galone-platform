import {boundedInteger} from '../../lib/pagination.js'
'use strict'

import { getTranslation, publicNotificationTexts, tBoth } from "../../plugins/translations.js"
import {
  GROUPS, sendTelegram, getAnimalEmoji, insertPublicNotification,
  fetchRecentBets, validateDrawingForBet, awardCommission, revokeCommission
} from "../../plugins/helpers.js"

import { broadcastDrawingBets } from "../../plugins/broadcast-helpers.js"


// shared balance + recharge-restriction + insufficient-balance checks used by all 3 bet routes
export async function loadBettorOrThrow(conn, userId) {
  const [rows] = await conn.query(
    'SELECT balance, username, verified_recharge_amount, language FROM users WHERE user_id = ? FOR UPDATE', [userId]
  )
  const user = rows[0]
  if (!user) {
    const err = new Error('user_not_found'); err.statusCode = 404; throw err
  }
  const balance = Math.trunc(Number(user.balance))
  const verifiedRechargeAmount = Math.trunc(Number(user.verified_recharge_amount))
  const lang = user.language || 'ch'

  if (balance >= 10000 && verifiedRechargeAmount < 5000) {
    const err = new Error('recharge_restriction'); err.statusCode = 400; err.lang = lang; throw err
  }
  return { balance, username: user.username, verifiedRechargeAmount, lang }
}

// POST /bet/one
export async function placeOneNumberBet(request, reply) {
  const fastify = request.server
  const { user_id, play_id, animal, amount } = request.body
  if (String(user_id) !== String(request.currentUser.user_id)) {
    return reply.code(403).send({ detail: '不能替他人投注' })
  }

  let afterCommit
  const conn = await fastify.mysql.getConnection()
  let newBalance, betId, lang
  try {
    await conn.beginTransaction()
    await validateDrawingForBet(conn, play_id, amount)
    const bettor = await loadBettorOrThrow(conn, user_id)
    lang = bettor.lang

    if (bettor.balance < amount) {
      await conn.rollback()
      return reply.code(400).send({ detail: getTranslation(lang, 'insufficient_balance') })
    }

    const [result] = await conn.query(`
      INSERT INTO requestone (user_id, play_id, resultOne, amount, status, created_at)
      VALUES (?, ?, ?, ?, 'pending', NOW())
    `, [user_id, play_id, animal, amount])
    betId = result.insertId

    newBalance = bettor.balance - amount
    await conn.query('UPDATE users SET balance = ? WHERE user_id = ?', [newBalance, user_id])
    await awardCommission(conn, user_id, amount)

    const emoji = getAnimalEmoji(animal)
    const pub = publicNotificationTexts('pub_bet', { username: bettor.username, animals: emoji, amount: amount.toLocaleString('en-US') })
    const publish = await insertPublicNotification(fastify, conn, user_id, pub.message, 'bet', pub.myanmar_message, true)
    afterCommit = () => { publish(); sendTelegram(GROUPS.FEED, pub.message) }

    await conn.commit()
  } catch (err) {
    await conn.rollback()
    if (err.statusCode) return reply.code(err.statusCode).send({ detail: getTranslation(err.lang || lang || 'ch', err.message) })
    fastify.log.error(err, 'Error placing one-number bet')
    return reply.code(500).send({ detail: 'Internal Server Error' })
  } finally {
    conn.release()
  }

  afterCommit?.()
  fastify.broadcastToUser(user_id, { type: 'balance_update', data: { balance: newBalance } })
  fastify.broadcastToAdmins('bet_placed', { drawing_id: play_id, bet_id: betId, user_id, amount: Number(amount), bet_type: 'one' })
  await broadcastDrawingBets(fastify, play_id)

  return { status: 'success', bet_id: betId, new_balance: newBalance, message: getTranslation(lang, 'bet_success') }
}

// POST /bet/two
export async function placeTwoNumberBet(request, reply) {
  const fastify = request.server
  const { user_id, play_id, animal1, animal2, amount } = request.body
  if (String(user_id) !== String(request.currentUser.user_id)) {
    return reply.code(403).send({ detail: '不能替他人投注' })
  }

  let afterCommit
  const conn = await fastify.mysql.getConnection()
  let newBalance, betId, lang
  try {
    await conn.beginTransaction()
    await validateDrawingForBet(conn, play_id, amount)
    const bettor = await loadBettorOrThrow(conn, user_id)
    lang = bettor.lang

    if (bettor.balance < amount) {
      await conn.rollback()
      return reply.code(400).send({ detail: getTranslation(lang, 'insufficient_balance') })
    }

    const [result] = await conn.query(`
      INSERT INTO requesttwo (user_id, play_id, resultOne, resultTwo, amount, commision, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 'pending', NOW())
    `, [user_id, play_id, animal1, animal2, amount, amount * 6])
    betId = result.insertId

    newBalance = bettor.balance - amount
    await conn.query('UPDATE users SET balance = ? WHERE user_id = ?', [newBalance, user_id])
    await awardCommission(conn, user_id, amount)

    const e1 = getAnimalEmoji(animal1), e2 = getAnimalEmoji(animal2)
    const pub = publicNotificationTexts('pub_bet', { username: bettor.username, animals: `${e1}${e2}`, amount: amount.toLocaleString('en-US') })
    const publish = await insertPublicNotification(fastify, conn, user_id, pub.message, 'bet', pub.myanmar_message, true)
    afterCommit = () => { publish(); sendTelegram(GROUPS.FEED, pub.message) }

    await conn.commit()
  } catch (err) {
    await conn.rollback()
    if (err.statusCode) return reply.code(err.statusCode).send({ detail: getTranslation(err.lang || lang || 'ch', err.message) })
    fastify.log.error(err, 'Error placing two-number bet')
    sendTelegram(GROUPS.FRAUD, `🚨 <b>Bet Error</b>\n❌ ${String(err).slice(0, 100)}\n👤 User: ${user_id}`)
    return reply.code(500).send({ detail: 'Internal Server Error' })
  } finally {
    conn.release()
  }

  afterCommit?.()
  fastify.broadcastToUser(user_id, { type: 'balance_update', data: { balance: newBalance } })
  fastify.broadcastToAdmins('bet_placed', { drawing_id: play_id, bet_id: betId, user_id, amount: Number(amount), bet_type: 'two' })
  await broadcastDrawingBets(fastify, play_id)

  return { status: 'success', bet_id: betId, new_balance: newBalance, message: getTranslation(lang, 'bet_success') }
}

// POST /bet/three  — 3 combinations of the 3 animals picked, each stored as a "two" bet
export async function placeThreeNumberBet(request, reply) {
  const fastify = request.server
  const { user_id, play_id, animal1, animal2, animal3, amount } = request.body
  if (String(user_id) !== String(request.currentUser.user_id)) {
    return reply.code(403).send({ detail: '不能替他人投注' })
  }

  const totalAmount = amount * 3
  let afterCommit
  const conn = await fastify.mysql.getConnection()
  let newBalance, betIds, lang
  try {
    await conn.beginTransaction()
    await validateDrawingForBet(conn, play_id, amount)
    const bettor = await loadBettorOrThrow(conn, user_id)
    lang = bettor.lang

    if (bettor.balance < totalAmount) {
      await conn.rollback()
      return reply.code(400).send({ detail: getTranslation(lang, 'insufficient_balance') })
    }

    const combinations = [[animal1, animal2], [animal2, animal3], [animal1, animal3]]
    betIds = []
    for (const [a1, a2] of combinations) {
      const [result] = await conn.query(`
        INSERT INTO requesttwo (user_id, play_id, resultOne, resultTwo, amount, commision, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'pending', NOW())
      `, [user_id, play_id, a1, a2, amount, amount * 6])
      betIds.push(result.insertId)
    }

    newBalance = bettor.balance - totalAmount
    await conn.query('UPDATE users SET balance = ? WHERE user_id = ?', [newBalance, user_id])
    await awardCommission(conn, user_id, totalAmount)

    const e1 = getAnimalEmoji(animal1), e2 = getAnimalEmoji(animal2), e3 = getAnimalEmoji(animal3)
    const pub = publicNotificationTexts('pub_bet', { username: bettor.username, animals: `${e1}${e2}${e3}`, amount: totalAmount.toLocaleString('en-US') })
    const publish = await insertPublicNotification(fastify, conn, user_id, pub.message, 'bet', pub.myanmar_message, true)
    afterCommit = () => { publish(); sendTelegram(GROUPS.FEED, pub.message) }

    await conn.commit()
  } catch (err) {
    await conn.rollback()
    if (err.statusCode) return reply.code(err.statusCode).send({ detail: getTranslation(err.lang || lang || 'ch', err.message) })
    fastify.log.error(err, 'Error placing three-number bet')
    return reply.code(500).send({ detail: 'Internal Server Error' })
  } finally {
    conn.release()
  }

  afterCommit?.()
  fastify.broadcastToUser(user_id, { type: 'balance_update', data: { balance: newBalance } })
  // three-animal bet = 3 requesttwo rows; the panel gets one event per row
  for (const id of betIds) fastify.broadcastToAdmins('bet_placed', { drawing_id: play_id, bet_id: id, user_id, amount: Number(amount), bet_type: 'two' })
  await broadcastDrawingBets(fastify, play_id)

  return {
    status: 'success', bet_ids: betIds, total_amount: totalAmount,
    new_balance: newBalance, message: getTranslation(lang, 'bet_success')
  }
}

// POST /bet/clear — clears a single bet (by id) or all pending bets of one type for a drawing
export  async function clearBet(request, reply) {
  const fastify = request.server
  const { user_id, play_id, bet_type, bet_id } = request.body
  if (String(user_id) !== String(request.currentUser.user_id)) {
    return reply.code(403).send({ detail: '不能替他人投注' })
  }
  const type = bet_type.toLowerCase()
  if (!['one', 'two'].includes(type)) {
    return reply.code(400).send({ detail: "bet_type 必须为 'one' 或 'two'" })
  }
  const table = type === 'one' ? 'requestone' : 'requesttwo'

  const [[langRow]] = await fastify.mysql.query('SELECT language FROM users WHERE user_id = ? FOR UPDATE', [user_id])
  const lang = langRow && ['ch', 'my'].includes(langRow.language) ? langRow.language : 'ch'

  let afterCommit
  const conn = await fastify.mysql.getConnection()
  let refund = 0, cleared = [], betDesc = '', betDescBoth = null, latestBalance
  try {
    await conn.beginTransaction()

    const [drawingRows] = await conn.query(
      'SELECT status, resultOne, resultTwo, resultThree FROM drawing WHERE id = ? FOR UPDATE', [play_id]
    )
    const drawing = drawingRows[0]
    if (!drawing) { await conn.rollback(); return reply.code(404).send({ detail: getTranslation(lang, 'drawing_not_found') }) }
    const allNone = drawing.resultOne === 'none' && drawing.resultTwo === 'none' && drawing.resultThree === 'none'
    if (!allNone || drawing.status !== 'active') {
      await conn.rollback()
      return reply.code(400).send({ detail: getTranslation(lang, 'betting_not_allowed') })
    }

    const [[userRow]] = await conn.query('SELECT username FROM users WHERE user_id = ?', [user_id])
    const username = userRow ? userRow.username : '用户'

    if (bet_id) {
      const [betRows] = await conn.query(
        `SELECT id, amount FROM ${table} WHERE id = ? AND user_id = ? AND play_id = ? AND status = 'pending'`,
        [bet_id, user_id, play_id]
      )
      if (!betRows[0]) { await conn.rollback(); return reply.code(404).send({ detail: '注单不存在或已处理' }) }
      refund = betRows[0].amount
      await conn.query(
        `DELETE FROM ${table} WHERE id = ? AND user_id = ? AND play_id = ? AND status = 'pending'`,
        [bet_id, user_id, play_id]
      )
      cleared.push({ id: betRows[0].id, amount: Number(refund) })
      betDesc = '注单'
      betDescBoth = tBoth('pub_desc_one_bet')
    } else {
      const [betRows] = await conn.query(
        `SELECT id, amount FROM ${table} WHERE user_id = ? AND play_id = ? AND status = 'pending'`,
        [user_id, play_id]
      )
      if (!betRows.length) {
        await conn.rollback()
        return { status: 'success', message: `暂无待撤 ${type} 号注单`, total_refunded: 0, cleared_bets: [] }
      }
      for (const b of betRows) { refund += Number(b.amount); cleared.push({ id: b.id, amount: Number(b.amount) }) }
      await conn.query(`DELETE FROM ${table} WHERE user_id = ? AND play_id = ? AND status = 'pending'`, [user_id, play_id])
      betDesc = `全部 ${type} 号注单`
      betDescBoth = tBoth('pub_desc_all_of_type', { type_name: tBoth(`pub_type_${type}`) })
    }

    if (refund === 0) {
      await conn.rollback()
      return { status: 'success', message: '暂无待撤注单', total_refunded: 0, cleared_bets: cleared }
    }

    const [[user]] = await conn.query('SELECT balance FROM users WHERE user_id = ?', [user_id])
    if (!user) { await conn.rollback(); return reply.code(404).send({ detail: getTranslation(lang, 'user_not_found') }) }
    const newBalance = Number(user.balance) + Number(refund)
    await conn.query('UPDATE users SET balance = ? WHERE user_id = ?', [newBalance, user_id])
    await revokeCommission(conn, user_id, refund)

    const pub = publicNotificationTexts('pub_cancel_bet', {
      username, play_id, desc: betDescBoth, type: tBoth(`pub_type_${type}`), amount: Number(refund).toLocaleString('en-US')
    })
    const publish = await insertPublicNotification(fastify, conn, user_id, pub.message, 'bet', pub.myanmar_message, true)
    afterCommit = () => { publish(); sendTelegram(GROUPS.FEED, pub.message) }

    await conn.commit()

    const [[balRow]] = await fastify.mysql.query('SELECT balance FROM users WHERE user_id = ?', [user_id])
    latestBalance = Number(balRow.balance)
  } catch (err) {
    await conn.rollback()
    fastify.log.error(err, 'Error clearing bet')
    return reply.code(500).send({ detail: err.message })
  } finally {
    conn.release()
  }

  afterCommit?.()
  fastify.broadcastToUser(user_id, { type: 'balance_update', data: { balance: latestBalance } })
  await fastify.sendPrivateNotification(
    user_id,
    tBoth('notif_bet_cancelled', { desc: betDescBoth, amount: Number(refund).toLocaleString('en-US') }),
    { mode: 'info' }
  )
  await broadcastDrawingBets(fastify, play_id)

  return {
    status: 'success', message: `成功撤销 ${cleared.length} 笔 ${type} 号注单`,
    total_refunded: Number(refund), new_balance: latestBalance,
    cleared_bets: cleared, drawing_id: play_id, bet_type: type
  }
}

// POST /bet/clear-all — clears every pending bet (both types) for a drawing
export async function clearAllBets(request, reply) {
  const fastify = request.server
  const { user_id, play_id } = request.body
  if (String(user_id) !== String(request.currentUser.user_id)) {
    return reply.code(403).send({ detail: '不能替他人投注' })
  }

  const [[langRow]] = await fastify.mysql.query('SELECT language FROM users WHERE user_id = ? FOR UPDATE', [user_id])
  const lang = langRow && ['ch', 'my'].includes(langRow.language) ? langRow.language : 'ch'

  let afterCommit
  const conn = await fastify.mysql.getConnection()
  let totalRefund = 0, cleared = { one: [], two: [] }, clearedCount = 0, latestBalance
  try {
    await conn.beginTransaction()

    const [drawingRows] = await conn.query(
      'SELECT status, resultOne, resultTwo, resultThree FROM drawing WHERE id = ? FOR UPDATE', [play_id]
    )
    const drawing = drawingRows[0]
    if (!drawing) { await conn.rollback(); return reply.code(404).send({ detail: getTranslation(lang, 'drawing_not_found') }) }
    const allNone = drawing.resultOne === 'none' && drawing.resultTwo === 'none' && drawing.resultThree === 'none'
    if (!allNone || drawing.status !== 'active') {
      await conn.rollback()
      return reply.code(400).send({ detail: getTranslation(lang, 'betting_not_allowed') })
    }

    const [[userRow]] = await conn.query('SELECT username FROM users WHERE user_id = ?', [user_id])
    const username = userRow ? userRow.username : '用户'

    const [oneRows] = await conn.query(
      `SELECT id, amount FROM requestone WHERE user_id = ? AND play_id = ? AND status = 'pending'`, [user_id, play_id]
    )
    for (const b of oneRows) { totalRefund += Number(b.amount); cleared.one.push({ id: b.id, amount: Number(b.amount) }); clearedCount++ }
    if (oneRows.length) await conn.query(`DELETE FROM requestone WHERE user_id = ? AND play_id = ? AND status = 'pending'`, [user_id, play_id])

    const [twoRows] = await conn.query(
      `SELECT id, amount FROM requesttwo WHERE user_id = ? AND play_id = ? AND status = 'pending'`, [user_id, play_id]
    )
    for (const b of twoRows) { totalRefund += Number(b.amount); cleared.two.push({ id: b.id, amount: Number(b.amount) }); clearedCount++ }
    if (twoRows.length) await conn.query(`DELETE FROM requesttwo WHERE user_id = ? AND play_id = ? AND status = 'pending'`, [user_id, play_id])

    if (totalRefund === 0) {
      await conn.rollback()
      return { status: 'success', message: '暂无待撤注单', total_refunded: 0, cleared_bets: cleared }
    }

    const [[user]] = await conn.query('SELECT balance FROM users WHERE user_id = ?', [user_id])
    if (!user) { await conn.rollback(); return reply.code(404).send({ detail: getTranslation(lang, 'user_not_found') }) }
    const newBalance = Number(user.balance) + totalRefund
    await conn.query('UPDATE users SET balance = ? WHERE user_id = ?', [newBalance, user_id])
    await revokeCommission(conn, user_id, totalRefund)

    const pub = publicNotificationTexts('pub_clear_all', {
      username, play_id, count: clearedCount, amount: totalRefund.toLocaleString('en-US')
    })
    const publish = await insertPublicNotification(fastify, conn, user_id, pub.message, 'bet', pub.myanmar_message, true)
    afterCommit = () => { publish(); sendTelegram(GROUPS.FEED, pub.message) }

    await conn.commit()

    const [[balRow]] = await fastify.mysql.query('SELECT balance FROM users WHERE user_id = ?', [user_id])
    latestBalance = Number(balRow.balance)
  } catch (err) {
    await conn.rollback()
    fastify.log.error(err, 'Error clearing all bets')
    return reply.code(500).send({ detail: err.message })
  } finally {
    conn.release()
  }

  afterCommit?.()
  fastify.broadcastToUser(user_id, { type: 'balance_update', data: { balance: latestBalance } })
  await fastify.sendPrivateNotification(
    user_id,
    tBoth('notif_bet_cancelled', { desc: tBoth('pub_desc_one_bet'), amount: totalRefund.toLocaleString('en-US') }),
    { mode: 'info' }
  )
  await broadcastDrawingBets(fastify, play_id)

  return {
    status: 'success', message: `成功撤销 ${clearedCount} 笔注单`,
    total_refunded: totalRefund, new_balance: latestBalance,
    cleared_bets: cleared, drawing_id: play_id
  }
}

// GET /bets/recent/:user_id  (note the plural — matches Python's actual route exactly)
export async function getUserRecentBets(request, reply) {
  const fastify = request.server
  const { user_id } = request.params
  const limit = boundedInteger(request.query.limit,10)
  if (!fastify.requireSelf(request, reply, user_id)) return

  return fetchRecentBets(fastify.mysql, user_id, limit)
}

// GET /bet/check/:bet_type/:bet_id
export async function checkBetResult(request, reply) {
  const fastify = request.server
  const { bet_type, bet_id } = request.params

  let bet, drawResults, statusVal, commission

  if (bet_type === 'one') {
    const [rows] = await fastify.mysql.query(`
      SELECT r.id, r.user_id, r.play_id, r.resultOne, r.amount, r.commision, r.status,
             d.resultOne AS dOne, d.resultTwo AS dTwo, d.resultThree AS dThree
      FROM requestone r JOIN drawing d ON r.play_id = d.id WHERE r.id = ?
    `, [bet_id])
    bet = rows[0]
    if (!bet) return reply.code(404).send({ detail: '注单不存在' })
    if (String(bet.user_id) !== String(request.currentUser.user_id)) return reply.code(403).send({ detail: '无权限查看该注单' })
    drawResults = [bet.dOne, bet.dTwo, bet.dThree]
    statusVal = bet.status
    commission = (bet.status === 'true' && bet.commision) ? Number(bet.commision) : null
  } else if (bet_type === 'two') {
    const [rows] = await fastify.mysql.query(`
      SELECT r.id, r.user_id, r.play_id, r.resultOne, r.resultTwo, r.amount, r.commision, r.status,
             d.resultOne AS dOne, d.resultTwo AS dTwo, d.resultThree AS dThree
      FROM requesttwo r JOIN drawing d ON r.play_id = d.id WHERE r.id = ?
    `, [bet_id])
    bet = rows[0]
    if (!bet) return reply.code(404).send({ detail: '注单不存在' })
    if (String(bet.user_id) !== String(request.currentUser.user_id)) return reply.code(403).send({ detail: '无权限查看该注单' })
    drawResults = [bet.dOne, bet.dTwo, bet.dThree]
    statusVal = bet.status
    commission = (bet.status === 'true' && bet.commision) ? Number(bet.commision) : null
  } else {
    return reply.code(400).send({ detail: "无效的注单类型，请使用 'one' 或 'two'" })
  }

  if (drawResults.includes('none')) {
    return { status: statusVal, message: '开奖结果尚未公布', bet_id: Number(bet_id) }
  }
  return {
    status: statusVal, message: `注单状态：${statusVal}`, bet_id: Number(bet_id),
    won: statusVal === 'true', commission, draw_results: drawResults
  }
}


