'use strict'
import fp from 'fastify-plugin'
import websocket from '@fastify/websocket'

export default fp(async function (fastify, opts) {
  fastify.register(websocket)
})
