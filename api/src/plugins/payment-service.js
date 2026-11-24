'use strict'
import fp from 'fastify-plugin'
import { toMmt, mmtMinuteOfDay, mmtWallToUtc, formatMmt, dateToDbStr, dbStrToDate } from '../lib/time.js'
import { STAFF } from '../services/staffTexts.js'

// ── Payment service hours (Task 08) ──────────────────────────────────────
// Deposit/withdraw service: AUTO open 11:30 → 00:30 (next day) Myanmar time.
// (The GAME hours 12:00 PM–12:00 AM are NOT handled here; they stay in the bot.)
// Manual /payment_on and /payment_off beat the schedule, and are reset at the next payment cycle:
//   manual OPEN   → stays open until the end of the current/next scheduled window (00:30 close), or a manual close
//   manual CLOSED → stays closed until the next scheduled window starts (11:30), or a manual open

const OPEN_MIN = 11 * 60 + 30
const CLOSE_MIN = 30

function ymd(d) { const m = toMmt(d); return [m.getUTCFullYear(), m.getUTCMonth() + 1, m.getUTCDate()] }
function addDays([y, m, d], n) {
  const t = new Date(Date.UTC(y, m - 1, d + n))
  return [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()]
}
function windowFrom(startYmd) {
  const [y, m, d] = startYmd
  return { start: mmtWallToUtc(y, m, d, 11, 30), end: mmtWallToUtc(...addDays(startYmd, 1), 0, 30) }
}

export function scheduleInfo(now = new Date()) {
  const min = mmtMinuteOfDay(now)
  const today = ymd(now)
  if (min >= OPEN_MIN) return { inside: true, current: windowFrom(today), next: windowFrom(addDays(today, 1)) }
  if (min < CLOSE_MIN) return { inside: true, current: windowFrom(addDays(today, -1)), next: windowFrom(today) }
  return { inside: false, current: null, next: windowFrom(today) }
}

export function overrideUntilFor(mode, now = new Date()) {
  const s = scheduleInfo(now)
  if (mode === 'open') return s.inside ? s.current.end : s.next.end
  return s.next.start // 'closed'
}

export function computePaymentState(row, now = new Date()) {
  const sched = scheduleInfo(now)
  const override = row?.payment_override || 'none'
  const until = dbStrToDate(row?.payment_override_until)
  const manualActive = override !== 'none' && until && now < until
  const open = manualActive ? override === 'open' : sched.inside
  const mode = manualActive ? 'MANUAL' : 'AUTO'
  const myanmarTime = formatMmt(now)
  return {
    open,
    mode,
    override: manualActive ? override : 'none',
    override_until: manualActive ? until.toISOString() : null,
    override_by: manualActive ? (row.payment_override_by || null) : null,
    reason: open ? null : manualActive ? 'manual_closed' : 'outside_service_hours',
    next_open_at: open ? null : (manualActive ? until : sched.next.start).toISOString(),
    closes_at: open ? (manualActive ? until : sched.current.end).toISOString() : null,
    scheduled_open: sched.inside,
    schedule: { open: '11:30', close: '00:30', timezone: 'Asia/Yangon (UTC+06:30)' },
    myanmar_time: myanmarTime,
    status_line: STAFF.paymentStatusLine(open, mode, myanmarTime)
  }
}

function actorLabel(actor) {
  if (!actor) return 'system'
  if (typeof actor === 'string') return actor.slice(0, 100)
  const id = actor.telegram_id || actor.id || ''
  return `${actor.name || actor.username || ''}${id ? `(${id})` : ''}`.slice(0, 100) || 'unknown'
}

export const PAYMENT_SERVICES = ['deposit', 'withdraw']
const validService = service => PAYMENT_SERVICES.includes(service)
const prefixFor = service => `payment_${service}_`
const statusKeys = ['open','mode','reason','next_open_at','closes_at','scheduled_open','schedule','myanmar_time','revision','server_time']

export function computePaymentServiceState(row, service, now = new Date()) {
  if (!validService(service)) throw new TypeError('Unknown payment service')
  const prefix = prefixFor(service)
  // Pure helper/backward fixtures may not yet contain the newly migrated columns.
  const source = row?.[prefix + 'override'] == null ? row : {
    payment_override: row[prefix + 'override'],
    payment_override_until: row[prefix + 'override_until'],
    payment_override_by: row[prefix + 'override_by']
  }
  const state = computePaymentState(source, now)
  return {...state, service, revision: Number(row?.payment_service_revision || 0), server_time: now.toISOString()}
}

export function computePaymentServices(row, now = new Date()) {
  const services = Object.fromEntries(PAYMENT_SERVICES.map(service => [service, computePaymentServiceState(row, service, now)]))
  const states = Object.values(services), open = states.every(state => state.open)
  const manual = states.some(state => state.mode === 'MANUAL')
  const dateBoundary = (values, latest) => {
    const dates = values.filter(Boolean).map(value => Date.parse(value)).filter(Number.isFinite)
    return dates.length ? new Date(latest ? Math.max(...dates) : Math.min(...dates)).toISOString() : null
  }
  const next = open ? null : dateBoundary(states.filter(state => !state.open).map(state => state.next_open_at), true)
  const closes = open ? dateBoundary(states.map(state => state.closes_at), false) : null
  const mode = manual ? 'MANUAL' : 'AUTO'
  const sameAvailability = states.every(state => state.open === states[0].open)
  return {
    open, mode,
    override: manual ? (open ? 'open' : 'closed') : 'none',
    override_until: manual ? (open ? closes : next) : null,
    override_by: manual ? [...new Set(states.filter(state => state.mode === 'MANUAL').map(state => state.override_by).filter(Boolean))].join(', ').slice(0,100) || null : null,
    reason: open ? null : states.some(state => !state.open && state.reason === 'manual_closed') ? 'manual_closed' : 'outside_service_hours',
    next_open_at: next, closes_at: closes,
    scheduled_open: states[0].scheduled_open, schedule: states[0].schedule,
    myanmar_time: states[0].myanmar_time,
    status_line: sameAvailability ? STAFF.paymentStatusLine(open, mode, states[0].myanmar_time) :
      `ငွေသွင်း: ${services.deposit.open ? 'ဖွင့်' : 'ပိတ်'} • ငွေထုတ်: ${services.withdraw.open ? 'ဖွင့်' : 'ပိတ်'} • ${states[0].myanmar_time}`,
    revision: Number(row?.payment_service_revision || 0), server_time: now.toISOString(), services
  }
}

// Public clients need availability, not the identity of staff who changed it.
export function publicPaymentState(state) {
  const safe = Object.fromEntries(statusKeys.filter(key => state[key] !== undefined).map(key => [key,state[key]]))
  if (state.services) safe.services = Object.fromEntries(PAYMENT_SERVICES.map(service => [service,publicPaymentState(state.services[service])]))
  return safe
}

export async function ensurePaymentServiceSchema(db) {
  const [columns] = await db.query('SHOW COLUMNS FROM settings')
  const names = new Set(columns.map(column => column.Field))
  const additions = [['payment_service_revision','BIGINT UNSIGNED NOT NULL DEFAULT 0']]
  for (const service of PAYMENT_SERVICES) {
    const prefix = prefixFor(service)
    additions.push([prefix+'override','VARCHAR(20) NULL'],[prefix+'override_until','DATETIME NULL'],[prefix+'override_by','VARCHAR(100) NULL'],[prefix+'override_at','DATETIME NULL'])
  }
  for (const [name,type] of additions) if (!names.has(name)) {
    try { await db.query(`ALTER TABLE settings ADD COLUMN ${name} ${type}`) }
    catch (error) { if (error.code !== 'ER_DUP_FIELDNAME') throw error }
  }
  await db.query(`CREATE TABLE IF NOT EXISTS payment_events (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,action VARCHAR(30),actor VARCHAR(100),until_at DATETIME NULL,created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB`)
  const [eventColumns] = await db.query('SHOW COLUMNS FROM payment_events')
  for (const [name,type] of [['service','VARCHAR(20) NULL'],['detail','JSON NULL']]) if (!eventColumns.some(column => column.Field === name)) {
    try { await db.query(`ALTER TABLE payment_events ADD COLUMN ${name} ${type}`) }
    catch (error) { if (error.code !== 'ER_DUP_FIELDNAME') throw error }
  }
  // Copy the existing override exactly once; existing per-service values survive restarts.
  const connection = await db.getConnection()
  try {
    await connection.beginTransaction()
    const [[row]] = await connection.query('SELECT * FROM settings LIMIT 1 FOR UPDATE')
    if (row) {
      const assignments = [], values = []
      for (const service of PAYMENT_SERVICES) {
        const prefix = prefixFor(service)
        if (row[prefix+'override'] != null) continue
        for (const suffix of ['override','override_until','override_by','override_at']) {
          assignments.push(prefix+suffix+'=?')
          values.push(suffix === 'override' ? row.payment_override || 'none' : row['payment_'+suffix] ?? null)
        }
      }
      if (assignments.length) await connection.query(`UPDATE settings SET ${assignments.join(',')} WHERE id=?`,[...values,row.id])
    }
    await connection.commit()
  } catch (error) { await connection.rollback(); throw error }
  finally { connection.release() }
}

export default fp(async function paymentService(fastify) {
  await ensurePaymentServiceSchema(fastify.mysql)
  async function readRow(connection = fastify.mysql, lock = false) {
    const [[row]] = await connection.query(`SELECT * FROM settings LIMIT 1${lock ? ' FOR UPDATE' : ''}`)
    return row || null
  }
  async function paymentState(connection = fastify.mysql, service) {
    const row = await readRow(connection)
    return service === undefined ? computePaymentServices(row) : computePaymentServiceState(row, service)
  }
  async function writeProjection(connection,row,actor) {
    const state = computePaymentServices(row)
    // Old binaries/combined readers get a conservative BOTH-open projection.
    const override = state.mode === 'AUTO' ? 'none' : state.open ? 'open' : 'closed'
    const until = state.mode === 'AUTO' ? null : state.open ? state.closes_at : state.next_open_at
    await connection.query('UPDATE settings SET payment_override=?,payment_override_until=?,payment_override_by=?,payment_override_at=NOW() WHERE id=?',
      [override,until ? dateToDbStr(new Date(until)) : null,actor ?? row.payment_override_by ?? null,row.id])
  }
  async function setPaymentOverride(mode, actor = 'system', service, expectedRevision) {
    if (!['open','closed','auto'].includes(mode) || service !== undefined && !validService(service))
      throw Object.assign(new Error('Invalid payment service or mode'),{statusCode:400})
    const connection = await fastify.mysql.getConnection(), label = actorLabel(actor)
    const selected = service === undefined ? PAYMENT_SERVICES : [service]
    try {
      await connection.beginTransaction()
      const row = await readRow(connection,true)
      if (!row) throw new Error('Payment settings are unavailable')
      if(expectedRevision!==undefined&&Number(row.payment_service_revision||0)!==expectedRevision)throw Object.assign(new Error('ဝန်ဆောင်မှုအခြေအနေကို အခြားလုပ်ဆောင်ချက်က ပြောင်းထားပါပြီ။ နောက်ဆုံးအခြေအနေကို ပြန်စစ်ပြီးမှ အတည်ပြုပေးပါ။'),{statusCode:409})
      // A command may wait behind another operator at a schedule boundary.
      // Derive its override window only after it owns the settings row lock.
      const now = new Date(), until = mode === 'auto' ? null : overrideUntilFor(mode,now)
      const assignments = [], values = []
      for (const kind of selected) {
        const prefix = prefixFor(kind)
        for (const [suffix,value] of [['override',mode === 'auto' ? 'none' : mode],['override_until',until ? dateToDbStr(until) : null],['override_by',label],['override_at',dateToDbStr(now)]]) {
          assignments.push(prefix+suffix+'=?'); values.push(value); row[prefix+suffix] = value
        }
      }
      row.payment_service_revision = Number(row.payment_service_revision || 0) + 1
      assignments.push('payment_service_revision=?'); values.push(row.payment_service_revision)
      await connection.query(`UPDATE settings SET ${assignments.join(',')} WHERE id=?`,[...values,row.id])
      await writeProjection(connection,row,label)
      await connection.query('INSERT INTO payment_events(action,actor,until_at,service,detail,created_at) VALUES(?,?,?,?,?,NOW())',
        ['set_payment_service',label,until ? dateToDbStr(until) : null,service || 'both',JSON.stringify({service:service || 'both',mode,actor:label})])
      await connection.commit()
    } catch (error) { await connection.rollback(); throw error }
    finally { connection.release() }
    const state = await paymentState()
    announce(state)
    return state
  }

  let lastSignature = null, lastRevision = -1, lastObservedAt = -1
  const signature = state => JSON.stringify(PAYMENT_SERVICES.map(service => {
    const s = state.services[service]
    return [s.open,s.mode,s.override,s.override_until,s.override_by,s.reason,s.next_open_at,s.closes_at,s.scheduled_open]
  }))
  function announce(state) {
    const observedAt = Date.parse(state.server_time)
    if (state.revision < lastRevision || state.revision === lastRevision && observedAt < lastObservedAt) return
    lastRevision = state.revision; lastObservedAt = observedAt; lastSignature = signature(state)
    fastify.broadcastToAll({type:'payment_status',...publicPaymentState(state),timestamp:state.server_time})
    fastify.broadcastToAdmins('payment_status',state)
  }
  fastify.decorate('paymentState',paymentState)
  fastify.decorate('paymentServiceState',(service,connection) => paymentState(connection,service))
  fastify.decorate('setPaymentOverride',setPaymentOverride)

  async function tick() {
    try {
      let row = await readRow()
      if (!row) return
      const now = new Date()
      const hasExpired = PAYMENT_SERVICES.some(service => {
        const prefix = prefixFor(service), until = dbStrToDate(row[prefix+'override_until'])
        return row[prefix+'override'] && row[prefix+'override'] !== 'none' && (!until || now >= until)
      })
      if (hasExpired) {
        const connection = await fastify.mysql.getConnection()
        try {
          await connection.beginTransaction(); row = await readRow(connection,true)
          let changed = false
          for (const service of PAYMENT_SERVICES) {
            const prefix = prefixFor(service), until = dbStrToDate(row[prefix+'override_until'])
            if (row[prefix+'override'] && row[prefix+'override'] !== 'none' && (!until || now >= until)) {
              await connection.query(`UPDATE settings SET ${prefix}override='none',${prefix}override_until=NULL WHERE id=?`,[row.id])
              await connection.query('INSERT INTO payment_events(action,actor,until_at,service,detail,created_at) VALUES(?,?,?,?,?,NOW())',
                ['set_payment_service','system',until ? dateToDbStr(until) : null,service,JSON.stringify({service,mode:'auto',actor:'system',reason:'override_expired'})])
              row[prefix+'override']='none';row[prefix+'override_until']=null;changed=true
            }
          }
          if (changed) {
            row.payment_service_revision=Number(row.payment_service_revision||0)+1
            await connection.query('UPDATE settings SET payment_service_revision=? WHERE id=?',[row.payment_service_revision,row.id])
            await writeProjection(connection,row)
          }
          await connection.commit()
        } catch (error) { await connection.rollback(); throw error }
        finally { connection.release() }
      }
      const state = await paymentState()
      if (lastSignature === null) {lastSignature=signature(state);lastRevision=state.revision;lastObservedAt=Date.parse(state.server_time);return}
      if (signature(state) !== lastSignature) announce(state)
    } catch (error) { fastify.log.error(error,'payment tick failed') }
  }
  const timer = setInterval(tick,20_000);timer.unref?.()
  fastify.addHook('onReady',async()=>tick())
  fastify.addHook('onClose',async()=>clearInterval(timer))
})
