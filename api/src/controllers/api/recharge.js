import {previousSubmission,rememberSubmission} from '../../services/paymentSubmissions.js';
import {boundedInteger} from '../../lib/pagination.js'
import {mmtDayBounds} from '../../lib/time.js'
'use strict'
import { getTranslation } from '../../plugins/translations.js'
import crypto from 'node:crypto'
import { checkAndReportFraud, fetchPendingRecharges, fetchRechargeHistory } from '../../plugins/helpers.js'
import { tBoth } from '../../plugins/translations.js'
import { notifyUser } from '../../services/notify.js'
import { raiseRisk } from '../../services/risk.js'
import { esc } from '../../services/telegram.js'
import { postRequestMessage } from '../../services/requestMessages.js'
import {resolveDepositReceiver,verifyRecipient} from '../../services/depositReceivers.js';

export async function fraudCheckTransaction(fastify, args) {
  const conn = await fastify.mysql.getConnection()
  try {
    await checkAndReportFraud(conn, args, fastify)
  } catch (e) {
    fastify.log.error(e, `Fraud check (${args.eventType}) failed for user ${args.userId}`)
  } finally {
    conn.release()
  }
}

// POST /recharge
export async function createRechargeRequest(request, reply) {
  const fastify = request.server
  const { user_id, method, acc_name, acc_number } = request.body
  const amount = Math.trunc(Number(request.body.amount))
  const transaction_number = String(request.body.transaction_number ?? '').trim()
  if (String(user_id) !== String(request.currentUser.user_id)) {
    return reply.code(403).send({ detail: '不能替他人发起充值' })
  }

  const [rows] = await fastify.mysql.query(
    'SELECT user_id, username, balance, ip_address, commisionBalance, language FROM users WHERE user_id = ?',
    [user_id]
  )
  const user = rows[0]
  if (!user) return reply.code(404).send({ detail: getTranslation('ch', 'user_not_found') })

  const balance = Math.trunc(Number(user.balance))
  const commissionBalance = Math.trunc(Number(user.commisionBalance))
  const lang = user.language || 'ch'

  const acknowledged=await previousSubmission(fastify.mysql,request,'recharge');
  if(acknowledged)return acknowledged.status==='cancelled'?reply.code(409).send(acknowledged):acknowledged;

  // Task 08: no NEW deposit while the payment service is closed (history stays readable)
  const payment = await fastify.paymentState(undefined, 'deposit')
  if (!payment.open) return reply.code(403).send({ detail: getTranslation(lang, 'deposit_service_closed'), code: 'payment_closed' })

  if (!Number.isFinite(amount) || amount < 5000) return reply.code(400).send({ detail: getTranslation(lang, 'min_recharge_amount') })
  if (!transaction_number) return reply.code(400).send({ detail: getTranslation(lang, 'txn_number_required'), code: 'txn_number_required' })
  let recipient;
  try{recipient=request.body.recipient_token?verifyRecipient(request.body.recipient_token,user_id,method):await resolveDepositReceiver(fastify.mysql,method)}catch(error){if(error.public_code)return reply.code(error.statusCode).send({code:error.public_code,detail:getTranslation(lang,error.public_code)});throw error}

  // block recharging while the user has pending bets on a still-open drawing (existing rule, unchanged)
  const [latestDrawingRows] = await fastify.mysql.query(
    'SELECT id, resultOne, resultTwo, resultThree FROM drawing ORDER BY id DESC LIMIT 1'
  )
  if (latestDrawingRows[0]) {
    const d = latestDrawingRows[0]
    const hasResults = d.resultOne !== 'none' && d.resultTwo !== 'none' && d.resultThree !== 'none'
    if (!hasResults) {
      const [[{ cnt }]] = await fastify.mysql.query(`
        SELECT COUNT(*) AS cnt FROM (
          SELECT id FROM requestone WHERE user_id = ? AND play_id = ? AND status = 'pending'
          UNION ALL
          SELECT id FROM requesttwo WHERE user_id = ? AND play_id = ? AND status = 'pending'
        ) t
      `, [user_id, d.id, user_id, d.id])
      if (cnt > 0) {
        return reply.code(400).send({
          detail: getTranslation(lang, 'pending_bets_message', { drawing_id: d.id, count: cnt })
        })
      }
    }
  }

  const day=mmtDayBounds()
  const [[{ v: todayBet }]] = await fastify.mysql.query(`
    SELECT COALESCE(SUM(amount),0) AS v FROM (
      SELECT amount FROM requestone WHERE user_id = ? AND created_at >= ? AND created_at < ?
      UNION ALL
      SELECT amount FROM requesttwo WHERE user_id = ? AND created_at >= ? AND created_at < ?
    ) t
  `, [user_id, day.start, day.end, user_id, day.start, day.end])
  const [[{ v: todayWithdraw }]] = await fastify.mysql.query(`
    SELECT COALESCE(SUM(ABS(amount)),0) AS v FROM transactions
    WHERE user_id = ? AND type = 'withdraw' AND created_at >= ? AND created_at < ?
  `, [user_id, day.start, day.end])
  const [[{ v: todayDeposit }]] = await fastify.mysql.query(`
    SELECT COALESCE(SUM(amount),0) AS v FROM transactions
    WHERE user_id = ? AND type = 'recharge' AND created_at >= ? AND created_at < ?
  `, [user_id, day.start, day.end])

  // ── one transaction: user lock → "no other pending deposit" → duplicate Transaction ID → insert ──
  // A named lock on the transaction number makes two simultaneous submissions of the same ID safe.
  const conn = await fastify.mysql.getConnection()
  const lockName = 'rtx:' + crypto.createHash('md5').update(transaction_number).digest('hex')
  let rechargeId, duplicate = false
  try {
    await conn.query('SELECT GET_LOCK(?, 10) AS got', [lockName])
    await conn.beginTransaction()
    await conn.query('SELECT user_id FROM users WHERE user_id = ? FOR UPDATE', [user_id])
    const prior=await previousSubmission(conn,request,'recharge');if(prior){await conn.commit();return prior.status==='cancelled'?reply.code(409).send(prior):prior}

    // Task 01: a Pending deposit (processing is still "pending") blocks a new one until it is Completed/Cancelled
    const [[pending]] = await conn.query(`SELECT id FROM recharge_requests WHERE user_id = ? AND status = 'pending' LIMIT 1`, [user_id])
    if (pending) {
      await conn.rollback()
      return reply.code(400).send({ detail: getTranslation(lang, 'recharge_pending_exists'), code: 'recharge_pending_exists' })
    }

    // Task 03: a Transaction ID that is already used (pending or completed), by ANYONE → auto cancel this request.
    // The KPay/WavePay ACCOUNT number is deliberately not compared here.
    const [[dup]] = await conn.query(
      `SELECT id FROM recharge_requests WHERE transaction_number = ? AND status IN ('pending','completed') LIMIT 1`,
      [transaction_number])
    duplicate = Boolean(dup)

    const [result] = await conn.query(`
      INSERT INTO recharge_requests
        (user_id, amount, original_amount, method, acc_name, acc_number, transaction_number, status, cancel_reason,recipient_id,recipient_phone,recipient_name, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), ${duplicate ? 'NOW()' : 'NULL'})
    `, [user_id, amount, amount, method, acc_name, acc_number, transaction_number,
        duplicate ? 'cancelled' : 'pending',
        duplicate ? getTranslation('my', 'dup_txn_reason') : null,recipient?.id??null,recipient?.phone??null,recipient?.name??null])
    rechargeId = result.insertId
    await rememberSubmission(conn,request,'recharge',{status:duplicate?'cancelled':'success',request_status:duplicate?'cancelled':'pending',recharge_id:rechargeId,message:getTranslation(lang,duplicate?'dup_txn_reason':'recharge_success'),...(duplicate?{detail:getTranslation(lang,'dup_txn_reason'),code:'duplicate_transaction_id'}:{})});
    await conn.commit()
  } catch (err) {
    await conn.rollback().catch(() => {})
    throw err
  } finally {
    await conn.query('SELECT RELEASE_LOCK(?)', [lockName]).catch(() => {})
    conn.release()
  }

  fraudCheckTransaction(fastify, {
    userId: user_id, username: user.username, ipAddress: user.ip_address,
    eventType: 'recharge', phoneNumber: acc_number, method, requestId: rechargeId
  })

  if (duplicate) {
    // Auto reject: nothing is credited; VIP total, bonus and turnover are untouched. The user sees the reason in History.
    const reasonTexts = tBoth('dup_txn_reason')
    await notifyUser(fastify, user_id, 'notif_deposit_cancelled', { reason: reasonTexts }, { type: 'recharge', push: true, data: { request_id: rechargeId } })
    fastify.broadcastToAdmins('recharge_resolved', { id: rechargeId, userId: user_id, userName: user.username, amount, status: 'cancelled' })
    raiseRisk(fastify, null, {
      userId: user_id, username: user.username, eventType: 'recharge', riskType: 'duplicate_transaction_id',
      reason: 'Transaction ID was already used — deposit auto-cancelled (no credit, no bonus, no VIP, no turnover)',
      refs: `Deposit #${rechargeId}; Transaction ID ${transaction_number}`,
      evidence: `Same Transaction ID exists on another deposit request. Account number was NOT used for this check.`,
      eventKey: `dup_txn:deposit#${rechargeId}`
    }).catch(() => {})
    return reply.code(409).send({
      detail: getTranslation(lang, 'dup_txn_reason'), code: 'duplicate_transaction_id',
      status: 'cancelled', recharge_id: rechargeId,
      status_message: getTranslation(lang, 'status_deposit_cancelled', { reason: getTranslation(lang, 'dup_txn_reason') })
    })
  }

  fastify.broadcastToAdmins('recharge_created', {
    id: rechargeId, userId: user_id, userName: user.username, amount: Number(amount), method
  })

  // "Submitted" → in-app + push (no Processing notification, ever)
  notifyUser(fastify, user_id, 'notif_deposit_submitted', {}, { type: 'recharge', push: true, data: { request_id: rechargeId } }).catch(() => {})

  const methodDisplay = method === 'kpay' ? 'K Pay' : 'Wave Pay'
  const baseText =
    `📥 <b>ငွေသွင်းတောင်းဆိုမှု အသစ်</b>\n\n` +
    `တောင်းဆိုမှုအမှတ်: <b>#${rechargeId}</b>\n` +
    `အသုံးပြုသူ အမှတ်: <b>${user_id}</b>\n` +
    `အသုံးပြုသူအမည်: <b>${esc(user.username)}</b>\n\n` +
    `📥 <b>ငွေပမာဏ:</b> ${Number(amount).toLocaleString('en-US')} Ks\n` +
    `ငွေပေးချေမှုနည်းလမ်း: <b>${methodDisplay}</b>\n` +
    `အကောင့်အမည်: <b>${esc(acc_name)}</b>\n` +
    `ဖုန်းနံပါတ်: <b>${esc(acc_number)}</b>\n` +
    `ငွေလွှဲအမှတ်: <b>${esc(transaction_number)}</b>\n` +
    (recipient?`လက်ခံအကောင့်: <b>${esc(recipient.name)}</b> — <code>${esc(recipient.phone)}</code>\n\n`:'\n') +
    `လက်ကျန်ငွေ: <b>${balance.toLocaleString('en-US')} Ks</b>\n` +
    `မိတ်ဆက်ခ လက်ကျန်ငွေ: <b>${commissionBalance.toLocaleString('en-US')} Ks</b>\n` +
    `ယနေ့ လောင်းငွေ: <b>${Number(todayBet).toLocaleString('en-US')} Ks</b>\n` +
    `ယနေ့ ငွေသွင်း: <b>${Number(todayDeposit).toLocaleString('en-US')} Ks</b>\n` +
    `ယနေ့ ငွေထုတ်: <b>${Number(todayWithdraw).toLocaleString('en-US')} Ks</b>\n\n` +
    `↩️ Approve: ဒီစာကို Reply ပြီး <code>+${amount}</code>\n` +
    `✏️ ပမာဏပြင်: Reply <code>edit ပမာဏ</code>`
  postRequestMessage(fastify, 'deposit', rechargeId, user_id, baseText).catch(e => fastify.log.error(e, 'post deposit message failed'))

  return {
    status: 'success', request_status: 'pending',
    message: getTranslation(lang, 'recharge_success'), recharge_id: rechargeId
  }
}

// GET /recharge/pending/:user_id
export async function getPending(request, reply) {
  const fastify = request.server
  const { user_id } = request.params
  if (!fastify.requireSelf(request, reply, user_id)) return
  const data = await fetchPendingRecharges(fastify.mysql, user_id)
  return { pending_recharges: data, count: data.length }
}

// GET /recharge/history/:user_id
export async function getHistory(request, reply) {
  const fastify = request.server
  const { user_id } = request.params
  const limit = boundedInteger(request.query.limit,20)
  if (!fastify.requireSelf(request, reply, user_id)) return
  const data = await fetchRechargeHistory(fastify.mysql, user_id, limit)
  return { history: data, count: data.length }
}


