'use strict'

import { listAdmins, createAdmin, updateAdmin, deleteAdmin } from '../../../controllers/api/admin/admins.js'

export default async function adminAdminsRoutes(fastify) {
  fastify.route({
    method: 'GET',
    url: '/admin/admins',
    schema: {},
    preHandler: [fastify.authenticateAdmin, fastify.requireSuperAdmin],
    handler: async (request, reply) => {
      return listAdmins(request, reply)
    }
  })

  fastify.route({
    method: 'POST',
    url: '/admin/admins',
    schema: {},
    preHandler: [fastify.authenticateAdmin, fastify.requireSuperAdmin],
    handler: async (request, reply) => {
      return createAdmin(request, reply)
    }
  })

  fastify.route({
    method: 'PATCH',
    url: '/admin/admins/:id',
    schema: {},
    preHandler: [fastify.authenticateAdmin, fastify.requireSuperAdmin],
    handler: async (request, reply) => {
      return updateAdmin(request, reply)
    }
  })

  fastify.route({
    method: 'DELETE',
    url: '/admin/admins/:id',
    schema: {},
    preHandler: [fastify.authenticateAdmin, fastify.requireSuperAdmin],
    handler: async (request, reply) => {
      return deleteAdmin(request, reply)
    }
  })
}

