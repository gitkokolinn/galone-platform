'use strict'
export async function youtubeCountdownStart(request, reply) {
  try {
    const result = await request.server.youtubeMonitor.start()
    return { success: true, ...result }
  } catch (err) {
    request.log.error(err)
    return reply.code(err.statusCode || 500).send({ detail: err.message })
  }
}

// POST /api/broadcast/youtube-countdown-end
// Stops the check. Does not change video_status.
export async function youtubeCountdownEnd(request) {
  return { success: true, ...request.server.youtubeMonitor.stop() }
}
