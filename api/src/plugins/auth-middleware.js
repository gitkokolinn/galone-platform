export default async function authMiddleware(fastify, opts) {
  fastify.addHook('preHandler', async (request, reply) => {
    const token = request.headers['x-admin-token']
    if (token !== fastify.config.ADMIN_TOKEN) {
      return reply.code(401).send({ error: 'Unauthorized' })
    }
  })
}
