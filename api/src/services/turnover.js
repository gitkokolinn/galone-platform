'use strict'
// 1× Turnover (Task 05).
//   users.turnover_required = outstanding requirement  (+deposit amount on every successful deposit)
//   users.turnover_done     = how much of it has been wagered
// Only SETTLED, non-refunded bets count (status 'true'/'false' on a drawing that has its result).
// Bets that were counted and are LATER refunded/cancelled are taken back out.
// turnover_ledger remembers, per bet, exactly how much it counted, so nothing is counted twice and a
// refund subtracts exactly what the bet had added. Surplus wagering never carries over to a new deposit.

const NOT_REFUNDED = `NOT (d.resultOne = 'refund' OR d.resultTwo = 'refund' OR d.resultThree = 'refund')`
const HAS_RESULT = `d.resultOne <> 'none' AND d.resultTwo <> 'none' AND d.resultThree <> 'none'`

// Must run on a connection that already holds the users row lock (SELECT … FOR UPDATE) when called inside a transaction.
export async function syncUserTurnover(conn, userId) {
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

// a new successful deposit adds its amount to the requirement
// (if the previous requirement was already fully met we start a fresh one, so old wagering is never reused)
export function applyDepositToTurnover(required, done, amount) {
  required = Number(required) || 0
  done = Number(done) || 0
  if (done >= required) return { required: Number(amount), done: 0 }
  return { required: required + Number(amount), done }
}

