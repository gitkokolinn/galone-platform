'use strict'
// Direct Telegram error alerts. Deliberately no SQL: the alert path must still
// work when the database itself is unavailable.
import {createHash} from 'node:crypto'
import {esc} from './telegram.js'
import {formatMmt} from '../lib/time.js'
import {sendActivityError} from './activityFeed.js'

const DEDUPE_MS = 5 * 60 * 1000
const MAX_PER_MINUTE = 20
const seen = new Map()
let minuteStart = 0, minuteCount = 0

const DEPENDENCY_CODES = new Set(['ECONNREFUSED','ECONNRESET','ETIMEDOUT','ENOTFOUND','EAI_AGAIN','EPIPE','EHOSTUNREACH'])
const redact = value => String(value || '')
  .replace(/\b\d{8,10}:[A-Za-z0-9_-]{30,}\b/g, '[redacted-token]')
  .replace(/\bsk-[A-Za-z0-9_-]{12,}\b/g, '[redacted-key]')
  .slice(0, 900)

export function classifyError(error) {
  const status = Number(error?.statusCode)
  const code = String(error?.code || error?.cause?.code || '')
  if (status === 429 || code === 'ETELEGRAM') return 'rate-limit'
  if (Number.isInteger(status) && status >= 400 && status < 500) return 'expected'
  if (/^ER_/.test(code)) return 'database'
  if (DEPENDENCY_CODES.has(code)) return 'network'
  return 'code'
}

export function errorLocation(error) {
  const stack = String(error?.stack || '')
  for (const line of stack.split('\n')) {
    const match = line.match(/\(?((?:[A-Za-z]:[\\/]|\/|file:\/\/\/)?[^()\s]+):(\d+):(\d+)\)?/)
    if (!match) continue
    const file = match[1].replace(/\\/g, '/')
    if (/node_modules|node:internal|internal\/[^/]+\.js/.test(file)) continue
    const api = file.indexOf('/api/')
    return {file: api >= 0 ? file.slice(api + 1) : file, line: Number(match[2]), column: Number(match[3])}
  }
  return null
}

export function formatErrorAlert(error, context = {}) {
  const type = classifyError(error)
  const code = String(error?.code || error?.cause?.code || '')
  const status = Number(error?.statusCode) || null
  const location = errorLocation(error)
  const message = redact(error?.message || error?.cause?.message || String(error || 'Unknown error'))
  const source = String(context.source || 'api')
  const method = String(context.method || '').toUpperCase()
  const route = redact(context.route || '')
  const lines = [
    '🚨 <b>Error detected</b>',
    `<b>Source:</b> ${esc(source)}`,
    `<b>Type:</b> ${esc(type === 'code' ? 'Code error' : type === 'database' ? 'Database error' : type === 'network' ? 'Network error' : type === 'rate-limit' ? 'Rate limit' : 'Unexpected error')}`,
    route && `${method ? `<b>Route:</b> ${esc(method)} ` : '<b>Route:</b> '}${esc(route)}`,
    location && `<b>Where:</b> ${esc(`${location.file}:${location.line}:${location.column}`)}`,
    `<b>Message:</b> ${esc(message)}`,
    code && `<b>Code:</b> ${esc(code)}`,
    status && `<b>HTTP:</b> ${status}`,
    (type === 'database' || type === 'network' || type === 'rate-limit') && `<b>Reason:</b> ${esc(dependencyReason(type, code, status))}`,
    `<b>Time:</b> ${esc(formatMmt(new Date()))}`,
    `<b>Fingerprint:</b> ${esc(fingerprint(error, type, location, message))}`
  ].filter(Boolean)
  const stack = redact(error?.stack || '').slice(0, 700)
  if (type === 'code' && stack) lines.push(`<b>Stack:</b>\n<pre>${esc(stack)}</pre>`)
  return lines.join('\n').slice(0, 3900)
}

function dependencyReason(type, code, status) {
  if (type === 'database') return `Database rejected the operation${code ? ` (${code})` : ''}`
  if (type === 'network') return `A required service could not be reached${code ? ` (${code})` : ''}`
  if (type === 'rate-limit') return `Telegram rate limit${status ? ` (HTTP ${status})` : ''}; retry later`
  return 'External dependency failure'
}

function fingerprint(error, type, location, message) {
  return createHash('sha256').update([type, error?.code || error?.cause?.code || '', location?.file || '', location?.line || '', message].join('|')).digest('hex').slice(0, 12)
}

function isDuplicate(error, type, location, message) {
  const key = `${type}|${error?.code || error?.cause?.code || ''}|${location?.file || ''}:${location?.line || ''}|${message}`
  const now = Date.now()
  if (minuteStart === 0 || now - minuteStart >= 60_000) { minuteStart = now; minuteCount = 0 }
  if (minuteCount >= MAX_PER_MINUTE) return true
  const prior = seen.get(key)
  if (prior && now - prior < DEDUPE_MS) return true
  seen.set(key, now)
  minuteCount++
  if (seen.size > 500) for (const [entry, at] of seen) if (now - at > DEDUPE_MS) seen.delete(entry)
  return false
}

export async function reportError(error, context = {}) {
  try {
    if (process.env.GALONE_TESTING === 'true') return null
    const type = classifyError(error)
    if (type === 'expected') return null
    const location = errorLocation(error)
    const message = redact(error?.message || error?.cause?.message || String(error || 'Unknown error'))
    if (isDuplicate(error, type, location, message)) return null
    return await sendActivityError(formatErrorAlert(error, context))
  } catch (failure) {
    console.error('Error alert failed:', failure?.message || failure)
    return null
  }
}

export function installProcessErrorHandlers() {
  if (globalThis.__galoneErrorHandlers) return
  globalThis.__galoneErrorHandlers = true
  process.on('unhandledRejection', reason => {
    console.error('Unhandled rejection:', reason)
    void reportError(reason, {source: 'process:unhandledRejection'})
  })
  process.on('uncaughtException', error => {
    console.error('Uncaught exception:', error)
    void reportError(error, {source: 'process:uncaughtException'})
    setTimeout(() => process.exit(1), 2000).unref()
  })
}
