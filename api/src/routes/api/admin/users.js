'use strict'

import {
  listUsers, getUserDetail, updateUser, deleteUser,
  freezeUser, unfreezeUser, forceLogout, adjustBalance,
  sendBonus, sendNotification,changeAccountReview
} from '../../../controllers/api/admin/users.js'

export default async function adminUserRoutes(fastify) {
  const manualActionSchema = {
    body: {type:'object',additionalProperties:false,properties:{
      amount:{anyOf:[{type:'number'},{type:'string',maxLength:40}]},
      reason:{type:'string',maxLength:1000},
      client_request_id:{type:'string',maxLength:64}
    }}
  }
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

  fastify.post('/admin/users/:id/account-review',{preHandler:fastify.authenticateAdmin,schema:{body:{type:'object',additionalProperties:false,required:['restricted','reason','expected_version','client_request_id'],properties:{restricted:{type:'boolean'},reason:{type:'string',minLength:1,maxLength:1000},expected_version:{type:'integer',minimum:0},client_request_id:{type:'string',maxLength:64}}}}},changeAccountReview)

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
    schema: manualActionSchema,
    preHandler: fastify.authenticateAdmin,
    handler: async (request, reply) => {
      return adjustBalance(request, reply)
    }
  })

  fastify.route({
    method: 'POST',
    url: '/admin/users/:id/bonus',
    schema: manualActionSchema,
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

