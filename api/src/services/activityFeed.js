'use strict'
// Dedicated Telegram activity feed for player activity, wallet requests and
// drawing lifecycle messages. The bot token and chat id live here on purpose:
// this deployment cannot add them to .env. Do not print or log the token.
import { esc } from './telegram.js'
import { formatMmt, mmtDateStr, fmtKs } from '../lib/time.js'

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

export function rechargeMessage({ username, userId, requestId, amount, method, accountName, accountNumber, transactionNumber, balance, at = new Date() }) {
  return [
    '📥 <b>ငွေသွင်း တောင်းဆိုမှု အသစ်</b>',
    LINE,
    `👤 ကစားသူ: <b>${esc(username)}</b>`,
    `🆔 ကစားသူ အမှတ်: <b>#${esc(userId)}</b>`,
    `🧾 တောင်းဆိုမှု အမှတ်: <b>#${esc(requestId)}</b>`,
    `💵 ငွေပမာဏ: <b>${money(amount)}</b>`,
    `💳 နည်းလမ်း: <b>${esc(method)}</b>`,
    `🏦 အကောင့်အမည်: <b>${esc(accountName)}</b>`,
    `📱 ဖုန်းနံပါတ်: <b>${esc(accountNumber)}</b>`,
    `🔖 ငွေလွှဲအမှတ်: <b>${esc(transactionNumber)}</b>`,
    `💰 လက်ကျန်ငွေ: <b>${money(balance)}</b>`,
    '⏳ အခြေအနေ: <b>စောင့်ဆိုင်းနေသည်</b>',
    `🕒 အချိန်: <b>${stamp(at)}</b>`
  ].join('\n')
}

export function withdrawMessage({ username, userId, requestId, amount, method, accountName, accountNumber, balance, at = new Date() }) {
  return [
    '📤 <b>ငွေထုတ် တောင်းဆိုမှု အသစ်</b>',
    LINE,
    `👤 ကစားသူ: <b>${esc(username)}</b>`,
    `🆔 ကစားသူ အမှတ်: <b>#${esc(userId)}</b>`,
    `🧾 တောင်းဆိုမှု အမှတ်: <b>#${esc(requestId)}</b>`,
    `💵 ငွေပမာဏ: <b>${money(amount)}</b>`,
    `💳 နည်းလမ်း: <b>${esc(method)}</b>`,
    `🏦 အကောင့်အမည်: <b>${esc(accountName)}</b>`,
    `📱 ဖုန်းနံပါတ်: <b>${esc(accountNumber)}</b>`,
    `💰 လက်ကျန်ငွေ (ထိန်းပြီးနောက်): <b>${money(balance)}</b>`,
    '⏳ အခြေအနေ: <b>စောင့်ဆိုင်းနေသည်</b>',
    `🕒 အချိန်: <b>${stamp(at)}</b>`
  ].join('\n')
}

export function commissionWithdrawMessage({ username, userId, requestId, amount, method, accountName, accountNumber, commissionBalance, at = new Date() }) {
  return [
    '💎 <b>ကော်မရှင် ငွေထုတ် တောင်းဆိုမှု အသစ်</b>',
    LINE,
    `👤 ကစားသူ: <b>${esc(username)}</b>`,
    `🆔 ကစားသူ အမှတ်: <b>#${esc(userId)}</b>`,
    `🧾 တောင်းဆိုမှု အမှတ်: <b>#${esc(requestId)}</b>`,
    `💵 ငွေပမာဏ: <b>${money(amount)}</b>`,
    `💳 နည်းလမ်း: <b>${esc(method)}</b>`,
    `🏦 အကောင့်အမည်: <b>${esc(accountName)}</b>`,
    `📱 ဖုန်းနံပါတ်: <b>${esc(accountNumber)}</b>`,
    `💠 ကော်မရှင် လက်ကျန်ငွေ: <b>${money(commissionBalance)}</b>`,
    '⏳ အခြေအနေ: <b>စောင့်ဆိုင်းနေသည်</b>',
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
export const sendRechargeActivity = data => enqueue(rechargeMessage(data))
export const sendWithdrawActivity = data => enqueue(withdrawMessage(data))
export const sendCommissionWithdrawActivity = data => enqueue(commissionWithdrawMessage(data))
