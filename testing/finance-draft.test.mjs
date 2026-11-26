import test from 'node:test';import assert from 'node:assert/strict';
import {loadFinanceDraft,saveFinanceDraft,clearFinanceDraft,loadFinanceIntent,saveFinanceIntent} from '../admin/finance-staff/financeIntent.js';
const entries=new Map();globalThis.sessionStorage={getItem:key=>entries.get(key)||null,setItem:(key,value)=>entries.set(key,value),removeItem:key=>entries.delete(key)};
test('unsent Myanmar and Chinese drafts survive reopening and are scoped to staff player and action',()=>{
 const fields={reason:'စစ်ဆေးရန် မှတ်စု',my:'ကျေးဇူးပြု၍ ပြန်စစ်ပါ',ch:'请核对',template:'custom'};assert(saveFinanceDraft('finance#7',42,'note',fields));assert.deepEqual(loadFinanceDraft('finance#7',42,'note'),fields);for(const scope of [['finance#8',42,'note'],['finance#7',43,'note'],['finance#7',42,'notify']])assert.equal(loadFinanceDraft(...scope),null);
});
test('draft storage never replaces an uncertain submission or its operation id',()=>{saveFinanceDraft('finance#7',42,'notify',{template:'custom',my:'new draft',ch:'新草稿'});saveFinanceIntent('finance#7',42,'notify',{operation_id:'original-operation-42',message_my:'sent text'});assert.equal(loadFinanceIntent('finance#7',42,'notify').body.operation_id,'original-operation-42');assert.equal(loadFinanceDraft('finance#7',42,'notify').my,'new draft');clearFinanceDraft('finance#7',42,'notify');assert.equal(loadFinanceDraft('finance#7',42,'notify'),null);assert.equal(loadFinanceIntent('finance#7',42,'notify').body.message_my,'sent text')});
test('empty and completed drafts clear cleanly; unsupported or malformed storage is ignored',()=>{saveFinanceDraft('finance#7',42,'note',{reason:''});assert.equal(loadFinanceDraft('finance#7',42,'note'),null);assert.equal(saveFinanceDraft('finance#7',42,'complete',{reason:'ignored'}),false);entries.set('finance-draft:v1:finance#7:42:note','broken JSON');assert.equal(loadFinanceDraft('finance#7',42,'note'),null);entries.set('finance-draft:v1:finance#7:42:note',JSON.stringify({version:1,reason:123}));assert.equal(loadFinanceDraft('finance#7',42,'note').reason,'')});

test('failed storage preserves the newest scoped draft in memory and recovers persistence',()=>{
 const fields={reason:'နောက်ဆုံး ရေးထားသောစာ',my:'မင်္ဂလာပါ',ch:'请核对',template:'custom'},original=sessionStorage.setItem;
 saveFinanceDraft('finance#9',44,'note',{reason:'older saved text'});
 try{
  sessionStorage.setItem=()=>{throw new DOMException('Full','QuotaExceededError')};
  assert.equal(saveFinanceDraft('finance#9',44,'note',fields),false);assert.deepEqual(loadFinanceDraft('finance#9',44,'note'),fields);
  for(const scope of [['finance#8',44,'note'],['finance#9',43,'note'],['finance#9',44,'notify']])assert.equal(loadFinanceDraft(...scope),null);
 }finally{sessionStorage.setItem=original}
 assert(saveFinanceDraft('finance#9',44,'note',fields));assert.deepEqual(loadFinanceDraft('finance#9',44,'note'),fields);clearFinanceDraft('finance#9',44,'note');assert.equal(loadFinanceDraft('finance#9',44,'note'),null);
});
test('failed removal cannot revive an older saved draft after clearing or completion',()=>{
 const original=sessionStorage.removeItem;
 for(const type of ['note','notify'])saveFinanceDraft('finance#9',45,type,{reason:'older saved text'});
 try{
  sessionStorage.removeItem=()=>{throw new DOMException('Denied','SecurityError')};
  assert.equal(saveFinanceDraft('finance#9',45,'note',{}),false);assert.equal(loadFinanceDraft('finance#9',45,'note'),null);
  clearFinanceDraft('finance#9',45,'notify');assert.equal(loadFinanceDraft('finance#9',45,'notify'),null);
 }finally{sessionStorage.removeItem=original;for(const type of ['note','notify'])clearFinanceDraft('finance#9',45,type)}
});

test('review and login reopening reasons persist separately without losing their uncertain operation IDs',()=>{for(const action of ['unrestrict','unfreeze']){const reason='စစ်ဆေးပြီး ပြန်ဖွင့်ပေးရန် '+action;assert(saveFinanceDraft('finance#7',42,action,{reason}));assert.equal(loadFinanceDraft('finance#7',42,action).reason,reason);saveFinanceIntent('finance#7',42,action,{operation_id:'reopen-'+action+'-42',reason,expected_version:3});assert.equal(loadFinanceIntent('finance#7',42,action).body.expected_version,3);clearFinanceDraft('finance#7',42,action);assert.equal(loadFinanceDraft('finance#7',42,action),null);assert.equal(loadFinanceIntent('finance#7',42,action).body.operation_id,'reopen-'+action+'-42')}});
