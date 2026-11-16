'use strict'
import { getLiveDisplay, getTicker, getPaymentStatus } from '../../controllers/api/announcement.js'
import { getVip } from '../../controllers/api/vip.js'
import { getCashback, claimAllCashback } from '../../controllers/api/cashback.js'
import { getPushPrompt, answerPushPrompt, claimPushPrompt } from '../../controllers/api/pushPrompt.js'

// public + user routes for the new features
export default async function newFeatureRoutes(fastify) {
  fastify.get('/live-display', getLiveDisplay)           // Player area: youtube | custom announcement
  fastify.get('/ticker', getTicker)                      // scrolling bar
  fastify.get('/payment/status', { preHandler: [fastify.optionalAuthenticate] }, getPaymentStatus)

  fastify.get('/vip/:user_id', { preHandler: [fastify.authenticate] }, getVip)
  fastify.get('/cashback/:user_id', { preHandler: [fastify.authenticate] }, getCashback)
  fastify.post('/cashback/claim-all', { preHandler: [fastify.authenticate] }, claimAllCashback)

  fastify.post('/push/prompt/claim', {preHandler:[fastify.authenticate]}, claimPushPrompt)
  fastify.get('/push/prompt', { preHandler: [fastify.authenticate] }, getPushPrompt)
  fastify.post('/push/prompt', { preHandler: [fastify.authenticate] }, answerPushPrompt)
}

