'use strict'
import * as bot from '../../controllers/internal/bot.js'

// Everything under /api/internal needs the header  x-bot-key: <BOT_API_KEY>
export default async function internalRoutes(fastify) {
  fastify.addHook('preHandler', bot.botAuth)

  fastify.get('/requests/lookup', bot.lookupRequest)
  fastify.get('/user/:id/history', bot.userHistory)

  fastify.post('/deposit/:id/approve', bot.depositApprove)
  fastify.post('/deposit/:id/edit', bot.depositEdit)
  fastify.post('/deposit/:id/supervisor-approve', bot.depositSupervisorApprove)
  fastify.post('/deposit/:id/cancel', bot.depositCancel)

  fastify.post('/withdraw/:id/claim', bot.withdrawClaim)
  fastify.post('/withdraw/:id/release-claim', bot.withdrawReleaseClaim)
  fastify.post('/withdraw/:id/verify-amount', bot.withdrawVerifyAmount)
  fastify.post('/withdraw/:id/complete', bot.withdrawComplete)
  fastify.post('/withdraw/:id/reject-prepare', bot.withdrawRejectPrepare)
  fastify.post('/withdraw/:id/cancel', bot.withdrawCancel)

  fastify.get('/payment/status', bot.paymentStatus)
  fastify.post('/payment/:mode', bot.paymentSet) // on | off | auto

  fastify.post('/risk/alert', bot.riskAlert)
  fastify.post('/risk/:id/review', bot.riskReview)
}

