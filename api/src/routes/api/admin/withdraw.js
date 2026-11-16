'use strict'

import {
  listWithdraw, approveWithdraw, rejectWithdraw,
  listCommissionWithdraw, approveCommissionWithdraw, rejectCommissionWithdraw,
  recentSuccessfulWithdraws
} from '../../../controllers/api/admin/withdraw.js'

export default async function adminWithdrawRoutes(fastify) {
  fastify.route({
    method: 'GET',
    url: '/admin/withdraw',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => {
      return listWithdraw(request, reply)
    }
  })

  fastify.route({
      method: 'GET',
      url: '/admin/successWithdraws' ,
      schema: {},
      preHandler: fastify.authenticateAdmin,
      handler: async (request, reply) => {
        return recentSuccessfulWithdraws(request, reply)
      }
    })

  fastify.route({
    method: 'POST',
    url: '/admin/withdraw/:id/approve',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => {
      return approveWithdraw(request, reply)
    }
  })

  fastify.route({
    method: 'POST',
    url: '/admin/withdraw/:id/reject',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => {
      return rejectWithdraw(request, reply)
    }
  })

  fastify.route({
    method: 'GET',
    url: '/admin/withdraw/commission',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => {
      return listCommissionWithdraw(request, reply)
    }
  })

  fastify.route({
    method: 'POST',
    url: '/admin/withdraw/commission/:id/approve',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => {
      return approveCommissionWithdraw(request, reply)
    }
  })

  fastify.route({
    method: 'POST',
    url: '/admin/withdraw/commission/:id/reject',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => {
      return rejectCommissionWithdraw(request, reply)
    }
  })
}

