'use strict'

import { listFraud, resolveFraud, freezeUserFromFraud } from '../../../controllers/api/admin/fraud.js'

export default async function adminFraudRoutes(fastify) {
  fastify.route({
    method: 'GET',
    url: '/admin/fraud',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => {
      return listFraud(request, reply)
    }
  })

  fastify.route({
    method: 'POST',
    url: '/admin/fraud/:id/resolve',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => {
      return resolveFraud(request, reply)
    }
  })

  fastify.route({
    method: 'POST',
    url: '/admin/fraud/:id/freeze-user',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => {
      return freezeUserFromFraud(request, reply)
    }
  })
}

