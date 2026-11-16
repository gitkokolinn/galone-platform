import fp from 'fastify-plugin'
import { getPool } from '../lib/db.js'  // 👈 .js extension မဖြစ်မနေ ထည့်ရမယ်

export default fp(async function (fastify, opts) {
  const pool = getPool(fastify.config)
  await pool.query('SELECT 1')
  fastify.log.info('MySQL connected')

  fastify.decorate('mysql', pool)

  fastify.addHook('onClose', async () => {
    await pool.end()
  })
})
