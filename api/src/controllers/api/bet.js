import {assertAccountAccess} from '../../services/accountAccess.js';
import {linkPlayerDevice,archiveCancelledBets} from '../../services/playerDevices.js';
import {betIdentity,reserveBet,rememberBet} from '../../services/betSubmissions.js';
import {fundBet,settleBetFunding} from '../../services/withdrawalWallet.js';
import {prepareUserTurnover} from '../../services/turnover.js';
import {boundedInteger} from '../../lib/pagination.js'
import {bettingPaused} from '../../services/bettingPause.js'
'use strict'

import { getTranslation, publicNotificationTexts, tBoth } from "../../plugins/translations.js"
import {
  GROUPS, sendTelegram, getAnimalEmoji, insertPublicNotification,
  fetchRecentBets, validateDrawingForBet, awardCommission, revokeCommission
} from "../../plugins/helpers.js"

import { broadcastDrawingBets } from "../../plugins/broadcast-helpers.js"
import { sendBetActivity, editTelegramMessage, betMessage, withBetStatus, betCancelledMessage } from '../../services/activityFeed.js'


// Shared player lock and balance snapshot used by all 3 bet routes.
export async function loadBettorOrThrow(conn, userId) {
  const [rows] = await conn.query(
    'SELECT balance, username, verified_recharge_amount, language,account_restricted,access_ban,access_ban_version FROM users WHERE user_id = ? FOR UPDATE', [userId]
  )
  const user = rows[0]
  if (!user) {
    const err = new Error('user_not_found'); err.statusCode = 404; throw err
  }
  assertAccountAccess(user);
  if(Number(user.account_restricted))throw Object.assign(Error('account_review'),{statusCode:403});
  const balance = Number(user.balance)
  const verifiedRechargeAmount = Math.trunc(Number(user.verified_recharge_amount))
  const lang = user.language || 'ch'

  return { balance, username: user.username, verifiedRechargeAmount, lang }
}

// All bet shapes share one transaction and one durable outcome per user intent.
async function placeBet(request,reply,kind) {
  const fastify=request.server,b=request.body,{user_id,play_id,amount}=b;
  if(String(user_id)!==String(request.currentUser.user_id))return reply.code(403).send({detail:'不能替他人投注'});
  let key;
  const lang=request.currentUser.language||'my';
  try{key=betIdentity(request,kind)}catch(err){return reply.code(err.statusCode||400).send({detail:getTranslation(lang,err.message)})}
  const animals=kind==='one'?[b.animal]:kind==='two'?[b.animal1,b.animal2]:[b.animal1,b.animal2,b.animal3];
  const VALID=['ကြက်','ငါး','ကျား','ဆင်','လိပ်','ပုဇွန်'];
  if(animals.some(a=>!VALID.includes(a))||new Set(animals).size!==animals.length)
  return reply.code(400).send({detail:getTranslation(lang,'betting_not_allowed')});
  const totalAmount=amount*(kind==='three'?3:1),conn=await fastify.mysql.getConnection();
  let response,publish,notice,reserved=false,bettorName='';
  try {
    await conn.beginTransaction();
    const previous=await reserveBet(conn,key);
    if(previous){await conn.commit();return reply.code(previous.status).send(previous.body)}
    reserved=true;
    // Replays above remain recoverable after the round closes or settles.
    if(await bettingPaused(conn))throw Object.assign(Error('betting_not_allowed'),{statusCode:423});
    await validateDrawingForBet(conn,play_id,amount,animals.length);
    const bettor=await loadBettorOrThrow(conn,user_id);
    bettorName=bettor.username;
    if(bettor.balance<totalAmount)throw Object.assign(Error('insufficient_balance'),{statusCode:400});
    await prepareUserTurnover(conn,user_id);
    const ids=[];
    if(kind==='one') {
      const [r]=await conn.query("INSERT INTO requestone (user_id,play_id,resultOne,amount,status,created_at) VALUES (?,?,?,?,'pending',NOW())",[user_id,play_id,animals[0],amount]);
      ids.push(r.insertId);
    } else {
      const combinations=kind==='three'?[[animals[0],animals[1]],[animals[1],animals[2]],[animals[0],animals[2]]]:[animals];
      for(const [a1,a2] of combinations) {
        const [r]=await conn.query("INSERT INTO requesttwo (user_id,play_id,resultOne,resultTwo,amount,commision,status,created_at) VALUES (?,?,?,?,?,?,'pending',NOW())",[user_id,play_id,a1,a2,amount,amount*6]);
        ids.push(r.insertId);
      }
    }
    // Whole-kyat stakes must never truncate an existing ledger remainder.
    for(const id of ids){
      await fundBet(conn,user_id,kind==='one'?'one':'two',id,amount);
      await linkPlayerDevice(conn,request,kind==='one'?'bet_one':'bet_two',id);
      await conn.query('UPDATE users SET balance = balance - ? WHERE user_id = ?',[amount,user_id]);
    }
    const [[wallet]]=await conn.query('SELECT balance FROM users WHERE user_id=?',[user_id]);
    const newBalance=Number(wallet.balance);
    await awardCommission(conn,user_id,totalAmount,ids.map(id=>({id,type:kind==='one'?'one':'two',amount})));
    notice=publicNotificationTexts('pub_bet',{username:bettor.username,animals:animals.map(getAnimalEmoji).join(''),amount:totalAmount.toLocaleString('en-US')});
    publish=await insertPublicNotification(fastify,conn,user_id,notice.message,'bet',notice.myanmar_message,true);
    response={status:'success',...(kind==='three'?{bet_ids:ids,total_amount:totalAmount}:{bet_id:ids[0]}),new_balance:newBalance,message:getTranslation(bettor.lang,'bet_success')};
    await rememberBet(conn,key,200,response);
    await conn.commit();
  } catch(err) {
    if(reserved&&err.statusCode&&err.statusCode<500&&err.message!=='bet_request_conflict') {
      const body={detail:getTranslation(err.lang||lang,err.message),action_rejected:true,...(err.code==='ACCOUNT_ACCESS_BANNED'?{code:err.code,access_ban:err.access_ban}:{})};
      try{await rememberBet(conn,key,err.statusCode,body);await conn.commit();return reply.code(err.statusCode).send(body)}catch(saveError){fastify.log.error(saveError,'Bet rejection receipt failed')}
    }
    await conn.rollback();
    if(err.statusCode)return reply.code(err.statusCode).send({detail:getTranslation(lang,err.message)});
    fastify.log.error(err,'Error placing bet');
    return reply.code(500).send({detail:'Internal Server Error'});
  } finally {conn.release()}
  // Post-commit delivery failure cannot turn a committed bet into a failed one.
  try {
    publish?.();sendTelegram(GROUPS.FEED,notice.message);
    const betIds=response.bet_ids||[response.bet_id];
    const table=kind==='one'?'requestone':'requesttwo';
    const pairs=kind==='three'?[[animals[0],animals[1]],[animals[1],animals[2]],[animals[0],animals[2]]]:[animals];
    void (async()=>{
      for(let index=0;index<betIds.length;index++){
        const pair=pairs[index]||animals,data={username:bettorName,userId:user_id,playId:play_id,animals:pair,totalAmount:kind==='three'?amount:totalAmount,kind,part:index+1,parts:kind==='three'?3:1,balance:response.new_balance},text=betMessage(data),betId=betIds[index];
        const messageId=await sendBetActivity({...data,betIds:[betId]});
        if(!messageId)continue;
        try{
          const[updated]=await fastify.mysql.query(`UPDATE ${table} SET telegram_message_id=?,telegram_message_text=? WHERE id=? AND telegram_message_id IS NULL`,[messageId,text,betId]);
          if(Number(updated.affectedRows)<1){await editTelegramMessage(messageId,withBetStatus(text,'cancelled'));continue}
          const[[state]]=await fastify.mysql.query(`SELECT status FROM ${table} WHERE id=?`,[betId]);
          if(!state)await editTelegramMessage(messageId,withBetStatus(text,'cancelled'));
          // Result-based bet emojis are temporarily disabled. Restore this line to show won/lost results again.
          // else if(['true','false'].includes(state.status))await editTelegramMessage(messageId,withBetStatus(text,state.status));
          else if(state.status==='refund')await editTelegramMessage(messageId,withBetStatus(text,'refunded'));
        }catch(error){fastify.log.error(error,'Bet activity mapping failed')}
      }
    })().catch(error=>fastify.log.error(error,'Bet activity failed'));
    fastify.broadcastToUser(user_id,{type:'balance_update',data:{balance:response.new_balance}});
    for(const id of response.bet_ids||[response.bet_id])fastify.broadcastToAdmins('bet_placed',{drawing_id:play_id,bet_id:id,user_id,amount,bet_type:kind==='one'?'one':'two'});
    await broadcastDrawingBets(fastify,play_id);
  }catch(err){fastify.log.error(err,'Bet committed; delivery failed')}
  return response;
}
export const placeOneNumberBet=(request,reply)=>placeBet(request,reply,'one');
export const placeTwoNumberBet=(request,reply)=>placeBet(request,reply,'two');
export const placeThreeNumberBet=(request,reply)=>placeBet(request,reply,'three');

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
  const selectFields = type === 'one' ? 'id, amount, resultOne, telegram_message_id, telegram_message_text' : 'id, amount, resultOne, resultTwo, telegram_message_id, telegram_message_text'

  const [[langRow]] = await fastify.mysql.query('SELECT language FROM users WHERE user_id = ? FOR UPDATE', [user_id])
  const lang = langRow && ['ch', 'my'].includes(langRow.language) ? langRow.language : 'ch'

  let afterCommit
  const conn = await fastify.mysql.getConnection()
  let refund = 0, cleared = [], betDesc = '', betDescBoth = null, latestBalance, activityMessages = []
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

    const [[userRow]] = await conn.query('SELECT username,access_ban,access_ban_version FROM users WHERE user_id = ? FOR UPDATE', [user_id])
    assertAccountAccess(userRow);
    await prepareUserTurnover(conn,user_id)
    const username = userRow ? userRow.username : '用户'

    if (bet_id) {
      const [betRows] = await conn.query(
        `SELECT ${selectFields} FROM ${table} WHERE id = ? AND user_id = ? AND play_id = ? AND status = 'pending'`,
        [bet_id, user_id, play_id]
      )
      if (!betRows[0]) { await conn.rollback(); return reply.code(404).send({ detail: '注单不存在或已处理' }) }
      refund = betRows[0].amount
      if (betRows[0].telegram_message_id) activityMessages.push({id:betRows[0].telegram_message_id,text:betRows[0].telegram_message_text?withBetStatus(betRows[0].telegram_message_text,'cancelled'):betCancelledMessage({username,animals:[betRows[0].resultOne,betRows[0].resultTwo].filter(Boolean),totalAmount:betRows[0].amount})})
      await archiveCancelledBets(conn,request,type,play_id,bet_id)
      await conn.query(
        `DELETE FROM ${table} WHERE id = ? AND user_id = ? AND play_id = ? AND status = 'pending'`,
        [bet_id, user_id, play_id]
      )
      cleared.push({ id: betRows[0].id, amount: Number(refund) })
      betDesc = '注单'
      betDescBoth = tBoth('pub_desc_one_bet')
    } else {
      const [betRows] = await conn.query(
        `SELECT ${selectFields} FROM ${table} WHERE user_id = ? AND play_id = ? AND status = 'pending'`,
        [user_id, play_id]
      )
      if (!betRows.length) {
        await conn.rollback()
        return { status: 'success', message: `暂无待撤 ${type} 号注单`, total_refunded: 0, cleared_bets: [] }
      }
      for (const b of betRows) { refund += Number(b.amount); cleared.push({ id: b.id, amount: Number(b.amount) }); if(b.telegram_message_id)activityMessages.push({id:b.telegram_message_id,text:b.telegram_message_text?withBetStatus(b.telegram_message_text,'cancelled'):betCancelledMessage({username,animals:[b.resultOne,b.resultTwo].filter(Boolean),totalAmount:b.amount})}) }
      await archiveCancelledBets(conn,request,type,play_id)
      await conn.query(`DELETE FROM ${table} WHERE user_id = ? AND play_id = ? AND status = 'pending'`, [user_id, play_id])
      betDesc = `全部 ${type} 号注单`
      betDescBoth = tBoth('pub_desc_all_of_type', { type_name: tBoth(`pub_type_${type}`) })
    }

    if (refund === 0) {
      await conn.rollback()
      return { status: 'success', message: '暂无待撤注单', total_refunded: 0, cleared_bets: cleared }
    }

    for(const bet of cleared){
      await settleBetFunding(conn,user_id,type,bet.id,bet.amount,bet.amount,{refund:true})
      await conn.query('UPDATE users SET balance = balance + ? WHERE user_id = ?',[bet.amount,user_id])
    }
    await revokeCommission(conn, user_id, refund,cleared.map(bet=>({...bet,type})))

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
    if(err.code==='ACCOUNT_ACCESS_BANNED')throw err;
    fastify.log.error(err, 'Error clearing bet')
    return reply.code(500).send({ detail: err.message })
  } finally {
    conn.release()
  }

  afterCommit?.()
  for (const edit of activityMessages) void editTelegramMessage(edit.id, edit.text)
  fastify.broadcastToUser(user_id, { type: 'balance_update', data: { balance: latestBalance } })
  // Local cancellation receipt and balance refresh already acknowledge this action.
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
  let totalRefund = 0, cleared = { one: [], two: [] }, clearedCount = 0, latestBalance, activityMessages = []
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

    const [[userRow]] = await conn.query('SELECT username,access_ban,access_ban_version FROM users WHERE user_id = ? FOR UPDATE', [user_id])
    assertAccountAccess(userRow);
    await prepareUserTurnover(conn,user_id)
    const username = userRow ? userRow.username : '用户'

    const [oneRows] = await conn.query(
      `SELECT id, amount, resultOne, telegram_message_id, telegram_message_text FROM requestone WHERE user_id = ? AND play_id = ? AND status = 'pending'`, [user_id, play_id]
    )
    for (const b of oneRows) { totalRefund += Number(b.amount); cleared.one.push({ id: b.id, amount: Number(b.amount) }); clearedCount++; if(b.telegram_message_id)activityMessages.push({id:b.telegram_message_id,text:b.telegram_message_text?withBetStatus(b.telegram_message_text,'cancelled'):betCancelledMessage({username,animals:[b.resultOne,b.resultTwo].filter(Boolean),totalAmount:b.amount})}) }
    if(oneRows.length)await archiveCancelledBets(conn,request,'one',play_id)
    if (oneRows.length) await conn.query(`DELETE FROM requestone WHERE user_id = ? AND play_id = ? AND status = 'pending'`, [user_id, play_id])

    const [twoRows] = await conn.query(
      `SELECT id, amount, resultOne, resultTwo, telegram_message_id, telegram_message_text FROM requesttwo WHERE user_id = ? AND play_id = ? AND status = 'pending'`, [user_id, play_id]
    )
    for (const b of twoRows) { totalRefund += Number(b.amount); cleared.two.push({ id: b.id, amount: Number(b.amount) }); clearedCount++; if(b.telegram_message_id)activityMessages.push({id:b.telegram_message_id,text:b.telegram_message_text?withBetStatus(b.telegram_message_text,'cancelled'):betCancelledMessage({username,animals:[b.resultOne,b.resultTwo].filter(Boolean),totalAmount:b.amount})}) }
    if(twoRows.length)await archiveCancelledBets(conn,request,'two',play_id)
    if (twoRows.length) await conn.query(`DELETE FROM requesttwo WHERE user_id = ? AND play_id = ? AND status = 'pending'`, [user_id, play_id])

    if (totalRefund === 0) {
      await conn.rollback()
      return { status: 'success', message: '暂无待撤注单', total_refunded: 0, cleared_bets: cleared }
    }

    for(const kind of ['one','two'])for(const bet of cleared[kind]){
      await settleBetFunding(conn,user_id,kind,bet.id,bet.amount,bet.amount,{refund:true})
      await conn.query('UPDATE users SET balance = balance + ? WHERE user_id = ?',[bet.amount,user_id])
    }
    await revokeCommission(conn, user_id, totalRefund,['one','two'].flatMap(type=>cleared[type].map(bet=>({...bet,type}))))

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
    if(err.code==='ACCOUNT_ACCESS_BANNED')throw err;
    fastify.log.error(err, 'Error clearing all bets')
    return reply.code(500).send({ detail: err.message })
  } finally {
    conn.release()
  }

  afterCommit?.()
  for (const edit of activityMessages) void editTelegramMessage(edit.id, edit.text)
  fastify.broadcastToUser(user_id, { type: 'balance_update', data: { balance: latestBalance } })
  // Local cancellation receipt and balance refresh already acknowledge this action.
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


