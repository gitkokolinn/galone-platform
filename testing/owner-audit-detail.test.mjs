import test from 'node:test';
import assert from 'node:assert/strict';
import {auditDetails} from '../api/src/services/ownerAudit.js';
test('audit details expose reviewed fields while excluding credentials, tokens and raw payloads',()=>{
 const details=auditDetails({reason:'စာရင်းစစ်',old_balance:12000,new_balance:10000,amount:-2000,password:'secret-password',api_key:'secret-key',body:{token:'secret-token'},fields:['phone','password','unknown']});
 assert.deepEqual(details.map(r=>r.key),['reason','amount','old_balance','new_balance','fields']);assert(!JSON.stringify(details).includes('secret-'));assert.equal(details.find(r=>r.key==='new_balance').value,'10000');assert.deepEqual(auditDetails('not json'),[]);assert.deepEqual(auditDetails(null),[]);assert.deepEqual(auditDetails({amount:'Infinity'}),[]);
});
