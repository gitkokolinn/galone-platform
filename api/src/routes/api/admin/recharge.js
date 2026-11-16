'use strict'

import { listRecharge, approveRecharge, rejectRecharge, recentSuccessfulRecharges, supervisorApproveRecharge } from '../../../controllers/api/admin/recharge.js'

export default async function adminRechargeRoutes(fastify) {
  fastify.route({
    method: 'GET',
    url: '/admin/recharge',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => {
      return listRecharge(request, reply)
    }
  })

  fastify.route({
    method: 'GET',
    url: '/admin/successRecharges',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => {
      console.log("handler is called used for Success Recharges")
      return recentSuccessfulRecharges(request, reply)
    }
  })

  fastify.route({
    method: 'POST',
    url: '/admin/recharge/:id/approve',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => {
      return approveRecharge(request, reply)
    }
  })

  fastify.route({
    method: 'POST',
    url: '/admin/recharge/:id/reject',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => {
      return rejectRecharge(request, reply)
    }
  })

  // over-limit amount edits need a super_admin
  fastify.route({
    method: 'POST',
    url: '/admin/recharge/:id/supervisor-approve',
    schema: {},
    preHandler: [fastify.authenticateAdmin, fastify.requireSuperAdmin],
    handler: async (request, reply) => supervisorApproveRecharge(request, reply)
  })
}

