import test from 'node:test';
import assert from 'node:assert/strict';
import {loadManualIntent,prepareManualIntent,markManualIntentUnknown,completeManualIntent} from '../admin/src/lib/manualActionIntent.js';
import {manualActionIdentity,moneyCents,decimalMoney} from '../api/src/services/adminManualActions.js';

function storage(){
  const values=new Map();return{values,get length(){return values.size},key:index=>[...values.keys()][index]??null,getItem:key=>values.has(key)?values.get(key):null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
}
function withStorage(run){
  const before=Object.getOwnPropertyDescriptor(globalThis,'localStorage'),fixture=storage();
  Object.defineProperty(globalThis,'localStorage',{value:fixture,configurable:true});
  try{return run(fixture);}finally{if(before)Object.defineProperty(globalThis,'localStorage',before);else delete globalThis.localStorage;}
}
test('manual intent keeps one identity and exact payload through unknown response and reload',()=>withStorage(()=>{
  const first=prepareManualIntent(7,'adjust',12,{amount:'100.00',reason:' မြန်မာ / 中文 '});
  assert.equal(first.amount,'100.00');assert.equal(first.reason,'မြန်မာ / 中文');assert.equal(first.state,'pending');
  assert.match(first.client_request_id,/^[A-Za-z0-9-]{16,64}$/);
  assert.deepEqual(loadManualIntent(7,'adjust',12),first);
  const unknown=markManualIntentUnknown(7,'adjust',12,first.client_request_id);assert.equal(unknown.state,'unknown');
  assert.deepEqual(prepareManualIntent(7,'adjust',12,{amount:100,reason:'မြန်မာ / 中文'}),unknown);
  assert.equal(loadManualIntent(7,'adjust',12).client_request_id,first.client_request_id);
  assert.throws(()=>prepareManualIntent(7,'adjust',12,{amount:101,reason:first.reason}),/ယခင်တောင်းဆိုချက်/);
  assert.throws(()=>prepareManualIntent(7,'adjust',12,{amount:100,reason:'changed'}),/ယခင်တောင်းဆိုချက်/);
  assert.equal(completeManualIntent(7,'adjust',12,'wrong-request-id'),false);
  assert.equal(loadManualIntent(7,'adjust',12).client_request_id,first.client_request_id);
  assert.equal(completeManualIntent(7,'adjust',12,first.client_request_id),true);assert.equal(loadManualIntent(7,'adjust',12),null);
  assert.notEqual(prepareManualIntent(7,'adjust',12,{amount:100,reason:first.reason}).client_request_id,first.client_request_id,'a new explicit intent is possible only after the acknowledged one is removed');
}));
test('manual intent actor, target and operation scopes cannot accidentally share a pending form',()=>withStorage(()=>{
  const a=prepareManualIntent(7,'bonus',12,{amount:100});
  for(const args of [[8,'bonus',12],[7,'bonus',13],[7,'adjust',12]]){
    const b=prepareManualIntent(...args,{amount:100,reason:'scope'});assert.notEqual(b.client_request_id,a.client_request_id);
  }
  assert.equal(loadManualIntent(7,'bonus',12).client_request_id,a.client_request_id);
}));
test('independent simultaneous-tab intent records survive without replacing another uncertain identity',()=>withStorage(s=>{
  const first=prepareManualIntent(7,'adjust',12,{amount:100,reason:'first'});
  const firstKey=[...s.values.keys()][0];
  // Another tab may have read an empty store before the first tab persisted.
  // Its own request record must not overwrite the first record when it writes.
  const second={...first,client_request_id:'second-tab-identity-0001',amount:'200.00',reason:'second',created_at:'2099-01-01T00:00:00.000Z'};
  const secondKey=firstKey.slice(0,firstKey.lastIndexOf(':')+1)+second.client_request_id;
  s.values.set(secondKey,JSON.stringify(second));
  assert.equal(loadManualIntent(7,'adjust',12).client_request_id,first.client_request_id);
  assert.equal(markManualIntentUnknown(7,'adjust',12,second.client_request_id).state,'unknown');
  assert.equal(completeManualIntent(7,'adjust',12,first.client_request_id),true);
  assert.equal(loadManualIntent(7,'adjust',12).client_request_id,second.client_request_id);
  assert.throws(()=>prepareManualIntent(7,'adjust',12,{amount:300,reason:'new'}),/ယခင်တောင်းဆိုချက်/);
  assert.equal(completeManualIntent(7,'adjust',12,second.client_request_id),true);assert.equal(loadManualIntent(7,'adjust',12),null);
}));
test('manual intent persistence fails closed before dispatch on blocked, corrupt or unverifiable storage',()=>withStorage(s=>{
  s.setItem=()=>{throw new Error('blocked');};
  assert.throws(()=>prepareManualIntent(7,'bonus',12,{amount:100}),/ယခင်တောင်းဆိုချက်/);assert.equal(s.values.size,0);
  s.setItem=()=>{};assert.throws(()=>prepareManualIntent(7,'bonus',12,{amount:100}),/ယခင်တောင်းဆိုချက်/);
  s.setItem=(key,value)=>s.values.set(key,value);
  const first=prepareManualIntent(7,'bonus',12,{amount:100});const key=[...s.values.keys()][0];
  s.values.set(key,'broken');assert.throws(()=>loadManualIntent(7,'bonus',12));assert.throws(()=>prepareManualIntent(7,'bonus',12,{amount:100}));
  assert.equal(s.values.get(key),'broken','unreadable pending storage is never silently discarded');
  s.values.set(key,JSON.stringify({...first,amount:'1.000'}));assert.throws(()=>loadManualIntent(7,'bonus',12));
  s.values.set(key,JSON.stringify({...first,client_request_id:1234567890123456}));assert.throws(()=>loadManualIntent(7,'bonus',12));
}));
test('invalid manual amounts/reasons never reserve a browser identity',()=>withStorage(s=>{
  for(const amount of ['0','-1','1.25','1.001','NaN','Infinity','1e3',''])assert.throws(()=>prepareManualIntent(7,'bonus',12,{amount}));
  assert.throws(()=>prepareManualIntent(7,'adjust',12,{amount:10,reason:' '}));
  assert.equal(s.values.size,0);
}));
test('manual request fingerprint binds operation, target, canonical amount and full multilingual reason',()=>{
  const req={currentAdmin:{admin_id:7},params:{id:'12'},body:{client_request_id:'manual-identity-0001'}};
  const payload={amount:'100.20',reason:'မြန်မာ 中文'};
  const first=manualActionIdentity(req,'bonus',payload);
  for(const next of [manualActionIdentity(req,'adjust',payload),manualActionIdentity({...req,params:{id:'13'}},'bonus',payload),manualActionIdentity(req,'bonus',{...payload,amount:'100.21'}),manualActionIdentity(req,'bonus',{...payload,reason:payload.reason+'က'})])assert.notEqual(next.fingerprint,first.fingerprint);
  assert.equal(manualActionIdentity({...req,currentAdmin:{admin_id:8}},'bonus',payload).fingerprint,first.fingerprint,'actor is a separate durable primary-key namespace');
  for(const id of [undefined,'short','x'.repeat(65),'bad key 000000000000'])assert.throws(()=>manualActionIdentity({...req,body:{client_request_id:id}},'bonus',payload));
});
test('manual SQL money arithmetic keeps decimal cents exact and rejects extra precision',()=>{
  assert.equal(decimalMoney(moneyCents('1.15')+moneyCents('2.10')),'3.25');
  assert.equal(decimalMoney(moneyCents('0.10')+moneyCents('0.20')),'0.30');
  assert.equal(decimalMoney(moneyCents('-5.01')),'-5.01');
  assert.equal(decimalMoney(moneyCents('9999999999999999.99')),'9999999999999999.99');
  for(const input of [null,{},NaN,Infinity,'1.001','10000000000000000'])assert.equal(moneyCents(input),null);
});

test('legacy fractional browser intents retain their original identity for receipt recovery',()=>withStorage(s=>{const first=prepareManualIntent(7,'adjust',12,{amount:100,reason:'legacy'}),key=[...s.values.keys()][0],old={...first,amount:'100.25'};s.values.set(key,JSON.stringify(old));assert.deepEqual(prepareManualIntent(7,'adjust',12,{amount:'100.25',reason:'legacy'}),old)}));
