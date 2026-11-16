'use strict'
import fp from 'fastify-plugin'
import { announcementsTick } from '../services/announcements.js'

export default fp(async function announcements(fastify) {
  let busy = false
  const timer = setInterval(async () => {
    if (busy) return
    busy = true
    try { await announcementsTick(fastify) } catch (e) { fastify.log.error(e, 'announcements tick failed') } finally { busy = false }
  }, 10_000)
  timer.unref?.()
  fastify.addHook('onClose', async () => clearInterval(timer))
})

