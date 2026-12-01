import './guard.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  betMessage, rechargeMessage, withdrawMessage, commissionWithdrawMessage,
  drawingStartedMessage, drawingClosedMessage, drawingResultMessage, drawingDayEndedMessage,
  sendBetActivity, sendDrawingClosed
} from '../src/services/activityFeed.js'

const at = new Date('2026-12-01T17:30:00Z') // 2026-12-02 00:00 in Myanmar time

test('bet activity message formats animals, amount, balance and escapes the player name', () => {
  const text = betMessage({ username: '<Alice>', userId: 1001, playId: 45, animals: ['ကျား', 'ဆင်'], totalAmount: 2000, kind: 'two', balance: 9000, at })
  assert.match(text, /လောင်းကြေး အသစ်/)
  assert.match(text, /&lt;Alice&gt;/)
  assert.ok(!text.includes('<Alice>'))
  assert.match(text, /🐯 ကျား\s+\+\s+🐘 ဆင်/)
  assert.match(text, /2 ကွက်/)
  assert.match(text, /2,000 Ks/)
  assert.match(text, /#45/)
  assert.match(text, /#1001/)
  assert.match(text, /2026-12-02 00:00/)
})

test('wallet activity messages carry request, method and available balance', () => {
  const base = { username: 'Alice', userId: 1001, requestId: 77, amount: 10000, method: 'K Pay', accountName: 'A & B', accountNumber: '09123456789', at }
  const recharge = rechargeMessage({ ...base, transactionNumber: 'TX<1>', balance: 5000 })
  assert.match(recharge, /ငွေသွင်း တောင်းဆိုမှု/)
  assert.match(recharge, /#77/)
  assert.match(recharge, /10,000 Ks/)
  assert.match(recharge, /K Pay/)
  assert.match(recharge, /A &amp; B/)
  assert.match(recharge, /TX&lt;1&gt;/)
  assert.match(recharge, /စောင့်ဆိုင်းနေသည်/)

  const withdraw = withdrawMessage({ ...base, balance: 15000 })
  assert.match(withdraw, /ငွေထုတ် တောင်းဆိုမှု/)
  assert.match(withdraw, /15,000 Ks/)

  const commission = commissionWithdrawMessage({ ...base, commissionBalance: 3200 })
  assert.match(commission, /ကော်မရှင် ငွေထုတ်/)
  assert.match(commission, /3,200 Ks/)
})

test('drawing lifecycle messages keep their own message style and content', () => {
  assert.match(drawingStartedMessage({ drawingId: 46, bettingSeconds: 89, at }), /#46/)
  assert.match(drawingStartedMessage({ drawingId: 46, bettingSeconds: 89, at }), /89 စက္ကန့်/)
  assert.match(drawingClosedMessage({ drawingId: 46, at }), /လောင်းကြေး ပိတ်ပါပြီ/)
  assert.match(drawingClosedMessage({ drawingId: 46, at }), /#46/)
  const result = drawingResultMessage({ drawingId: 46, results: ['ကျား', 'ဆင်', 'ငါး'], at })
  assert.match(result, /ရလဒ်ထွက်ပါပြီ/)
  assert.match(result, /🐯 ကျား\s+\+\s+🐘 ဆင်\s+\+\s+🐟 ငါး/)
  const ended = drawingDayEndedMessage({ at })
  assert.match(ended, /ယနေ့ ပွဲများ ပြီးဆုံးပါပြီ/)
  assert.match(ended, /2026-12-02/)
})

test('the activity feed never prints the bot token and is silent in local testing', async () => {
  const built = [
    betMessage({ username: 'A', userId: 1, playId: 1, animals: ['ကျား'], totalAmount: 1000, balance: 0, at }),
    rechargeMessage({ username: 'A', userId: 1, requestId: 1, amount: 1000, method: 'K Pay', accountName: 'A', accountNumber: '09', transactionNumber: 'T', balance: 0, at }),
    withdrawMessage({ username: 'A', userId: 1, requestId: 1, amount: 1000, method: 'K Pay', accountName: 'A', accountNumber: '09', balance: 0, at }),
    commissionWithdrawMessage({ username: 'A', userId: 1, requestId: 1, amount: 1000, method: 'K Pay', accountName: 'A', accountNumber: '09', commissionBalance: 0, at }),
    drawingStartedMessage({ drawingId: 1, bettingSeconds: 89, at }),
    drawingClosedMessage({ drawingId: 1, at }),
    drawingResultMessage({ drawingId: 1, results: ['ကျား', 'ဆင်', 'ငါး'], at }),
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

test('a drawing notice is posted once to the configured activity group', async () => {
  const nativeFetch = globalThis.fetch
  const calls = []
  process.env.GALONE_TESTING = 'false'
  globalThis.fetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) })
    return { status: 200, json: async () => ({ ok: true, result: { message_id: 1, chat: { id: -1005857908544 } } }) }
  }
  try {
    sendDrawingClosed({ drawingId: 9 })
    await new Promise(resolve => setTimeout(resolve, 80))
    assert.equal(calls.length, 1)
    assert.match(calls[0].url, /^https:\/\/api\.telegram\.org\/bot[^/]+\/sendMessage$/)
    assert.equal(String(calls[0].body.chat_id), '-1005857908544')
    assert.equal(calls[0].body.parse_mode, 'HTML')
    assert.match(calls[0].body.text, /လောင်းကြေး ပိတ်ပါပြီ/)
  } finally {
    globalThis.fetch = nativeFetch
    process.env.GALONE_TESTING = 'true'
  }
})
