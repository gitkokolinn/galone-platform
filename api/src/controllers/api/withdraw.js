import {rejectionText} from '../../services/financeRejections.js';
import {decoratePayouts} from '../../services/payoutReceipts.js';
import {assertAccountAccess} from '../../services/accountAccess.js';
import {commissionWithdrawalAmount} from '../../../../shared/commissionWithdrawal.js';
import {linkPlayerDevice} from '../../services/playerDevices.js';
import {REVIEW_MESSAGE} from '../../services/accountReview.js';
import {previousSubmission,rememberSubmission} from '../../services/paymentSubmissions.js';
import {boundedInteger} from '../../lib/pagination.js'
import {commissionGate,commissionGateText} from '../../services/commissionGate.js'
import {mmtDayBounds} from '../../lib/time.js'
'use strict'

import { getTranslation } from '../../plugins/translations.js'
import { GROUPS, sendTelegram, fetchPendingWithdrawals, fetchWithdrawHistory , checkAndReportFraud } from '../../plugins/helpers.js'
import { esc } from '../../services/telegram.js'
import { notifyUser } from '../../services/notify.js'
import { postRequestMessage } from '../../services/requestMessages.js'
import { evaluateGate, gateMessages, MIN_WITHDRAW } from '../../services/withdrawGate.js'
import {debitCleared} from '../../services/withdrawalWallet.js'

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

// POST /withdraw
// Rules: payment open · sufficient cleared funds · no pending withdraw · balance enough.
// On success the requested amount is moved from balance into withdraw_hold (cannot be bet or withdrawn again).
export async function createWithdrawRequest(request, reply) {
  const fastify = request.server
  const { user_id, method, acc_name, acc_number } = request.body
  const amount = Math.trunc(Number(request.body.amount))
  if (String(user_id) !== String(request.currentUser.user_id)) {
    return reply.code(403).send({ detail: '不能替他人发起提现' })
  }

  const [rows] = await fastify.mysql.query(
    'SELECT user_id, username, balance, ip_address, commisionBalance, language FROM users WHERE user_id = ?',
    [user_id]
  )
  const user = rows[0]
  if (!user) return reply.code(404).send({ detail: getTranslation('ch', 'user_not_found') })
  const lang = user.language || 'ch'

  if (!Number.isFinite(amount) || amount < MIN_WITHDRAW) return reply.code(400).send({ detail: getTranslation(lang, 'min_withdraw_amount') })

  const conn = await fastify.mysql.getConnection()
  let withdrawId, balanceBefore, commissionBalance, warningText = ''
  try {
    await conn.beginTransaction()
    const [[locked]] = await conn.query('SELECT balance, commisionBalance,account_restricted,access_ban,access_ban_version FROM users WHERE user_id = ? FOR UPDATE', [user_id])
    const prior=await previousSubmission(conn,request,'withdraw');if(prior){await conn.commit();return prior}
    assertAccountAccess(locked);
    if(Number(locked.account_restricted)){await conn.rollback();return reply.code(403).send({code:'account_review',detail:REVIEW_MESSAGE[lang]||REVIEW_MESSAGE.my})}
    balanceBefore = Math.trunc(Number(locked.balance))
    commissionBalance = Math.trunc(Number(locked.commisionBalance))

    const gate = await evaluateGate(fastify, conn, user_id)
    if (!gate.can_withdraw) {
      await conn.commit() // turnover sync may have written; nothing else changed
      const msgs = gateMessages(gate, lang)
      const first = gate.reasons[0]
      const status = first === 'payment_closed' ? 403 : 400
      return reply.code(status).send({ detail: msgs[first].text, code: first, reasons: gate.reasons, messages: msgs })
    }
    if (balanceBefore < amount) {
      await conn.rollback()
      return reply.code(400).send({ detail: getTranslation(lang, 'insufficient_balance'), code: 'insufficient_balance' })
    }
    if(amount>gate.withdrawable_amount){
      await conn.commit()
      return reply.code(400).send({detail:getTranslation(lang,'withdraw_available_limit',{amount:Math.floor(gate.withdrawable_amount).toLocaleString('en-US')}),code:'withdrawable_exceeded',withdrawable_amount:gate.withdrawable_amount})
    }

    const [result] = await conn.query(`
      INSERT INTO withdraw_requests (user_id, amount, method, acc_name, acc_number, status, hold_state, created_at)
      VALUES (?, ?, ?, ?, ?, 'pending', 'held', NOW())
    `, [user_id, amount, method, acc_name, acc_number])
    withdrawId = result.insertId
    await linkPlayerDevice(conn,request,'withdraw',withdrawId)
    await debitCleared(conn,user_id,amount)
    await conn.query('UPDATE users SET balance = balance - ?, withdraw_hold = withdraw_hold + ? WHERE user_id = ?', [amount, amount, user_id])
    await rememberSubmission(conn,request,'withdraw',{status:'success',request_status:'pending',withdraw_id:withdrawId,held_amount:amount,new_balance:balanceBefore-amount,message:getTranslation(lang,'withdraw_success',{amount:amount.toLocaleString('en-US')})});
    await conn.commit()
  } catch (err) {
    await conn.rollback().catch(() => {})
    throw err
  } finally {
    conn.release()
  }

  const newBalance = balanceBefore - amount
  fastify.broadcastToUser(user_id, { type: 'balance_update', data: { balance: newBalance, withdraw_hold: amount } })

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

  fraudCheckTransaction(fastify, {
    userId: user_id, username: user.username, ipAddress: user.ip_address,
    eventType: 'withdraw', phoneNumber: acc_number, method, requestId: withdrawId
  })

  fastify.broadcastToAdmins('withdraw_created', {
    id: withdrawId, userId: user_id, userName: user.username, amount: Number(amount), method
  })
  notifyUser(fastify, user_id, 'notif_withdraw_submitted', {}, { type: 'withdraw', push: true, data: { request_id: withdrawId } }).catch(() => {})

  const methodDisplay = method === 'kpay' ? 'K Pay' : 'Wave Pay'
  const baseText =
    `💰 <b>ငွေထုတ်တောင်းဆိုမှု အသစ်</b>\n\n` +
    `တောင်းဆိုမှုအမှတ်: <b>#${withdrawId}</b>\n` +
    `အသုံးပြုသူ အမှတ်: <b>${user_id}</b>\n` +
    `အသုံးပြုသူအမည်: <b>${esc(user.username)}</b>\n\n` +
    `📤 ငွေပမာဏ: <b>${Number(amount).toLocaleString('en-US')}Ks</b> (ယာယီထိန်းထား)\n` +
    `ငွေပေးချေမှုနည်းလမ်း: <b>${methodDisplay}</b>\n` +
    `အကောင့်အမည်: <b>${esc(acc_name)}</b>\n` +
    `ဖုန်းနံပါတ်: <b>${esc(acc_number)}</b>\n\n` +
    `လက်ကျန်ငွေ (ထိန်းပြီးနောက်): <b>${newBalance.toLocaleString('en-US')}Ks</b>\n` +
    `မိတ်ဆက်ခ လက်ကျန်ငွေ: <b>${commissionBalance.toLocaleString('en-US')}Ks</b>\n` +
    `ယနေ့ လောင်းငွေ: <b>${Number(todayBet).toLocaleString('en-US')}Ks</b>\n` +
    `ယနေ့ ငွေသွင်း: <b>${Number(todayDeposit).toLocaleString('en-US')}Ks</b>\n` +
    `ယနေ့ ငွေထုတ်: <b>${Number(todayWithdraw).toLocaleString('en-US')}Ks</b>\n\n` +
    `↩️ ငွေလွှဲပြီးလျှင် ဒီစာကို Reply: <code>-${amount}</code> → [Confirm]\n` +
    `❌ ပယ်ချလျှင် Reply: <code>reject အကြောင်းပြချက်</code>`
  postRequestMessage(fastify, 'withdraw', withdrawId, user_id, baseText).catch(e => fastify.log.error(e, 'post withdraw message failed'))

  return {
    status: 'success', request_status: 'pending',
    message: getTranslation(lang, 'withdraw_success', { amount: amount.toLocaleString('en-US') }),
    withdraw_id: withdrawId, held_amount: amount, new_balance: newBalance
  }
}

// GET /withdraw/pending/:user_id
export async function getPending(request, reply) {
  const fastify = request.server
  const { user_id } = request.params
  if (!fastify.requireSelf(request, reply, user_id)) return
  const data = await fetchPendingWithdrawals(fastify.mysql, user_id)
  return { pending_withdrawals: data, count: data.length }
}

// GET /withdraw/history/:user_id
export async function getHistory(request, reply) {
  const fastify = request.server
  const { user_id } = request.params
  const limit = boundedInteger(request.query.limit,20)
  if (!fastify.requireSelf(request, reply, user_id)) return
  const data = await fetchWithdrawHistory(fastify.mysql, user_id, limit)
  return { history: data, count: data.length }
}

// GET /withdraw/eligibility/:user_id
// Keeps the old field names (canWithdraw, totalWagered, requiredWagering, wageringProgress …) so the
// existing Wallet UI keeps working, and adds the new ones (reasons, messages, turnover, held amount).
export async function checkEligibility(request, reply) {
  const fastify = request.server
  const { user_id } = request.params
  if (!fastify.requireSelf(request, reply, user_id)) return

  const lang = request.currentUser.language === 'my' ? 'my' : 'ch'
  const conn = await fastify.mysql.getConnection()
  let gate
  try {
    await conn.beginTransaction()
    const [[u]] = await conn.query('SELECT user_id FROM users WHERE user_id = ? FOR UPDATE', [user_id])
    if (!u) { await conn.rollback(); return reply.code(404).send({ detail: '用户不存在' }) }
    gate = await evaluateGate(fastify, conn, user_id)
    await conn.commit()
  } catch (err) {
    await conn.rollback().catch(() => {})
    throw err
  } finally {
    conn.release()
  }

  const t = gate.turnover
  const [[history]] = await fastify.mysql.query(`SELECT
    (SELECT amount FROM recharge_requests WHERE user_id=? AND status='completed' ORDER BY updated_at DESC LIMIT 1) AS last_recharge_amount,
    EXISTS(SELECT 1 FROM withdraw_requests WHERE user_id=? AND status='completed') AS has_completed_withdrawal`, [user_id,user_id])
  const lastRechargeAmount = Number(history.last_recharge_amount) || 0
  const messages = gateMessages(gate, lang)

  return {
    canWithdraw: gate.can_withdraw,
    can_withdraw: gate.can_withdraw,
    reasons: gate.reasons,
    messages,
    message: gate.can_withdraw ? messages.available_status.text : messages[gate.reasons[0]].text,
    // legacy names
    minRechargeHistoryMet: gate.has_qualifying_deposit,
    wageringRequirementMet: t.met,
    totalWagered: t.done,
    requiredWagering: t.required,
    wageringProgress: t.required > 0 ? Math.min((t.done / t.required) * 100, 100) : 100,
    lastRechargeAmount,
    hasCompletedWithdrawal: Boolean(Number(history.has_completed_withdrawal)),
    // new
    turnover: t,
    remainingTurnover: t.remaining,
    hasUnsettledBet: gate.unsettled_bets > 0,
    unsettledBets: gate.unsettled_bets,
    paymentOpen: gate.payment_open,
    hasPendingWithdraw: gate.has_pending_withdraw,
    balance: gate.balance,
    withdrawableAmount: gate.can_withdraw ? gate.withdrawable_amount : 0,
    clearedAmount: gate.withdrawable_amount,
    restrictedAmount: gate.restricted_amount,
    heldAmount: gate.withdraw_hold
  }
}

// POST /withdraw/commission
export async function createCommissionWithdrawRequest(request, reply) {
  const fastify = request.server
  const { user_id, amount, method, acc_name, acc_number } = request.body
  if (String(user_id) !== String(request.currentUser.user_id)) {
    return reply.code(403).send({ detail: 'ကိုယ်တိုင်မဟုတ်သော အကောင့်အတွက် ကော်မရှင် ထုတ်၍မရပါ' })
  }

  const [rows] = await fastify.mysql.query(
    'SELECT user_id, username, commisionBalance, language FROM users WHERE user_id = ?', [user_id]
  )
  const user = rows[0]
  if (!user) return reply.code(404).send({ detail: getTranslation('ch', 'user_not_found') })

  const lang = user.language || 'ch'
  const amountValue=commissionWithdrawalAmount(amount);
  if(amountValue===null)return reply.code(400).send({detail:getTranslation(lang,'min_commission_withdraw')});
  const conn=await fastify.mysql.getConnection();let withdrawId,commissionBalance;
  try{
    await conn.beginTransaction();
    const[[locked]]=await conn.query('SELECT commisionBalance,account_restricted,access_ban,access_ban_version FROM users WHERE user_id=? FOR UPDATE',[user_id]);
    const prior=await previousSubmission(conn,request,'commission');if(prior){await conn.commit();return prior}
    assertAccountAccess(locked);
    if(Number(locked?.account_restricted)){await conn.rollback();return reply.code(403).send({code:'account_review',detail:REVIEW_MESSAGE[lang]||REVIEW_MESSAGE.my})}
    if(!locked){await conn.rollback();return reply.code(404).send({detail:getTranslation(lang,'user_not_found')})}
    commissionBalance=Number(locked.commisionBalance)||0;
    const gate=await commissionGate(fastify,conn,user_id);
    if(gate){await conn.rollback();return reply.code(gate.status).send({code:gate.code,detail:gate.code==='commission_unsettled'?commissionGateText(gate.code,lang):getTranslation(lang,gate.code==='payment_closed'?'withdraw_service_closed':gate.code)})}
    if(commissionBalance<amountValue){await conn.rollback();return reply.code(400).send({detail:getTranslation(lang,'commission_insufficient')})}
    const[result]=await conn.query(`INSERT INTO commission_withdraw_requests(user_id,amount,method,acc_name,acc_number,status,created_at) VALUES(?,?,?,?,?,'pending',NOW())`,[user_id,amountValue,method,acc_name,acc_number]);
    withdrawId=result.insertId;await linkPlayerDevice(conn,request,'commission',withdrawId);await rememberSubmission(conn,request,'commission',{status:'success',withdraw_id:withdrawId,new_commission_balance:commissionBalance,reserved_commission:amountValue,available_commission:commissionBalance-amountValue});await conn.commit();
  }catch(error){await conn.rollback();throw error}finally{conn.release()}
  // Existing requests debit only on approval. Report the real balance and reservation separately.
  const newCommissionBalance=commissionBalance;

  fastify.broadcastToAdmins('commission_withdraw_created', {
    id: withdrawId, userId: user_id, userName: user.username, amount: Number(amount), method
  })

  const methodDisplay = method === 'kpay' ? 'K Pay' : 'Wave Pay'
  sendTelegram(GROUPS.WITHDRAW,
    `💎 <b>ကော်မရှင် ငွေထုတ်ခြင်း တောင်းဆိုမှု</b>\n\n` +
    `တောင်းဆိုမှု အမှတ်: <b>#${withdrawId}</b>\n` +
    `အသုံးပြုသူ အမှတ်: <b>${user_id}</b>\n` +
    `အသုံးပြုသူအမည်: <b>${esc(user.username)}</b>\n` +
    `ငွေပမာဏ: <b>${Number(amount).toLocaleString('en-US')} Ks</b>\n` +
    `နည်းလမ်း: <b>${methodDisplay}</b>\n` +
    `အကောင့်အမည်: <b>${esc(acc_name)}</b>\n` +
    `ဖုန်းနံပါတ်: <b>${esc(acc_number)}</b>\n` +
    `အချိန်: <b>${new Date().toISOString()}</b>\n\n` +
    `⏳ အခြေအနေ: စောင့်ဆိုင်းဆဲ`
  )

  return {
    status: 'success', message: getTranslation(lang, 'commission_withdraw_success'),
    withdraw_id: withdrawId, new_commission_balance: newCommissionBalance, reserved_commission: amountValue, available_commission: commissionBalance-amountValue
  }
}

// GET /withdraw/commission/pending/:user_id
export async function getCommissionPending(request, reply) {
  const fastify = request.server
  const { user_id } = request.params
  if (!fastify.requireSelf(request, reply, user_id)) return

  const [rows] = await fastify.mysql.query(`
    SELECT id, amount, method, acc_name, acc_number, created_at, status
    FROM commission_withdraw_requests WHERE user_id = ? AND status = 'pending' ORDER BY created_at DESC
  `, [user_id])
  const data = rows.map(r => ({
    id: r.id, amount: Number(r.amount), method: r.method, acc_name: r.acc_name, acc_number: r.acc_number,
    created_at: r.created_at ? r.created_at.toISOString() : null, status: r.status
  }))
  return { pending_commission_withdrawals: data, count: data.length }
}

// GET /withdraw/commission/history/:user_id
export async function getCommissionHistory(request, reply) {
  const fastify = request.server
  const { user_id } = request.params
  const limit = boundedInteger(request.query.limit,20)
  if (!fastify.requireSelf(request, reply, user_id)) return

  const [rows] = await fastify.mysql.query(`
    SELECT id, amount, method, acc_name, acc_number, status, cancel_reason,cancel_reason_i18n, created_at, updated_at, transfer_reference_last5
    FROM commission_withdraw_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT ?
  `, [user_id, limit])
  const data = rows.map(r => ({
    id: r.id, amount: Number(r.amount), method: r.method, acc_name: r.acc_name, acc_number: r.acc_number,
    transfer_reference_last5:r.transfer_reference_last5||null,reason:rejectionText(r.cancel_reason_i18n)||r.cancel_reason||null,
    status: r.status,
    created_at: r.created_at ? r.created_at.toISOString() : null,
    updated_at: r.updated_at ? r.updated_at.toISOString() : null
  }))
  return { history: await decoratePayouts(fastify.mysql,'commission',data), count: data.length }
}


