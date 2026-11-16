export default async function (fastify, opts) {
  fastify.get('/', async (request, reply) => {
    const [rows] = await fastify.mysql.query('SELECT * FROM bookings')
    return rows
  })

  fastify.post('/', async (request, reply) => {
    const { chatId, serviceId } = request.body
// haha
    if (!chatId || !serviceId) {
      return reply.code(400).send({ error: 'chatId and serviceId  is are required' })
    }

    const [result] = await fastify.mysql.query(
      'INSERT INTO bookings (chat_id, service_id) VALUES (?, ?)',
      [chatId, serviceId]
    )

    return { success: true, bookingId: result.insertId }
  })
}
