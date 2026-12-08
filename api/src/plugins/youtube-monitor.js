'use strict'
import fp from 'fastify-plugin'
import {setTestingStream} from '../services/streamControl.js'
import { tgSend, CHATS } from '../services/telegram.js'
import { STAFF } from '../services/staffTexts.js'

const POLL_MS = Number(process.env.YT_POLL_MS) || 30_000
const MISS_LIMIT = 2 // consecutive "not live" checks before pausing (avoids false alarms)

const REASONS = {
  upcoming: 'The stream has not started yet',
  ended: 'The stream has ended or the feed dropped',
  not_a_stream: 'settings.video is a regular video, not a live stream',
  not_found: 'The video is private, deleted or the ID is wrong',
  live: 'The stream is live again'
}

// settings.video may be a bare ID, watch?v=, youtu.be/, /embed/, /live/ or /shorts/ link
export function parseVideoId(value) {
  const raw = String(value || '').trim()
  if (/^[\w-]{11}$/.test(raw)) return raw
  try {
    const url = new URL(raw)
    const host = url.hostname.replace(/^(www|m)\./, '')
    if (host === 'youtu.be') return url.pathname.slice(1).split('/')[0] || null
    if (host.endsWith('youtube.com') || host === 'youtube-nocookie.com') {
      const v = url.searchParams.get('v')
      if (v) return v
      const m = url.pathname.match(/^\/(?:embed|live|shorts|v)\/([\w-]{11})/)
      // /embed/live_stream?channel=... is a channel link, not a video ID (can't be checked by ID)
      if (m && m[1] !== 'live_stream') return m[1]
    }
  } catch { /* not a URL */ }
  return null
}

// 'live' | 'upcoming' | 'ended' | 'not_a_stream' | 'not_found'. Throws if the API call itself fails.
export async function getLiveState(videoId) {
  const url = new URL('https://www.googleapis.com/youtube/v3/videos')
  url.search = new URLSearchParams({
    part: 'snippet,liveStreamingDetails',
    id: videoId,
    key: process.env.YT_API_KEY
  }).toString()

  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) })
  if (!res.ok) throw new Error(`YouTube API responded ${res.status}`)

  const video = (await res.json()).items?.[0]
  if (!video) return 'not_found'

  const state = video.snippet?.liveBroadcastContent
  if (state === 'live') return 'live'
  if (state === 'upcoming') return 'upcoming'
  return video.liveStreamingDetails ? 'ended' : 'not_a_stream'
}

function httpError(statusCode, message) {
  return Object.assign(new Error(message), { statusCode })
}

export default fp(async function youtubeMonitor(fastify) {
  let timer = null
  let active = false
  let generation = 0 // bumped on stop/start so an in-flight check from an old run is ignored
  let current = null 

  async function readVideoSetting() {
    const [[row]] = await fastify.mysql.query('SELECT video FROM settings LIMIT 1')
    return row ? row.video : null
  }

  // same effect as POST /videoStatus: persist + push { type: 'video_status' } to every socket
  async function setVideoStatus(status, expectedVideo) {
    await setTestingStream(fastify,{status,expectedVideo,actor:'youtube-monitor',skipUnchanged:true,publish:false})
    const payload = JSON.stringify({ type: 'video_status', status, timestamp: new Date().toISOString() })
    let sent = 0
    for (const client of fastify.websocketServer.clients) {
      if (client.readyState !== 1) continue
      try { client.send(payload); sent++ } catch (err) { fastify.log.error(err, 'video_status send failed') }
    }
    return sent
  }

  // Task 18: staff Telegram alert. Goes to the staff round group (TG_STAFF_ROUND_CHAT_ID) and the admin chat (TG_ADMIN_CHAT_ID) if set.
  async function notifyTelegram(text) {
    const chats = [...new Set([CHATS.STAFF_ROUND, CHATS.ADMIN].filter(Boolean).map(String))]
    for (const chat of chats) await tgSend(chat, text)
  }

  async function announce(status, liveState, { alertAdmin, expectedVideo }) {
    const clients = await setVideoStatus(status, expectedVideo)
    fastify.log.info({ status, liveState, clients }, 'YouTube monitor changed video status')
    if (!alertAdmin) return

    const reason = REASONS[liveState] || liveState
    // website: lets the Player area show the "live ended" text without a refresh (the Game Status area is NOT touched)
    fastify.broadcastToAll({ type: 'live_state', live_ended: status === 'pause', live_state: liveState, timestamp: new Date().toISOString() })
    fastify.broadcastToAdmins('stream_alert', {
      status, // 'pause' | 'resume'
      live_state: liveState,
      video_id: current?.videoId,
      message: status === 'pause' ? `Live stream is OFFLINE. ${reason}.` : 'Live stream is back online.'
    })
    await notifyTelegram(status === 'pause' ? STAFF.liveEnded : STAFF.liveBack)
  }

  async function tick(run) {
    try {
      // re-read every tick so a stream link changed via /change-stream is picked up
      const configuredVideo = await readVideoSetting()
      const videoId = parseVideoId(configuredVideo)
      if (run !== generation) return
      if (!videoId) {
        fastify.log.warn('YouTube monitor: no valid video ID in settings.video')
        return
      }
      if (videoId !== current.videoId) current = { videoId, isLive: null, misses: 0, lastState: null }

      const liveState = await getLiveState(videoId)
      if (run !== generation || await readVideoSetting() !== configuredVideo) return
      current.lastState = liveState

      if (liveState === 'live') {
        current.misses = 0
        if (current.isLive !== true) {
          const wasDown = current.isLive === false
          current.isLive = true
          await announce('resume', liveState, { alertAdmin: wasDown, expectedVideo:configuredVideo }) // first check after start is not news
        }
      } else if (++current.misses >= MISS_LIMIT) {
        if (current.isLive !== false) {
          current.isLive = false
          await announce('pause', liveState, { alertAdmin: true, expectedVideo:configuredVideo }) // first time: also alert the admin
        } else {
          await setVideoStatus('pause',configuredVideo) // still down: repeat to users every check (no admin alert)
        }
      }
    } catch (err) {
      // YouTube/network/DB hiccup: say nothing to users, it says nothing about the stream itself
      fastify.log.error(err, 'YouTube monitor check failed (not counted as offline)')
    }
  }

  function schedule(run) {
    if (!active || run !== generation) return
    timer = setTimeout(async () => {
      await tick(run)
      schedule(run)
    }, POLL_MS)
    timer.unref?.()
  }

  function stop() {
    active = false
    generation++
    clearTimeout(timer)
    timer = null
    return { monitoring: false }
  }

  async function start() {
    if (!process.env.YT_API_KEY) throw httpError(500, 'YT_API_KEY is not configured on the server')

    const video = await readVideoSetting()
    const videoId = parseVideoId(video)
    if (!videoId) throw httpError(400, `No YouTube video ID found in settings.video (${JSON.stringify(video)})`)

    stop() // calling start twice just restarts cleanly
    active = true
    const run = generation
    current = { videoId, isLive: null, misses: 0, lastState: null }

    await tick(run) // first check right away, then every POLL_MS
    schedule(run)

    return {
      monitoring: true,
      video_id: videoId,
      interval_seconds: POLL_MS / 1000,
      live_state: current.lastState
    }
  }

  function status() {
    return { monitoring: active, ...(current || {}) }
  }

  fastify.decorate('youtubeMonitor', { start, stop, status, setVideoStatus })
  // optional: start checking (every 30 s) as soon as the server boots, instead of waiting for the bot to call /youtube-countdown-start
  if (String(process.env.YT_AUTOSTART || 'off').toLowerCase() === 'on') {
    fastify.addHook('onReady', async () => { try { await start() } catch (e) { fastify.log.warn(e.message) } })
  }
  fastify.addHook('onClose', async () => { stop() })
})
