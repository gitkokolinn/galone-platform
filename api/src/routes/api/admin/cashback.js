'use strict'

import { listCashback, markCashbackPaid } from '../../../controllers/api/admin/cashback.js'

export default async function adminCashbackRoutes(fastify) {
  fastify.route({
    method: 'GET',
    url: '/admin/cashback',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => {
      return listCashback(request, reply)
    }
  })

  fastify.route({
    method: 'POST',
    url: '/admin/cashback/:id/mark-paid',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => {
      return markCashbackPaid(request, reply)
    }
  })
}

