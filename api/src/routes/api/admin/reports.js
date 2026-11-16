'use strict'

import { getSummary, getDaily, exportCsv, getReportByDate } from '../../../controllers/api/admin/reports.js'

export default async function adminReportsRoutes(fastify) {
  fastify.route({
    method: 'GET',
    url: '/admin/reports/summary',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => {
      return getSummary(request, reply)
    }
  })

  fastify.route({
    method: 'GET',
    url: '/admin/reports/daily',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => {
      return getDaily(request, reply)
    }
  })

  fastify.route({
    method: 'GET',
    url: '/admin/reports/export',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => {
      return exportCsv(request, reply)
    }
  })

  // frontend date form -> report. GET (?date= or ?start=&end=) or POST ({ date } / { start, end })
  for (const method of ['GET', 'POST']) {
    fastify.route({
      method,
      url: '/admin/reports/by-date',
      schema: {},
      preHandler: fastify.authenticateAdmin,
      handler: async (request, reply) => {
        return getReportByDate(request, reply)
      }
    })
  }
}

