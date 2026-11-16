'use strict'

import {
  listUsers, getUserDetail, updateUser, deleteUser,
  freezeUser, unfreezeUser, forceLogout, adjustBalance,
  sendBonus, sendNotification
} from '../../../controllers/api/admin/users.js'

export default async function adminUserRoutes(fastify) {
  fastify.route({
    method: 'GET',
    url: '/admin/users',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => {
      return listUsers(request, reply)
    }
  })

  fastify.route({
    method: 'GET',
    url: '/admin/users/:id',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => {
      return getUserDetail(request, reply)
    }
  })

  fastify.route({
    method: 'PATCH',
    url: '/admin/users/:id',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => {
      return updateUser(request, reply)
    }
  })

  fastify.route({
    method: 'DELETE',
    url: '/admin/users/:id',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => {
      return deleteUser(request, reply)
    }
  })

  fastify.route({
    method: 'POST',
    url: '/admin/users/:id/freeze',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => {
      return freezeUser(request, reply)
    }
  })

  fastify.route({
    method: 'POST',
    url: '/admin/users/:id/unfreeze',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => {
      return unfreezeUser(request, reply)
    }
  })

  fastify.route({
    method: 'POST',
    url: '/admin/users/:id/force-logout',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => {
      return forceLogout(request, reply)
    }
  })

  fastify.route({
    method: 'POST',
    url: '/admin/users/:id/adjust-balance',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => {
      return adjustBalance(request, reply)
    }
  })

  fastify.route({
    method: 'POST',
    url: '/admin/users/:id/bonus',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => {
      return sendBonus(request, reply)
    }
  })

  fastify.route({
    method: 'POST',
    url: '/admin/users/:id/notification',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => {
      return sendNotification(request, reply)
    }
  })
}

