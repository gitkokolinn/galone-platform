import './guard.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {
  betMessage, betCancelledMessage, betRefundedMessage, withBetStatus, rechargeResultMessage, withdrawResultMessage, commissionWithdrawResultMessage,
  drawingStartedMessage, drawingClosedMessage, drawingResultMessage, drawingCancelledMessage, drawingDayEndedMessage,
  sendBetActivity, sendDrawingClosed, editTelegramMessage, sendActivityDocument
} from '../src/services/activityFeed.js'

const at = new Date('2026-12-01T17:30:00Z') // 2026-12-02 00:00 in Myanmar time

test('bet activity is one short line and cancellation/refund status is obvious', () => {
  const data = { username: '<Alice>', userId: 1001, playId: 45, animals: ['ကျား', 'ဆင်'], totalAmount: 2000, kind: 'two', balance: 9000, at }
  const text = betMessage(data)
  assert.equal(text, '🎲 &lt;Alice&gt; ကျား ဆင် 2,000')
  assert.ok(!text.includes('<Alice>'))
  assert.ok(!text.includes('#45'))
  assert.ok(!text.includes('\n'))
  assert.equal(betCancelledMessage(data), '&lt;Alice&gt; ကျား ဆင် 2,000 🚫')
  assert.equal(betRefundedMessage(data), '&lt;Alice&gt; ကျား ဆင် 2,000 ↩️')
  assert.equal(betMessage({ ...data, animals: ['ကျား', 'ဆင်'], totalAmount: 1500, part: 2, parts: 3 }), '🎲 3-animal 2/3 | &lt;Alice&gt; ကျား ဆင် 1,500')
  assert.equal(withBetStatus('🎲 3-animal 2/3 | &lt;Alice&gt; ကျား ဆင် 1,500', 'refunded'), '3-animal 2/3 | &lt;Alice&gt; ကျား ဆင် 1,500 ↩️')
  // Result-based emojis are temporarily disabled. Restore these assertions with the feature:
  // assert.equal(withBetStatus('🎲 &lt;Alice&gt; ကျား ဆင် 2,000', 'true'), '&lt;Alice&gt; ကျား ဆင် 2,000 ✅')
  // assert.equal(withBetStatus('🎲 &lt;Alice&gt; ကျား ဆင် 2,000', 'false'), '&lt;Alice&gt; ကျား ဆင် 2,000 ❌')
})

test('wallet result messages are one short line with a clear status', () => {
  const base = { username: 'Alice', userId: 1001, requestId: 77, amount: 10000, method: 'K Pay', actor: 'staff1', at }
  const deposit = rechargeResultMessage({ ...base, status: 'approved' })
  assert.equal(deposit, '💰 Alice 10,000 Ks ငွေသွင်း ✅')
  const deniedWithdraw = withdrawResultMessage({ ...base, status: 'denied' })
  assert.equal(deniedWithdraw, '🏧 Alice 10,000 Ks ငွေထုတ် ❌')
  const cancelledWithdraw = withdrawResultMessage({ ...base, status: 'cancelled' })
  assert.equal(cancelledWithdraw, '🏧 Alice 10,000 Ks ငွေထုတ် 🚫')
  const commission = commissionWithdrawResultMessage({ ...base, status: 'cancelled' })
  assert.equal(commission, '🤝 Alice 10,000 Ks ကော်မရှင် 🚫')
  for (const text of [deposit, deniedWithdraw, cancelledWithdraw, commission]) {
    assert.ok(!text.includes('K Pay'))
    assert.ok(!text.includes('staff1'))
    assert.ok(!text.includes('#77'))
    assert.ok(!text.includes('\n'))
  }
})

test('drawing lifecycle messages use the compact Myanmar templates', () => {
  const started = drawingStartedMessage({ drawingId: 55184, at })
  assert.match(started, /^🌟ပွဲစဉ် ➖ 55184\n✅ လောင်းကြေး ဖွင့်လိုက်ပါပြီ!\n➖{10}$/)
  const closed = drawingClosedMessage({
    drawingId: 55184,
    bets: [
      { username: 'user_8714848023', animals: ['ကျား', 'ပုဇွန်'], amount: 1500, multiplier: 5 },
      { username: 'Kway K_VIP', animals: ['ကျား', 'ဆင်'], amount: 1500, multiplier: 5 }
    ],
    at
  })
  assert.match(closed, /^✨ပွဲစဉ် ➖ 55184\n➖လောင်းကြေးပိတ်ပါပြီ!➖/)
  assert.match(closed, /user_8714848023  ➖ ကျား ပုဇွန် 1,500 \(5ဆ\)/)
  assert.match(closed, /Kway K_VIP  ➖ ကျား ဆင် 1,500 \(5ဆ\)/)
  assert.match(closed, /➖{10}$/)
  const result = drawingResultMessage({
    drawingId: 55183,
    results: ['ကျား', 'ကျား', 'ငါး'],
    winners: [{ username: 'Kway K_VIP', animals: ['ကျား', 'ငါး'], amount: 1500, payout: 9000, balance: 13000 }],
    at
  })
  assert.match(result, /^🎉ပွဲစဉ်  ➖ 55183\n💥ဂလုံးဂလုံး ရလဒ် 💥\n ကျား🐯 , ကျား🐯 , ငါး🐟\n➖{10}/)
  assert.match(result, /Kway K_VIP ➖ ကျား ငါး > 1,500\(လောင်းကြေး\) \+ 7,500\(ဒိုင်လျော်ကြေး\)   = 9,000\(နိုင်ကြေး\)/)
  assert.match(result, /💰လက်ကျန်ငွေ  ➖ 4,000 \+ 9,000 = 13,000Ks/)
  const refund = drawingCancelledMessage({ drawingId: 55156, at })
  assert.match(refund, /^🎉ပွဲစဉ် ➖ 55156\n💥ဂလုံးဂလုံး ရလဒ် 💥\n ❌ , ❌ , ❌/)
  assert.match(refund, /ယခုပွဲစဉ်အား ပယ်ဖျက်လိုက်ပါပြီ။ လောင်းကြေးအားလုံး ပြန်အမ်းပါမည်။/)
  const ended = drawingDayEndedMessage({ at })
  assert.match(ended, /2026-12-02/)
})

test('the activity feed never prints the bot token and is silent in local testing', async () => {
  const built = [
    betMessage({ username: 'A', userId: 1, playId: 1, animals: ['ကျား'], totalAmount: 1000, balance: 0, at }),
    rechargeResultMessage({ username: 'A', userId: 1, requestId: 1, amount: 1000, method: 'K Pay', status: 'approved', at }),
    withdrawResultMessage({ username: 'A', userId: 1, requestId: 1, amount: 1000, method: 'K Pay', status: 'denied', at }),
    commissionWithdrawResultMessage({ username: 'A', userId: 1, requestId: 1, amount: 1000, method: 'K Pay', status: 'approved', at }),
    drawingStartedMessage({ drawingId: 1, at }),
    drawingClosedMessage({ drawingId: 1, at }),
    drawingResultMessage({ drawingId: 1, results: ['ကျား', 'ဆင်', 'ငါး'], at }),
    drawingCancelledMessage({ drawingId: 1, at }),
    drawingDayEndedMessage({ at })
  ]
  assert.ok(built.every(text => !text.includes('8742566727') && !text.includes('AAHvGDX')))
  const nativeFetch = globalThis.fetch
  let network = false
  globalThis.fetch = () => { network = true; return Promise.reject(Error('blocked by test')) }
  try {
    sendBetActivity({ username: 'A', userId: 1, playId: 1, animals: ['ကျား'], totalAmount: 1000, balance: 0, at })
    await new Promise(resolve => setTimeout(resolve, 25))
    assert.equal(network, false)
  } finally {
    globalThis.fetch = nativeFetch
  }
})

test('a database dump is posted as a Telegram document', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'galone-activity-doc-'))
  const file = join(directory, 'backup.sql.gz')
  await writeFile(file, 'dump-bytes')
  const nativeFetch = globalThis.fetch
  let call
  process.env.GALONE_TESTING = 'false'
  globalThis.fetch = async (url, init) => {
    call = { url, init }
    return { status: 200, json: async () => ({ ok: true, result: { message_id: 5 } }) }
  }
  try {
    const result = await sendActivityDocument({ chatId: '-1005991244930', filePath: file, filename: 'backup.sql.gz', caption: '<b>Daily</b>' })
    assert.equal(result.ok, true)
    assert.match(call.url, /\/sendDocument$/)
    assert.ok(call.init.body instanceof FormData)
    assert.equal(call.init.body.get('chat_id'), '-1005991244930')
    assert.equal(call.init.body.get('caption'), '<b>Daily</b>')
    assert.equal(call.init.body.get('document').size, Buffer.byteLength('dump-bytes'))
  } finally {
    globalThis.fetch = nativeFetch
    process.env.GALONE_TESTING = 'true'
    await rm(directory, { recursive: true, force: true })
  }
})

test('a placed bet returns its Telegram message id and cancellation edits it', async () => {
  const nativeFetch = globalThis.fetch
  const calls = []
  process.env.GALONE_TESTING = 'false'
  globalThis.fetch = async (url, init) => {
    calls.push({ url, body: init.body ? JSON.parse(init.body) : null })
    return { status: 200, json: async () => ({ ok: true, result: { message_id: 321 } }) }
  }
  try {
    const messageId = await sendBetActivity({ username: 'Alice', userId: 1, playId: 5, animals: ['ကျား', 'ဆင်'], totalAmount: 1500 })
    assert.equal(messageId, 321)
    await editTelegramMessage(321, '🚫 Alice ကျား ဆင် 1,500 ပယ်ဖျက်ပြီး')
    assert.match(calls.at(-1).url, /\/editMessageText$/)
    assert.equal(calls.at(-1).body.message_id, 321)
    assert.match(calls.at(-1).body.text, /ပယ်ဖျက်ပြီး/)
  } finally {
    globalThis.fetch = nativeFetch
    process.env.GALONE_TESTING = 'true'
  }
})

test('a drawing notice is posted once as a photo to the configured activity group', async () => {
  const nativeFetch = globalThis.fetch
  const calls = []
  process.env.GALONE_TESTING = 'false'
  globalThis.fetch = async (url, init) => {
    calls.push({ url, body: init.body })
    return { status: 200, json: async () => ({ ok: true, result: { message_id: 1, chat: { id: -1005857908544 } } }) }
  }
  try {
    sendDrawingClosed({ drawingId: 9 })
    await new Promise(resolve => setTimeout(resolve, 120))
    assert.equal(calls.length, 1)
    assert.match(calls[0].url, /^https:\/\/api\.telegram\.org\/bot[^/]+\/sendPhoto$/)
    assert.ok(calls[0].body instanceof FormData)
    assert.equal(calls[0].body.get('chat_id'), '-1005857908544')
    assert.equal(calls[0].body.get('parse_mode'), 'HTML')
    assert.equal(calls[0].body.get('photo').size > 0, true)
    assert.match(calls[0].body.get('caption'), /✨ပွဲစဉ် ➖ 9/)
  } finally {
    globalThis.fetch = nativeFetch
    process.env.GALONE_TESTING = 'true'
  }
})
