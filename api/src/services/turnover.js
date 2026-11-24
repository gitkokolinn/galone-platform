'use strict'
import {withdrawalWallet} from './withdrawalWallet.js'
// 1× Turnover (Task 05).
//   users.turnover_required = accumulated requirement (+welcome and each successful deposit)
//   users.turnover_done     = how much of it has been wagered
// Only SETTLED, non-refunded bets count (status 'true'/'false' on a drawing that has its result).
// Bets that were counted and are LATER refunded/cancelled are taken back out.
// turnover_ledger remembers, per bet, exactly how much it counted, so nothing is counted twice and a
// refund subtracts exactly what the bet had added. Surplus wagering never carries over to a new deposit.

const NOT_REFUNDED = `NOT (d.resultOne = 'refund' OR d.resultTwo = 'refund' OR d.resultThree = 'refund')`
const HAS_RESULT = `d.resultOne <> 'none' AND d.resultTwo <> 'none' AND d.resultThree <> 'none'`

export const WELCOME_TURNOVER = 10000

export async function ensureWelcomeTurnoverSchema(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS welcome_turnover_requirements (
    user_id BIGINT UNSIGNED PRIMARY KEY, bonus_id BIGINT UNSIGNED NOT NULL,
    required_amount DECIMAL(18,2) NOT NULL, applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY (bonus_id)
  ) ENGINE=InnoDB`)
}

// Caller holds the player lock. The marker and requirement commit with the bonus claim.
export async function addWelcomeTurnover(conn, userId, bonusId, {legacy=false}={}) {
  const [added] = await conn.query(
    'INSERT IGNORE INTO welcome_turnover_requirements (user_id, bonus_id, required_amount) VALUES (?, ?, ?)',
    [userId, bonusId, WELCOME_TURNOVER])
  if (!added.affectedRows) return false
  if(!legacy)await withdrawalWallet(conn,userId)
  await conn.query('UPDATE users SET turnover_required = turnover_required + ? WHERE user_id = ?', [WELCOME_TURNOVER, userId])
  return true
}

// Must run on a connection that already holds the users row lock (SELECT … FOR UPDATE) when called inside a transaction.
async function syncSettledTurnover(conn, userId) {
  const [[u]] = await conn.query('SELECT turnover_required, turnover_done FROM users WHERE user_id = ?', [userId])
  if (!u) return null
  let required = Number(u.turnover_required) || 0
  let done = Number(u.turnover_done) || 0
  let changed = false

  // 1) settled bets not yet in the ledger
  for (const [kind, table] of [['one', 'requestone'], ['two', 'requesttwo']]) {
    const [bets] = await conn.query(`
      SELECT b.id, b.amount FROM ${table} b
        JOIN drawing d ON d.id = b.play_id
        LEFT JOIN turnover_ledger l ON l.bet_type = ? AND l.bet_id = b.id
       WHERE b.user_id = ? AND l.id IS NULL AND b.status IN ('true','false')
         AND ${HAS_RESULT} AND ${NOT_REFUNDED}
       ORDER BY b.id
    `, [kind, userId])
    for (const b of bets) {
      const amount = Number(b.amount) || 0
      const counted = Math.max(0, Math.min(amount, required - done))
      done += counted
      const [r] = await conn.query(
        `INSERT IGNORE INTO turnover_ledger (user_id, bet_type, bet_id, amount, counted, reversed, created_at)
         VALUES (?, ?, ?, ?, ?, 0, NOW())`, [userId, kind, b.id, amount, counted]
      )
      if (r.affectedRows === 0) done -= counted // someone else counted it in the meantime
      changed = true
    }
  }

  // 2) counted bets that were refunded / cancelled / removed afterwards → take them back out
  const [rev] = await conn.query(`
    SELECT l.id, l.counted
      FROM turnover_ledger l
      LEFT JOIN requestone b1 ON l.bet_type = 'one' AND b1.id = l.bet_id
      LEFT JOIN requesttwo b2 ON l.bet_type = 'two' AND b2.id = l.bet_id
      LEFT JOIN drawing d ON d.id = COALESCE(b1.play_id, b2.play_id)
     WHERE l.user_id = ? AND l.reversed = 0 AND (
           (b1.id IS NULL AND b2.id IS NULL)
        OR COALESCE(b1.status, b2.status) NOT IN ('true','false')
        OR d.resultOne = 'refund' OR d.resultTwo = 'refund' OR d.resultThree = 'refund')
  `, [userId])
  for (const r of rev) {
    const [res] = await conn.query('UPDATE turnover_ledger SET reversed = 1 WHERE id = ? AND reversed = 0', [r.id])
    if (res.affectedRows) { done = Math.max(0, done - (Number(r.counted) || 0)); changed = true }
  }

  if (changed) await conn.query('UPDATE users SET turnover_done = ? WHERE user_id = ?', [done, userId])
  return { required, done, remaining: Math.max(0, required - done) }
}

export async function syncUserTurnover(conn, userId) {
  const current = await syncSettledTurnover(conn, userId)
  if (!current) return null
  const [[bonus]] = await conn.query(`SELECT b.id, COALESCE(b.claimed_at, b.created_at) AS claimed_at
    FROM bonuses b LEFT JOIN welcome_turnover_requirements w ON w.user_id = b.user_id
    WHERE b.user_id = ? AND b.bonus_type = 'register' AND b.status = 'claimed'
      AND b.amount > 0 AND w.user_id IS NULL ORDER BY b.id LIMIT 1`, [userId])
  if (!bonus || !await addWelcomeTurnover(conn, userId, bonus.id, {legacy:true})) {
    await withdrawalWallet(conn,userId,current)
    return current
  }

  // Existing claimed welcome bonuses retain their eligible historical wagering.
  // First sync the old obligation, then use only the uncredited part of each bet
  // for the one-time welcome requirement. No deposit progress is spent twice.
  let credited = 0
  for (const [kind, table] of [['one', 'requestone'], ['two', 'requesttwo']]) {
    const [bets] = await conn.query(`SELECT l.id, l.amount, l.counted
      FROM turnover_ledger l JOIN ${table} b ON b.id = l.bet_id
      JOIN drawing d ON d.id = b.play_id
      WHERE l.user_id = ? AND l.bet_type = ? AND l.reversed = 0
        AND b.user_id = ? AND b.created_at >= ? AND b.status IN ('true','false')
        AND ${HAS_RESULT} AND ${NOT_REFUNDED} ORDER BY b.created_at, b.id`,
    [userId, kind, userId, bonus.claimed_at])
    for (const bet of bets) {
      const extra = Math.max(0, Math.min(Number(bet.amount) - Number(bet.counted), WELCOME_TURNOVER - credited))
      if (!extra) continue
      await conn.query('UPDATE turnover_ledger SET counted = counted + ? WHERE id = ? AND reversed = 0', [extra, bet.id])
      credited += extra
    }
  }
  if (credited) await conn.query('UPDATE users SET turnover_done = turnover_done + ? WHERE user_id = ?', [credited, userId])
  const result={ required: current.required + WELCOME_TURNOVER, done: current.done + credited,
    remaining: Math.max(0, current.required + WELCOME_TURNOVER - current.done - credited) }
  await withdrawalWallet(conn,userId,result)
  return result
}

// Live betting needs only one legacy reconciliation. Later rounds update their
// own durable entries inside settlement, avoiding a scan of the player's full
// betting history on every click or payout.
export async function prepareUserTurnover(conn,userId) {
  const [[wallet]]=await conn.query('SELECT user_id FROM withdrawal_wallets WHERE user_id=?',[userId])
  if(wallet)return
  const [[legacy]]=await conn.query(`SELECT b.id FROM bonuses b
    LEFT JOIN welcome_turnover_requirements w ON w.user_id=b.user_id
    WHERE b.user_id=? AND b.bonus_type='register' AND b.status='claimed'
      AND b.amount>0 AND w.user_id IS NULL LIMIT 1`,[userId])
  if(legacy)await syncUserTurnover(conn,userId)
  else await withdrawalWallet(conn,userId)
}

export async function recordSettledTurnover(conn,userId,kind,betId,amount) {
  const [[u]]=await conn.query('SELECT turnover_required,turnover_done FROM users WHERE user_id=?',[userId])
  const counted=Math.max(0,Math.min(Number(amount),Number(u.turnover_required)-Number(u.turnover_done)))
  const [r]=await conn.query(`INSERT IGNORE INTO turnover_ledger(user_id,bet_type,bet_id,amount,counted,reversed,created_at)
    VALUES(?,?,?,?,?,0,NOW())`,[userId,kind,betId,amount,counted])
  if(r.affectedRows&&counted)await conn.query('UPDATE users SET turnover_done=turnover_done+? WHERE user_id=?',[counted,userId])
}

// pending bets on a drawing that is still waiting for its result (refunded drawings don't block)
export async function countUnsettledBets(conn, userId) {
  const [[{ cnt }]] = await conn.query(`
    SELECT COUNT(*) AS cnt FROM (
      SELECT b.id FROM requestone b JOIN drawing d ON d.id = b.play_id
       WHERE b.user_id = ? AND b.status = 'pending' AND ${NOT_REFUNDED}
      UNION ALL
      SELECT b.id FROM requesttwo b JOIN drawing d ON d.id = b.play_id
       WHERE b.user_id = ? AND b.status = 'pending' AND ${NOT_REFUNDED}
    ) t
  `, [userId, userId])
  return Number(cnt) || 0
}

// Keep the completed history as well as the outstanding requirement. Settled
// betting is capped at the requirement in force at settlement, so surplus can
// never pay for a future deposit. Retaining the history also makes a later
// refund reverse its original credit rather than an unrelated new deposit.
export function applyDepositToTurnover(required, done, amount) {
  required = Number(required) || 0
  done = Number(done) || 0
  return { required: required + Number(amount), done }
}

