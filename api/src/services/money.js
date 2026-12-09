import {assertCancellationSafe,storeRejection} from './financeRejections.js';
import {requirePayoutReceipt,assertNotTransferred,payoutState} from './payoutReceipts.js';
import {assertPayoutWork} from './payoutWork.js';
import {USER_PUSH_BRANDING} from '../../../shared/pushBranding.js';
import {DEPOSIT_REFERENCE_REASON} from '../../../shared/depositCorrection.js';
import {enqueueUserPush} from './pushDelivery.js';
import {tBoth,pickText} from '../plugins/translations.js';
import {financeHold} from './financeWalletPolicy.js'
'use strict'
// Core deposit / withdraw logic. EVERY money movement goes through here, whether it was triggered
// by the Telegram bot (/api/internal/*) or by the admin panel (/api/admin/*).
// Statuses: pending | completed | cancelled.  "Processing" is NOT a status — it is only the
// processing_at / processing_by markers, set when staff really acts (edit, amount reply, claim).

import { STAFF } from './staffTexts.js'
import { notifyUser,prepareUserNotification,publishPreparedNotification } from './notify.js'
import {transferNotificationParams} from './withdrawTransfer.js'
import { checkBonusAbuse } from './risk.js'
import { refreshRequestMessage } from './requestMessages.js'
import { vipForDeposit, vipConfig } from '../plugins/vip.js'
import { applyDepositToTurnover, syncUserTurnover } from './turnover.js'
import {debitCleared,restoreCleared,withdrawalWallet} from './withdrawalWallet.js'
import { mmtDateStr } from '../lib/time.js'
import {sendRechargeResultActivity,sendWithdrawResultActivity} from './activityFeed.js'
import { getTranslation, publicNotificationTexts } from '../plugins/translations.js'

export const EDIT_LIMIT = Number(process.env.DEPOSIT_EDIT_LIMIT || 10000)

export function actorName(actor) {
  if (!actor) return 'system'
  if (typeof actor === 'string') return actor.slice(0, 100)
  const name = actor.name || actor.username || ''
  const id = actor.telegram_id || actor.id || ''
  return (`${name}${id ? `(${id})` : ''}` || 'unknown').slice(0, 100)
}

async function audit(conn, type, id, action, actor, detail = null) {
  try {
    await conn.query(
      `INSERT INTO request_audit (request_type, request_id, action, actor, detail, created_at) VALUES (?, ?, ?, ?, ?, NOW())`,
      [type, id, action, actorName(actor), detail ? JSON.stringify(detail) : null]
    )
  } catch { /* audit must never break a money flow */ }
}

async function markProcessing(conn, table, id, actor) {
  await conn.query(
    `UPDATE ${table} SET processing_at = COALESCE(processing_at, NOW()), processing_by = COALESCE(processing_by, ?) WHERE id = ? AND status = 'pending'`,
    [actorName(actor), id]
  )
}

async function pushBalance(fastify, userId) {
  const [[u]] = await fastify.mysql.query('SELECT balance, verified_recharge_amount, withdraw_hold FROM users WHERE user_id = ?', [userId])
  if (u) {
    fastify.broadcastToUser(userId, {
      type: 'balance_update',
      data: { balance: Number(u.balance), verified_recharge_amount: Number(u.verified_recharge_amount) || 0, withdraw_hold: Number(u.withdraw_hold) || 0 }
    })
  }
  return u ? Number(u.balance) : null
}

// ════════════════════════ DEPOSIT ════════════════════════

// +amount reply (or admin-panel approve). replyAmount === null → admin panel (no reply to compare).
export async function approveDeposit(fastify, { id, replyAmount = null, actor, before, operation }) {
  const conn = await fastify.mysql.getConnection()
  let r
  try {
    await conn.beginTransaction()
    if(operation){const prior=await operation.start(conn);if(prior){await conn.commit();return prior}}
    const [[req]] = await conn.query('SELECT * FROM recharge_requests WHERE id = ? FOR UPDATE', [id])
    if (!req) { await conn.rollback(); return { ok: false, result: 'not_found' } }
    if (req.status !== 'pending') {
      const result={ ok: true, result: 'already_processed', status: req.status, staff_message: STAFF.depositAlreadyDone };
      if(operation)await operation.finish(conn,result);await conn.commit();return result
    }

    const hold = await financeHold(conn, 'deposit', id)
    if (hold) { await conn.rollback(); return hold }
    if (before) await before(conn, req)
    await markProcessing(conn, 'recharge_requests', id, actor) // an amount reply is a real action
    if (Number(req.amount) < 5000) { await conn.rollback(); return {ok:false,result:'invalid_amount',staff_message:'အနည်းဆုံး ငွေသွင်းပမာဏမှာ 5,000 ကျပ် ဖြစ်ပါတယ်။'} }
    const current = Number(req.amount)

    if (req.pending_edit_amount != null) {
      const result={ ok: true, result: 'supervisor_required', request_amount: current,
        pending_edit_amount: Number(req.pending_edit_amount), staff_message: STAFF.supervisorPendingBlocksCredit };
      if(operation)await operation.finish(conn,result);await conn.commit();return result
    }
    if (replyAmount !== null && Number(replyAmount) !== current) {
      await audit(conn, 'deposit', id, 'amount_mismatch', actor, { request_amount: current, reply_amount: Number(replyAmount) })
      const result={ ok: true, result: 'amount_mismatch', request_amount: current, reply_amount: Number(replyAmount),
        staff_message: STAFF.amountMismatch(current, replyAmount) };
      if(operation)await operation.finish(conn,result);await conn.commit();return result
    }

    const [[user]] = await conn.query(
      `SELECT user_id, username, vip_level, lifetime_deposit, turnover_required, turnover_done, language,access_ban
         FROM users WHERE user_id = ? FOR UPDATE`, [req.user_id])
    if (!user) { await conn.rollback(); return { ok: false, result: 'user_not_found' } }
    if(user.access_ban){await conn.rollback();return{ok:false,result:'account_banned',staff_message:'အကောင့်အသုံးပြုခွင့် ကန့်သတ်ထားပါသည်။ Main admin စစ်ဆေးရန် လွှဲပေးပါ။'}}

    const amount = current
    const now = new Date()
    const oldLevel = Number(user.vip_level) || 1
    const newLifetime = (Number(user.lifetime_deposit) || 0) + amount
    const newLevel = Math.max(oldLevel, vipForDeposit(newLifetime).level) // VIP never goes down
    // Settle the previous obligation before adding this deposit; old surplus
    // wagering cannot satisfy a deposit that has not yet been approved.
    const previousTurnover = await syncUserTurnover(conn, req.user_id)
    const turnover = applyDepositToTurnover(previousTurnover.required, previousTurnover.done, amount)

    const [upd] = await conn.query(
      `UPDATE recharge_requests SET status = 'completed', updated_at = NOW(), completed_by = ? WHERE id = ? AND status = 'pending'`,
      [actorName(actor), id])
    if (upd.affectedRows !== 1) { await conn.rollback(); return { ok: true, result: 'already_processed', staff_message: STAFF.depositAlreadyDone } }

    try {
      await conn.query(
        `INSERT INTO transactions (user_id, username, amount, turnover, method, type, ref_type, ref_id, created_at)
         VALUES (?, ?, ?, '0', ?, 'recharge', 'deposit', ?, NOW())`,
        [String(req.user_id), user.username, amount, req.method, id])
    } catch (e) {
      if (e.code === 'ER_DUP_ENTRY') { await conn.rollback(); return { ok: true, result: 'already_processed', staff_message: STAFF.depositAlreadyDone } }
      throw e
    }

    await conn.query(`
      UPDATE users SET balance = balance + ?,
        verified_recharge_amount = COALESCE(verified_recharge_amount,0) + ?,
        verified_total_recharge_amount = COALESCE(verified_total_recharge_amount,0) + ?,
        lifetime_deposit = ?, vip_level = ?, turnover_required = ?, turnover_done = ?
      WHERE user_id = ?`,
      [amount, amount, amount, newLifetime, newLevel, turnover.required, turnover.done, req.user_id])

    // Daily first-deposit bonus: ONE per Myanmar day, day = day of APPROVAL, rate = rate of the UPDATED VIP level.
    // The UNIQUE(user_id, bonus_date) key makes two simultaneous approvals pay it only once.
    const bonusDate = mmtDateStr(now)
    const cfg = vipConfig(newLevel)
    let bonus = { granted: false, amount: 0, rate: cfg.daily_bonus_rate, reason: 'already_received_today' }
    const [ins] = await conn.query(
      `INSERT IGNORE INTO daily_deposit_bonus (user_id, bonus_date, recharge_id, vip_level, rate, amount, created_at)
       VALUES (?, ?, ?, ?, ?, 0, NOW())`, [req.user_id, bonusDate, id, newLevel, cfg.daily_bonus_rate])
    if (ins.affectedRows === 1) {
      const bonusAmount = Math.floor(amount * cfg.daily_bonus_rate)
      if (bonusAmount > 0) {
        await conn.query('UPDATE daily_deposit_bonus SET amount = ? WHERE id = ?', [bonusAmount, ins.insertId])
        await conn.query('UPDATE users SET balance = balance + ? WHERE user_id = ?', [bonusAmount, req.user_id])
        // auto-credited, no claim, no new turnover, no expiry
        await conn.query(
          `INSERT INTO bonuses (user_id, amount, description, status, bonus_type, created_at, claimed_at)
           VALUES (?, ?, ?, 'claimed', 'daily_first_deposit', NOW(), NOW())`,
          [req.user_id, bonusAmount, getTranslation(user.language || 'ch', 'daily_bonus_description', { vip: newLevel, pct: Math.round(cfg.daily_bonus_rate * 100) })])
        await conn.query(
          `INSERT INTO transactions (user_id, username, amount, turnover, method, type, ref_type, ref_id, created_at)
           VALUES (?, ?, ?, '0', 'bonus', 'deposit_bonus', 'deposit', ?, NOW())`,
          [String(req.user_id), user.username, bonusAmount, id])
        await conn.query('UPDATE recharge_requests SET bonus_amount = ? WHERE id = ?', [bonusAmount, id])
        bonus = { granted: true, amount: bonusAmount, rate: cfg.daily_bonus_rate, reason: null }
      } else {
        await conn.query('DELETE FROM daily_deposit_bonus WHERE id = ?', [ins.insertId])
        bonus.reason = 'amount_too_small'
      }
    }

    let upgraded = false
    if (newLevel > oldLevel) {
      const [u2] = await conn.query(
        `INSERT IGNORE INTO vip_upgrade_history (user_id, from_level, to_level, lifetime_deposit, recharge_id, created_at)
         VALUES (?, ?, ?, ?, ?, NOW())`, [req.user_id, oldLevel, newLevel, newLifetime, id])
      upgraded = u2.affectedRows === 1 // a retry can never notify twice
    }

    const texts=tBoth(bonus.granted?'notif_deposit_completed_with_bonus':'notif_deposit_completed',{amount:amount.toLocaleString('en-US'),bonus:Number(bonus.amount||0).toLocaleString('en-US')});
    await enqueueUserPush(conn,req.user_id,`deposit:${id}`,{title:getTranslation(user.language||'my','push_title'),body:pickText(texts,user.language||'my'),language:user.language||'my',...USER_PUSH_BRANDING,data:{type:'recharge',request_id:id,url:'/recharge'}});
    await withdrawalWallet(conn,req.user_id)
    await audit(conn, 'deposit', id, 'completed', actor, { amount, bonus: bonus.amount, vip: newLevel })
    r = { ok: true, result: 'completed', id: Number(id), amount, user_id: req.user_id, username: user.username,
      bonus, vip: { level: newLevel, previous_level: oldLevel, upgraded, lifetime_deposit: newLifetime },
      turnover: { required: turnover.required, done: turnover.done, remaining: Math.max(0, turnover.required - turnover.done) },
      staff_message: STAFF.depositCredited(id, amount), _acc: req.acc_number, _bonusDate: bonusDate, _method: req.method, _actor: actorName(actor) }
    if(operation){const{_acc,_bonusDate,_method,_actor,...response}=r;await operation.finish(conn,response)}
    await conn.commit()
  } catch (err) {
    await conn.rollback().catch(() => {})
    throw err
  } finally {
    conn.release()
  }

  // ── after commit: nothing below can undo or repeat the credit ──
  afterDepositCompleted(fastify, r).catch(e => fastify.log.error(e, 'afterDepositCompleted failed'))
  const { _acc, _bonusDate, _method, _actor, ...pub } = r
  return pub
}

async function afterDepositCompleted(fastify, r) {
  const { id, amount, user_id: userId, username } = r
  sendRechargeResultActivity({username,userId,requestId:id,amount,method:r._method,status:'approved',actor:r._actor})
  await pushBalance(fastify, userId)
  fastify.broadcastToUser(userId, { type: 'recharge_approved', data: { id, amount, status: 'completed' } })
  fastify.broadcastToUser(userId, { type: 'vip_update', data: { level: r.vip.level, lifetime_deposit: r.vip.lifetime_deposit } })

  await notifyUser(fastify, userId, r.bonus.granted?'notif_deposit_completed_with_bonus':'notif_deposit_completed', { amount: amount.toLocaleString('en-US'), bonus: Number(r.bonus.amount||0).toLocaleString('en-US') }, { type: 'recharge', push: false, data: { request_id: id } })
  if (r.bonus.granted) {
    fastify.broadcastToUser(userId, { type: 'bonus_update', data: { auto_credited: true, amount: r.bonus.amount } })
  }
  if (r.vip.upgraded) {
    await notifyUser(fastify, userId, 'notif_vip_upgrade', { level: `VIP ${r.vip.level}` }, { type: 'vip', push: true, data: { level: r.vip.level } })
  }

  try {
    const pub = publicNotificationTexts('pub_recharge', { username, amount: amount.toLocaleString('en-US') })
    await fastify.mysql.query('INSERT INTO public_notifications (user_id, message, myanmar_message, created_at) VALUES (?, ?, ?, NOW())', [userId, pub.message, pub.myanmar_message])
    fastify.broadcastPublicNotification({ user_id: userId, ...pub })
  } catch { /* feed only */ }

  await fastify.emitAdminTx('recharge_resolved', { id: Number(id), userId, userName: username, amount, status: 'completed' })
  fastify.broadcastToAdmins('user_updated', { user_id: userId })
  await refreshRequestMessage(fastify, 'deposit', id)
  if (r.bonus.granted) checkBonusAbuse(fastify, { userId, username, requestId: id, accNumber: r._acc, bonusDate: r._bonusDate }).catch(() => {})
}

// "edit 19000" — Staff may move the amount up to EDIT_LIMIT away from the amount the USER originally asked for
// (always compared to original_amount, however many edits happen). Never credits by itself.
export async function editDeposit(fastify, { id, newAmount, reason, actor }) {
  newAmount = Math.trunc(Number(newAmount))
  if (!Number.isFinite(newAmount) || newAmount < 5000) return { ok: false, result: 'invalid_amount', staff_message: STAFF.invalidAmount }
  const reasonText = (reason && String(reason).trim().slice(0, 255)) || 'Staff amount correction'
  const conn = await fastify.mysql.getConnection()
  let out
  try {
    await conn.beginTransaction()
    const [[req]] = await conn.query('SELECT * FROM recharge_requests WHERE id = ? FOR UPDATE', [id])
    if (!req) { await conn.rollback(); return { ok: false, result: 'not_found' } }
    if (req.status !== 'pending') { await conn.rollback(); return { ok: true, result: 'already_processed', status: req.status, staff_message: STAFF.depositAlreadyDone } }
    await markProcessing(conn, 'recharge_requests', id, actor)

    const original = Number(req.original_amount ?? req.amount)
    const current = Number(req.amount)
    const diff = Math.abs(newAmount - original)

    // a newer edit replaces an older one that was still waiting for a supervisor
    await conn.query(`UPDATE request_amount_edits SET status = 'superseded' WHERE request_id = ? AND status = 'pending_supervisor'`, [id])

    if (diff <= EDIT_LIMIT) {
      await conn.query(
        `UPDATE recharge_requests SET amount = ?, pending_edit_amount = NULL, edit_count = edit_count + 1 WHERE id = ?`, [newAmount, id])
      await conn.query(
        `INSERT INTO request_amount_edits (request_id, original_amount, old_amount, new_amount, reason, edited_by, needs_supervisor, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, 'applied', NOW())`, [id, original, current, newAmount, reasonText, actorName(actor)])
      await audit(conn, 'deposit', id, 'edit_applied', actor, { from: current, to: newAmount, original })
      out = { ok: true, result: 'edited', request_amount: newAmount, original_amount: original, staff_message: STAFF.editOk(newAmount) }
    } else {
      await conn.query(`UPDATE recharge_requests SET pending_edit_amount = ?, edit_count = edit_count + 1 WHERE id = ?`, [newAmount, id])
      await conn.query(
        `INSERT INTO request_amount_edits (request_id, original_amount, old_amount, new_amount, reason, edited_by, needs_supervisor, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, 'pending_supervisor', NOW())`, [id, original, current, newAmount, reasonText, actorName(actor)])
      await audit(conn, 'deposit', id, 'edit_needs_supervisor', actor, { from: current, to: newAmount, original })
      out = { ok: true, result: 'supervisor_required', request_amount: current, pending_edit_amount: newAmount,
        original_amount: original, limit: EDIT_LIMIT, staff_message: STAFF.supervisorNeeded }
    }
    await conn.commit()
  } catch (err) { await conn.rollback().catch(() => {}); throw err } finally { conn.release() }

  if (out.result === 'supervisor_required') {
    const [[u]] = await fastify.mysql.query('SELECT user_id FROM recharge_requests WHERE id = ?', [id])
    const { raiseRisk } = await import('./risk.js')
    raiseRisk(fastify, null, {
      userId: u?.user_id, eventType: 'recharge', riskType: 'irregular_amount_edit',
      reason: `Staff tried to change a deposit by more than ${EDIT_LIMIT.toLocaleString('en-US')} Ks — supervisor approval required`,
      refs: `Deposit #${id}`, evidence: `User asked ${out.original_amount} → staff wants ${out.pending_edit_amount}`,
      eventKey: `edit_over_limit:deposit#${id}:${out.pending_edit_amount}`
    }).catch(() => {})
  }
  refreshRequestMessage(fastify, 'deposit', id).catch(() => {})
  return out
}

// Supervisor says yes to an over-limit edit. Still does NOT credit: staff must reply +amount afterwards.
export async function approveDepositEdit(fastify, { id, supervisor, deny = false }) {
  const conn = await fastify.mysql.getConnection()
  let out
  try {
    await conn.beginTransaction()
    const [[req]] = await conn.query('SELECT * FROM recharge_requests WHERE id = ? FOR UPDATE', [id])
    if (!req) { await conn.rollback(); return { ok: false, result: 'not_found' } }
    if (req.status !== 'pending') { await conn.rollback(); return { ok: true, result: 'already_processed', staff_message: STAFF.depositAlreadyDone } }
    if (req.pending_edit_amount == null) { await conn.rollback(); return { ok: true, result: 'no_pending_edit', staff_message: STAFF.noPendingEdit } }
    const newAmount = Number(req.pending_edit_amount)
    if (deny) {
      await conn.query('UPDATE recharge_requests SET pending_edit_amount = NULL WHERE id = ?', [id])
      await conn.query(`UPDATE request_amount_edits SET status = 'denied', supervisor_approved_by = ?, supervisor_approved_at = NOW() WHERE request_id = ? AND status = 'pending_supervisor'`, [actorName(supervisor), id])
      out = { ok: true, result: 'edit_denied', request_amount: Number(req.amount), staff_message: '🔒 Supervisor က ပြင်ဆင်မှုကို ငြင်းပယ်လိုက်ပါတယ်။' }
    } else {
      await conn.query('UPDATE recharge_requests SET amount = ?, pending_edit_amount = NULL WHERE id = ?', [newAmount, id])
      await conn.query(`UPDATE request_amount_edits SET status = 'applied', supervisor_approved_by = ?, supervisor_approved_at = NOW() WHERE request_id = ? AND status = 'pending_supervisor'`, [actorName(supervisor), id])
      out = { ok: true, result: 'edit_approved', request_amount: newAmount, staff_message: STAFF.editApprovedBySupervisor(newAmount) }
    }
    await audit(conn, 'deposit', id, deny ? 'edit_denied' : 'edit_supervisor_approved', supervisor, { amount: newAmount })
    await conn.commit()
  } catch (err) { await conn.rollback().catch(() => {}); throw err } finally { conn.release() }
  refreshRequestMessage(fastify, 'deposit', id).catch(() => {})
  return out
}

export async function cancelDeposit(fastify, { id, reason, reasonKey, rejection, actor, before,operation }) {
  const why = String(reason || '').trim().slice(0, 255)
  if (!why) return { ok: false, result: 'reason_required', staff_message: STAFF.depositReasonRequired }
  const conn = await fastify.mysql.getConnection()
  let req,preparedNotice,out
  try {
    await conn.beginTransaction()
    const prior=operation?await operation.start(conn):null;if(prior){await conn.commit();return prior}
    const [[row]] = await conn.query('SELECT * FROM recharge_requests WHERE id = ? FOR UPDATE', [id])
    if (!row) { await conn.rollback(); return { ok: false, result: 'not_found' } }
    if (row.status !== 'pending') { const result={ok:true,result:'already_processed',status:row.status,staff_message:STAFF.depositAlreadyDone};if(operation){await operation.finish(conn,result);await conn.commit()}else await conn.rollback();return result }
    if (before) await before(conn, row)
    await assertCancellationSafe(conn,'deposit',id)
    await storeRejection(conn,'deposit',row,rejection,actorName(actor))
    await conn.query(`UPDATE recharge_requests SET status = 'cancelled', cancel_reason = ?, pending_edit_amount = NULL, updated_at = NOW(), completed_by = ? WHERE id = ?`, [why, actorName(actor), id])
    await conn.query("UPDATE finance_request_holds SET on_hold=0,updated_at=UTC_TIMESTAMP(3) WHERE request_type='deposit' AND request_id=?",[id])
    await audit(conn, 'deposit', id, 'cancelled', actor, { reason: why })
    if(rejection&&reasonKey!==DEPOSIT_REFERENCE_REASON)preparedNotice=await prepareUserNotification(conn,row.user_id,'notif_deposit_reason',{request_id:Number(id),reason_my:rejection.my,reason_ch:rejection.ch},{type:'recharge',data:{request_id:Number(id),reason_code:reasonKey,method:row.method}})
    if(reasonKey===DEPOSIT_REFERENCE_REASON)preparedNotice=await prepareUserNotification(conn,row.user_id,'notif_deposit_transaction_invalid',{request_id:Number(id),method:row.method==='wave'?'WavePay':'KBZPay'},{type:'recharge',data:{request_id:Number(id),reason_code:DEPOSIT_REFERENCE_REASON,method:row.method}})
    const [[player]] = await conn.query('SELECT username FROM users WHERE user_id = ?', [row.user_id])
    out={ok:true,result:'cancelled',id:Number(id),staff_message:STAFF.depositCancelled(id),...(preparedNotice?{notification_id:preparedNotice.id}:{})};
    if(operation)await operation.finish(conn,out);
    await conn.commit()
    req = { ...row, username: player?.username || '' }
  } catch (err) { await conn.rollback().catch(() => {}); throw err } finally { conn.release() }

  await afterDepositCancelled(fastify, req, why, { actor: actorName(actor),preparedNotice })
  return out
}

export async function afterDepositCancelled(fastify, req, why, { silentNotify = false, actor = '',preparedNotice } = {}) {
  const amount = Number(req.amount)
  sendRechargeResultActivity({username:req.username||'',userId:req.user_id,requestId:req.id,amount,method:req.method,status:'cancelled',actor})
  fastify.broadcastToUser(req.user_id, { type: 'recharge_rejected', data: { id: Number(req.id), amount, reason: why, status: 'cancelled' } })
  if(preparedNotice)await publishPreparedNotification(fastify,req.user_id,preparedNotice)
  else if (!silentNotify) await notifyUser(fastify, req.user_id, 'notif_deposit_cancelled', { reason: why }, { type: 'recharge', push: true, data: { request_id: req.id } })
  await fastify.emitAdminTx('recharge_resolved', { id: Number(req.id), userId: req.user_id, amount, status: 'cancelled' })
  refreshRequestMessage(fastify, 'deposit', req.id).catch(() => {})
}

// ════════════════════════ WITHDRAW ════════════════════════

function who(claimedBy) { return claimedBy || 'another staff' }

// first real action locks the request to one staff member. Same person can continue; others are told to stop.
export async function claimWithdraw(fastify, { id, actor, force = false, before,workHolder }) {
  const name = actorName(actor)
  const conn = await fastify.mysql.getConnection()
  try {
    await conn.beginTransaction()
    const [[w]] = await conn.query('SELECT * FROM withdraw_requests WHERE id = ? FOR UPDATE', [id])
    if (!w) { await conn.rollback(); return { ok: false, result: 'not_found' } }
    if (w.status !== 'pending') { await conn.rollback(); return { ok: true, result: 'already_processed', status: w.status, staff_message: STAFF.withdrawAlreadyDone } }
    await assertPayoutWork(conn,'withdraw',id,workHolder);
    const transfer=await payoutState(conn,'withdraw',id);if(transfer&&(transfer.handled_by||transfer.reported_by)!==name)await assertNotTransferred(conn,'withdraw',id);
    if (before) await before(conn, w)
    if (w.claimed_by && w.claimed_by !== name && !force) {
      await conn.rollback()
      return { ok: true, result: 'claimed_by_other', claimed_by: w.claimed_by, staff_message: STAFF.claimedByOther(who(w.claimed_by)) }
    }
    await conn.query(`UPDATE withdraw_requests SET claimed_by = ?, claimed_at = COALESCE(claimed_at, NOW()), processing_at = COALESCE(processing_at, NOW()), processing_by = COALESCE(processing_by, ?) WHERE id = ?`, [name, name, id])
    await audit(conn, 'withdraw', id, force ? 'claim_forced' : 'claim', actor)
    await conn.commit()
  } catch (err) { await conn.rollback().catch(() => {}); throw err } finally { conn.release() }
  refreshRequestMessage(fastify, 'withdraw', id).catch(() => {})
  return { ok: true, result: 'claimed', claimed_by: name }
}

export async function releaseWithdrawClaim(fastify, { id, actor, force = false }) {
  const name = actorName(actor)
  const conn=await fastify.mysql.getConnection();let r;
  try{await conn.beginTransaction();await conn.query('SELECT id FROM withdraw_requests WHERE id=? FOR UPDATE',[id]);await assertPayoutWork(conn,'withdraw',id,null);await assertNotTransferred(conn,'withdraw',id);
   [r]=await conn.query(`UPDATE withdraw_requests SET claimed_by=NULL,claimed_at=NULL,amount_verified_at=NULL WHERE id=? AND status='pending' AND (claimed_by=? OR ?=1)`,[id,name,force?1:0]);await conn.commit();
  }catch(error){await conn.rollback();throw error}finally{conn.release()}
  if (r.affectedRows) refreshRequestMessage(fastify, 'withdraw', id).catch(() => {})
  return { ok: true, result: r.affectedRows ? 'released' : 'not_released' }
}

// "-50000" reply. Only checks + remembers the check. It does NOT complete anything.
export async function verifyWithdrawAmount(fastify, { id, amount, actor }) {
  const claim = await claimWithdraw(fastify, { id, actor })
  if (claim.result !== 'claimed') return claim
  const [[w]] = await fastify.mysql.query('SELECT amount, status FROM withdraw_requests WHERE id = ?', [id])
  if (Number(amount) !== Number(w.amount)) {
    await fastify.mysql.query('UPDATE withdraw_requests SET amount_verified_at = NULL WHERE id = ?', [id])
    return { ok: true, result: 'amount_mismatch', request_amount: Number(w.amount), reply_amount: Number(amount), staff_message: STAFF.withdrawMismatch(w.amount) }
  }
  await fastify.mysql.query('UPDATE withdraw_requests SET amount_verified_at = NOW() WHERE id = ?', [id])
  return { ok: true, result: 'amount_ok', request_amount: Number(w.amount),
    confirm_prompt: STAFF.withdrawConfirm(id, w.amount), staff_message: STAFF.withdrawConfirm(id, w.amount),
    buttons: ['Confirm', 'Cancel'] }
}

// [Confirm]. `requireVerified` = true for Telegram (the -amount reply must have happened), false for the admin panel.
export async function completeWithdraw(fastify, { id, actor, requireVerified = true, checkClaim = true, before, transferReference,workHolder }) {
  const name = actorName(actor)
  const conn = await fastify.mysql.getConnection()
  let w, userName,notice,reference
  try {
    await conn.beginTransaction()
    const [[row]] = await conn.query('SELECT * FROM withdraw_requests WHERE id = ? FOR UPDATE', [id])
    if (!row) { await conn.rollback(); return { ok: false, result: 'not_found' } }
    if (row.status !== 'pending') { await conn.rollback(); return { ok: true, result: 'already_processed', status: row.status, staff_message: STAFF.withdrawAlreadyDone } }
    await assertPayoutWork(conn,'withdraw',id,workHolder);
    const hold = await financeHold(conn, 'withdraw', id)
    if (hold) { await conn.rollback(); return hold }
    if (before) await before(conn, row)
    if (checkClaim && row.claimed_by && row.claimed_by !== name) {
      await conn.rollback(); return { ok: true, result: 'claimed_by_other', claimed_by: row.claimed_by, staff_message: STAFF.claimedByOther(who(row.claimed_by)) }
    }
    if (requireVerified && !row.amount_verified_at) {
      await conn.rollback(); return { ok: true, result: 'not_verified', staff_message: STAFF.withdrawNotVerified }
    }
    const amount = Number(row.amount)
    const [[user]] = await conn.query('SELECT username, balance, withdraw_hold, is_frozen,access_ban,account_restricted FROM users WHERE user_id = ? FOR UPDATE', [row.user_id])
    if (!user) { await conn.rollback(); return { ok: false, result: 'user_not_found' } }
    if(Number(user.account_restricted)){await conn.rollback();return{ok:false,result:'account_review',staff_message:'ငွေစာရင်းစစ်ဆေးရန် ယာယီကန့်သတ်ထားသောကြောင့် ငွေထုတ်အတည်ပြု၍ မရပါ။'}}
    if (user.access_ban) {await conn.rollback();return {ok:false,result:'account_banned',staff_message:'အကောင့်အသုံးပြုခွင့် ကန့်သတ်ထားပါသည်။ Main admin စစ်ဆေးရန် လွှဲပေးပါ။'}}
    if (user.is_frozen === 'true') { await conn.rollback(); return {ok:false,result:'account_frozen',staff_message:'အကောင့်ကို ယာယီပိတ်ထားသဖြင့် ငွေထုတ်အတည်ပြုမရပါ။'} }
    await requirePayoutReceipt(conn,'withdraw',row);reference=null
    userName = user.username

    if (row.hold_state === 'held') {
      await conn.query('UPDATE users SET withdraw_hold = GREATEST(0, withdraw_hold - ?) WHERE user_id = ?', [amount, row.user_id])
    } else if (row.hold_state === 'none') { // request created before the hold feature existed
      if (Number(user.balance) < amount) { await conn.rollback(); return { ok: false, result: 'insufficient_balance', staff_message: '⚠️ User ၏ လက်ကျန်ငွေ မလုံလောက်တော့ပါ။' } }
      await syncUserTurnover(conn,row.user_id)
      const wallet=await withdrawalWallet(conn,row.user_id)
      if(amount>wallet.cleared){await conn.rollback();return{ok:false,result:'insufficient_withdrawable',staff_message:`ယခုထုတ်နိုင်သောငွေမှာ ${Math.floor(wallet.cleared).toLocaleString('en-US')} ကျပ်သာ ဖြစ်ပါတယ်။ တောင်းဆိုထားသောပမာဏကို အတည်မပြုနိုင်သေးပါ။`}}
      await debitCleared(conn,row.user_id,amount)
      await conn.query('UPDATE users SET balance = balance - ? WHERE user_id = ?', [amount, row.user_id])
    } else { // finalized / released — must never be touched twice
      await conn.rollback(); return { ok: true, result: 'already_processed', staff_message: STAFF.withdrawAlreadyDone }
    }
    const [upd] = await conn.query(`UPDATE withdraw_requests SET status = 'completed', hold_state = 'finalized', completed_by = ?, transfer_reference_last5 = ?, updated_at = NOW() WHERE id = ? AND status = 'pending'`, [name, reference, id])
    if (upd.affectedRows !== 1) { await conn.rollback(); return { ok: true, result: 'already_processed', staff_message: STAFF.withdrawAlreadyDone } }
    try {
      await conn.query(
        `INSERT INTO transactions (user_id, username, amount, turnover, method, type, ref_type, ref_id, created_at)
         VALUES (?, ?, ?, '0', ?, 'withdraw', 'withdraw', ?, NOW())`, [String(row.user_id), user.username, -amount, row.method, id])
    } catch (e) {
      if (e.code === 'ER_DUP_ENTRY') { await conn.rollback(); return { ok: true, result: 'already_processed', staff_message: STAFF.withdrawAlreadyDone } }
      throw e
    }
    await audit(conn, 'withdraw', id, 'completed', actor, { amount,transfer_reference_last5:reference })
    notice=await prepareUserNotification(conn,row.user_id,'notif_withdraw_receipt',transferNotificationParams(row,reference),{type:'withdraw',data:{request_id:id,has_payout_receipt:true}})
    await conn.commit()
    w = row
  } catch (err) { await conn.rollback().catch(() => {}); throw err } finally { conn.release() }

  const amount = Number(w.amount)
  ;(async () => {
    sendWithdrawResultActivity({username:userName,userId:w.user_id,requestId:Number(id),amount,method:w.method,status:'approved',actor:name})
    await pushBalance(fastify, w.user_id)
    fastify.broadcastToUser(w.user_id, { type: 'withdraw_approved', data: { id: Number(id), amount, status: 'completed',transfer_reference_last5:reference } })
    await publishPreparedNotification(fastify,w.user_id,notice)
    try {
      const pub = publicNotificationTexts('pub_withdraw', { username: userName, amount: amount.toLocaleString('en-US') })
      await fastify.mysql.query('INSERT INTO public_notifications (user_id, message, myanmar_message, created_at) VALUES (?, ?, ?, NOW())', [w.user_id, pub.message, pub.myanmar_message])
      fastify.broadcastPublicNotification({ user_id: w.user_id, ...pub })
    } catch { /* feed only */ }
    await fastify.emitAdminTx('withdraw_resolved', { id: Number(id), userId: w.user_id, userName, amount, status: 'completed' })
    fastify.broadcastToAdmins('user_updated', { user_id: w.user_id })
    await refreshRequestMessage(fastify, 'withdraw', id)
  })().catch(e => fastify.log.error(e, 'afterWithdrawCompleted failed'))

  return { ok: true, result: 'completed', id: Number(id), amount, transfer_reference_last5:reference, staff_message: STAFF.withdrawCompleted(id, amount, reference) }
}

// reject / cancel with a reason. The held money is released exactly once.
export async function cancelWithdraw(fastify, { id, reason, rejection, actor, checkClaim = true, before,workHolder }) {
  const why = String(reason || '').trim().slice(0, 255)
  if (!why) return { ok: false, result: 'reason_required', staff_message: STAFF.rejectNoReason }
  const name = actorName(actor)
  const conn = await fastify.mysql.getConnection()
  let w,notice
  try {
    await conn.beginTransaction()
    const [[row]] = await conn.query('SELECT * FROM withdraw_requests WHERE id = ? FOR UPDATE', [id])
    if (!row) { await conn.rollback(); return { ok: false, result: 'not_found' } }
    if (row.status !== 'pending') { await conn.rollback(); return { ok: true, result: 'already_processed', status: row.status, staff_message: STAFF.withdrawAlreadyDone } }
    await assertPayoutWork(conn,'withdraw',id,workHolder);
    if (before) await before(conn, row)
    if (checkClaim && row.claimed_by && row.claimed_by !== name) {
      await conn.rollback(); return { ok: true, result: 'claimed_by_other', claimed_by: row.claimed_by, staff_message: STAFF.claimedByOther(who(row.claimed_by)) }
    }
    await assertNotTransferred(conn,'withdraw',id)
    await assertCancellationSafe(conn,'withdraw',id)
    await storeRejection(conn,'withdraw',row,rejection,name)
    const [[player]] = await conn.query('SELECT username FROM users WHERE user_id = ? FOR UPDATE', [row.user_id])
    if (row.hold_state === 'held') {
      await syncUserTurnover(conn,row.user_id)
      await conn.query('UPDATE users SET balance = balance + ?, withdraw_hold = GREATEST(0, withdraw_hold - ?) WHERE user_id = ?', [row.amount, row.amount, row.user_id])
      await restoreCleared(conn,row.user_id,Number(row.amount))
    } // legacy ('none'): nothing was held, nothing to give back
    const [upd] = await conn.query(
      `UPDATE withdraw_requests SET status = 'cancelled', cancel_reason = ?, hold_state = IF(hold_state = 'held', 'released', hold_state), completed_by = ?, updated_at = NOW() WHERE id = ? AND status = 'pending'`,
      [why, name, id])
    if (upd.affectedRows !== 1) { await conn.rollback(); return { ok: true, result: 'already_processed', staff_message: STAFF.withdrawAlreadyDone } }
    await conn.query("UPDATE finance_request_holds SET on_hold=0,updated_at=UTC_TIMESTAMP(3) WHERE request_type='withdraw' AND request_id=?",[id])
    await audit(conn, 'withdraw', id, 'cancelled', actor, { reason: why })
    if(rejection)notice=await prepareUserNotification(conn,row.user_id,'notif_withdraw_reason',{request_id:Number(id),reason_my:rejection.my,reason_ch:rejection.ch},{type:'withdraw',data:{request_id:Number(id),reason_code:rejection.key}})
    await conn.commit()
    w = { ...row, username: player?.username || '' }
  } catch (err) { await conn.rollback().catch(() => {}); throw err } finally { conn.release() }

  ;(async () => {
    sendWithdrawResultActivity({username:w.username,userId:w.user_id,requestId:Number(id),amount:Number(w.amount),method:w.method,status:'cancelled',actor:name})
    await pushBalance(fastify, w.user_id)
    fastify.broadcastToUser(w.user_id, { type: 'withdraw_rejected', data: { id: Number(id), amount: Number(w.amount), reason: why, status: 'cancelled' } })
    if(notice)await publishPreparedNotification(fastify,w.user_id,notice)
    else await notifyUser(fastify, w.user_id, 'notif_withdraw_cancelled', { reason: why }, { type: 'withdraw', push: true, data: { request_id: id } })
    await fastify.emitAdminTx('withdraw_resolved', { id: Number(id), userId: w.user_id, amount: Number(w.amount), status: 'cancelled' })
    await refreshRequestMessage(fastify, 'withdraw', id)
  })().catch(e => fastify.log.error(e, 'afterWithdrawCancelled failed'))

  return { ok: true, result: 'cancelled', id: Number(id), staff_message: STAFF.withdrawCancelled(id) }
}

