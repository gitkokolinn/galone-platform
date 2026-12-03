import test from 'node:test'
import assert from 'node:assert/strict'
import {forbiddenIntent,allowedBalanceQuery,categoryFor,humanRequest,isGreeting} from '../src/services/ai/intents.js'

test('own balance, commission and hold are allowed', () => {
  for (const text of ['what is my balance','my commission','how much is my withdraw hold','my withdrawal hold','ကျွန်တော့် လက်ကျန်ငွေ ဘယ်လောက်လဲ','ကျွန်မရဲ့ ကော်မရှင် ဘယ်လောက်လဲ','我的余额是多少','我的佣金余额']) {
    assert.equal(allowedBalanceQuery(text), true, text)
    assert.equal(forbiddenIntent(text).forbidden, false, text)
  }
})

test('commission rules are not mistaken for a balance request', () => {
  assert.equal(allowedBalanceQuery('commission rate'), false)
  assert.equal(allowedBalanceQuery('佣金规则'), false)
  assert.equal(allowedBalanceQuery('my commission'), true)
  assert.equal(allowedBalanceQuery('佣金多少'), true)
})

test('short greetings are recognised as greetings, not as no-answer handoffs', () => {
  for (const text of ['hi','hello','မင်္ဂလာပါ','ဟယ်လို','你好','您好']) assert.equal(isGreeting(text), true, text)
  assert.equal(isGreeting('hi, my withdrawal is pending'), false)
})

test('personal transaction, bet and other-user questions are handed off', () => {
  for (const text of ['why is my withdrawal pending','my deposit status','what did I win','my bet history','show me another user balance','my bonus status','my VIP level','ငါ့ငွေထုတ်တောင်းဆိုမှု အခြေအနေ','ငါ ဘယ်လောက် အနိုင်ရခဲ့လဲ','我的提现申请状态','我赢了多少','其他玩家的余额','我的奖励状态']) {
    assert.equal(forbiddenIntent(text).forbidden, true, text)
  }
})

test('general how-to questions are not treated as personal data', () => {
  for (const text of ['how do I withdraw','how to deposit','how do I cancel a bet','ငွေထုတ်နည်း','ငွေသွင်းနည်း','怎么提现','如何充值']) {
    assert.equal(forbiddenIntent(text).forbidden, false, text)
  }
})

test('can I withdraw is personal eligibility and must go to staff', () => {
  assert.equal(forbiddenIntent('can I withdraw').forbidden, true)
  assert.equal(forbiddenIntent('ငွေထုတ်လို့ရလား').forbidden, true)
  assert.equal(forbiddenIntent('我可以提现吗').forbidden, true)
})

test('human requests and categories are recognised', () => {
  assert.equal(humanRequest('I want to talk to a human'), true)
  assert.equal(humanRequest('转人工客服'), true)
  assert.equal(categoryFor('how do I deposit'), 'payments')
  assert.equal(categoryFor('VIP levels and cashback'), 'bonuses')
  assert.equal(categoryFor('agent commission'), 'agent')
  assert.equal(categoryFor('refund policy'), 'refunds')
  assert.equal(categoryFor('terms and security'), 'policies')
  assert.equal(categoryFor('live not loading'), 'troubleshooting')
  assert.equal(categoryFor('when does the system open'), 'system')
})
