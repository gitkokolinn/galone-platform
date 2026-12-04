import test from 'node:test';
import assert from 'node:assert/strict';
import {transferReferenceInput,validTransferReference} from '../shared/transferReference.js';
import {requireTransferReference,transferNotificationParams} from '../api/src/services/withdrawTransfer.js';
import {confirmationError} from '../admin/finance-staff/financeModel.js';
import {tBoth} from '../api/src/plugins/translations.js';
import {broadcastWithdrawAccepted,broadcastCommissionWithdrawAccepted} from '../api/src/controllers/broadcast/transaction.js';

test('transfer suffixes preserve zeroes and normalize supported scripts without truncating or guessing digits',()=>{
 for(const value of ['03127','０３１２７','၀၃၁၂၇','零三一二七']){
  assert.equal(transferReferenceInput(value),'03127');assert(validTransferReference(value));assert.equal(requireTransferReference(value),'03127');
  assert.equal(confirmationError('complete',{checked:true,reference:value},5000),'');
 }
 for(const value of ['',null,3127,12345,'3127','123456','123456789003127','BANK-03127','03-127','03 127','1e+04']){
  assert.equal(validTransferReference(value),false,String(value));
  assert.throws(()=>requireTransferReference(value),error=>error.statusCode===400&&error.code==='transfer_reference_invalid');
 }
 assert.equal(transferReferenceInput('123456789003127'),'123456789003127');
 assert(confirmationError('complete',{checked:true,reference:'123456789003127'},5000));
});
test('both private notification languages contain the exact suffix and receiving account hint',()=>{
 const p=transferNotificationParams({amount:5000,method:'kpay',acc_number:'09123456789'},'03127');
 assert.equal(p.account,'••••6789');
 for(const key of ['notif_withdraw_transferred','notif_commission_transferred'])for(const text of Object.values(tBoth(key,p))){
  assert(text.includes('03127'));assert(text.includes('5,000'));assert(text.includes('KBZPay'));assert(text.includes('6789'));assert(!text.includes('09123456789'));assert(!/[၀-၉]/u.test(text));assert(!text.includes('{reference}'));
 }
});
test('retired payout callbacks cannot bypass the mandatory reference, even with the rollout flag',async()=>{
 const previous=process.env.ALLOW_LEGACY_TX_BROADCAST;process.env.ALLOW_LEGACY_TX_BROADCAST='1';
 try{for(const handler of [broadcastWithdrawAccepted,broadcastCommissionWithdrawAccepted]){
  let status;const reply={code(n){status=n;return this},send(body){return body}};
  const body=await handler({body:{},server:{mysql:{query(){throw Error('Retired callback touched money')}}}},reply);
  assert.equal(status,410);assert.equal(body.code,'payout_completion_moved');assert.equal(body.url,'/finance-staff/');
 }}finally{if(previous===undefined)delete process.env.ALLOW_LEGACY_TX_BROADCAST;else process.env.ALLOW_LEGACY_TX_BROADCAST=previous}
});
