'use strict'
// Myanmar Time (MMT) = UTC+06:30, no daylight saving. All business "days" are Myanmar days.
//
// DB_TZ_OFFSET_MIN = how many minutes the DATABASE clock is ahead of UTC (default 0 = DB runs in UTC,
// which is what the old code assumed). Only the NEW features that compare times use it.

export const MMT_OFFSET_MIN = 390
export const DB_TZ_OFFSET_MIN = Number(process.env.DB_TZ_OFFSET_MIN || 0)

const pad = n => String(n).padStart(2, '0')

// A Date shifted so that its getUTC*() getters read Myanmar wall-clock time.
export function toMmt(d = new Date()) {
  return new Date(d.getTime() + MMT_OFFSET_MIN * 60000)
}

export function mmtDateStr(d = new Date()) {
  const m = toMmt(d)
  return `${m.getUTCFullYear()}-${pad(m.getUTCMonth() + 1)}-${pad(m.getUTCDate())}`
}

export function mmtMinuteOfDay(d = new Date()) {
  const m = toMmt(d)
  return m.getUTCHours() * 60 + m.getUTCMinutes()
}

// the instant (a real Date) at which Myanmar wall clock reads y-mo-day h:mi
export function mmtWallToUtc(y, mo, day, h = 0, mi = 0) {
  return new Date(Date.UTC(y, mo - 1, day, h, mi) - MMT_OFFSET_MIN * 60000)
}

// 'YYYY-MM-DD HH:mm' in Myanmar time
export function formatMmt(d) {
  if (!d) return null
  const m = toMmt(d)
  return `${m.getUTCFullYear()}-${pad(m.getUTCMonth() + 1)}-${pad(m.getUTCDate())} ${pad(m.getUTCHours())}:${pad(m.getUTCMinutes())}`
}

// { date: '2026-11-12', time: '12:00 PM' } — used to fill [နေ့ရက်] / [အချိန်] in announcements
export function mmtDateTimeParts(d) {
  const m = toMmt(d)
  let h = m.getUTCHours()
  const ap = h >= 12 ? 'PM' : 'AM'
  h = h % 12 || 12
  return {
    date: `${m.getUTCFullYear()}-${pad(m.getUTCMonth() + 1)}-${pad(m.getUTCDate())}`,
    time: `${h}:${pad(m.getUTCMinutes())} ${ap}`
  }
}

// Date -> 'YYYY-MM-DD HH:mm:ss' in DB clock (for writing DATETIME columns from JS)
export function dateToDbStr(d) {
  const s = new Date(d.getTime() + DB_TZ_OFFSET_MIN * 60000)
  return `${s.getUTCFullYear()}-${pad(s.getUTCMonth() + 1)}-${pad(s.getUTCDate())} ${pad(s.getUTCHours())}:${pad(s.getUTCMinutes())}:${pad(s.getUTCSeconds())}`
}

// 'YYYY-MM-DD HH:mm:ss' (DB clock) -> real Date. Also accepts a Date that mysql2 already built.
export function dbStrToDate(v) {
  if (!v) return null
  if (v instanceof Date) {
    // mysql2 (timezone 'local') builds Dates in node-local time; re-read its wall clock as DB clock
    return new Date(Date.UTC(v.getFullYear(), v.getMonth(), v.getDate(), v.getHours(), v.getMinutes(), v.getSeconds()) - DB_TZ_OFFSET_MIN * 60000)
  }
  const m = /^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)(?::(\d\d))?/.exec(String(v))
  if (!m) return null
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) - DB_TZ_OFFSET_MIN * 60000)
}

export function isoOrNull(v) {
  const d = dbStrToDate(v)
  return d ? d.toISOString() : null
}

// Admin input. A string WITH an explicit offset/Z is honoured; a bare 'YYYY-MM-DD HH:mm' is Myanmar time.
export function parseAdminDateTime(input) {
  if (input === undefined || input === null || input === '') return null
  if (input instanceof Date) return input
  const s = String(input).trim()
  if (/[zZ]$|[+-]\d\d:?\d\d$/.test(s)) {
    const d = new Date(s)
    return Number.isNaN(d.getTime()) ? undefined : d
  }
  const m = /^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)(?::(\d\d))?$/.exec(s)
  if (!m) return undefined
  return mmtWallToUtc(+m[1], +m[2], +m[3], +m[4], +m[5])
}

// SQL: Myanmar calendar date of a DATETIME column (DB clock -> MMT)
export function mmtDateSql(col) {
  return `DATE(DATE_ADD(${col}, INTERVAL ${MMT_OFFSET_MIN - DB_TZ_OFFSET_MIN} MINUTE))`
}

export function fmtKs(n) {
  return Math.trunc(Number(n) || 0).toLocaleString('en-US')
}


// Half-open Myanmar calendar day expressed in the configured database clock.
export function mmtDayBounds(now = new Date()) {
  const m = toMmt(now)
  const start = mmtWallToUtc(m.getUTCFullYear(), m.getUTCMonth() + 1, m.getUTCDate())
  return { start: dateToDbStr(start), end: dateToDbStr(new Date(start.getTime() + 86400000)), date: mmtDateStr(now) }
}
