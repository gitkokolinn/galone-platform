'use strict'
// Dedicated Telegram activity feed for player bets, wallet approval/denial
// results and drawing lifecycle messages. The bot token and chat id live here
// on purpose: this deployment cannot add them to .env. Do not print the token.
import { esc } from './telegram.js'
import { fmtKs, mmtDateStr } from '../lib/time.js'
import { openAsBlob } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const ACTIVITY_BOT_TOKEN = '8742566727:AAHvGDX_U7B3v6icItdkxCw4yXoKrgXqD9I'
const ACTIVITY_CHAT_ID = '-1005857908544'
const GAP_MS = 3200
const MAX_QUEUE = 250
const MAX_LIST = 50
const DIVIDER = '➖'.repeat(10)
const IMAGE_DIR = fileURLToPath(new URL('../telegram_img/', import.meta.url))
const animalEmoji = { 'ကျား': '🐯', 'ဆင်': '🐘', 'ငါး': '🐟', 'လိပ်': '🐢', 'ကြက်': '🐓', 'ပုဇွန်': '🦐' }
const money = value => `${fmtKs(value)} Ks`
const animalList = animals => (Array.isArray(animals) ? animals : []).map(animal => esc(animal)).join(' ')
const animalResult = animals => (Array.isArray(animals) ? animals : []).map(animal => `${esc(animal)}${animalEmoji[animal] || '🎲'}`).join(' , ')
const amount = value => fmtKs(Math.max(0, Number(value) || 0))
const betLine = bet => {
  const mult = Number(bet.multiplier) || 0
  return ` ${esc(bet.username || '')}  ➖ ${animalList(bet.animals)} ${amount(bet.amount)}${mult > 1 ? ` (${mult}ဆ)` : ''}`
}
const winnerLine = winner => {
  const stake = Number(winner.amount) || 0
  const payout = Number(winner.payout) || 0
  const profit = Math.max(0, payout - stake)
  const balance = Number(winner.balance) || 0
  return [
    `${esc(winner.username || '')} ➖ ${animalList(winner.animals)} > ${amount(stake)}(လောင်းကြေး) + ${amount(profit)}(ဒိုင်လျော်ကြေး)   = ${amount(payout)}(နိုင်ကြေး)`,
    `💰လက်ကျန်ငွေ  ➖ ${amount(balance - payout)} + ${amount(payout)} = ${amount(balance)}Ks`
  ].join('\n')
}

const betRecord = ({ username, animals, totalAmount }) => `${esc(username || '')} ${animalList(animals)} ${amount(totalAmount)}`
const betMarker = data => Number(data.parts) > 1 ? `3-animal ${data.part}/${data.parts} | ` : ''
export function betMessage(data) {
  return `🎲 ${betMarker(data)}${betRecord(data)}`
}
export function withBetStatus(text, status) {
  const body = String(text || '').replace(/^\S+\s+/, '').replace(/\s+[✅❌↩️🚫]$/, '').trim()
  if (!body) return ''
  // Result-based emojis are temporarily disabled by request. Restore these two
  // lines when results should be shown again on the bet activity message.
  // if (status === 'true' || status === 'won') return `${body} ✅`
  // if (status === 'false' || status === 'lost') return `${body} ❌`
  if (status === 'refund' || status === 'refunded') return `${body} ↩️`
  if (status === 'cancelled' || status === 'canceled') return `${body} 🚫`
  return body
}
export function betCancelledMessage(data) {
  return withBetStatus(betMessage(data), 'cancelled')
}
export function betRefundedMessage(data) {
  return withBetStatus(betMessage(data), 'refunded')
}
function walletLine(username, value, label, icon, status) {
  const mark = status === 'approved' ? '✅' : status === 'cancelled' ? '🚫' : '❌'
  return `${icon} ${esc(username || '')} ${money(value)} ${label} ${mark}`
}
export function rechargeResultMessage({ username, amount: value, status = 'approved' }) {
  return walletLine(username, value, 'ငွေသွင်း', '💰', status)
}
export function withdrawResultMessage({ username, amount: value, status = 'approved' }) {
  return walletLine(username, value, 'ငွေထုတ်', '🏧', status)
}
export function commissionWithdrawResultMessage({ username, amount: value, status = 'approved' }) {
  return walletLine(username, value, 'ကော်မရှင်', '🤝', status)
}
export function drawingStartedMessage({ drawingId }) {
  return [`🌟ပွဲစဉ် ➖ ${esc(drawingId)}`, '✅ လောင်းကြေး ဖွင့်လိုက်ပါပြီ!', DIVIDER].join('\n')
}
export function drawingClosedMessage({ drawingId, bets = [] }) {
  const lines = [`✨ပွဲစဉ် ➖ ${esc(drawingId)}`, '➖လောင်းကြေးပိတ်ပါပြီ!➖']
  const visible = (Array.isArray(bets) ? bets : []).slice(0, MAX_LIST)
  for (const bet of visible) lines.push(betLine(bet))
  if (bets.length > MAX_LIST) lines.push(`… +${bets.length - MAX_LIST} more`)
  lines.push(DIVIDER)
  return lines.join('\n')
}
export function drawingResultMessage({ drawingId, results, winners = [] }) {
  const lines = [`🎉ပွဲစဉ်  ➖ ${esc(drawingId)}`, '💥ဂလုံးဂလုံး ရလဒ် 💥', ` ${animalResult(results)}`, DIVIDER]
  const visible = (Array.isArray(winners) ? winners : []).slice(0, 20)
  for (const winner of visible) lines.push(winnerLine(winner))
  if (winners.length > 20) lines.push(`… +${winners.length - 20} more`)
  lines.push(DIVIDER)
  return lines.join('\n')
}
export function drawingCancelledMessage({ drawingId }) {
  return [
    `🎉ပွဲစဉ် ➖ ${esc(drawingId)}`,
    '💥ဂလုံးဂလုံး ရလဒ် 💥',
    ' ❌ , ❌ , ❌',
    DIVIDER,
    'ယခုပွဲစဉ်အား ပယ်ဖျက်လိုက်ပါပြီ။ လောင်းကြေးအားလုံး ပြန်အမ်းပါမည်။',
    DIVIDER
  ].join('\n')
}
export function drawingDayEndedMessage({ at = new Date() } = {}) {
  return [`🌙 ဒီနေ့ ကစားပွဲများ ပြီးဆုံးပါပြီ`, `📅 ${mmtDateStr(at)}`, DIVIDER].join('\n')
}

const queue = { important: [], normal: [] }
let pumping = false, nextSendAt = 0

async function postMessage(text) {
  const response = await fetch(`https://api.telegram.org/bot${ACTIVITY_BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: ACTIVITY_CHAT_ID, text, parse_mode: 'HTML', disable_web_page_preview: true }),
    signal: AbortSignal.timeout(10000)
  })
  return response
}
async function postPhoto(image, caption) {
  const form = new FormData()
  form.append('chat_id', String(ACTIVITY_CHAT_ID))
  form.append('caption', String(caption).slice(0, 1000))
  form.append('parse_mode', 'HTML')
  const path = `${IMAGE_DIR}${image}`
  const blob = typeof openAsBlob === 'function' ? await openAsBlob(path, { type: 'image/jpeg' }) : new Blob([await readFile(path)], { type: 'image/jpeg' })
  form.append('photo', blob, image)
  const response = await fetch(`https://api.telegram.org/bot${ACTIVITY_BOT_TOKEN}/sendPhoto`, {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(30000)
  })
  return response
}
async function post(item) {
  try {
    const response = item.kind === 'photo' ? await postPhoto(item.image, item.caption) : await postMessage(item.text)
    const data = await response.json().catch(() => ({}))
    if (!data.ok) {
      if (response.status === 429 || data.error_code === 429) return { ok: false, retryAfter: Number(data.parameters?.retry_after) || 5 }
      console.error('Activity feed send failed:', data.description || `HTTP ${response.status}`)
      return { ok: false }
    }
    return { ok: true, message_id: Number(data.result?.message_id) || null }
  } catch (error) {
    console.error('Activity feed send failed:', error.message)
    return { ok: false }
  }
}

export async function ensureBetActivitySchema(db) {
  for (const table of ['requestone', 'requesttwo']) {
    try {
      const [columns] = await db.query(`SHOW COLUMNS FROM ${table}`)
      const names = new Set(columns.map(column => column.Field))
      if (!names.has('telegram_message_id')) await db.query(`ALTER TABLE ${table} ADD COLUMN telegram_message_id BIGINT UNSIGNED NULL`)
      if (!names.has('telegram_message_text')) await db.query(`ALTER TABLE ${table} ADD COLUMN telegram_message_text VARCHAR(1000) NULL`)
    } catch (error) {
      if (error.code !== 'ER_NO_SUCH_TABLE') console.warn(`Activity message schema skipped for ${table}:`, error.message)
    }
  }
}

export async function editTelegramMessage(messageId, text) {
  if (process.env.GALONE_TESTING === 'true') return
  const id = Number(messageId)
  if (!Number.isSafeInteger(id) || id <= 0) return
  try {
    const response = await fetch(`https://api.telegram.org/bot${ACTIVITY_BOT_TOKEN}/editMessageText`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: ACTIVITY_CHAT_ID, message_id: id, text, parse_mode: 'HTML', disable_web_page_preview: true }),
      signal: AbortSignal.timeout(10000)
    })
    const data = await response.json().catch(() => ({}))
    if (!data.ok) console.warn('Activity message edit failed:', data.description || `HTTP ${response.status}`)
  } catch (error) {
    console.warn('Activity message edit failed:', error.message)
  }
}


async function flush() {
  if (pumping) return
  pumping = true
  try {
    while (queue.important.length || queue.normal.length) {
      const wait = nextSendAt - Date.now()
      if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait))
      const item = queue.important.shift() || queue.normal.shift()
      let result = await post(item)
      if (result.retryAfter) {
        await new Promise(resolve => setTimeout(resolve, result.retryAfter * 1000))
        result = await post(item)
      }
      nextSendAt = Date.now() + GAP_MS
    }
  } catch (error) {
    console.error('Activity feed queue failed:', error.message)
  } finally {
    pumping = false
  }
}
function enqueue(item, priority = false) {
  if (process.env.GALONE_TESTING === 'true') return
  const list = priority ? queue.important : queue.normal
  if (list.length >= MAX_QUEUE) {
    list.shift()
    console.warn('Activity feed backlog full; the oldest notification was dropped.')
  }
  list.push(item)
  void flush()
}
const text = value => ({ kind: 'text', text: value })
const photo = (image, caption) => ({ kind: 'photo', image, caption })
// t commented
export const sendDrawingStarted = data => enqueue(photo('start.jpg', drawingStartedMessage(data)), true)
export const sendDrawingClosed = data => enqueue(photo('close.jpg', drawingClosedMessage(data)), true)
export const sendDrawingResult = data => enqueue(photo('result.jpg', drawingResultMessage(data)), true)
export const sendDrawingCancelled = data => enqueue(photo('refund.jpg', drawingCancelledMessage(data)), true)
export const sendDrawingDayEnded = data => enqueue(text(drawingDayEndedMessage(data)), true)
export async function sendBetActivity(data) {
  if (process.env.GALONE_TESTING === 'true') return null
  let result = await post(text(betMessage(data)))
  if (result.retryAfter) {
    await new Promise(resolve => setTimeout(resolve, result.retryAfter * 1000))
    result = await post(text(betMessage(data)))
  }
  return result.ok ? result.message_id : null
}
export async function sendActivityError(text) {
  if (process.env.GALONE_TESTING === 'true') return false
  const chatId = process.env.ERROR_ALERT_CHAT_ID || ACTIVITY_CHAT_ID
  try {
    const response = await fetch(`https://api.telegram.org/bot${ACTIVITY_BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: String(text).slice(0, 4000), parse_mode: 'HTML', disable_web_page_preview: true }),
      signal: AbortSignal.timeout(10000)
    })
    const data = await response.json().catch(() => ({}))
    if (!data.ok) console.error('Error alert send failed:', data.description || `HTTP ${response.status}`)
    return data.ok === true
  } catch (error) {
    console.error('Error alert send failed:', error.message)
    return false
  }
}

export const sendRechargeResultActivity = data => enqueue(text(rechargeResultMessage(data)))
export const sendWithdrawResultActivity = data => enqueue(text(withdrawResultMessage(data)))
export const sendCommissionWithdrawResultActivity = data => enqueue(text(commissionWithdrawResultMessage(data)))

export async function sendActivityDocument({ chatId, filePath, filename, caption = '', mime = 'application/gzip' }) {
  if (process.env.GALONE_TESTING === 'true') return { ok: false, error: 'testing' }
  try {
    const form = new FormData()
    form.append('chat_id', String(chatId))
    if (caption) form.append('caption', caption)
    form.append('parse_mode', 'HTML')
    const document = typeof openAsBlob === 'function'
      ? await openAsBlob(filePath, { type: mime })
      : new Blob([await readFile(filePath)], { type: mime })
    form.append('document', document, filename)
    const response = await fetch(`https://api.telegram.org/bot${ACTIVITY_BOT_TOKEN}/sendDocument`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(300000)
    })
    const data = await response.json().catch(() => ({}))
    if (!data.ok) return { ok: false, error: data.description || `HTTP ${response.status}`, retryAfter: Number(data.parameters?.retry_after) || 0 }
    return { ok: true, message_id: data.result?.message_id }
  } catch (error) {
    return { ok: false, error: error.message }
  }
}
