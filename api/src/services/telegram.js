'use strict'
// Thin Telegram Bot API client used by the main backend (same BOT_TOKEN as the staff bot).
// Every call is fire-and-forget safe: it never throws, it returns { ok, message_id, chat_id }.

const group=(name,legacy)=>process.env[name]||(process.env.GALONE_TESTING==='true'?legacy:null);
export const GROUPS = {
  get NEW_USER(){return group('TG_NEW_USER_CHAT_ID',-1003722103182)},
  get WITHDRAW(){return group('TG_WITHDRAW_CHAT_ID',-1003795569789)},
  get RECHARGE(){return group('TG_RECHARGE_CHAT_ID',-1003827875838)},
  get FRAUD(){return group('TG_RISK_CHAT_ID',-1003749460705)},
  get FEED(){return group('TG_FEED_CHAT_ID',-1003737657323)}
}

// optional extra chats (set in .env). RISK defaults to the existing FRAUD group.
export const CHATS = {
  get RISK() { return process.env.TG_RISK_CHAT_ID || GROUPS.FRAUD },
  get ESCALATION() { return process.env.TG_ESCALATION_CHAT_ID || null },   // owner/admin group for 10-min escalations
  get ADMIN() { return process.env.TG_ADMIN_CHAT_ID || null },
  get STAFF_ROUND() { return process.env.TG_STAFF_ROUND_CHAT_ID || null }  // staff group of the draw/result workflow
}

export function esc(v) {
  return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

async function call(method, payload) {
  if (process.env.GALONE_TESTING === 'true') return { ok: false, error: 'Telegram disabled for testing' }
  const token = process.env.BOT_TOKEN
  if (!token) return { ok: false, error: 'BOT_TOKEN missing' }
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000)
    })
    const json = await res.json().catch(() => ({}))
    if (!json.ok) return { ok: false, error: json.description || `HTTP ${res.status}` }
    return { ok: true, result: json.result }
  } catch (err) {
    console.error(`Telegram ${method} failed:`, err.message)
    return { ok: false, error: err.message }
  }
}

export async function tgSend(chatId, text, { keyboard = null, replyTo = null, parseMode = 'HTML' } = {}) {
  if (!chatId) return { ok: false, error: 'no chat id' }
  const payload = { chat_id: chatId, text, parse_mode: parseMode, disable_web_page_preview: true }
  if (keyboard) payload.reply_markup = keyboard
  if (replyTo) { payload.reply_to_message_id = replyTo; payload.allow_sending_without_reply = true }
  const r = await call('sendMessage', payload)
  if (!r.ok) return r
  return { ok: true, message_id: r.result.message_id, chat_id: r.result.chat.id }
}

export async function tgEdit(chatId, messageId, text, keyboard = null) {
  if (!chatId || !messageId) return { ok: false, error: 'no message' }
  const payload = { chat_id: chatId, message_id: messageId, text, parse_mode: 'HTML', disable_web_page_preview: true }
  if (keyboard) payload.reply_markup = keyboard
  const r = await call('editMessageText', payload)
  // "message is not modified" is harmless
  if (!r.ok && /not modified/i.test(r.error || '')) return { ok: true, unchanged: true }
  return r
}

