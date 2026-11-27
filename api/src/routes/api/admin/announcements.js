'use strict'
import * as a from '../../../controllers/api/admin/announcements.js'
import {tickerOperation} from '../../../services/adminTicker.js'

export default async function adminAnnouncementRoutes(fastify) {
  const pre = { preHandler: fastify.authenticateAdmin }
  // live area
  fastify.get('/admin/live-display', pre, a.getLiveAdmin)
  fastify.post('/admin/live-display/preview', pre, a.previewLive)
  fastify.post('/admin/live-display/publish', pre, a.publishLiveAdmin)
  fastify.post('/admin/live-display/restore', pre, a.restoreLiveAdmin)
  fastify.post('/admin/live-display/cancel-auto-restore', pre, a.cancelAutoRestoreAdmin)
  // ticker
  fastify.get('/admin/ticker', pre, a.listTicker)
  fastify.get('/admin/ticker/by-key/:key',pre,req=>tickerOperation(fastify,req.currentAdmin.admin_id,req.params.key))
  fastify.post('/admin/ticker/preview', pre, a.previewTicker)
  fastify.post('/admin/ticker', pre, a.createTicker)
  fastify.patch('/admin/ticker/:id', pre, a.updateTicker)
  fastify.delete('/admin/ticker/:id', pre, a.deleteTicker)
  fastify.post('/admin/ticker/:id/publish', pre, a.publishTicker)
  fastify.post('/admin/ticker/:id/cancel', pre, a.cancelTicker)
  fastify.post('/admin/ticker/:id/:state(enable|disable)', pre, a.toggleTicker)
  // payment service
  fastify.get('/admin/payment', pre, a.getPaymentAdmin)
  fastify.post('/admin/payment', pre, a.setPaymentAdmin)
}

