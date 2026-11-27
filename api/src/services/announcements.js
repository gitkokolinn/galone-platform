'use strict'
// Live-area announcement (Task 13) + scrolling ticker (Task 14).
// Both are DISPLAY-ONLY: they never open/close the game or the payment service.
import { dateToDbStr, dbStrToDate, mmtDateTimeParts, formatMmt } from '../lib/time.js'
import { parseVideoId, getLiveState } from '../plugins/youtube-monitor.js'

const iso = v => { const d = dbStrToDate(v); return d ? d.toISOString() : null }

// ── placeholders ───────────────────────────────────────────────────────
const PLACEHOLDER_RE = /\[(?:နေ့ရက်|အချိန်|日期|时间)\]|\{(?:date|time)\}/
export function hasPlaceholders(text) { return PLACEHOLDER_RE.test(text || '') }
export function fillPlaceholders(text, reopeningAt) {
  if (!text) return text
  if (!reopeningAt) return text
  const { date, time } = mmtDateTimeParts(reopeningAt)
  return text.replace(/\[နေ့ရက်\]|\[日期\]|\{date\}/g, date).replace(/\[အချိန်\]|\[时间\]|\{time\}/g, time)
}

// Sample texts from the approved list (for the admin "presets" dropdown)
export const LIVE_PRESETS = [
  { key: 'closed_day', title_my: 'ယနေ့ Game ပိတ်ထားပါသည်',
    message_my: 'ဂလုံးဂလုံး Game ကို ယနေ့ ခေတ္တပိတ်ထားပါတယ်။ [နေ့ရက်]၊ [အချိန်] မှာ ပြန်ဖွင့်ပါမယ်။ အားပေးမှုအတွက် ကျေးဇူးတင်ပါတယ်။',
    title_zh: '今日游戏暂停开放', message_zh: 'ဂလုံးဂလုံး 游戏今日暂停开放，将于 [日期] [时间] 恢复。感谢您的理解与支持。', needs_reopening: true },
  { key: 'maintenance', title_my: 'စနစ်ပြုပြင်နေပါသည်',
    message_my: 'ဝန်ဆောင်မှု ပိုကောင်းစေဖို့ စနစ်ကို ခေတ္တပြုပြင်နေပါတယ်။ ပြန်ဖွင့်မယ့်အချိန်ကို ထပ်မံအသိပေးပါမယ်။',
    title_zh: '系统维护中', message_zh: '为了提供更好的服务，系统正在临时维护。恢复时间将另行通知。', needs_reopening: false },
  { key: 'live_paused', title_my: 'Live ထုတ်လွှင့်မှု ခေတ္တရပ်နားနေပါသည်',
    message_my: 'YouTube Live ကို ယာယီကြည့်ရှုမရသေးပါ။ ပြန်လည်ထုတ်လွှင့်နိုင်ချိန်မှာ ပြန်ပြပေးပါမယ်။',
    title_zh: '直播暂时停止', message_zh: 'YouTube 直播暂时无法观看，恢复直播后将自动显示。', needs_reopening: false }
]
export const TICKER_PRESETS = [
  { key: 'closed_day', text_my: '📢 အသိပေးချက် — ယနေ့ ဂလုံးဂလုံး Game ပိတ်ထားပါတယ်။ [နေ့ရက်]၊ [အချိန်] မှာ ပြန်ဖွင့်ပါမယ်။',
    text_zh: '📢 公告：ဂလုံးဂလုံး 游戏今日暂停开放，将于 [日期] [时间] 恢复。' },
  { key: 'reopen_changed', text_my: '📢 ဂလုံးဂလုံး Game ပြန်ဖွင့်မယ့်အချိန်ကို [နေ့ရက်]၊ [အချိန်] သို့ ပြောင်းလဲထားပါတယ်။',
    text_zh: '📢 ဂလုံးဂလုံး 游戏恢复时间已更改为 [日期] [时间]。' },
  { key: 'maintenance', text_my: '🔧 စနစ်ပြုပြင်နေတဲ့အတွက် ဝန်ဆောင်မှုအချို့ ခေတ္တရပ်နားနိုင်ပါတယ်။',
    text_zh: '🔧 系统维护中，部分服务可能暂时暂停。' }
]

// ── live-area ──────────────────────────────────────────────────────────
export async function getLiveRow(fastify) {
  const [[row]] = await fastify.mysql.query('SELECT * FROM live_display WHERE id = 1')
  return row || { mode: 'youtube' }
}

export function renderLive(row) {
  const reopening = dbStrToDate(row.reopening_at)
  const out = {
    mode: row.mode,
    announcement: null,
    auto_restore_at: iso(row.auto_restore_at),
    auto_restore_at_mmt: row.auto_restore_at ? formatMmt(dbStrToDate(row.auto_restore_at)) : null,
    published_at: iso(row.published_at)
  }
  if (row.mode === 'custom') {
    out.announcement = {
      title: { my: fillPlaceholders(row.title_my, reopening), zh: fillPlaceholders(row.title_zh, reopening) },
      message: { my: fillPlaceholders(row.message_my, reopening), zh: fillPlaceholders(row.message_zh, reopening) },
      reopening_at: reopening ? reopening.toISOString() : null,
      reopening_at_mmt: reopening ? formatMmt(reopening) : null
    }
  }
  return out
}

export async function livePayload(fastify) {
  const row = await getLiveRow(fastify)
  const [[s]] = await fastify.mysql.query('SELECT video, video_status FROM settings LIMIT 1')
  return { ...renderLive(row), video: s?.video || '', video_status: s?.video_status || 'pause' }
}

async function broadcastLive(fastify) {
  const payload = await livePayload(fastify)
  fastify.broadcastToAll({ type: 'live_display_changed', ...payload, timestamp: new Date().toISOString() })
  fastify.broadcastToAdmins('live_display_changed', payload)
  return payload
}

async function logLive(fastify, action, snapshot, actor) {
  await fastify.mysql.query('INSERT INTO live_display_history (action, snapshot, actor, created_at) VALUES (?, ?, ?, NOW())',
    [action, JSON.stringify(snapshot), String(actor || 'system').slice(0, 100)]).catch(() => {})
}

export function validateLiveInput(b) {
  const need = ['title_my', 'title_zh', 'message_my', 'message_zh']
  for (const k of need) if (!String(b[k] || '').trim()) return `${k} is required`
  const reopening = b.reopening_at
  const unresolved = need.some(k => hasPlaceholders(String(b[k])) ) && !reopening
  if (unresolved) return 'The text contains [နေ့ရက်]/[အချိန်] placeholders, so a reopening date/time is required'
  return null
}

export async function publishLive(fastify, b, actor) {
  await fastify.mysql.query(`
    UPDATE live_display SET mode = 'custom', title_my = ?, title_zh = ?, message_my = ?, message_zh = ?,
           reopening_at = ?, auto_restore_at = ?, published_by = ?, published_at = NOW(), updated_at = NOW() WHERE id = 1
  `, [b.title_my.trim(), b.title_zh.trim(), b.message_my.trim(), b.message_zh.trim(),
      b.reopening ? dateToDbStr(b.reopening) : null, b.auto_restore ? dateToDbStr(b.auto_restore) : null, String(actor).slice(0, 100)])
  await logLive(fastify, 'publish', b, actor)
  return broadcastLive(fastify)
}

// Manual restore also CANCELS any pending auto-restore schedule.
export async function restoreLive(fastify, actor, action = 'restore') {
  await fastify.mysql.query(`UPDATE live_display SET mode = 'youtube', auto_restore_at = NULL, updated_at = NOW() WHERE id = 1`)
  await logLive(fastify, action, {}, actor)
  return broadcastLive(fastify)
}

export async function cancelAutoRestore(fastify, actor) {
  await fastify.mysql.query('UPDATE live_display SET auto_restore_at = NULL, updated_at = NOW() WHERE id = 1')
  await logLive(fastify, 'cancel_auto_restore', {}, actor)
  return broadcastLive(fastify)
}

// ── ticker ─────────────────────────────────────────────────────────────
export function tickerRender(row) {
  if (!row) return { active: false }
  return {
    active: true, id: row.id,
    text: { my: row.text_my || row.text_zh || '', zh: row.text_zh || row.text_my || '' },
    start_at: iso(row.start_at), end_at: iso(row.end_at)
  }
}

export async function getActiveTicker(fastify) {
  const [[row]] = await fastify.mysql.query(`
    SELECT * FROM ticker_announcements
     WHERE status = 'active' AND enabled = 1 AND (end_at IS NULL OR end_at > NOW())
     ORDER BY activated_at DESC, id DESC LIMIT 1`)
  return row || null
}

export async function broadcastTicker(fastify) {
  const payload = tickerRender(await getActiveTicker(fastify))
  fastify.broadcastToAll({ type: 'ticker_changed', ...payload, timestamp: new Date().toISOString() })
  fastify.broadcastToAdmins('ticker_changed', payload)
  return payload
}

// manual = true  (Publish Now): every OLDER scheduled message is cancelled ('overridden'), so an old schedule can never come back and cover this one.
export async function activateTickerInTransaction(conn,id,{manual=false}={}) {
    const [[row]] = await conn.query('SELECT * FROM ticker_announcements WHERE id = ? FOR UPDATE', [id])
    if (!row) { return { ok: false, code: 404, detail: 'Not found' } }
    if (row.status === 'active') { return { ok: true, already: true } }
    if (!String(row.text_my || '').trim() && !String(row.text_zh || '').trim()) { return { ok: false, code: 400, detail: 'Text is empty' } }
    if (row.end_at && dbStrToDate(row.end_at) <= new Date()) { return { ok: false, code: 400, detail: 'End time is already in the past' } }

    await conn.query(`UPDATE ticker_announcements SET status = 'replaced', ended_at = NOW(), ended_reason = 'replaced' WHERE status = 'active' AND id != ?`, [id])
    if (manual) {
      await conn.query(`UPDATE ticker_announcements SET status = 'overridden', ended_at = NOW(), ended_reason = 'overridden' WHERE status = 'scheduled' AND id != ? AND created_at <= NOW()`, [id])
    }
    await conn.query(`UPDATE ticker_announcements SET status = 'active', enabled = 1, activated_at = NOW(), start_at = COALESCE(start_at, NOW()), ended_at = NULL, ended_reason = NULL, updated_at = NOW() WHERE id = ?`, [id])
  return {ok:true}
}
export async function activateTicker(fastify,id,options={}) {
 const conn=await fastify.mysql.getConnection();let result;
 try{await conn.beginTransaction();result=await activateTickerInTransaction(conn,id,options);if(!result.ok){await conn.rollback();return result}await conn.commit()}
 catch(error){await conn.rollback().catch(()=>{});throw error}finally{conn.release()}
 if(!result.already)await broadcastTicker(fastify);
 return result;
}

export async function endTicker(fastify, id, reason = 'manual') {
  const [r] = await fastify.mysql.query(
    `UPDATE ticker_announcements SET status = IF(status = 'active', 'ended', 'cancelled'), ended_at = NOW(), ended_reason = ?, updated_at = NOW()
      WHERE id = ? AND status IN ('active','scheduled','draft')`, [reason, id])
  if (r.affectedRows) await broadcastTicker(fastify)
  return r.affectedRows > 0
}

let lastLiveCheck = 0
export async function announcementsTick(fastify) {
  let tickerChanged = false
  // 1) auto-hide (only rows that are STILL the active one — an old row's end time can never hide a newer message)
  const [ended] = await fastify.mysql.query(
    `UPDATE ticker_announcements SET status = 'ended', ended_at = NOW(), ended_reason = 'auto_hide'
      WHERE status = 'active' AND end_at IS NOT NULL AND end_at <= NOW()`)
  if (ended.affectedRows) tickerChanged = true

  // 2) scheduled messages whose start time has come
  const [due] = await fastify.mysql.query(
    `SELECT id, end_at FROM ticker_announcements WHERE status = 'scheduled' AND enabled = 1 AND start_at <= NOW() ORDER BY start_at DESC, id DESC`)
  if (due.length) {
    let activated = false
    for (const d of due) {
      if (d.end_at && dbStrToDate(d.end_at) <= new Date()) {
        await fastify.mysql.query(`UPDATE ticker_announcements SET status = 'ended', ended_at = NOW(), ended_reason = 'expired_before_start' WHERE id = ?`, [d.id])
      } else if (!activated) {
        const r = await activateTicker(fastify, d.id, { manual: false })
        activated = r.ok
      } else {
        await fastify.mysql.query(`UPDATE ticker_announcements SET status = 'replaced', ended_at = NOW(), ended_reason = 'replaced' WHERE id = ?`, [d.id])
      }
    }
    tickerChanged = true
  }
  if (tickerChanged) await broadcastTicker(fastify)

  // 3) live-area auto restore — only when YouTube is REALLY live again (never show a blank/error player)
  const live = await getLiveRow(fastify)
  if (live.mode === 'custom' && live.auto_restore_at && dbStrToDate(live.auto_restore_at) <= new Date() && Date.now() - lastLiveCheck > 30_000) {
    lastLiveCheck = Date.now()
    try {
      const [[s]] = await fastify.mysql.query('SELECT video FROM settings LIMIT 1')
      const videoId = parseVideoId(s?.video)
      if (videoId && process.env.YT_API_KEY && (await getLiveState(videoId)) === 'live') {
        await restoreLive(fastify, 'auto', 'auto_restore')
      }
    } catch (err) {
      fastify.log.error(err, 'auto-restore live check failed (announcement stays up)')
    }
  }
}

