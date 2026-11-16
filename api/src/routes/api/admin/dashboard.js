'use strict'

import { getDashboardSnapshot } from '../../../controllers/api/admin/dashboard.js'

export default async function adminDashboardRoutes(fastify) {
  const dashboardOpts = {
    method: 'GET',
    url: '/admin/dashboard',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => {
      return getDashboardSnapshot(request, reply)
    }
  }
  fastify.route(dashboardOpts)
}

