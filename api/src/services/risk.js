import {staffActionText,STAFF_ACTION_DEFAULTS} from './staffActionText.js';
import {attachRiskAccounts} from './riskAccounts.js';
import {riskMaterialKey,riskEvidenceHash,riskOwnerRequired,riskView,canonical} from './riskEvidence.js';
'use strict'
// Risk alerts (Task 12). Alerts go to the Owner/Admin risk Telegram group with [Reviewed] [Dismissed].
// Rules this file keeps:
//  • a shared KPay/WavePay account is NOT fraud by itself → alert only, never block / freeze / cancel a bonus
//  • an alert never says "fraud confirmed" — status line is always "needs review (not confirmed)"
//  • one alert per EVENT (event_key is UNIQUE) — retries / duplicate bot calls never re-send it
//  • the buttons only write review_status + time. They never touch a user account or a balance.

import { tgSend, tgEdit, CHATS, esc } from './telegram.js'

const RISK_LABELS = {
  shared_ip: 'Multi-Account / Shared IP',
  shared_payment_account: 'Shared Payment Account',
  duplicate_transaction_id: 'Duplicate Transaction ID',
  bonus_abuse_pattern: 'Bonus Abuse Pattern',
  irregular_amount_edit: 'Irregular Deposit Amount Edit',
  irregular_request: 'Irregular Deposit/Withdraw'
}

export function riskKeyboard(){return{inline_keyboard:[[{text:'Dashboard တွင် စစ်ဆေးရန်',url:(process.env.SITE_ORIGIN||'https://galonegalone.com')+'/owner-testing/money?section=alerts'}]]}}

function buildText({ userId, riskType, reason, refs, evidence, reviewLine = null }) {
  const lines = [
    '⚠️ <b>ဂလုံးဂလုံး Risk Alert</b>',
    `User ID: ${esc(userId)}`,
    `အမျိုးအစား: ${esc(RISK_LABELS[riskType] || riskType)}`,
    `အကြောင်းပြချက်: ${esc(reason)}`,
    `သက်ဆိုင်ရာ Request / Account: ${esc(refs || '—')}`,
    `တွေ့ရှိချက်: ${esc(evidence || '—')}`,
    'အခြေအနေ: စစ်ဆေးရန်လိုအပ် (အတည်မပြုရသေး)'
  ]
  if (reviewLine) lines.push('', reviewLine)
  return lines.join('\n')
}

/**
 * Creates (once) and sends one risk alert.
 * @returns {Promise<{created:boolean, id?:number}>}
 */
export async function raiseRisk(fastify, db, {
 userId,username=null,eventType='other',riskType,reason,refs='',evidence='',relatedUserIds=[],eventKey,material,ownerRequired=false
}){
 const conn=db||fastify.mysql,flag=`${RISK_LABELS[riskType]||riskType}: ${reason}`.slice(0,250);
 const row={user_id:userId,event_type:eventType,risk_type:riskType,reason:String(reason).slice(0,500),evidence:String(evidence),related_refs:String(refs).slice(0,500),related_user_ids:relatedUserIds},snapshot=riskMaterialKey(row,material),event=String(eventKey).slice(0,190);
 const[[old]]=await conn.query('SELECT * FROM fraud_alerts WHERE snapshot_key=? OR event_key=? ORDER BY (snapshot_key=?) DESC LIMIT 1',[snapshot,event,snapshot]);
 if(old&&(old.snapshot_key===snapshot||!old.snapshot_key&&riskEvidenceHash(old)===riskEvidenceHash(row))){if(!old.snapshot_key)await conn.query('UPDATE IGNORE fraud_alerts SET snapshot_key=? WHERE id=? AND snapshot_key IS NULL',[snapshot,old.id]);return{created:false,id:old.id}}
 const identity=old?event.slice(0,120)+':e:'+snapshot:event;
 const[r]=await conn.query(`INSERT IGNORE INTO fraud_alerts(user_id,event_type,flag,related_user_ids,resolved,created_at,event_key,risk_type,reason,evidence,related_refs,review_status,snapshot_key,material_evidence,owner_required) VALUES(?,?,?,?,0,NOW(),?,?,?,?,?,'open',?,?,?)`,[userId,eventType,flag,JSON.stringify(relatedUserIds),identity,riskType,row.reason,row.evidence,row.related_refs,snapshot,material?JSON.stringify(canonical(material)):null,Number(ownerRequired||riskOwnerRequired(row))]);
 if(!r.affectedRows)return{created:false};const alertId=r.insertId;
 fastify?.broadcastToAdmins?.('fraud_created',{id:alertId,userId,userName:username,eventType,flag,relatedUserIds});
 const sent=await tgSend(CHATS.RISK,buildText({userId,riskType,reason,refs,evidence}),{keyboard:riskKeyboard(alertId)});if(sent.ok)await conn.query('UPDATE fraud_alerts SET tg_chat_id=?,tg_message_id=? WHERE id=?',[sent.chat_id,sent.message_id,alertId]);return{created:true,id:alertId};
}

export async function reviewRisk(app,alertId,status,reviewer,{expected_version,expected_fingerprint,note,owner=false}={}){
 const fail=(message,statusCode=400)=>{throw Object.assign(Error(message),{statusCode})};
 if(!['open','reviewed','dismissed'].includes(status))fail('စစ်ဆေးမှုအခြေအနေကို ရွေးပေးပါ။');
 if(!Number.isSafeInteger(expected_version)||expected_version<0||!/^[a-f0-9]{64}$/.test(expected_fingerprint||''))fail('နောက်ဆုံးတွေ့ရှိချက်ကို Dashboard တွင် ပြန်ဖတ်ပြီးမှ စစ်ဆေးပေးပါ။',409);
 note=staffActionText(note,STAFF_ACTION_DEFAULTS['risk_'+status]);
 const conn=await app.mysql.getConnection();let row;
 try{await conn.beginTransaction();[[row]]=await conn.query('SELECT * FROM fraud_alerts WHERE id=? FOR UPDATE',[alertId]);if(!row){await conn.rollback();return{ok:false,result:'not_found'}}
 if(riskOwnerRequired(row)&&!owner)fail('Main admin အတည်ပြုရန် လွှဲထားသောအချက်ဖြစ်ပါသည်။ ငွေစာရင်းဝန်ထမ်းက ပိတ်၍မရပါ။',403);
 if(riskEvidenceHash(row)!==expected_fingerprint)fail('တွေ့ရှိချက် ပြောင်းသွားပါပြီ။ အသစ်ပြန်ဖတ်ပြီးမှ စစ်ဆေးပေးပါ။',409);
 if(Number(row.review_version)!==expected_version){if(Number(row.review_version)===expected_version+1&&row.review_status===status&&row.reviewed_by===reviewer&&row.review_note===note){await conn.commit();return{ok:true,result:'already_reviewed',review_status:status,duplicate:true}}fail('စစ်ဆေးမှုအခြေအနေ ပြောင်းသွားပါပြီ။ ပြန်ဖတ်ပေးပါ။',409)}
 if(row.review_status===status)fail('ဤအခြေအနေအဖြစ် သတ်မှတ်ပြီးသား ဖြစ်ပါသည်။',409);
 await conn.query('UPDATE fraud_alerts SET review_status=?,resolved=?,reviewed_at=UTC_TIMESTAMP(),reviewed_by=?,review_note=?,review_version=review_version+1,resolved_at=?,resolved_by_admin_id=? WHERE id=?',[status,status==='open'?0:1,reviewer,note,status==='open'?null:new Date(),owner?Number(String(reviewer).split('#')[1])||null:null,alertId]);
 const parts=/^(admin|finance)#([1-9][0-9]*)$/.exec(reviewer);if(parts){const table=parts[1]==='admin'?'admin_audit_log':'finance_audit',idColumn=parts[1]==='admin'?'admin_id':'staff_id';await conn.query(`INSERT INTO ${table}(${idColumn},action,target_type,target_id,detail) VALUES(?,'risk_review','risk',?,?)`,[Number(parts[2]),alertId,JSON.stringify({status,note,review_version:expected_version+1,evidence_fingerprint:expected_fingerprint})])}
 await conn.query('INSERT INTO risk_review_history(alert_id,actor,status,review_version,evidence_fingerprint,note) VALUES(?,?,?,?,?,?)',[alertId,reviewer,status,expected_version+1,expected_fingerprint,note]);await conn.commit();
 }catch(e){await conn.rollback();throw e}finally{conn.release()}
 app.broadcastToAdmins?.('fraud_resolved',{id:Number(alertId),userId:row.user_id,review_status:status});
 if(row.tg_chat_id&&row.tg_message_id)void tgEdit(row.tg_chat_id,row.tg_message_id,buildText({userId:row.user_id,riskType:row.risk_type,reason:row.reason||row.flag,refs:row.related_refs,evidence:row.evidence,reviewLine:`${status==='open'?'🔎 Reopened':'✅ Reviewed'} — ${esc(reviewer)}`}),{keyboard:riskKeyboard(alertId)}).catch(()=>{});
 return{ok:true,result:status==='open'?'reopened':'reviewed',review_status:status};
}
export async function riskDetail(db,id){const[[row]]=await db.query('SELECT f.*,u.username,u.phone FROM fraud_alerts f LEFT JOIN users u ON u.user_id=f.user_id WHERE f.id=?',[id]);if(!row)throw Object.assign(Error('သတိပေးချက် မတွေ့ပါ။'),{statusCode:404});const[history]=await db.query('SELECT actor,status,review_version,note,created_at FROM risk_review_history WHERE alert_id=? ORDER BY id DESC LIMIT 30',[id]);return{risk:(await attachRiskAccounts(db,[riskView(row)]))[0],history}}

// ── automatic checks ──────────────────────────────────────────────────────
// Called fire-and-forget from register / deposit / withdraw. `requestId` makes the alert specific to ONE event.
export async function checkAndReportFraud(conn, { userId, username, ipAddress, eventType, phoneNumber = null, method = null, requestId = null }, fastify = null) {
  const scope = requestId ? `${eventType}#${requestId}` : `${eventType}@user${userId}`

  if (ipAddress) {
    const bareIp = String(ipAddress).split(' ')[0]
    if (bareIp) {
      const [ipMatches] = await conn.query(
        `SELECT user_id, username FROM users
          WHERE (ip_address = ? OR ip_address LIKE CONCAT(?, ' %')) AND user_id != ? ORDER BY user_id LIMIT 10`,
        [bareIp, bareIp, userId]
      )
      if (ipMatches.length) {
        const ids = ipMatches.map(m => m.user_id)
        await raiseRisk(fastify, conn, {
          userId, username, eventType: eventType === 'register' ? 'register' : eventType,
          riskType: 'shared_ip',
          reason: `Same IP address as ${ids.length} other account(s)`,
          refs: `${requestId ? `${eventType} #${requestId}; ` : ''}Users: ${ids.join(', ')}`,
          evidence: `IP ${bareIp} also used by: ${ipMatches.map(m => `${m.user_id} (${m.username})`).join(', ')}`,
          relatedUserIds: ids,material:{ip:bareIp,related_user_ids:ids,request_type:eventType,request_id:requestId},
          eventKey: `shared_ip:${scope}:${bareIp}:${[...ids].sort().join(',')}`
        })
      }
    }
  }

  if (phoneNumber && (eventType === 'recharge' || eventType === 'withdraw')) {
    const table = eventType === 'recharge' ? 'recharge_requests' : 'withdraw_requests'
    const [matches] = await conn.query(`
      SELECT DISTINCT u.user_id, u.username FROM ${table} r
        JOIN users u ON r.user_id = u.user_id
       WHERE r.acc_number = ? AND r.user_id != ? ORDER BY u.user_id LIMIT 10
    `, [phoneNumber, userId])
    if (matches.length) {
      const ids = matches.map(m => m.user_id)
      await raiseRisk(fastify, conn, {
        userId, username, eventType,
        riskType: 'shared_payment_account',
        reason: `${method || 'Payment'} account ${phoneNumber} is also used by ${ids.length} other user(s) — allowed, flagged for review only`,
        refs: `${eventType === 'recharge' ? 'Deposit' : 'Withdraw'} #${requestId ?? '?'}; Account ${phoneNumber}; Users: ${ids.join(', ')}`,
        evidence: matches.map(m => `${m.user_id} (${m.username})`).join(', '),
        relatedUserIds: ids,material:{account:phoneNumber,method,related_user_ids:ids,request_type:eventType,request_id:requestId},
        eventKey: `shared_acct:${scope}:${phoneNumber}:${[...ids].sort().join(',')}`
      })
    }
  }
}

// After a deposit bonus was paid: do other users with the SAME payment account also collect daily bonuses?
// Alert only. Each user's bonus is judged on its own and is never touched.
export async function checkBonusAbuse(fastify, { userId, username, requestId, accNumber, bonusDate }) {
  if (!accNumber) return
  const [rows] = await fastify.mysql.query(`
    SELECT DISTINCT d.user_id FROM daily_deposit_bonus d
      JOIN recharge_requests r ON r.user_id = d.user_id AND r.acc_number = ? AND r.status = 'completed'
     WHERE d.bonus_date >= DATE_SUB(?, INTERVAL 2 DAY) AND d.user_id != ?
     LIMIT 10
  `, [accNumber, bonusDate, userId])
  if (!rows.length) return
  const ids = rows.map(r => r.user_id)
  await raiseRisk(fastify, null, {
    userId, username, eventType: 'bonus', riskType: 'bonus_abuse_pattern',
    reason: `Payment account ${accNumber} was used by ${ids.length + 1} users who all received the daily first-deposit bonus in the last 3 days — no action taken`,
    refs: `Deposit #${requestId}; Account ${accNumber}; Users: ${ids.join(', ')}`,
    evidence: `Each user's bonus was paid normally. Pattern only; not confirmed.`,
    relatedUserIds: ids,material:{account:accNumber,request_id:requestId,related_user_ids:ids}, eventKey: `bonus_abuse:deposit#${requestId}`
  })
}

