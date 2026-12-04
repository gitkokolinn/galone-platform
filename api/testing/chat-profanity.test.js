import test from 'node:test'
import assert from 'node:assert/strict'
import {containsProfanity} from '../src/services/chatProfanity.js'

test('Burmese swearing and disrespect terms are blocked, including spaced variants', () => {
  for (const text of ['မင်းမေလိုး', 'ငါလိုးမသား', 'ဖာသည်', 'စပက်', 'ဆက်ပက်', 'ခွေးသား', 'လိုး', 'လီး', 'နင် လိုး မသား', 'မင်း မေ လိုး']) {
    assert.equal(containsProfanity(text), true, text)
  }
})

test('Chinese disrespect and swearing phrases are blocked', () => {
  for (const text of ['操你妈', '你妈的', '他妈的', '妈的', '傻逼', '草泥马', '狗日的', '婊子', '去死', '智障', '白痴', '垃圾']) {
    assert.equal(containsProfanity(text), true, text)
  }
})

test('ordinary Burmese, Chinese and English text is not blocked', () => {
  for (const text of ['မင်္ဂလာပါ', 'ငွေသွင်းလိုပါတယ်', 'ခွေးများ', 'မင်းမြို့', '你妈妈好吗', '我妈妈的电话', '你妈妈的电话', '我妈的', 'class assignment', 'assist me', 'shitake', 'hello']) {
    assert.equal(containsProfanity(text), false, text)
  }
})

test('English profanity is blocked only as a whole word', () => {
  assert.equal(containsProfanity('what the fuck'), true)
  assert.equal(containsProfanity('FUCK'), true)
  assert.equal(containsProfanity('f u c k'), true)
  assert.equal(containsProfanity('class assignment'), false)
  assert.equal(containsProfanity(''), false)
})
