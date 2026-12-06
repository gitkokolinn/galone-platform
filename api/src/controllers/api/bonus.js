import {lockedAccountAccess} from '../../services/accountAccess.js';
import {linkPlayerDevice} from '../../services/playerDevices.js';
import {boundedInteger} from '../../lib/pagination.js'
'use strict'

import { getTranslation } from '../../plugins/translations.js'
import { fetchUserBonuses } from '../../plugins/helpers.js'
import {addWelcomeTurnover, syncUserTurnover, prepareUserTurnover} from '../../services/turnover.js'
import {withdrawalWallet} from '../../services/withdrawalWallet.js'
export async function getUserBonuses(request, reply) {
  const fastify = request.server
  const { user_id } = request.params
  const limit = boundedInteger(request.query.limit,20)
  if (!fastify.requireSelf(request, reply, user_id)) return
  const beforeId=request.query.before_id===undefined?undefined:Number(request.query.before_id)
  if(beforeId!==undefined&&(!Number.isSafeInteger(beforeId)||beforeId<1))return reply.code(400).send({detail:'Invalid page cursor'})
  const pendingOnly=request.query.pending_only==='true'
  const [rows, [[counts]]] = await Promise.all([
    fetchUserBonuses(fastify.mysql, user_id, limit+1,{pendingOnly,beforeId}),
    fastify.mysql.query("SELECT COUNT(*) total,COALESCE(SUM(status='pending'),0) unclaimed FROM bonuses WHERE user_id=?",[user_id])
  ])
  const bonuses=rows.slice(0,limit),hasMore=rows.length>limit
  return {bonuses,unclaimed_count:Number(counts.unclaimed),total:Number(pendingOnly?counts.unclaimed:counts.total),has_more:hasMore,next_before:hasMore?bonuses.at(-1).id:null}
}

// POST /bonus/claim/:bonus_id
// Atomic claim: the UPDATE ... WHERE status = 'pending' + rowcount check is what prevents
// a double-claim race if the same bonus_id is hit twice in quick succession.
export async function claimBonus(request, reply) {
  const fastify = request.server
  const { bonus_id } = request.params
  const userId = request.currentUser.user_id

  const conn = await fastify.mysql.getConnection()
  let amount, description, lang, newBalance
  try {
    await conn.beginTransaction()
    await lockedAccountAccess(conn, userId)

    const [rows] = await conn.query(`
      SELECT b.id, b.user_id, b.amount, b.description, b.status, b.bonus_type, u.language
      FROM bonuses b JOIN users u ON b.user_id = u.user_id
      WHERE b.id = ? AND b.user_id = ?
    `, [bonus_id, userId])
    const bonus = rows[0]
    if (!bonus) {
      await conn.rollback()
      return reply.code(404).send({ detail: getTranslation('ch', 'bonus_not_found') })
    }
    lang = bonus.language || 'ch'
    if (bonus.status !== 'pending') {
      await conn.rollback()
      return reply.code(400).send({ detail: getTranslation(lang, 'bonus_already_claimed') })
    }

    amount = Number(bonus.amount)
    description = bonus.description
    if(bonus.bonus_type==='register')await syncUserTurnover(conn,userId)
    else await prepareUserTurnover(conn,userId)

    const [updateResult] = await conn.query(
      `UPDATE bonuses SET status = 'claimed', claimed_at = NOW() WHERE id = ? AND status = 'pending'`,
      [bonus_id]
    )
    if (updateResult.affectedRows === 0) {
      await conn.rollback()
      return reply.code(409).send({ detail: getTranslation(lang, 'bonus_already_claimed') })
    }

    if (bonus.bonus_type === 'register') await addWelcomeTurnover(conn, userId, bonus.id)

    await conn.query(
      `UPDATE users SET balance = balance + ?, verified_recharge_amount = verified_recharge_amount + ? WHERE user_id = ?`,
      [amount, amount, userId]
    )
    const [[balRow]] = await conn.query('SELECT balance FROM users WHERE user_id = ?', [userId])
    newBalance = Number(balRow.balance)
    await withdrawalWallet(conn,userId)

    await linkPlayerDevice(conn,request,'bonus',bonus_id)
    // The claim response, balance event and bonus history are the receipt.


    await conn.commit()
  } catch (err) {
    await conn.rollback()
    if(err.code==='ACCOUNT_ACCESS_BANNED')throw err;
    fastify.log.error(err, `Error claiming bonus ${bonus_id}`)
    return reply.code(500).send({ detail: err.message })
  } finally {
    conn.release()
  }

  fastify.broadcastToUser(userId, {
    type: 'bonus_claimed', bonus_id: Number(bonus_id), amount, new_balance: newBalance,
    description, timestamp: new Date().toISOString()
  })

  fastify.log.info(`User ${userId} claimed bonus #${bonus_id} of ${amount} MMK`)
  return {
    status: 'success', message: getTranslation(lang, 'bonus_claimed'),
    bonus_id: Number(bonus_id), amount, new_balance: newBalance
  }
}

