import {staffActionText,STAFF_ACTION_DEFAULTS} from '../../../services/staffActionText.js';
import {accessState} from '../../../services/accountAccess.js';
import {changeAccountFreeze} from '../../../services/accountFreeze.js';
import {purgePlayerDeviceHistory} from '../../../services/playerDevices.js';
import {setAccountReview,reviewState,publishAccountReview} from '../../../services/accountReview.js';
'use strict'
import {
  fetchPendingWithdrawals, fetchWithdrawHistory,
  fetchPendingRecharges, fetchRechargeHistory,
  fetchUserBonuses, fetchPrivateNotifications, fetchRecentBets,
  createBonusForUser
} from '../../../plugins/helpers.js'
import { getPagination, paginated, logAdminAction } from './_shared.js'
import {manualActionIdentity,reserveManualAction,rememberManualAction,moneyCents,decimalMoney} from '../../../services/adminManualActions.js'
import {evaluateGate,gateMessages} from '../../../services/withdrawGate.js'

// GET /api/admin/users
export async function listUsers(request, reply) {
  const fastify = request.server
  const { page, limit, offset } = getPagination(request, 10, 100)
  const { q, filter } = request.query

  const where = []
  const params = []

  if (q) {
    where.push('(username LIKE ? OR phone LIKE ? OR user_id = ?)')
    params.push(`%${q}%`, `%${q}%`, Number(q) || 0)
  }
  if (filter === 'agent') where.push('is_agent = 1')
  if (filter === 'frozen') where.push(`is_frozen = 'true'`)

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : ''

  const [[{ total }]] = await fastify.mysql.query(
    `SELECT COUNT(*) AS total FROM users ${whereSql}`, params
  )
  const [rows] = await fastify.mysql.query(`
    SELECT user_id, username, phone, balance, commisionBalance, is_agent, is_frozen, created_at
    FROM users ${whereSql}
    ORDER BY user_id DESC
    LIMIT ? OFFSET ?
  `, [...params, limit, offset])

  // const data = rows.map(u => ({
  //   id: u.user_id,
  //   name: u.username,
  //   phone: u.phone,
  //   balance: Number(u.balance) || 0,
  //   commissionBalance: Number(u.commisionBalance) || 0,
  //   isAgent: Boolean(u.is_agent),
  //   isFrozen: u.is_frozen === 'true',
  //   createdAt: u.created_at ? u.created_at.toISOString() : null
  // }))
  const data = rows.map(u => ({
  id: u.user_id,
  name: u.username,
  phone: u.phone,
  balance: Number(u.balance) || 0,
  commissionBalance: Number(u.commisionBalance) || 0,
  isAgent: Boolean(u.is_agent),
  isFrozen: u.is_frozen === 'true',
  isOnline: fastify.wsConnections.has(String(u.user_id)),   // ← add this line
  createdAt: u.created_at ? u.created_at.toISOString() : null
}))

  return paginated(data, total, page, limit)
}

// GET /api/admin/users/:id
export async function getUserDetail(request, reply) {
  const fastify = request.server
  const { id } = request.params

  const conn = await fastify.mysql.getConnection()
  let u, withdrawalEligibility
  try {
    await conn.beginTransaction()
    const [rows] = await conn.query(`
    SELECT user_id, username, phone, balance, commisionBalance, commision,
           inviter_id, second_inviter_id, is_agent, is_frozen, freeze_reason,access_ban,access_ban_version,account_restricted,account_restriction_reason,account_restriction_by,account_restriction_at,account_review_version,
           verified_betting_amount, vip_level, lifetime_deposit, withdraw_hold, created_at
    FROM users WHERE user_id = ? FOR UPDATE
  `, [id])
    u = rows[0]
    if (!u) { await conn.rollback(); return reply.code(404).send({ detail: 'ကစားသူအကောင့် မတွေ့ပါ။' }) }
    withdrawalEligibility = await evaluateGate(fastify, conn, id)
    await conn.commit()
  } catch (error) {
    await conn.rollback().catch(()=>{})
    throw error
  } finally { conn.release() }

  const [
    pendingRecharge, pendingWithdraw,
    rechargeHistory, withdrawHistory,
    bonusHistory, [notificationHistory], betHistory
  ] = await Promise.all([
    fetchPendingRecharges(fastify.mysql, id),
    fetchPendingWithdrawals(fastify.mysql, id),
    fetchRechargeHistory(fastify.mysql, id, 20),
    fetchWithdrawHistory(fastify.mysql, id, 20),
    fetchUserBonuses(fastify.mysql, id, 20),
    fetchPrivateNotifications(fastify.mysql, id, 20),
    fetchRecentBets(fastify.mysql, id, 20)
  ])

  return {
    id: u.user_id,
    name: u.username,
    phone: u.phone,
    balance: withdrawalEligibility.balance,
    commissionBalance: Number(u.commisionBalance) || 0,
    allTimeCommission: Number(u.commision) || 0,
    isAgent: Boolean(u.is_agent),
    accountReview:reviewState(u),
    accessBan: accessState(u),
    isFrozen: u.is_frozen === 'true',
    freezeReason: u.freeze_reason || null,
    verifiedBettingAmount: Number(u.verified_betting_amount) || 0,
    vipLevel: Number(u.vip_level) || 1,
    lifetimeDeposit: Number(u.lifetime_deposit) || 0,
    withdrawHold: withdrawalEligibility.withdraw_hold,
    turnover: withdrawalEligibility.turnover,
    withdrawalEligibility: {...withdrawalEligibility,messages:gateMessages(withdrawalEligibility,'my')},
    inviterId: u.inviter_id,
    secondInviterId: u.second_inviter_id,
    createdAt: u.created_at ? u.created_at.toISOString() : null,
    pendingRecharge,
    pendingWithdraw,
    rechargeHistory,
    withdrawHistory,
    bonusHistory,
    notificationHistory,
    betHistory: [...betHistory.one_bets, ...betHistory.two_bets]
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
  }
}

// PATCH /api/admin/users/:id
export async function updateUser(request, reply) {
  const fastify = request.server
  const { id } = request.params
  const { username, phone } = request.body

  const fields = []
  const params = []
  if (username !== undefined) { fields.push('username = ?'); params.push(username) }
  if (phone !== undefined) { fields.push('phone = ?'); params.push(phone) }

  if (!fields.length) return reply.code(400).send({ detail: 'No editable fields provided' })

  params.push(id)
  await fastify.mysql.query(`UPDATE users SET ${fields.join(', ')} WHERE user_id = ?`, params)

  await logAdminAction(fastify, request.currentAdmin.admin_id, 'update_user', 'user', id, { username, phone })
  fastify.broadcastToAdmins('user_updated', { user_id: Number(id) })
  return { success: true }
}

// A financial review never revokes login or blocks customer service.
export async function changeAccountReview(request,reply){
 const app=request.server,{restricted,reason:rawReason,expected_version}=request.body||{},reason=staffActionText(rawReason,STAFF_ACTION_DEFAULTS[restricted?'restrict':'unrestrict']);
 if(typeof restricted!=='boolean'||!reason||reason.length>1000||!Number.isSafeInteger(expected_version)||expected_version<0)return reply.code(400).send({detail:'အကြောင်းရင်းနှင့် လက်ရှိကန့်သတ်မှုအခြေအနေကို ပြန်စစ်ပေးပါ။'});
 const key=manualActionIdentity(request,'account_review',{restricted,reason,expected_version}),conn=await app.mysql.getConnection();
 try{
  await conn.beginTransaction();const prior=await reserveManualAction(conn,key);if(prior){await conn.commit();return reply.code(prior.status).send(prior.body)}
  const result=await setAccountReview(conn,key.userId,restricted,reason,'admin#'+key.adminId,expected_version);
  await conn.query("INSERT INTO admin_audit_log(admin_id,action,target_type,target_id,detail,created_at) VALUES(?,?,'user',?,?,NOW())",[key.adminId,restricted?'restrict_account_review':'release_account_review',key.userId,JSON.stringify({...result,reason,client_request_id:key.id})]);
  const body={success:true,account_review:result.after,client_request_id:key.id};await rememberManualAction(conn,key,200,body);await conn.commit();publishAccountReview(app,key.userId,result.after);return body;
 }catch(error){await conn.rollback().catch(()=>{});throw error}finally{conn.release()}
}

// DELETE /api/admin/users/:id
export async function deleteUser(request, reply) {
  const fastify = request.server
  const { id } = request.params

  const connection=await fastify.mysql.getConnection()
  try {
    await connection.beginTransaction()
    const [[player]]=await connection.query('SELECT user_id FROM users WHERE user_id=? FOR UPDATE',[id])
    if(!player){await connection.rollback();return reply.code(404).send({detail:'ကစားသူအကောင့် မတွေ့ပါ။'})}
    const [[chat]]=await connection.query('SELECT id FROM support_conversations WHERE user_id=? LIMIT 1',[id])
    if(chat){await connection.rollback();return reply.code(409).send({code:'support_history_exists',detail:'ဖောက်သည်ဝန်ဆောင်မှု စကားဝိုင်းမှတ်တမ်းရှိသဖြင့် အကောင့်ကို ဖျက်မရပါ။ လိုအပ်ပါက ယာယီပိတ်ထားနိုင်ပါသည်။'})}
    await connection.query('DELETE FROM users WHERE user_id = ?', [id])
    await purgePlayerDeviceHistory(connection,id)
    await connection.commit()
  } catch (err) {
    await connection.rollback()
    // most likely a foreign-key constraint (bets/recharge/withdraw rows referencing this user) —
    // freezing is almost always the right move instead of a hard delete on a betting platform
    fastify.log.error(err, `Failed to delete user ${id}`)
    return reply.code(409).send({
      detail: 'ဤအကောင့်တွင် ဆက်စပ်မှတ်တမ်းများရှိသဖြင့် ဖျက်မရပါ။ လိုအပ်ပါက အကောင့်ကို ယာယီပိတ်ပေးပါ။'
    })
  } finally { connection.release() }

  await logAdminAction(fastify, request.currentAdmin.admin_id, 'delete_user', 'user', id)
  fastify.broadcastToAdmins('user_updated', { user_id: Number(id) })
  return { success: true }
}

// POST /api/admin/users/:id/freeze
export async function freezeUser(request, reply) {
  const fastify = request.server
  const { id } = request.params
  const { reason = null } = request.body || {}

  await changeAccountFreeze(fastify, id, true, reason, 'owner#'+request.currentAdmin.admin_id)

  forceLogoutSockets(fastify, id)
  await logAdminAction(fastify, request.currentAdmin.admin_id, 'freeze_user', 'user', id, { reason })
  fastify.broadcastToAdmins('user_updated', { user_id: Number(id) })
  return { success: true }
}

// POST /api/admin/users/:id/unfreeze
export async function unfreezeUser(request, reply) {
  const fastify = request.server
  const { id } = request.params

  await changeAccountFreeze(fastify, id, false, null, 'owner#'+request.currentAdmin.admin_id)
  forceLogoutSockets(fastify, id)

  await logAdminAction(fastify, request.currentAdmin.admin_id, 'unfreeze_user', 'user', id)
  fastify.broadcastToAdmins('user_updated', { user_id: Number(id) })
  return { success: true }
}

// POST /api/admin/users/:id/force-logout
export async function forceLogout(request, reply) {
  const fastify = request.server
  const { id } = request.params

  await fastify.mysql.query('UPDATE users SET auth_version=auth_version+1 WHERE user_id=?',[id])
  const closed = forceLogoutSockets(fastify, id)

  await logAdminAction(fastify, request.currentAdmin.admin_id, 'force_logout', 'user', id, { sockets_closed: closed })
  return { success: true, sockets_closed: closed }
}

function forceLogoutSockets(fastify, userId) {
  const sockets = fastify.wsConnections.get(String(userId))
  if (!sockets) return 0
  let closed = 0
  for (const socket of sockets) {
    try {
      socket.send(JSON.stringify({ type: 'force_logout', reason: 'Session ended by admin' }))
      socket.close()
      closed++
    } catch (e) {
      fastify.log.error(e, `Failed to close socket for user ${userId}`)
    }
  }
  fastify.wsConnections.delete(String(userId))
  return closed
}

// POST /api/admin/users/:id/adjust-balance
export async function adjustBalance(request, reply) {
  const fastify = request.server
  const { id } = request.params
  const {amount,reason:rawReason} = request.body || {}
  const cents = moneyCents(amount), reason = typeof rawReason === 'string' ? rawReason.trim() : ''
  const key = manualActionIdentity(request,'adjust',{amount:cents===null?null:decimalMoney(cents),reason})
  const conn = await fastify.mysql.getConnection()
  try {
    await conn.beginTransaction()
    const prior = await reserveManualAction(conn,key)
    if (prior) { await conn.commit(); return reply.code(prior.status).send(prior.body) }
    const reject = async (status,detail) => {
      const body={detail,action_rejected:true,client_request_id:key.id}
      await rememberManualAction(conn,key,status,body);await conn.commit()
      return reply.code(status).send(body)
    }
    if (cents===null || cents===0n || cents%100n!==0n) return await reject(400,'ပမာဏကို ကျပ်အပြည့် ကိန်းပြည့်ဖြင့် ထည့်ပေးပါ။ သုညပမာဏ မဖြစ်ရပါ။')
    if (!reason || reason.length>1000) return await reject(400,'လက်ကျန်ပြင်ဆင်ရသည့် အကြောင်းအရင်းကို စာလုံး 1000 အတွင်း ထည့်ပေးပါ။')
    const [[user]] = await conn.query('SELECT balance FROM users WHERE user_id = ? FOR UPDATE', [id])
    if (!user) return await reject(404,'ကစားသူအကောင့် မတွေ့ပါ။')
    const current = moneyCents(user.balance)
    if (current===null) throw new Error('Invalid stored balance')
    const next = current+cents
    if (next<0n) return await reject(400,'လက်ကျန်ငွေထက် ပိုနုတ်၍ မရပါ။ ပမာဏကို ပြန်စစ်ပေးပါ။')
    if (next>999999999999999999n) return await reject(400,'လက်ကျန်ပမာဏ ကန့်သတ်ချက် ကျော်နေပါသည်။ ပမာဏကို ပြန်စစ်ပေးပါ။')
    const newBalance = Number(decimalMoney(next)), exactAmount = decimalMoney(cents)
    await conn.query('UPDATE users SET balance = ? WHERE user_id = ?', [decimalMoney(next), id])
    await conn.query(
      `INSERT INTO transactions (user_id, type, amount, turnover, created_at)
       VALUES (?, 'admin_adjustment', ?, 0, NOW())`,
      [id, exactAmount]
    )
    await conn.query(
      `INSERT INTO notifications (user_id, type, notification, myanmar_notification, created_at, is_seen)
       VALUES (?, 'admin_adjustment', ?, ?, NOW(), 0)`,
      [
        id,
        `您的余额已调整 ${Number(exactAmount).toLocaleString('en-US')} 缅元。原因：${reason}`,
        `သင့်လက်ကျန်ငွေကို ${Number(exactAmount).toLocaleString('en-US')} ကျပ် ချိန်ညှိလိုက်ပါသည်။ အကြောင်းအရင်း: ${reason}`
      ]
    )
    await conn.query(`INSERT INTO admin_audit_log(admin_id,action,target_type,target_id,detail,created_at)
      VALUES(?,'adjust_balance','user',?,?,NOW())`,[key.adminId,id,JSON.stringify({amount:Number(exactAmount),reason,old_balance:Number(decimalMoney(current)),new_balance:newBalance,client_request_id:key.id})])
    const response={success:true,new_balance:newBalance,client_request_id:key.id}
    await rememberManualAction(conn,key,200,response)
    await conn.commit()
    // Replayed receipts never emit a second user/admin event. Notification and
    // audit rows are already durable with the balance and response receipt.
    try { fastify.broadcastToUser(id, { type: 'balance_update', data: { balance: newBalance } });fastify.broadcastToAdmins('user_updated', { user_id: Number(id) }) }
    catch(error) { fastify.log.error(error,'Committed manual adjustment event failed') }
    return response
  } catch (err) {
    await conn.rollback().catch(()=>{})
    throw err
  } finally {
    conn.release()
  }
}

// POST /api/admin/users/:id/bonus
export async function sendBonus(request, reply) {
  const fastify = request.server
  const { id } = request.params
  const {amount,reason:rawReason} = request.body || {}
  const cents=moneyCents(amount),reason=typeof rawReason==='string'?rawReason.trim():''
  const description=reason||'စီမံခန့်ခွဲသူ ပေးသော ဆုကြေး'
  const key=manualActionIdentity(request,'bonus',{amount:cents===null?null:decimalMoney(cents),reason:description})
  const conn=await fastify.mysql.getConnection()
  try {
    await conn.beginTransaction()
    const prior=await reserveManualAction(conn,key)
    if(prior){await conn.commit();return reply.code(prior.status).send(prior.body)}
    const reject=async(status,detail)=>{const body={detail,action_rejected:true,client_request_id:key.id};await rememberManualAction(conn,key,status,body);await conn.commit();return reply.code(status).send(body)}
    if(cents===null||cents<=0n||cents%100n!==0n)return await reject(400,'ဆုကြေးပမာဏကို သုညထက်ကြီးသော ကျပ်အပြည့် ကိန်းပြည့်ဖြင့် ထည့်ပေးပါ။')
    if(reason.length>1000)return await reject(400,'အကြောင်းအရင်းကို စာလုံး 1000 အတွင်း ထည့်ပေးပါ။')
    const[[user]]=await conn.query('SELECT user_id FROM users WHERE user_id=? FOR UPDATE',[id])
    if(!user)return await reject(404,'ကစားသူအကောင့် မတွေ့ပါ။')
    const numericAmount=Number(decimalMoney(cents))
    const bonusId=await createBonusForUser(conn,id,decimalMoney(cents),description,'admin')
    await conn.query(`INSERT INTO admin_audit_log(admin_id,action,target_type,target_id,detail,created_at)
      VALUES(?,'send_bonus','user',?,?,NOW())`,[key.adminId,id,JSON.stringify({amount:numericAmount,reason:description,bonus_id:bonusId,client_request_id:key.id})])
    const response={success:true,bonus_id:bonusId,client_request_id:key.id}
    await rememberManualAction(conn,key,200,response)
    await conn.commit()
    try { fastify.broadcastToUser(id,{type:'bonus_received',data:{amount:numericAmount,reason:description,bonus_id:bonusId}}) }
    catch(error){fastify.log.error(error,'Committed manual bonus event failed')}
    // The existing reward worker keys push delivery by this one durable bonus
    // ID. Replaying a receipt creates neither another bonus nor another push.
    return response
  } catch(error){await conn.rollback().catch(()=>{});throw error}
  finally{conn.release()}
}

// POST /api/admin/users/:id/notification
export async function sendNotification(request, reply) {
  const fastify = request.server
  const { id } = request.params
  const { title, message } = request.body

  if (!message) return reply.code(400).send({ detail: 'message is required' })

  const [result] = await fastify.mysql.query(
    `INSERT INTO notifications (user_id, type, notification, myanmar_notification, created_at, is_seen)
     VALUES (?, 'admin', ?, ?, NOW(), 0)`,
    [id, message, message]
  )

  fastify.broadcastToUser(id, {
    type: 'private_notification',
    data: { title: title || null, message }
  })

  await logAdminAction(fastify, request.currentAdmin.admin_id, 'send_notification', 'user', id, { title, message })
  return { success: true, notification_id: result.insertId }
}

