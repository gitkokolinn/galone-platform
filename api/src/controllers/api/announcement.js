'use strict'
import { livePayload, getActiveTicker, tickerRender } from '../../services/announcements.js'
import { getTranslation, tBoth } from '../../plugins/translations.js'

// GET /live-display — what the Player area shows: the YouTube player, or the custom announcement card.
// `live_ended` (video_status = pause) → show the "live stopped" text IN THE PLAYER AREA (separate from Game Status).
export async function getLiveDisplay(request) {
  const p = await livePayload(request.server)
  return { ...p, live_ended: p.video_status === 'pause', live_ended_text: tBoth('live_ended_text') }
}

// GET /ticker — the single active scrolling message, or { active:false } (the bar must then be hidden)
export async function getTicker(request) {
  return tickerRender(await getActiveTicker(request.server))
}

// GET /payment/status — deposit/withdraw availability for the website
export async function getPaymentStatus(request) {
  const s = await request.server.paymentState()
  const lang = request.currentUser?.language === 'my' ? 'my' : 'ch'
  return {
    open: s.open, mode: s.mode, myanmar_time: s.myanmar_time, schedule: s.schedule,
    reason:s.reason,next_open_at:s.next_open_at,closes_at:s.closes_at,
    message: s.open ? null : getTranslation(lang, 'payment_closed'),
    messages: s.open ? null : tBoth('payment_closed')
  }
}

