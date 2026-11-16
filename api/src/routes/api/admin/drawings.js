'use strict'

import { listDrawings, getDrawing, listDrawingBets } from '../../../controllers/api/admin/drawings.js'

export default async function adminDrawingsRoutes(fastify) {
  fastify.route({
    method: 'GET',
    url: '/admin/drawings',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => listDrawings(request, reply)
  })

  fastify.route({
    method: 'GET',
    url: '/admin/drawings/:id',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => getDrawing(request, reply)
  })

  fastify.route({
    method: 'GET',
    url: '/admin/drawings/:id/bets',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => listDrawingBets(request, reply)
  })
}

