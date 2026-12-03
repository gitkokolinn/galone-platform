import test from 'node:test'
import assert from 'node:assert/strict'
import {ensureKnowledgeBase,reloadKnowledgeBase,searchKnowledge,knowledgeBaseStatus} from '../src/services/ai/knowledgeBase.js'

test('the Markdown knowledge base loads both languages without a database', async () => {
  await ensureKnowledgeBase()
  const status=knowledgeBaseStatus()
  assert.equal(status.ok,true)
  assert.ok(status.documents>=14,`expected at least 14 documents, got ${status.documents}`)
  assert.ok(status.chunks>0)
  assert.ok(status.questions>0)
})

test('Burmese questions retrieve the right article', async () => {
  await ensureKnowledgeBase()
  const deposit=searchKnowledge('အနည်းဆုံး ငွေသွင်းပမာဏ',{language:'my'})
  assert.equal(deposit[0]?.docId,'deposit-rules')
  const missing=searchKnowledge('ငွေသွင်းပြီးတာ လက်ကျန်မတက်',{language:'my'})
  assert.equal(missing[0]?.docId,'deposit-not-credited')
  const withdraw=searchKnowledge('ငွေထုတ်တာ ပယ်ချခံရတယ်',{language:'my'})
  assert.ok(withdraw.some(item=>['withdraw-rules','refund-policy'].includes(item.docId)))
})

test('Chinese questions retrieve the right article', async () => {
  await ensureKnowledgeBase()
  const deposit=searchKnowledge('最低充值金额',{language:'ch'})
  assert.equal(deposit[0]?.docId,'deposit-rules')
  const vip=searchKnowledge('VIP 等级和返水',{language:'ch'})
  assert.equal(vip[0]?.docId,'vip-and-bonuses')
  const missing=searchKnowledge('充值没到账怎么办',{language:'ch'})
  assert.equal(missing[0]?.docId,'deposit-not-credited')
})

test('category filtering and synonym expansion work', async () => {
  await ensureKnowledgeBase()
  const payment=searchKnowledge('提现没到账',{language:'ch',category:'payments'})
  assert.ok(payment.length>0)
  assert.ok(payment.every(item=>item.category==='payments'))
  const synonym=searchKnowledge('deposit 没到',{language:'ch'})
  assert.ok(synonym.length>0)
})

test('reloading the knowledge base keeps the index deterministic', async () => {
  const first=await reloadKnowledgeBase()
  const second=await reloadKnowledgeBase()
  assert.equal(first.documents.length,second.documents.length)
  assert.equal(first.chunks.length,second.chunks.length)
  assert.equal(first.questions.length,second.questions.length)
})
