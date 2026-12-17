import {recordBetCommission,revokeBetCommission} from '../services/ownerCommission.js';
import {rejectionText} from '../services/financeRejections.js';
import {decoratePayouts} from '../services/payoutReceipts.js';
import {boundedInteger} from '../lib/pagination.js'
import {notificationContext} from '../services/notificationReads.js'
import {validBetAmount} from '../services/betAmounts.js'
import {AGENT_PROGRAM} from '../services/agentProgram.js'
import {evidenceView} from '../services/tiltedVideo.js'
import {addWelcomeTurnover} from '../services/turnover.js'
'use strict'
// import fp from 'fastify-plugin'
// Assumes mysql2/promise style: conn.query(sql, params) -> [rows]
// conn can be a pool connection (inside a transaction) or fastify.mysql directly for reads.

import { GROUPS, tgSend } from '../services/telegram.js'
import { checkAndReportFraud } from '../services/risk.js'

const ANIMAL_TO_EMOJI = {
  ကျား: '🐯', ဆင်: '🐘', ငါး: '🐟', လိပ်: '🐢', ကြက်: '🐔', ပုဇွန်: '🦐'
}
function getAnimalEmoji(myanmarName) {
  return ANIMAL_TO_EMOJI[myanmarName] || myanmarName
}

// GROUPS / Telegram client now live in services/telegram.js (sendTelegram keeps its old signature)
async function sendTelegram(chatId, text, keyboard = null, opts = {}) {
  return tgSend(chatId, text, { keyboard, ...opts })
}

// translate_animal_to_chinese ported from the ANIMAL_DATA dict pattern seen
// in your auth/bet source file — inferred, not copied 1:1, since the actual
// function body wasn't in anything you've pasted. Confirm against your real
// helpers.py if results look wrong for any animal.
const ANIMAL_ZH = {
  tiger: '虎', elephant: '象', fish: '鱼', turtle: '龟', chicken: '鸡', shrimp: '虾'
}

export function translateAnimalToChinese(animal) {
  return ANIMAL_ZH[animal] || animal
}

export function getBettingState(status, resultOne, resultTwo, resultThree, operation) {
  const allNone = resultOne === 'none' && resultTwo === 'none' && resultThree === 'none'

  if (operation === 'break') {
    return { type: 'closed_for_today', message: '今日所有场次已结束，明天请早。', can_bet: false, icon: '🔴' }
  }

  // Timeout also pauses the game, but clients must show its completed refund
  // notice first. Keep the settled outcome in the payload during that pause.
  if (status === 'closed' && resultOne === 'refund' && resultTwo === 'refund' && resultThree === 'refund') {
    return {
      type: 'cancelled_refund', message: '本期取消，所有投注将退款。',
      can_bet: false, icon: '⚠️', results: [resultOne, resultTwo, resultThree]
    }
  }

  if (operation === 'long_refund') {
    return { type: 'game_paused', message: '游戏暂时暂停', can_bet: false, icon: '⏸️' }
  }

  if (status === 'active' && allNone) {
    return { type: 'betting_open', message: '本期已开始，欢迎投注。（2分钟后封盘）', can_bet: true, icon: '🟢' }
  }

  if (status === 'closed' && allNone) {
    return { type: 'betting_closed_no_results', message: '投注已关闭，等待开奖结果。', can_bet: false, icon: '🟡' }
  }

  if (status === 'closed' && !allNone) {
    return {
      type: 'results_announced',
      message: `开奖结果：${translateAnimalToChinese(resultOne)}，${translateAnimalToChinese(resultTwo)}，${translateAnimalToChinese(resultThree)}`,
      can_bet: false, icon: '✅', results: [resultOne, resultTwo, resultThree]
    }
  }

  return { type: 'unknown', message: '正在检查游戏状态...', can_bet: false, icon: '❓' }
}

async function fetchDrawing(conn, {staff=false} = {}) {
  const [rows] = await conn.query(`
    SELECT d.*, q.publish_at AS result_publish_at, q.reason AS result_pending_reason, q.created_at AS result_received_at, c.mode AS game_mode, c.close_requested, c.session_started_at, e.status AS evidence_status, e.file_name AS evidence_file_name, e.duration_ms AS evidence_duration_ms, e.published_at AS evidence_published_at, e.show_until_at AS evidence_show_until_at FROM drawing d LEFT JOIN game_control c ON c.id=1 LEFT JOIN tilted_video_evidence e ON e.drawing_id=d.id LEFT JOIN pending_round_results q ON q.drawing_id=d.id ORDER BY d.id DESC LIMIT 1
  `)
  if (!rows.length) return null
  const r = rows[0]
  return {
    id: r.id,
    status: r.status,
    resultOne: r.resultOne,
    resultTwo: r.resultTwo,
    resultThree: r.resultThree,
    created_at: r.created_at ? r.created_at.toISOString() : null,
    operation: r.operation,
    betting_deadline_at: r.betting_deadline_at ? r.betting_deadline_at.toISOString() : null,
    cancel_reason: r.cancel_reason,
    refund_type: r.refund_type,
    closed_at: r.closed_at ? r.closed_at.toISOString() : null,
    draw_started_at: r.draw_started_at ? r.draw_started_at.toISOString() : null,
    server_time: new Date().toISOString(),
    ended_at: r.ended_at ? r.ended_at.toISOString() : null,
    result_publish_at: r.result_publish_at ? r.result_publish_at.toISOString() : null,
    auto_result_at: r.auto_result_at ? r.auto_result_at.toISOString() : null,
    session_started_at: r.session_started_at ? r.session_started_at.toISOString() : null,
    ...(staff?{result_pending_reason:r.result_pending_reason??null,result_received_at:r.result_received_at?new Date(r.result_received_at).toISOString():null}:{}),
    tilted_video: r.evidence_status&&(staff||!r.result_publish_at)?evidenceView({status:r.evidence_status,file_name:r.evidence_file_name,duration_ms:r.evidence_duration_ms,published_at:r.evidence_published_at,show_until_at:r.evidence_show_until_at}):null,
    game_paused: r.game_mode === 'paused',
    closing_requested: Boolean(r.close_requested),
    betting_state: getBettingState(r.status, r.resultOne, r.resultTwo, r.resultThree, r.operation)
  }
}

async function fetchCurrentBets(conn, drawingId, viewerUserId = null) {
  const bets = { one: [], two: [] }

  const [oneRows] = await conn.query(
    `SELECT id, user_id, resultOne, amount, status, created_at FROM requestone WHERE play_id = ?`,
    [drawingId]
  )
  for (const r of oneRows) {
    bets.one.push({
      id: r.id, user_id: r.user_id, result: r.resultOne,
      amount: Number(r.amount), status: r.status,
      created_at: r.created_at ? r.created_at.toISOString() : null,
      is_mine: viewerUserId ? String(r.user_id) === String(viewerUserId) : false
    })
  }

  const [twoRows] = await conn.query(
    `SELECT id, user_id, resultOne, resultTwo, amount, status, created_at FROM requesttwo WHERE play_id = ?`,
    [drawingId]
  )
  for (const r of twoRows) {
    bets.two.push({
      id: r.id, user_id: r.user_id, resultOne: r.resultOne, resultTwo: r.resultTwo,
      amount: Number(r.amount), status: r.status,
      created_at: r.created_at ? r.created_at.toISOString() : null,
      is_mine: viewerUserId ? String(r.user_id) === String(viewerUserId) : false
    })
  }

  return { drawing_id: drawingId, bets, total_bets: bets.one.length + bets.two.length }
}

// What History shows for a round whose results are all 'refund':
//   'round_cancelled' = auto cancel (3 min) or a normal manual cancel  -> plain label, NO အံစောင်း video/text
//   'an_sao'          = a real အံစောင်း                                 -> the existing အံစောင်း video/History style
//   null              = a normal round with results
// The bot marks cancelled rounds with drawing.refund_type = 'cancelled' and real အံစောင်း with 'an_sao'.
// Fallback for old rows with no refund_type: has a refund video (web_link) -> an_sao, otherwise cancelled.
function roundLabel(d) {
  const refunded = d.resultOne === 'refund' || d.resultTwo === 'refund' || d.resultThree === 'refund'
  if (!refunded) return null
  const t = String(d.refund_type || '').toLowerCase()
  if (t === 'cancelled' || t === 'canceled' || t === 'cancel') return 'round_cancelled'
  if (t === 'an_sao' || t === 'ansao') return 'an_sao'
  return d.web_link ? 'an_sao' : 'round_cancelled'
}

async function fetchDrawingHistory(conn, limit = 10) {
  limit = boundedInteger(limit,10,200)
  const [rows] = await conn.query(`
    SELECT id, resultOne, resultTwo, resultThree, created_at, status, refund_type, web_link, cancel_reason
    FROM drawing
    WHERE resultOne != 'none' AND resultTwo != 'none' AND resultThree != 'none'
    ORDER BY id DESC LIMIT ?
  `, [limit])
  return rows.map(r => {
    const label = roundLabel(r)
    return {
      id: r.id, resultOne: r.resultOne, resultTwo: r.resultTwo, resultThree: r.resultThree,
      created_at: r.created_at ? r.created_at.toISOString() : null, status: r.status,
      label,                                   // 'round_cancelled' | 'an_sao' | null
      cancel_reason: r.cancel_reason || null,
      cancelled: label === 'round_cancelled',  // show "ပွဲစဉ်ပယ်ဖျက်" only
      show_refund_video: label === 'an_sao'
    }
  })
}

async function fetchRecentBets(conn, userId, limit = 10) {
  limit = boundedInteger(limit,10)
  const [oneRows] = await conn.query(`
    SELECT id, play_id, resultOne, amount, commision, status, created_at
    FROM requestone WHERE user_id = ? ORDER BY id DESC LIMIT ?
  `, [userId, limit])
  const oneBets = oneRows.map(b => ({
    id: b.id, play_id: b.play_id, result: b.resultOne, amount: Number(b.amount),
    commission: b.commision != null ? Number(b.commision) : null, status: b.status,
    created_at: b.created_at ? b.created_at.toISOString() : null
  }))

  const [twoRows] = await conn.query(`
    SELECT id, play_id, resultOne, resultTwo, amount, commision, status, created_at
    FROM requesttwo WHERE user_id = ? ORDER BY id DESC LIMIT ?
  `, [userId, limit])
  const twoBets = twoRows.map(b => ({
    id: b.id, play_id: b.play_id, resultOne: b.resultOne, resultTwo: b.resultTwo,
    amount: Number(b.amount), commission: b.commision != null ? Number(b.commision) : null,
    status: b.status, created_at: b.created_at ? b.created_at.toISOString() : null
  }))

  return { one_bets: oneBets, two_bets: twoBets }
}

async function fetchPendingWithdrawals(conn, userId) {
  const [rows] = await conn.query(`
    SELECT id, amount, method, acc_name, acc_number, created_at, status
    FROM withdraw_requests WHERE user_id = ? AND status = 'pending'
    ORDER BY created_at DESC
  `, [userId])
  return rows.map(r => ({
    id: r.id, amount: Number(r.amount), method: r.method,
    acc_name: r.acc_name, acc_number: r.acc_number,
    created_at: r.created_at ? r.created_at.toISOString() : null, status: r.status
  }))
}

async function fetchWithdrawHistory(conn, userId, limit = 20) {
  limit = boundedInteger(limit,20)
  // every status (pending / completed / cancelled), newest first — Wallet/History shows time, status and the reason
  const [rows] = await conn.query(`
    SELECT id, amount, method, acc_name, acc_number, status, cancel_reason,cancel_reason_i18n, created_at, updated_at, transfer_reference_last5
    FROM withdraw_requests WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT ?
  `, [userId, limit])
  return decoratePayouts(conn,'withdraw',rows.map(r => ({
    id: r.id, amount: Number(r.amount), method: r.method,
    acc_name: r.acc_name, acc_number: r.acc_number, status: r.status,
    transfer_reference_last5: r.transfer_reference_last5 || null,
    reason: r.status === 'cancelled' ? (rejectionText(r.cancel_reason_i18n)||r.cancel_reason||null) : null,
    created_at: r.created_at ? r.created_at.toISOString() : null,
    updated_at: r.updated_at ? r.updated_at.toISOString() : null
  })))
}

async function fetchPendingRecharges(conn, userId) {
  const [rows] = await conn.query(`
    SELECT id, amount, method, acc_name, acc_number, transaction_number,recipient_id,recipient_phone,recipient_name, created_at, status
    FROM recharge_requests WHERE user_id = ? AND status = 'pending'
    ORDER BY created_at DESC
  `, [userId])
  return rows.map(r => ({
    id: r.id, amount: Number(r.amount), method: r.method,
    acc_name: r.acc_name, acc_number: r.acc_number, transaction_number: r.transaction_number,recipient_id:r.recipient_id,recipient_phone:r.recipient_phone,recipient_name:r.recipient_name,
    created_at: r.created_at ? r.created_at.toISOString() : null, status: r.status
  }))
}

async function fetchRechargeHistory(conn, userId, limit = 20) {
  limit = boundedInteger(limit,20)
  const [rows] = await conn.query(`
    SELECT id, amount, original_amount, method, acc_name, acc_number, transaction_number,recipient_id,recipient_phone,recipient_name, status,
           cancel_reason,cancel_reason_i18n, bonus_amount, created_at, updated_at
    FROM recharge_requests WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT ?
  `, [userId, limit])
  return rows.map(r => ({
    id: r.id, amount: Number(r.amount),
    requested_amount: r.original_amount != null ? Number(r.original_amount) : Number(r.amount),
    method: r.method,
    acc_name: r.acc_name, acc_number: r.acc_number, transaction_number: r.transaction_number,recipient_id:r.recipient_id,recipient_phone:r.recipient_phone,recipient_name:r.recipient_name,
    status: r.status,
    reason: r.status === 'cancelled' ? (rejectionText(r.cancel_reason_i18n)||r.cancel_reason||null) : null,
    bonus_amount: Number(r.bonus_amount) || 0,
    created_at: r.created_at ? r.created_at.toISOString() : null,
    updated_at: r.updated_at ? r.updated_at.toISOString() : null
  }))
}

// lang = the viewing user's language ('ch' | 'my'); `message` comes back in that language (Chinese if no Myanmar text exists)
async function fetchPrivateNotifications(conn, userId, limit = 20, lang = 'ch', {unreadOnly=false,beforeId}={}) {
  limit = boundedInteger(limit,20,101)
  const filters=['user_id = ?'],values=[userId]
  if(unreadOnly)filters.push('is_seen = 0')
  if(beforeId){filters.push('id < ?');values.push(beforeId)}
  const [rows] = await conn.query(`
    SELECT n.id, n.user_id, n.type, n.notification, n.created_at, n.is_seen, n.mode, n.myanmar_notification,n.notification_data,m.title_my,m.title_ch,m.action_url
    FROM notifications n LEFT JOIN owner_notification_meta m ON m.notification_id=n.id WHERE ${filters.join(' AND ')} ORDER BY n.id DESC LIMIT ?
  `, [...values, limit])
  const notifications = rows.map(n => ({
    id: n.id, user_id: n.user_id, type: n.type,
    message: lang === 'my' && n.myanmar_notification ? n.myanmar_notification : n.notification,
    created_at: n.created_at ? n.created_at.toISOString() : null,
    read: Boolean(n.is_seen), mode: n.mode, myanmar_message: n.myanmar_notification,chinese_message:n.notification,title_my:n.title_my,title_ch:n.title_ch,action_url:n.action_url,context:notificationContext(n.notification_data)
  }))
  const [[counts]] = await conn.query(
    `SELECT COUNT(*) total,COALESCE(SUM(is_seen=0),0) unread FROM notifications WHERE user_id = ?`, [userId]
  )
  return [notifications, Number(counts.unread), Number(counts.total)]
}

// lang = the viewing user's language ('ch' | 'my'). Rows without a Myanmar text fall back to Chinese.
async function fetchPublicNotifications(conn, limit = 20, lang = 'ch') {
  limit = boundedInteger(limit,20)
  const [rows] = await conn.query(`
    SELECT id, user_id, message, myanmar_message, created_at
    FROM public_notifications
    WHERE (? IS NULL OR created_at >= ?) ORDER BY id DESC LIMIT ?
  `, [process.env.NOTIFICATIONS_SINCE ? new Date(process.env.NOTIFICATIONS_SINCE) : null,
       process.env.NOTIFICATIONS_SINCE ? new Date(process.env.NOTIFICATIONS_SINCE) : null, limit])
  return rows.map(r => ({
    id: r.id, user_id: r.user_id,
    message: lang === 'my' && r.myanmar_message ? r.myanmar_message : r.message,
    timestamp: r.created_at ? r.created_at.toISOString() : null
  }))
}

async function insertPublicNotification(fastify, conn, userId, message, type, myanmarMessage = null, defer = false) {
  await conn.query(
    `INSERT INTO public_notifications (user_id, message, myanmar_message, created_at) VALUES (?, ?, ?, NOW())`,
    [userId, message, myanmarMessage]
  )
  const publish = () => (type === 'bet' && fastify.queueBetPublicNotification
    ? fastify.queueBetPublicNotification({ user_id: userId, message, myanmar_message: myanmarMessage })
    : fastify.broadcastPublicNotification({ user_id: userId, message, myanmar_message: myanmarMessage }))
  if (defer) return publish
  publish()
}

async function fetchUserBonuses(conn, userId, limit = 20, {pendingOnly=false,beforeId} = {}) {
  limit = boundedInteger(limit,20,101)
  const filters=['b.user_id = ?'],values=[userId]
  if(pendingOnly)filters.push("b.status = 'pending' AND COALESCE(w.status,'pending')<>'denied'")
  if(beforeId){filters.push('b.id < ?');values.push(beforeId)}
  const [rows] = await conn.query(`
    SELECT b.id,b.amount,COALESCE(IF(u.language='ch',JSON_UNQUOTE(JSON_EXTRACT(c.payload,'$.body_ch')),JSON_UNQUOTE(JSON_EXTRACT(c.payload,'$.body_my'))),b.description) description,IF(w.status='denied','ineligible',b.status) status,b.bonus_type,b.created_at,b.claimed_at
    FROM bonuses b LEFT JOIN welcome_guard_awards w ON w.bonus_id=b.id LEFT JOIN owner_campaign_recipients r ON r.bonus_id=b.id LEFT JOIN owner_campaigns c ON c.id=r.campaign_id LEFT JOIN users u ON u.user_id=b.user_id WHERE ${filters.join(' AND ')} ORDER BY b.id DESC LIMIT ?
  `, [...values, limit])
  return rows.map(r => ({
    id: r.id, amount: Number(r.amount), description: r.description,
    status: r.status, bonus_type: r.bonus_type,
    created_at: r.created_at ? r.created_at.toISOString() : null,
    claimed_at: r.claimed_at ? r.claimed_at.toISOString() : null
  }))
}

async function fetchUnclaimedBonusCount(conn, userId) {
  const [[{ cnt }]] = await conn.query(
    `SELECT COUNT(*) AS cnt FROM bonuses b LEFT JOIN welcome_guard_awards w ON w.bonus_id=b.id WHERE b.user_id = ? AND b.status = 'pending' AND COALESCE(w.status,'pending')<>'denied'`, [userId]
  )
  return cnt || 0
}

// bonus that's granted AND claimed in one step (e.g. telegram auto-signup bonus)
async function autoClaimedBonusForUser(conn, userId, amount, description, bonusType = 'welcome') {
  const [result] = await conn.query(`
    INSERT INTO bonuses (user_id, amount, description, status, bonus_type, created_at, claimed_at)
    VALUES (?, ?, ?, 'claimed', ?, NOW(), NOW())
  `, [userId, amount, description, bonusType])
  const bonusId = result.insertId

  // Already credited: retain the bonus record without adding an inbox receipt.
  if (bonusType === 'register') await addWelcomeTurnover(conn, userId, bonusId, {legacy:true})

  return bonusId
}

// bonus that's granted but NOT yet claimed — user has to hit /bonus/claim/:id
async function createBonusForUser(conn, userId, amount, description, bonusType = 'admin') {
  const [result] = await conn.query(`
    INSERT INTO bonuses (user_id, amount, description, status, bonus_type, created_at)
    VALUES (?, ?, ?, 'pending', ?, NOW())
  `, [userId, amount, description, bonusType])
  const bonusId = result.insertId

  await conn.query(`
    INSERT INTO notifications (user_id, type, notification, myanmar_notification, created_at, is_seen)
    VALUES (?, 'bonus', ?, ?, NOW(), 0)
  `, [
    userId,
    `🎁 您有一笔新奖金 ${Number(amount).toLocaleString('en-US')} MMK！${description}`,
    `🎁 သင့်တွင် ဘောနပ်စ်အသစ် ${Number(amount).toLocaleString('en-US')} MMK ရှိပါသည်။ ${description}`
  ])
  return bonusId
}

async function fetchSystemNotifications(conn, userId, limit = 20, {unreadOnly=false,beforeId}={}) {
  limit = boundedInteger(limit,20,101)
  const filters=['(n.user_id=? OR n.user_id IS NULL)'],values=[userId,userId]
  if(unreadOnly)filters.push('((n.user_id IS NOT NULL AND n.is_seen=0) OR (n.user_id IS NULL AND r.notification_id IS NULL))')
  if(beforeId){filters.push('n.id < ?');values.push(beforeId)}
  const [rows] = await conn.query(`
    SELECT n.id,n.user_id,n.title,n.message,n.notification_type,n.created_at,
      CASE WHEN n.user_id IS NULL THEN (r.notification_id IS NOT NULL) ELSE n.is_seen END AS is_seen
    FROM system_notifications n LEFT JOIN system_notification_reads r ON r.notification_id=n.id AND r.user_id=?
    WHERE ${filters.join(' AND ')} ORDER BY n.id DESC LIMIT ?
  `,[...values,limit])
  const items=rows.map(r=>({id:r.id,user_id:r.user_id,title:r.title,message:r.message,notification_type:r.notification_type,created_at:r.created_at?r.created_at.toISOString():null,read:Boolean(r.is_seen)}))
  const[[counts]]=await conn.query(`SELECT COUNT(*) total,COALESCE(SUM(CASE WHEN n.user_id IS NULL THEN r.notification_id IS NULL ELSE n.is_seen=0 END),0) unread FROM system_notifications n
    LEFT JOIN system_notification_reads r ON r.notification_id=n.id AND r.user_id=?
    WHERE n.user_id=? OR n.user_id IS NULL`,[userId,userId])
  return [items,Number(counts.unread),Number(counts.total)]
}

// throws { statusCode, message } — controllers catch and translate to reply.code().send()
async function validateDrawingForBet(conn, playId, amount, selections=1) {
  if (!validBetAmount(amount,selections)) {
    const err = new Error('min_bet_amount'); err.statusCode = 400; throw err
  }
  const [rows] = await conn.query(`
    SELECT status, resultOne, resultTwo, resultThree, operation, betting_deadline_at FROM drawing WHERE id = ? FOR SHARE
  `, [playId])
  const drawing = rows[0]
  if (!drawing) {
    const err = new Error('drawing_not_found'); err.statusCode = 404; throw err
  }
  const allNone = drawing.resultOne === 'none' && drawing.resultTwo === 'none' && drawing.resultThree === 'none'
  if (drawing.status !== 'active' || !allNone || drawing.operation === 'break' || (drawing.betting_deadline_at && Date.now() >= new Date(drawing.betting_deadline_at).getTime())) {
    const err = new Error('betting_not_allowed'); err.statusCode = 400; throw err
  }
  return drawing
}

const COMMISSION_RATE = AGENT_PROGRAM.direct_rate / 100
const SECOND_COMMISSION_RATE = AGENT_PROGRAM.second_rate / 100

// two-level referral commission, awarded on every bet placed
async function awardCommission(conn, bettorUserId, betAmount, bets=[]) {
  await conn.query(
    `UPDATE users SET verified_betting_amount = verified_betting_amount + ? WHERE user_id = ?`,
    [betAmount, bettorUserId]
  )

  // NOTE: turnover is no longer counted at bet time. It is counted when the bet is SETTLED (services/turnover.js).

  const [[bettor]] = await conn.query(`SELECT inviter_id FROM users WHERE user_id = ?`, [bettorUserId])
  if (!bettor || !bettor.inviter_id) {await recordBetCommission(conn,bettorUserId,bets);return { inviterId: null, commission: 0 }}

  const inviterId = bettor.inviter_id
  const commission = Math.round(betAmount * COMMISSION_RATE * 100) / 100

  await conn.query(
    `UPDATE users SET commisionBalance = commisionBalance + ?, commision = commision + ? WHERE user_id = ?`,
    [commission, commission, inviterId]
  )

  let secondId=null,secondEarned=0;
  const [[inviterRow]] = await conn.query(`SELECT inviter_id FROM users WHERE user_id = ?`, [inviterId])
  if (inviterRow && inviterRow.inviter_id) {
    const secondInviterId = inviterRow.inviter_id
    const secondCommission = Math.round(betAmount * SECOND_COMMISSION_RATE * 100) / 100;secondId=secondInviterId;secondEarned=secondCommission
    await conn.query(
      `UPDATE users SET commisionBalance = commisionBalance + ?, commision = commision + ? WHERE user_id = ?`,
      [secondCommission, secondCommission, secondInviterId]
    )
  }

  await recordBetCommission(conn,bettorUserId,bets,{directId:inviterId,secondId,direct:commission,second:secondEarned});
  return { inviterId, commission }
}

// reverses awardCommission — used when a pending bet is cleared/refunded
async function revokeCommission(conn, bettorUserId, betAmount, bets=[]) {
  await revokeBetCommission(conn,bets)
  await conn.query(
    `UPDATE users SET verified_betting_amount = GREATEST(0, verified_betting_amount - ?) WHERE user_id = ?`,
    [betAmount, bettorUserId]
  )

  const [[bettor]] = await conn.query(`SELECT inviter_id FROM users WHERE user_id = ?`, [bettorUserId])
  if (!bettor || !bettor.inviter_id) return { inviterId: null, commission: 0 }

  const inviterId = bettor.inviter_id
  const commission = Math.round(Number(betAmount) * COMMISSION_RATE * 100) / 100

  await conn.query(
    `UPDATE users SET commisionBalance = GREATEST(0, commisionBalance - ?), commision = GREATEST(0, commision - ?) WHERE user_id = ?`,
    [commission, commission, inviterId]
  )

  const [[inviterRow]] = await conn.query(`SELECT inviter_id FROM users WHERE user_id = ?`, [inviterId])
  if (inviterRow && inviterRow.inviter_id) {
    const secondInviterId = inviterRow.inviter_id
    const secondCommission = Math.round(Number(betAmount) * SECOND_COMMISSION_RATE * 100) / 100
    await conn.query(
      `UPDATE users SET commisionBalance = GREATEST(0, commisionBalance - ?), commision = GREATEST(0, commision - ?) WHERE user_id = ?`,
      [secondCommission, secondCommission, secondInviterId]
    )
  }

  return { inviterId, commission }
}

// async function websocketBroadcastPlugin(fastify, opts) {
//   fastify.decorate('wsConnections', new Map()) // user_id -> Set<socket>

//   fastify.decorate('broadcastToUser', function (userId, message) {
//     const sockets = fastify.wsConnections.get(String(userId))

//     if (!sockets || sockets.size === 0) {
//       return false
//     }

//     const payload = JSON.stringify(message)

//     for (const socket of sockets) {
//       if (socket.readyState === 1) { // OPEN
//         socket.send(payload)
//       }
//     }

//     return true
//   })

//   fastify.decorate('broadcastToAll', function (message) {
//     const payload = JSON.stringify(message)
//     let delivered = 0

//     for (const sockets of fastify.wsConnections.values()) {
//       for (const socket of sockets) {
//         if (socket.readyState === 1) { // OPEN
//           socket.send(payload)
//           delivered++
//         }
//       }
//     }

//     return delivered
//   })
// }

// export default fp(websocketBroadcastPlugin, {
//   name: 'websocket-broadcast'
// })
export  {
  GROUPS,
  sendTelegram,
  getAnimalEmoji,
  roundLabel,
  fetchDrawing,
  fetchCurrentBets,
  fetchDrawingHistory,
  fetchRecentBets,
  fetchPendingWithdrawals,
  fetchWithdrawHistory,
  fetchPendingRecharges,
  fetchRechargeHistory,
  fetchPrivateNotifications,
  fetchPublicNotifications,
  insertPublicNotification,
  fetchUserBonuses,
  fetchUnclaimedBonusCount,
  autoClaimedBonusForUser,
  createBonusForUser,
  fetchSystemNotifications,
  validateDrawingForBet,
  awardCommission,
  revokeCommission,
  checkAndReportFraud
}
