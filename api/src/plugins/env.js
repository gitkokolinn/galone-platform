import fp from 'fastify-plugin'
import fastifyEnv from '@fastify/env'

const schema = {
  type: 'object',
  required: ['DB_HOST', 'DB_USER', 'DB_NAME', 'ADMIN_TOKEN'],
  properties: {
    DB_PORT: { type: 'number', default: 3306 },
    DB_HOST: { type: 'string' },
    DB_USER: { type: 'string' },
    DB_PASSWORD: { type: 'string', default: '' },
    DB_NAME: { type: 'string' },
    ADMIN_TOKEN: { type: 'string' },
    PORT: { type: 'number', default: 4000 }
  }
}

export default fp(async function (fastify, opts) {
  fastify.register(fastifyEnv, { schema, dotenv: true })
})
