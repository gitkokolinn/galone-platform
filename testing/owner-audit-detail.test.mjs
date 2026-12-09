import test from 'node:test';
import assert from 'node:assert/strict';
import {auditDetails} from '../api/src/services/ownerAudit.js';
test('audit details expose reviewed fields while excluding credentials, tokens and raw payloads',()=>{
 const details=auditDetails({reason:'စာရင်းစစ်',old_balance:12000,new_balance:10000,amount:-2000,password:'secret-password',api_key:'secret-key',body:{token:'secret-token'},fields:['phone','password','unknown']});
 assert.deepEqual(details.map(r=>r.key),['reason','amount','old_balance','new_balance','fields']);assert(!JSON.stringify(details).includes('secret-'));assert.equal(details.find(r=>r.key==='new_balance').value,'10000');assert.deepEqual(auditDetails('not json'),[]);assert.deepEqual(auditDetails(null),[]);assert.deepEqual(auditDetails({amount:'Infinity'}),[]);
});
test('financial revision audit displays before/after costs while keeping unknown private fields hidden',()=>{const details=auditDetails({before:{amount:'1000.00',category:'hosting',period_from:'2026-12-01T00:00:00Z',password:'do-not-display'},after:{amount:'2000.00',state:'void',api_key:'do-not-display'}});assert.equal(details.find(r=>r.key==='before_amount').value,'1000.00');assert.equal(details.find(r=>r.key==='after_amount').value,'2000.00');assert.equal(details.find(r=>r.key==='after_state').value,'ပယ်ဖျက်ထား');assert(!JSON.stringify(details).includes('do-not-display'))});
