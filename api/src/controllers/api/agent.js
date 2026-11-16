'use strict'

export default async function getAgentNetwork(request, reply) {
  const fastify = request.server
  const { user_id } = request.params
  if (!fastify.requireSelf(request, reply, user_id)) return

  const [inviterRows] = await fastify.mysql.query(`
    SELECT u2.user_id, u2.username, u2.is_agent, u2.inviter_id
    FROM users u1 JOIN users u2 ON u1.inviter_id = u2.user_id WHERE u1.user_id = ?
  `, [user_id])
  let inviterInfo = null
  if (inviterRows[0]) {
    const inv = inviterRows[0]
    inviterInfo = { user_id: inv.user_id, username: inv.username, is_agent: Boolean(inv.is_agent) }
    if (inv.inviter_id) {
      const [[secondInv]] = await fastify.mysql.query(
        'SELECT user_id, username, is_agent FROM users WHERE user_id = ?', [inv.inviter_id]
      )
      if (secondInv) {
        inviterInfo.second_inviter = { user_id: secondInv.user_id, username: secondInv.username, is_agent: Boolean(secondInv.is_agent) }
      }
    }
  }

  const [directRows] = await fastify.mysql.query(
    'SELECT user_id, username, balance FROM users WHERE inviter_id = ? ORDER BY created_at DESC', [user_id]
  )
  const [secondRows] = await fastify.mysql.query(
    'SELECT user_id, username, balance, inviter_id FROM users WHERE second_inviter_id = ? ORDER BY created_at DESC', [user_id]
  )

  async function getBetSinceLastCommission(uid) {
    const [[lastComm]] = await fastify.mysql.query(`
      SELECT created_at FROM transactions WHERE user_id = ? AND type = 'commission_withdraw'
      ORDER BY created_at DESC LIMIT 1
    `, [uid])
    const since = lastComm ? lastComm.created_at : null

    let betRow
    if (since) {
      [[betRow]] = await fastify.mysql.query(`
        SELECT COALESCE(SUM(amount), 0) AS v FROM (
          SELECT amount FROM requestone WHERE user_id = ? AND created_at > ?
          UNION ALL
          SELECT amount FROM requesttwo WHERE user_id = ? AND created_at > ?
        ) t
      `, [uid, since, uid, since])
    } else {
      [[betRow]] = await fastify.mysql.query(`
        SELECT COALESCE(SUM(amount), 0) AS v FROM (
          SELECT amount FROM requestone WHERE user_id = ?
          UNION ALL
          SELECT amount FROM requesttwo WHERE user_id = ?
        ) t
      `, [uid, uid])
    }
    return [Number(betRow.v), since ? since.toISOString() : null]
  }

  const directList = []
  for (const r of directRows) {
    const [betAmount, since] = await getBetSinceLastCommission(r.user_id)
    directList.push({
      user_id: r.user_id, username: r.username, balance: Number(r.balance) || 0,
      bet_since_last_commission: betAmount, last_commission_withdraw_at: since
    })
  }

  const secondList = []
  for (const r of secondRows) {
    const [betAmount, since] = await getBetSinceLastCommission(r.user_id)
    const [[invNameRow]] = await fastify.mysql.query('SELECT username FROM users WHERE user_id = ?', [r.inviter_id])
    secondList.push({
      user_id: r.user_id, username: r.username, balance: Number(r.balance) || 0,
      inviter_username: invNameRow ? invNameRow.username : null,
      bet_since_last_commission: betAmount, last_commission_withdraw_at: since
    })
  }

  return {
    inviter: inviterInfo, direct_invites: directList, second_invites: secondList,
    direct_count: directList.length, second_count: secondList.length
  }
}

