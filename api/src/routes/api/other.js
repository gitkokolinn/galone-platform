import {BETTING_SECONDS} from '../../services/roundLifecycle.js'
import { getResultDelay, drawWaitSnapshot } from '../../plugins/broadcast-helpers.js'

export default async function OtherApiFunctions(fastify, opts) {

  // GET /api/result-delay — current "result is late" banner, or { active: false }.
  // For page load; live changes arrive over WS as result_delayed / result_delay_cleared.
  fastify.get('/result-delay', async () => {
    const d = getResultDelay()
    return d ? { active: true, ...d } : { active: false }
  })

  // GET /api/draw-wait — current waiting flag state { drawing_id, closed_at, phase, elapsed_sec } or { active: false }
  fastify.get('/draw-wait', async () => {
    const w = drawWaitSnapshot()
    return w ? { active: true, ...w } : { active: false }
  })

  fastify.get('/time', async (request, reply) => {
    const pool = fastify.mysql

    try {
      console.log('Time is called')
      const conn = await pool.getConnection()
      try {
        const [drawings] = await conn.query(
          `SELECT id, created_at, status, betting_deadline_at FROM drawing ORDER BY id DESC LIMIT 1`
        )

        if (!drawings.length) {
          return reply.send({ 
            remaining_sec: 0, 
            message: "No active drawing" 
          })
        }

        const drawing = drawings[0]
        
        if (drawing.status !== 'active') {
          return reply.send({ 
            remaining_sec: 0, 
            message: "No active drawing" 
          })
        }

        const drawingId = drawing.id
        let createdAt = drawing.created_at
        
        // Handle timezone - MySQL returns Date object
        if (!(createdAt instanceof Date)) {
          createdAt = new Date(createdAt)
        }

        const durationSec = BETTING_SECONDS
        const now = new Date()
        const elapsedSec = (now - createdAt) / 1000
        const remainingSec = Math.max(0, drawing.betting_deadline_at ? (new Date(drawing.betting_deadline_at)-now)/1000 : durationSec - elapsedSec)

        return reply.send({
          remaining_sec: Math.floor(remainingSec),
          drawing_id: drawingId,
          created_at: createdAt.toISOString(),
          status: drawing.status,
          elapsed_sec: Math.floor(elapsedSec),
          duration_sec: durationSec
        })

      } finally {
        conn.release()
      }
    } catch (err) {
      fastify.log.error('Time check error:', err)
      return reply.status(500).send({ 
        remaining_sec: 0, 
        message: "Server error" 
      })
    }
  })
}
