'use strict'
import { getPagination, paginated, logAdminAction } from './_shared.js'
import { parseAdminDateTime, dateToDbStr, dbStrToDate, formatMmt } from '../../../lib/time.js'
import {
  getLiveRow, renderLive, livePayload, validateLiveInput, publishLive, restoreLive, cancelAutoRestore,
  LIVE_PRESETS, TICKER_PRESETS, activateTicker, endTicker, getActiveTicker, tickerRender, broadcastTicker,
  fillPlaceholders, hasPlaceholders
} from '../../../services/announcements.js'

const adminName = r => `admin#${r.currentAdmin.admin_id}`
const iso = v => { const d = dbStrToDate(v); return d ? d.toISOString() : null }

function parseTimes(body, keys) {
  const out = {}
  for (const k of keys) {
    const v = parseAdminDateTime(body[k])
    if (v === undefined) return { error: `${k} is not a valid date/time (use 'YYYY-MM-DD HH:mm' in Myanmar time, or an ISO string with Z/offset)` }
    out[k] = v
  }
  return { out }
}

// ═══════════ live-area ═══════════
export async function getLiveAdmin(request) {
  const fastify = request.server
  const row = await getLiveRow(fastify)
  const [hist] = await fastify.mysql.query('SELECT id, action, actor, created_at FROM live_display_history ORDER BY id DESC LIMIT 30')
  return {
    ...(await livePayload(fastify)),
    editable: {
      title_my: row.title_my, title_zh: row.title_zh, message_my: row.message_my, message_zh: row.message_zh,
      reopening_at: iso(row.reopening_at), reopening_at_mmt: row.reopening_at ? formatMmt(dbStrToDate(row.reopening_at)) : null
    },
    presets: LIVE_PRESETS,
    history: hist.map(h => ({ id: h.id, action: h.action, actor: h.actor, created_at: h.created_at ? h.created_at.toISOString() : null }))
  }
}

// POST /admin/live-display/preview — nothing is saved or shown to users
export async function previewLive(request, reply) {
  const b = request.body || {}
  const t = parseTimes(b, ['reopening_at', 'auto_restore_at'])
  if (t.error) return reply.code(400).send({ detail: t.error })
  const row = {
    mode: 'custom', title_my: b.title_my, title_zh: b.title_zh, message_my: b.message_my, message_zh: b.message_zh,
    reopening_at: t.out.reopening_at ? dateToDbStr(t.out.reopening_at) : null,
    auto_restore_at: t.out.auto_restore_at ? dateToDbStr(t.out.auto_restore_at) : null
  }
  const warning = validateLiveInput({ ...b, reopening_at: t.out.reopening_at })
  return { preview: renderLive(row), valid: !warning, warning }
}

// POST /admin/live-display/publish   body: title_my,title_zh,message_my,message_zh, reopening_at?, auto_restore_at?
export async function publishLiveAdmin(request, reply) {
  const b = request.body || {}
  const t = parseTimes(b, ['reopening_at', 'auto_restore_at'])
  if (t.error) return reply.code(400).send({ detail: t.error })
  const err = validateLiveInput({ ...b, reopening_at: t.out.reopening_at })
  if (err) return reply.code(400).send({ detail: err })
  if (t.out.auto_restore_at && t.out.auto_restore_at <= new Date()) return reply.code(400).send({ detail: 'auto_restore_at must be in the future' })
  const payload = await publishLive(request.server, { ...b, reopening: t.out.reopening_at, auto_restore: t.out.auto_restore_at }, adminName(request))
  await logAdminAction(request.server, request.currentAdmin.admin_id, 'publish_live_display', 'live_display', 1, { title_my: b.title_my })
  return { success: true, ...payload }
}

export async function restoreLiveAdmin(request) {
  const payload = await restoreLive(request.server, adminName(request), 'restore')
  await logAdminAction(request.server, request.currentAdmin.admin_id, 'restore_live_display', 'live_display', 1)
  return { success: true, ...payload }
}

export async function cancelAutoRestoreAdmin(request) {
  const payload = await cancelAutoRestore(request.server, adminName(request))
  await logAdminAction(request.server, request.currentAdmin.admin_id, 'cancel_auto_restore', 'live_display', 1)
  return { success: true, ...payload }
}

// ═══════════ ticker ═══════════
function shapeTicker(r) {
  return {
    id: r.id, text_my: r.text_my, text_zh: r.text_zh, status: r.status, enabled: Boolean(r.enabled),
    start_at: iso(r.start_at), start_at_mmt: r.start_at ? formatMmt(dbStrToDate(r.start_at)) : null,
    end_at: iso(r.end_at), end_at_mmt: r.end_at ? formatMmt(dbStrToDate(r.end_at)) : null,
    activated_at: iso(r.activated_at), ended_at: iso(r.ended_at), ended_reason: r.ended_reason,
    created_by: r.created_by, created_at: iso(r.created_at)
  }
}

export async function listTicker(request) {
  const fastify = request.server
  const { page, limit, offset } = getPagination(request, 20, 100)
  const [[{ total }]] = await fastify.mysql.query('SELECT COUNT(*) AS total FROM ticker_announcements')
  const [rows] = await fastify.mysql.query('SELECT * FROM ticker_announcements ORDER BY id DESC LIMIT ? OFFSET ?', [limit, offset])
  const active = await getActiveTicker(fastify)
  return { ...paginated(rows.map(shapeTicker), total, page, limit), active: active ? shapeTicker(active) : null, presets: TICKER_PRESETS }
}

// POST /admin/ticker/preview — { text_my, text_zh, reopening_at? }
export async function previewTicker(request, reply) {
  const b = request.body || {}
  const t = parseTimes(b, ['reopening_at'])
  if (t.error) return reply.code(400).send({ detail: t.error })
  const fill = x => fillPlaceholders(x, t.out.reopening_at)
  const out = { my: fill(b.text_my || ''), zh: fill(b.text_zh || '') }
  return { preview: out, unresolved_placeholders: hasPlaceholders(out.my) || hasPlaceholders(out.zh) }
}

// POST /admin/ticker   { text_my, text_zh, reopening_at?, start_at?, end_at?, publish_now?, enabled? }
//   publish_now → shown immediately · start_at → scheduled · neither → saved as draft
export async function createTicker(request, reply) {
  const fastify = request.server
  const b = request.body || {}
  const t = parseTimes(b, ['start_at', 'end_at', 'reopening_at'])
  if (t.error) return reply.code(400).send({ detail: t.error })
  const textMy = fillPlaceholders(String(b.text_my || '').trim(), t.out.reopening_at)
  const textZh = fillPlaceholders(String(b.text_zh || '').trim(), t.out.reopening_at)
  if (!textMy && !textZh) return reply.code(400).send({ detail: 'text_my or text_zh is required' })
  if (hasPlaceholders(textMy) || hasPlaceholders(textZh)) return reply.code(400).send({ detail: 'Text still contains [နေ့ရက်]/[အချိန်] placeholders — give reopening_at' })
  if (t.out.end_at && t.out.start_at && t.out.end_at <= t.out.start_at) return reply.code(400).send({ detail: 'end_at must be after start_at' })
  if (t.out.end_at && !b.publish_now && t.out.end_at <= new Date()) return reply.code(400).send({ detail: 'end_at is in the past' })

  const status = b.publish_now ? 'draft' : (t.out.start_at ? 'scheduled' : 'draft')
  const [r] = await fastify.mysql.query(`
    INSERT INTO ticker_announcements (text_my, text_zh, status, enabled, start_at, end_at, created_by, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
    [textMy || null, textZh || null, status, b.enabled === false ? 0 : 1,
     b.publish_now ? null : (t.out.start_at ? dateToDbStr(t.out.start_at) : null),
     t.out.end_at ? dateToDbStr(t.out.end_at) : null, adminName(request)])
  if (b.publish_now) {
    const a = await activateTicker(fastify, r.insertId, { manual: true })
    if (!a.ok) return reply.code(a.code || 400).send({ detail: a.detail })
  }
  await logAdminAction(fastify, request.currentAdmin.admin_id, 'create_ticker', 'ticker', r.insertId, { publish_now: Boolean(b.publish_now) })
  return { success: true, id: r.insertId }
}

// PATCH /admin/ticker/:id  — edit text / schedule (an active message updates on every user screen immediately)
export async function updateTicker(request, reply) {
  const fastify = request.server
  const { id } = request.params
  const b = request.body || {}
  const t = parseTimes(b, ['start_at', 'end_at'])
  if (t.error) return reply.code(400).send({ detail: t.error })
  const sets = [], params = []
  if (b.text_my !== undefined) { sets.push('text_my = ?'); params.push(String(b.text_my).trim() || null) }
  if (b.text_zh !== undefined) { sets.push('text_zh = ?'); params.push(String(b.text_zh).trim() || null) }
  if (b.start_at !== undefined) { sets.push('start_at = ?'); params.push(t.out.start_at ? dateToDbStr(t.out.start_at) : null) }
  if (b.end_at !== undefined) { sets.push('end_at = ?'); params.push(t.out.end_at ? dateToDbStr(t.out.end_at) : null) }
  if (!sets.length) return reply.code(400).send({ detail: 'Nothing to update' })
  const [r] = await fastify.mysql.query(
    `UPDATE ticker_announcements SET ${sets.join(', ')}, updated_at = NOW() WHERE id = ? AND status IN ('draft','scheduled','active')`, [...params, id])
  if (!r.affectedRows) return reply.code(404).send({ detail: 'Not found, or already ended' })
  await broadcastTicker(fastify)
  await logAdminAction(fastify, request.currentAdmin.admin_id, 'update_ticker', 'ticker', id, b)
  return { success: true }
}

export async function deleteTicker(request, reply) {
  const fastify = request.server
  const [r] = await fastify.mysql.query('DELETE FROM ticker_announcements WHERE id = ?', [request.params.id])
  if (!r.affectedRows) return reply.code(404).send({ detail: 'Not found' })
  await broadcastTicker(fastify)
  await logAdminAction(fastify, request.currentAdmin.admin_id, 'delete_ticker', 'ticker', request.params.id)
  return { success: true }
}

export async function publishTicker(request, reply) {
  const a = await activateTicker(request.server, Number(request.params.id), { manual: true })
  if (!a.ok) return reply.code(a.code || 400).send({ detail: a.detail })
  await logAdminAction(request.server, request.currentAdmin.admin_id, 'publish_ticker', 'ticker', request.params.id)
  return { success: true }
}

// cancel a scheduled message, or stop the active one now
export async function cancelTicker(request, reply) {
  const ok = await endTicker(request.server, Number(request.params.id), 'manual')
  if (!ok) return reply.code(404).send({ detail: 'Not found, or already ended' })
  await logAdminAction(request.server, request.currentAdmin.admin_id, 'cancel_ticker', 'ticker', request.params.id)
  return { success: true }
}

export async function toggleTicker(request, reply) {
  const enabled = request.params.state === 'enable' ? 1 : 0
  const [r] = await request.server.mysql.query('UPDATE ticker_announcements SET enabled = ?, updated_at = NOW() WHERE id = ?', [enabled, request.params.id])
  if (!r.affectedRows) return reply.code(404).send({ detail: 'Not found' })
  await broadcastTicker(request.server)
  await logAdminAction(request.server, request.currentAdmin.admin_id, enabled ? 'enable_ticker' : 'disable_ticker', 'ticker', request.params.id)
  return { success: true }
}

// ═══════════ payment service (admin panel can do what /payment_on|off does) ═══════════
export async function getPaymentAdmin(request) { return request.server.paymentState() }
export async function setPaymentAdmin(request, reply) {
  const mode = request.body?.mode, service = request.body?.service // omitted service is the legacy BOTH command
  if (!['open', 'closed', 'auto'].includes(mode)) return reply.code(400).send({ detail: "mode must be 'open', 'closed' or 'auto'" })
  if (service !== undefined && !['deposit','withdraw'].includes(service)) return reply.code(400).send({detail:'service must be deposit or withdraw'})
  const actor = adminName(request)
  const s = await request.server.setPaymentOverride(mode, actor, service)
  await logAdminAction(request.server, request.currentAdmin.admin_id, 'set_payment_service', 'settings', 1, { service: service || 'both', mode, actor })
  return s
}

