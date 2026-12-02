'use strict'
// Dedicated Telegram activity feed for player bets, wallet approval/denial
// results and drawing lifecycle messages. The bot token and chat id live here
// on purpose: this deployment cannot add them to .env. Do not print the token.
import { esc } from './telegram.js'
import { formatMmt, mmtDateStr, fmtKs } from '../lib/time.js'
import {openAsBlob} from 'node:fs'
import {readFile} from 'node:fs/promises'

const ACTIVITY_BOT_TOKEN = '8742566727:AAHvGDX_U7B3v6icItdkxCw4yXoKrgXqD9I'
const ACTIVITY_CHAT_ID = '-1005857908544'
const GAP_MS = 3200
const MAX_QUEUE = 250
const LINE = '━━━━━━━━━━━━━━'
const animalEmoji = { 'ကျား': '🐯', 'ဆင်': '🐘', 'ငါး': '🐟', 'လိပ်': '🐢', 'ကြက်': '🐓', 'ပုဇွန်': '🦐' }
const betTypeLabel = { one: '1 ကွက်', two: '2 ကွက်', three: '3 ကွက် (ပေါင်း)' }
const money = value => `${fmtKs(value)} Ks`
const stamp = value => formatMmt(value instanceof Date ? value : new Date(value || Date.now()))
const animalText = animals => (Array.isArray(animals) ? animals : []).map(a => `${animalEmoji[a] || '🎲'} ${esc(a)}`).join('  +  ')

export function betMessage({ username, userId, playId, animals, totalAmount, kind = 'one', balance, at = new Date() }) {
  return [
    '🎯 <b>လောင်းကြေး အသစ်</b>',
    LINE,
    `👤 ကစားသူ: <b>${esc(username)}</b>`,
    `🆔 ကစားသူ အမှတ်: <b>#${esc(userId)}</b>`,
    `🎲 လောင်းသတ္တဝါ: <b>${animalText(animals)}</b>`,
    `🎟️ အမျိုးအစား: <b>${betTypeLabel[kind] || 'လောင်းကြေး'}</b>`,
    `💵 လောင်းကြေး: <b>${money(totalAmount)}</b>`,
    `🎯 ပွဲစဉ်: <b>#${esc(playId)}</b>`,
    `💰 လက်ကျန်ငွေ: <b>${money(balance)}</b>`,
    `🕒 အချိန်: <b>${stamp(at)}</b>`
  ].join('\n')
}

export function rechargeResultMessage({ username, userId, requestId, amount, method, status = 'approved', actor = '', at = new Date() }) {
  const approved = status === 'approved'
  return [
    approved ? '✅ <b>ငွေသွင်း အတည်ပြုပြီး</b>' : '❌ <b>ငွေသွင်း ငြင်းပယ်ပြီး</b>',
    LINE,
    `👤 ကစားသူ: <b>${esc(username)}</b>`,
    `🆔 ကစားသူ အမှတ်: <b>#${esc(userId)}</b>`,
    `🧾 တောင်းဆိုမှု အမှတ်: <b>#${esc(requestId)}</b>`,
    `💵 ငွေပမာဏ: <b>${money(amount)}</b>`,
    `💳 နည်းလမ်း: <b>${esc(method)}</b>`,
    `📌 အခြေအနေ: <b>${approved ? 'အတည်ပြုပြီး' : 'ငြင်းပယ်ပြီး'}</b>`,
    ...(actor ? [`🛠 ဆောင်ရွက်သူ: <b>${esc(actor)}</b>`] : []),
    `🕒 အချိန်: <b>${stamp(at)}</b>`
  ].join('\n')
}

export function withdrawResultMessage({ username, userId, requestId, amount, method, status = 'approved', actor = '', at = new Date() }) {
  const approved = status === 'approved'
  return [
    approved ? '✅ <b>ငွေထုတ် အတည်ပြုပြီး</b>' : '❌ <b>ငွေထုတ် ငြင်းပယ်ပြီး</b>',
    LINE,
    `👤 ကစားသူ: <b>${esc(username)}</b>`,
    `🆔 ကစားသူ အမှတ်: <b>#${esc(userId)}</b>`,
    `🧾 တောင်းဆိုမှု အမှတ်: <b>#${esc(requestId)}</b>`,
    `💵 ငွေပမာဏ: <b>${money(amount)}</b>`,
    `💳 နည်းလမ်း: <b>${esc(method)}</b>`,
    `📌 အခြေအနေ: <b>${approved ? 'အတည်ပြုပြီး' : 'ငြင်းပယ်ပြီး'}</b>`,
    ...(actor ? [`🛠 ဆောင်ရွက်သူ: <b>${esc(actor)}</b>`] : []),
    `🕒 အချိန်: <b>${stamp(at)}</b>`
  ].join('\n')
}

export function commissionWithdrawResultMessage({ username, userId, requestId, amount, method, status = 'approved', actor = '', at = new Date() }) {
  const approved = status === 'approved'
  return [
    approved ? '💎 <b>ကော်မရှင် ငွေထုတ် အတည်ပြုပြီး</b>' : '❌ <b>ကော်မရှင် ငွေထုတ် ငြင်းပယ်ပြီး</b>',
    LINE,
    `👤 ကစားသူ: <b>${esc(username)}</b>`,
    `🆔 ကစားသူ အမှတ်: <b>#${esc(userId)}</b>`,
    `🧾 တောင်းဆိုမှု အမှတ်: <b>#${esc(requestId)}</b>`,
    `💵 ငွေပမာဏ: <b>${money(amount)}</b>`,
    `💳 နည်းလမ်း: <b>${esc(method)}</b>`,
    `📌 အခြေအနေ: <b>${approved ? 'အတည်ပြုပြီး' : 'ငြင်းပယ်ပြီး'}</b>`,
    ...(actor ? [`🛠 ဆောင်ရွက်သူ: <b>${esc(actor)}</b>`] : []),
    `🕒 အချိန်: <b>${stamp(at)}</b>`
  ].join('\n')
}

export function drawingStartedMessage({ drawingId, bettingSeconds, at = new Date() }) {
  return [
    '🎬 <b>ပွဲစဉ် အသစ် စတင်ပါပြီ</b>',
    LINE,
    `🆔 ပွဲစဉ်: <b>#${esc(drawingId)}</b>`,
    `⏱️ လောင်းကြေး လက်ခံချိန်: <b>${fmtKs(bettingSeconds)} စက္ကန့်</b>`,
    '🎯 လောင်းကြေးများ လက်ခံနေပါပြီ။',
    `🕒 အချိန်: <b>${stamp(at)}</b>`
  ].join('\n')
}

export function drawingClosedMessage({ drawingId, at = new Date() }) {
  return [
    '🔒 <b>လောင်းကြေး ပိတ်ပါပြီ</b>',
    LINE,
    `🆔 ပွဲစဉ်: <b>#${esc(drawingId)}</b>`,
    '🎲 အလုံးစဆွဲရန် အသင့်ဖြစ်နေပါပြီ။',
    `🕒 အချိန်: <b>${stamp(at)}</b>`
  ].join('\n')
}

export function drawingResultMessage({ drawingId, results, at = new Date() }) {
  return [
    `🏆 <b>ပွဲစဉ် #${esc(drawingId)} — ရလဒ်ထွက်ပါပြီ</b>`,
    LINE,
    animalText(results),
    `🕒 အချိန်: <b>${stamp(at)}</b>`
  ].join('\n')
}

export function drawingDayEndedMessage({ at = new Date() } = {}) {
  return [
    '🌙 <b>ယနေ့ ပွဲများ ပြီးဆုံးပါပြီ</b>',
    LINE,
    `📅 နေ့ရက်: <b>${mmtDateStr(at)}</b>`,
    '💖 ဒီနေ့လည်း အားလုံး ကြိုးစားပေးခဲ့ကြလို့ ကျေးဇူးတင်ပါတယ်။',
    '🥰 ကောင်းကောင်း အနားယူကြပါဦး။ မနက်ဖြန် ပြန်တွေ့ကြမယ်။ 👋',
    `🕒 အချိန်: <b>${stamp(at)}</b>`
  ].join('\n')
}

const queue = { important: [], normal: [] }
let pumping = false, nextSendAt = 0

async function post(text) {
  try {
    const response = await fetch(`https://api.telegram.org/bot${ACTIVITY_BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: ACTIVITY_CHAT_ID, text, parse_mode: 'HTML', disable_web_page_preview: true }),
      signal: AbortSignal.timeout(10000)
    })
    const data = await response.json().catch(() => ({}))
    if (!data.ok) {
      if (response.status === 429 || data.error_code === 429) return { ok: false, retryAfter: Number(data.parameters?.retry_after) || 5 }
      console.error('Activity feed send failed:', data.description || `HTTP ${response.status}`)
      return { ok: false }
    }
    return { ok: true }
  } catch (error) {
    console.error('Activity feed send failed:', error.message)
    return { ok: false }
  }
}

// Documents (daily SQL backup) use the same bot but bypass the message queue.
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

async function flush() {
  if (pumping) return
  pumping = true
  try {
    while (queue.important.length || queue.normal.length) {
      const wait = nextSendAt - Date.now()
      if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait))
      const text = queue.important.shift() || queue.normal.shift()
      let result = await post(text)
      if (result.retryAfter) {
        await new Promise(resolve => setTimeout(resolve, result.retryAfter * 1000))
        result = await post(text)
      }
      nextSendAt = Date.now() + GAP_MS
    }
  } catch (error) {
    console.error('Activity feed queue failed:', error.message)
  } finally {
    pumping = false
  }
}

function enqueue(text, priority = false) {
  if (process.env.GALONE_TESTING === 'true') return
  const list = priority ? queue.important : queue.normal
  if (list.length >= MAX_QUEUE) {
    list.shift()
    console.warn('Activity feed backlog full; the oldest notification was dropped.')
  }
  list.push(text)
  void flush()
}

// Drawing lifecycle messages are delivered before player activity when the bot is busy.
export const sendDrawingStarted = data => enqueue(drawingStartedMessage(data), true)
export const sendDrawingClosed = data => enqueue(drawingClosedMessage(data), true)
export const sendDrawingResult = data => enqueue(drawingResultMessage(data), true)
export const sendDrawingDayEnded = data => enqueue(drawingDayEndedMessage(data), true)
export const sendBetActivity = data => enqueue(betMessage(data))
export const sendRechargeResultActivity = data => enqueue(rechargeResultMessage(data))
export const sendWithdrawResultActivity = data => enqueue(withdrawResultMessage(data))
export const sendCommissionWithdrawResultActivity = data => enqueue(commissionWithdrawResultMessage(data))
