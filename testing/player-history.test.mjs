import test from 'node:test';import assert from 'node:assert/strict';import {historyCsvCell,historyQuery} from '../api/src/services/playerHistory.js';import {playerHistoryTime} from '../admin/src/lib/playerHistory.js';import {betSummary,playerRange,historyCategory,historyStatuses} from '../admin/src/lib/playerHistory.js';
test('actual server bet statuses distinguish stake-inclusive returns, losses, pending and refunds',()=>{
 assert.deepEqual(betSummary({status:'true',amount:1000,commission:2000}),{status:'won',stake:1000,returned:2000,net:1000});
 assert.equal(betSummary({status:'false',amount:500,commission:0}).net,-500);
 assert.equal(betSummary({status:'pending',amount:1000}).net,null);
 assert.deepEqual(betSummary({status:'refund',amount:1000,commission:1000}),{status:'refund',stake:1000,returned:1000,net:null});
 assert.equal([betSummary({status:'true',amount:1000,commission:2000}),betSummary({status:'false',amount:1000})].reduce((n,x)=>n+(x.net||0),0),0);
});

test('quick ranges use the Myanmar midnight and include exactly seven or thirty calendar dates',()=>{assert.deepEqual(playerRange('today',Date.parse('2026-11-24T17:29:59Z')),{from:'2026-11-24',to:'2026-11-24'});assert.deepEqual(playerRange('7',Date.parse('2026-11-24T17:30:00Z')),{from:'2026-11-19',to:'2026-11-25'});assert.deepEqual(playerRange('all'),{from:'',to:''})});

test('exports prevent spreadsheet formulas and history times are unambiguous Myanmar time',()=>{for(const value of ['=1+1',' +SUM(A1:A2)','-1+4','@SUM(A1)'])assert(historyCsvCell(value).startsWith('"\''));assert.equal(historyCsvCell('00001234'),'"00001234"');assert.equal(historyCsvCell('a"b'),'"a""b"');assert.equal(playerHistoryTime('2026-11-24T17:30:01Z'),'2026/11/25 00:00:01');assert.throws(()=>historyQuery({as_of:'invalid'}));assert.throws(()=>historyQuery({device_id:'-1'}));assert.equal(historyQuery({state:'failed'}).state,'failed')});

test('category shortcuts retain dates, search and device while clearing incompatible payment/status/round filters',()=>{const next=historyCategory({from:'2026-11-01',to:'2026-11-25',category:'deposit',state:'completed',method:'kpay',round_id:'99',q:'0001',device_id:'5'},'bet');assert.equal(next.category,'bet');assert.equal(next.from,'2026-11-01');assert.equal(next.q,'0001');assert.equal(next.device_id,'5');assert.equal(next.state,'all');assert.equal(next.method,'all');assert.equal(next.round_id,'')});

test('history state choices match payment, betting and account records',()=>{assert.deepEqual(historyStatuses('bet'),['all','pending','won','lost','refund']);assert.deepEqual(historyStatuses('deposit'),['all','pending','completed','cancelled']);assert(historyStatuses('account').includes('failed'));assert(!historyStatuses('account').includes('won'))});
