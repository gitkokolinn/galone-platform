import test from 'node:test';
import assert from 'node:assert/strict';
import {outcomeAmount,outcomePatch,outcomeDraft,outcomeDescription} from '../shared/ownerOutcome.js';
import {ownerRange,ownerUserScope} from '../api/src/services/ownerAnalytics.js';
const app={wsConnections:new Map()},range=ownerRange({from:'2026-11-20'},new Date('2026-11-27T00:00:00Z'));
test('positive loss ranges reverse signed net bounds and use the existing settled ledger',()=>{
 const patch=outcomePatch({state:'lost',min:'10,000',max:'50,000'});
 assert.deepEqual(patch,{win_state:'lost',net_min:-50000,net_max:-10000});
 const scope=ownerUserScope(app,patch,range);assert.match(scope.sql,/g\.payout,0\)-COALESCE\(g\.stake,0\)\)<0/);assert.deepEqual(scope.params.slice(-2),[-50000,-10000]);
 assert.deepEqual(outcomeDraft(patch),{state:'lost',min:'10000',max:'50000'});assert.equal(outcomeDescription(patch),'ရှုံးငွေ 10,000 ကျပ် မှ 50,000 ကျပ် အထိ');
 assert.deepEqual(outcomePatch({state:'won',min:'10000',max:'50000'}),{win_state:'won',net_min:10000,net_max:50000});
});
test('one-sided, exact and cleared ranges preserve their meaning',()=>{
 assert.deepEqual(outcomePatch({state:'lost',min:'10000'}),{win_state:'lost',net_min:null,net_max:-10000});
 assert.deepEqual(outcomePatch({state:'lost',max:'50000'}),{win_state:'lost',net_min:-50000,net_max:null});
 assert.deepEqual(outcomePatch({state:'lost',min:'10000',max:'10000'}),{win_state:'lost',net_min:-10000,net_max:-10000});
 for(const state of ['all','even','unsettled'])assert.deepEqual(outcomePatch({state,min:'10000',max:'50000'}),{win_state:state==='all'?null:state,net_min:null,net_max:null});
});
test('amount inputs accept localized digits and proper grouping without accepting decimals or negative amounts',()=>{
 for(const [value,n] of [['၁၀၀၀၀',10000],['５０，０００',50000],['一〇〇〇〇',10000],['0',0],['',null]])assert.equal(outcomeAmount(value),n);
 for(const value of ['-10000','1.5','1e3','10,00','9,007,199,254,740,992','+1000'])assert.throws(()=>outcomeAmount(value));
 assert.throws(()=>outcomePatch({state:'lost',min:'50000',max:'10000'}),/အများဆုံး/);
});
