import {lockRegistrationReview,registrationGate,consumeRegistrationApproval,reviewIdentity,APPROVAL_MESSAGE} from '../../services/registrationApprovals.js';
import {welcomeAttempt,assessWelcome,requireWelcomeProof,rememberWelcomeSignup,recordWelcomeDecision} from '../../services/welcomeProtection.js';
import {normalizePhoneInput,validPhoneInput,telegramUsernameCandidate} from '../../services/accountIdentity.js';
import {browserDeviceHash} from '../../services/playerDevices.js';
import {reserveRegistrationDevice,bindRegistrationDevice,registrationDeviceError} from '../../services/registrationDevices.js';
import {agentCodesEnabled,ensureAgentCode,resolveInviter,normalizeAgentCode} from '../../services/agentCodes.js';
'use strict'
import jwt from 'jsonwebtoken'
import crypto from 'crypto'
import {hashUserPassword,verifyUserPassword,validUserPassword} from '../../services/userCredentials.js';
import {esc} from '../../services/telegram.js';
import { LOGIN_SIGN_OPTIONS } from '../../plugins/auth.js'
import {getTranslation, publicNotificationTexts} from "../../plugins/translations.js"
import {
  GROUPS, sendTelegram, insertPublicNotification,
  createBonusForUser, autoClaimedBonusForUser, checkAndReportFraud
}  from '../../plugins/helpers.js'

const SECRET_KEY = process.env.JWT_SECRET
const REGISTER_BONUS_AMOUNT = 2000

function makeExchangeCode(length = 8) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
  let out = ''
  for (let i = 0; i < length; i++) out += alphabet[crypto.randomInt(alphabet.length)]
  return out
}

// POST /auth/login
export async function login(request, reply) {
  const fastify = request.server
  const { phone, password, rememberMe = false, language = 'ch' } = request.body

  const [rows] = await fastify.mysql.query(
    `SELECT user_id, username, password, balance, language, auth_version FROM users WHERE username = ? OR phone IN (?,?) ORDER BY (username=?) DESC,(phone=?) DESC LIMIT 1`,
    [phone,phone,validPhoneInput(phone)?normalizePhoneInput(phone):phone,phone,phone]
  )
  const user = rows[0]
  request.playerAttemptUserId=user?.user_id
  if (!user) {
    return reply.code(401).send({ detail: getTranslation(['my','ch'].includes(language) ? language : 'my', 'login_failed') })
  }

  const ok = await verifyUserPassword(password, user.password)
  if (!ok) {
    return reply.code(401).send({ detail: getTranslation(['my','ch'].includes(language) ? language : 'my', 'login_failed') })
  }

  const newLanguage = ['ch', 'my'].includes(language) ? language : (user.language || 'ch')
  if (newLanguage !== (user.language || 'ch')) {
    await fastify.mysql.query('UPDATE users SET language = ? WHERE user_id = ?', [newLanguage, user.user_id])
  }

  // const expiryDays = rememberMe ? 30 : 1
  const token = jwt.sign(
    { user_id: String(user.user_id), username: user.username, language: newLanguage, auth_version: Number(user.auth_version)||0 },
    SECRET_KEY,
    // { algorithm: 'HS256', expiresIn: `${expiryDays}d` }
      { ...LOGIN_SIGN_OPTIONS }
  )

  return {
    success: true,
    token,
    user_id: String(user.user_id),
    username: user.username,
    balance: Number(user.balance) || 0,
    language: newLanguage
  }
}

// POST /auth/register
export async function register(request, reply) {
  const fastify = request.server
  const { username, phone, password, inviteCode, language = 'ch' } = request.body
  const userLanguage = ['ch', 'my'].includes(language) ? language : 'ch'
  const ipAddress = reviewIdentity(request,reply).ip || 'unknown'

  if (normalizeAgentCode(inviteCode) === null) return reply.code(400).send({detail:getTranslation(userLanguage,'invalid_invite_code')});
  const deviceHash=browserDeviceHash(request,reply);
  const preview=await registrationGate(fastify.mysql,reviewIdentity(request,reply),phone);
  if(preview.required&&!preview.usable)return reply.code(403).send({code:'REGISTRATION_APPROVAL_REQUIRED',detail:APPROVAL_MESSAGE[userLanguage]});
  const[[deviceOwner]]=await fastify.mysql.query('SELECT user_id FROM registration_devices WHERE device_hash=?',[deviceHash]);
  if(deviceOwner?.user_id&&!preview.usable)return reply.code(409).send(registrationDeviceError(userLanguage));
  const welcomeIdentity=await welcomeAttempt(request,reply,'register');
  // Password work stays outside the short rule/account transaction. Every
  // permission and device allowance is checked again under the mutex below.
  const hashed=await hashUserPassword(password);
  const conn = await fastify.mysql.getConnection()
  let awardedBonus=REGISTER_BONUS_AMOUNT,deviceReserved=false;
  let userId, inviterId = null, inviterUsername = null, inviterIsAgent = false
  let secondInviterId = null, secondInviterUsername = null

  try {
    await conn.beginTransaction()

    await lockRegistrationReview(conn);
    const welcomeAssessment=await assessWelcome(conn,welcomeIdentity);
    await requireWelcomeProof(conn,request,welcomeIdentity,'register',welcomeAssessment);
    const gate=await registrationGate(conn,reviewIdentity(request,reply),phone);
    if(gate.usable&&username!==gate.approval.username){await conn.rollback();return reply.code(403).send({code:'REGISTRATION_APPROVAL_REQUIRED',detail:APPROVAL_MESSAGE[userLanguage]})}
    if(gate.required&&!gate.usable){await conn.rollback();return reply.code(403).send({code:'REGISTRATION_APPROVAL_REQUIRED',detail:APPROVAL_MESSAGE[userLanguage]})}
    deviceReserved=await reserveRegistrationDevice(conn,deviceHash);
    if(!deviceReserved&&!gate.usable){
      await conn.rollback();
      return reply.code(409).send(registrationDeviceError(userLanguage));
    }

    const [existingUsername] = await conn.query('SELECT user_id FROM users WHERE username = ? OR phone = ?', [username,username])
    if (existingUsername.length) {
      await conn.rollback()
      return reply.code(400).send({ detail: getTranslation(userLanguage, 'username_exists') })
      // return reply.code(400).send({ detail: getTranslation(userLanguage, 'username_exists') })
    }

    const [existingPhone] = await conn.query('SELECT user_id FROM users WHERE phone = ? OR username = ?', [phone,phone])
    if (existingPhone.length) {
      await conn.rollback()
      return reply.code(400).send({ detail: getTranslation(userLanguage, 'phone_exists') })
    }

    if (inviteCode) {
     
      const inviter = await resolveInviter(conn, inviteCode)
      if (!inviter) {
        await conn.rollback()
        return reply.code(400).send({ detail: getTranslation(userLanguage, 'invalid_invite_code') })
      }
      inviterId = inviter.user_id
      inviterUsername = inviter.username
      inviterIsAgent = Boolean(inviter.is_agent)

      if (!inviterIsAgent) {
        await conn.query('UPDATE users SET is_agent = 1 WHERE user_id = ?', [inviterId])
        if(agentCodesEnabled())await ensureAgentCode(conn,inviterId)
      }
      if (inviter.inviter_id) {
        const [secondRows] = await conn.query('SELECT user_id, username FROM users WHERE user_id = ?', [inviter.inviter_id])
        if (secondRows[0]) {
          secondInviterId = secondRows[0].user_id
          secondInviterUsername = secondRows[0].username
        }
      }
    }


    const [result] = await conn.query(`
      INSERT INTO users (username, phone, password, balance, inviter_id, second_inviter_id, created_at, ip_address, language)
      VALUES (?, ?, ?, 0, ?, ?, NOW(), ?, ?)
    `, [username, phone, hashed, inviterId, secondInviterId, ipAddress, userLanguage])
    userId = result.insertId
    if(deviceReserved)await bindRegistrationDevice(conn,deviceHash,userId)
    await consumeRegistrationApproval(conn,gate,userId)
    awardedBonus=gate.usable&&!Number(gate.approval.allow_bonus)?0:REGISTER_BONUS_AMOUNT
    if(agentCodesEnabled())await ensureAgentCode(conn,userId)

    if(awardedBonus){const bonusId=await createBonusForUser(conn, userId, awardedBonus, getTranslation(userLanguage, 'register_bonus_description'), 'register');await rememberWelcomeSignup(conn,userId,bonusId,welcomeIdentity)}
    await insertPublicNotification(fastify, conn, userId, `🎉 ${username} 加入平台`, 'register', publicNotificationTexts('pub_register', { username }).myanmar_message)

    await conn.commit()
  } catch (err) {
    await conn.rollback()
    if(err.welcomeProtection){await recordWelcomeDecision(fastify.mysql,{identity:welcomeIdentity,purpose:'register',outcome:'challenge',reasons:['verification_required']});throw err}
    fastify.log.error(err, 'Registration error')
    return reply.code(500).send({ detail: getTranslation(userLanguage, 'server_error') })
  } finally {
    conn.release()
  }

  // fire-and-forget fraud check — don't block the response on it
  fastify.mysql.getConnection().then(async c => {
    try {
      await checkAndReportFraud(c, { userId, username, ipAddress, eventType: 'register' }, fastify)
    } catch (e) {
      fastify.log.error(e, 'Fraud check (register) failed')
    } finally {
      c.release()
    }
  })

  const token = jwt.sign(
    { user_id: String(userId), username, language: userLanguage },
    SECRET_KEY,
      { ...LOGIN_SIGN_OPTIONS }
    //  { algorithm: 'HS256', expiresIn: '30d' }
  )

  const agentLabel = inviterIsAgent ? '✅ Already Agent' : (inviterId ? '🆙 Promoted to Agent' : '—')
  sendTelegram(GROUPS.NEW_USER, [
    '🆕 <b>ကစားသမား အသစ် စာရင်းသွင်းမှု</b>', '',
    `အသုံးပြုသူ အမှတ်: <b>${userId}</b>`,
    `အသုံးပြုသူအမည်: <b>${esc(username)}</b>`,
    `ဖုန်းနံပါတ်: <b>${esc(phone)}</b>`,
    `IP: <b>${ipAddress}</b>`,
    `ဘာသာစကား: <b>${userLanguage === 'my' ? 'မြန်မာ' : 'တရုတ်'}</b>`,
    `ဖိတ်ခေါ်သူ: <b>${esc(inviterUsername || 'မရှိ')}</b> (ID: <b>${inviterId || 'N/A'}</b>) ${agentLabel}`,
    `ဒုတိယ ဖိတ်ခေါ်သူ: <b>${esc(secondInviterUsername || 'မရှိ')}</b> (ID: <b>${secondInviterId || 'N/A'}</b>)`,
    '', `🎁 Register Bonus: <b>${awardedBonus.toLocaleString('en-US')}Ks</b> (မယူရသေး)`
  ].join('\n'))

  return {
    success: true,
    token,
    message: getTranslation(userLanguage, 'register_success'),
    user_id: String(userId),
    username,
    balance: 0,
    language: userLanguage,
    inviter_id: inviterId,
    second_inviter_id: secondInviterId,
    register_bonus: awardedBonus,
    ip_info: ipAddress
  }
}

// POST /auth/logout
export async function logout(request, reply) {
  const id=request.currentUser?.user_id;
  if(id)await request.server.mysql.query('UPDATE users SET auth_version=auth_version+1 WHERE user_id=?',[id]);
  for(const socket of request.server.wsConnections?.get(String(id))||[])socket.close(4401,'session revoked');
  reply.clearCookie('token')
  return { success: true }
}

// GET /auth/me
export async function getMe(request, reply) {
  return request.currentUser
}

// POST /auth/change-password
export async function changePassword(request,reply){
 const fastify=request.server,{current_password,new_password}=request.body||{},id=request.currentUser.user_id;
 const[[user]]=await fastify.mysql.query('SELECT user_id,password,phone,language FROM users WHERE user_id=?',[id]);
 const lang=user?.language||request.currentUser.language||'my',text=key=>getTranslation(lang,key);
 if(!user)return reply.code(404).send({detail:text('user_not_found')});
 if(String(user.phone).startsWith('tg'))return reply.code(403).send({detail:text('password_telegram_unavailable')});
 if(typeof current_password!=='string'||!validUserPassword(new_password))return reply.code(400).send({detail:text('password_length_invalid')});
 if(!await verifyUserPassword(current_password,user.password))return reply.code(400).send({detail:text('current_password_wrong')});
 const hashed=await hashUserPassword(new_password);
 const[result]=await fastify.mysql.query('UPDATE users SET password=?,auth_version=auth_version+1 WHERE user_id=? AND password=?',[hashed,id,user.password]);
 if(result.affectedRows!==1)return reply.code(409).send({detail:text('session_revoked')});
 for(const socket of fastify.wsConnections?.get(String(id))||[])socket.close(4401,'session revoked');
 return{success:true,message:text('password_changed')};
}


export async function telegramInit(request, reply) {
  const fastify = request.server
  const { inviteCode } = request.body || {}
  const loginToken = crypto.randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000)

  await fastify.mysql.query(`
    INSERT INTO telegram_login_tokens (login_token, invite_code, status, created_at, expires_at)
    VALUES (?, ?, 'pending', NOW(), ?)
  `, [loginToken, inviteCode || null, expiresAt])

  return { login_token: loginToken }
}

export async function telegramConfirm(request, reply) {
  const fastify = request.server
  const { login_token, telegram_id, telegram_username, telegram_name } = request.body

  const conn = await fastify.mysql.getConnection()
  let userId, username, isNewUser = false

  try {
    await conn.beginTransaction()

    const [tokenRows] = await conn.query(
      'SELECT id, status, invite_code, expires_at FROM telegram_login_tokens WHERE login_token = ?',
      [login_token]
    )
    const tokenRow = tokenRows[0]
    if (!tokenRow) { await conn.rollback(); return reply.code(400).send({ detail: '无效的登录令牌' }) }
    if (tokenRow.status !== 'pending') { await conn.rollback(); return reply.code(400).send({ detail: '令牌已使用或已过期' }) }
    if (new Date() > new Date(tokenRow.expires_at)) { await conn.rollback(); return reply.code(400).send({ detail: '登录令牌已过期' }) }

    const [userRows] = await conn.query('SELECT user_id, username, balance FROM users WHERE telegram_id = ?', [telegram_id])

    let inviterId = null, secondInviterId = null

    if (userRows[0]) {
      userId = userRows[0].user_id
      username = userRows[0].username
    } else {
      isNewUser = true
      const baseName=telegramUsernameCandidate(telegram_name,telegram_id);
      let candidate = baseName, suffix = 1
      while (true) {
        const [existing] = await conn.query('SELECT user_id FROM users WHERE username = ?', [candidate])
        if (!existing.length) break
        candidate = telegramUsernameCandidate(baseName,telegram_id,suffix); suffix++
      }
      username = candidate

      let inviterIsAgent = false
      if (tokenRow.invite_code) {
        const [invRows] = await conn.query('SELECT user_id, is_agent, inviter_id FROM users WHERE user_id = ?', [tokenRow.invite_code])
        if (invRows[0]) {
          inviterId = invRows[0].user_id
          inviterIsAgent = Boolean(invRows[0].is_agent)
          if (!inviterIsAgent) await conn.query('UPDATE users SET is_agent = 1 WHERE user_id = ?', [inviterId])
          if (invRows[0].inviter_id) secondInviterId = invRows[0].inviter_id
        }
      }

      const [result] = await conn.query(`
        INSERT INTO users (username, phone, password, balance, telegram_id, inviter_id, second_inviter_id, created_at, first_time_bonus)
        VALUES (?, ?, '', 2000, ?, ?, ?, NOW(), 'claimed')
      `, [username, `tg_${telegram_id}`, String(telegram_id), inviterId, secondInviterId])
      userId = result.insertId

      await autoClaimedBonusForUser(conn, userId, REGISTER_BONUS_AMOUNT, '新用户注册欢迎奖金', 'register')
      await insertPublicNotification(fastify, conn, userId, `🎉 ${username} 加入平台`, 'register', publicNotificationTexts('pub_register', { username }).myanmar_message)

      sendTelegram(GROUPS.NEW_USER, [
        '🆕 <b>ကစားသမား အသစ် စာရင်းသွင်းမှု</b>', '',
        `အသုံးပြုသူ အမှတ်: <b>${userId}</b>`,
        `အသုံးပြုသူအမည်: <b>${esc(username)}</b>`,
        `Telegram ID: <b>${telegram_id}</b>`,
        `ဖိတ်ခေါ်သူ ID: <b>${inviterId || 'မရှိ'}</b>`,
        `ဒုတိယ ဖိတ်ခေါ်သူ ID: <b>${secondInviterId || 'မရှိ'}</b>`,
        '', `🎁 Register Bonus: <b>${awardedBonus.toLocaleString('en-US')}Ks</b> (ယူပြီး)`
      ].join('\n'))
    }

    const jwtToken = jwt.sign(
      { user_id: String(userId), username }, SECRET_KEY,
        { ...LOGIN_SIGN_OPTIONS }
      //  { algorithm: 'HS256', expiresIn: '30d' }
    )
    const exchangeCode = makeExchangeCode(8)
    const exchangeExpires = new Date(Date.now() + 3 * 60 * 1000)

    await conn.query(`
      UPDATE telegram_login_tokens
      SET status = 'confirmed', telegram_id = ?, user_id = ?, jwt_token = ?, exchange_code = ?, expires_at = ?
      WHERE id = ?
    `, [telegram_id, userId, jwtToken, exchangeCode, exchangeExpires, tokenRow.id])

    await conn.commit()

    return { success: true, exchange_code: exchangeCode, username, user_id: String(userId), is_new_user: isNewUser }
  } catch (err) {
    await conn.rollback()
    fastify.log.error(err, 'telegram_confirm error')
    return reply.code(500).send({ detail: err.message })
  } finally {
    conn.release()
  }
}

export async function telegramPoll(request, reply) {
  const fastify = request.server
  const { login_token } = request.body

  const [rows] = await fastify.mysql.query(
    'SELECT status, jwt_token, user_id, expires_at FROM telegram_login_tokens WHERE login_token = ?',
    [login_token]
  )
  const row = rows[0]
  if (!row) return reply.code(400).send({ detail: '无效的登录令牌' })

  if (row.status === 'pending') {
    if (new Date() > new Date(row.expires_at)) return reply.code(400).send({ detail: '登录令牌已过期' })
    return reply.code(202).send({ status: 'pending' })
  }

  if (row.status === 'confirmed' && row.jwt_token) {
    const [userRows] = await fastify.mysql.query('SELECT username, balance FROM users WHERE user_id = ?', [row.user_id])
    await fastify.mysql.query('UPDATE telegram_login_tokens SET status = ? WHERE login_token = ?', ['used', login_token])
    const u = userRows[0]
    return {
      status: 'confirmed',
      token: row.jwt_token,
      user_id: String(row.user_id),
      username: u ? u.username : `tg_${row.user_id}`,
      balance: u ? Number(u.balance) : 0
    }
  }

  return reply.code(400).send({ detail: '令牌已使用或已过期' })
}

export async function telegramExchange(request, reply) {
  const fastify = request.server
  const { code } = request.body

  const conn = await fastify.mysql.getConnection()
  try {
    const [rows] = await conn.query(
      'SELECT id, status, jwt_token, user_id, expires_at FROM telegram_login_tokens WHERE exchange_code = ?',
      [code]
    )
    const row = rows[0]
    if (!row) return reply.code(400).send({ detail: '无效的兑换码' })
    if (row.status === 'used') return reply.code(400).send({ detail: '兑换码已使用' })
    if (row.status !== 'confirmed') return reply.code(400).send({ detail: '兑换码尚未就绪' })
    if (new Date() > new Date(row.expires_at)) return reply.code(400).send({ detail: '兑换码已过期' })

    const [userRows] = await conn.query('SELECT username, balance FROM users WHERE user_id = ?', [row.user_id])
    await conn.query('UPDATE telegram_login_tokens SET status = ? WHERE id = ?', ['used', row.id])

    const u = userRows[0]
    return {
      success: true,
      token: row.jwt_token,
      user_id: String(row.user_id),
      username: u ? u.username : `tg_${row.user_id}`,
      balance: u ? Number(u.balance) : 0
    }
  } finally {
    conn.release()
  }
}


