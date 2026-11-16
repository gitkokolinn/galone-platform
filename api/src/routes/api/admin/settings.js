'use strict'

import { getSettings, updateSettings } from '../../../controllers/api/admin/settings.js'

export default async function adminSettingsRoutes(fastify) {
  fastify.route({
    method: 'GET',
    url: '/admin/settings',
    schema: {},
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => {
      return getSettings(request, reply)
    }
  })

  fastify.route({
    method: 'PATCH',
    url: '/admin/settings',
    schema: {},
    preHandler: [fastify.authenticateAdmin, fastify.requireSuperAdmin],
    handler: async (request, reply) => {
      return updateSettings(request, reply)
    }
  })
}

