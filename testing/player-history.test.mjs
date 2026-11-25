import test from 'node:test';import assert from 'node:assert/strict';import {historyCsvCell,historyQuery} from '../api/src/services/playerHistory.js';import {playerHistoryTime} from '../admin/src/lib/playerHistory.js';import {betSummary,playerRange} from '../admin/src/lib/playerHistory.js';
test('actual server bet statuses distinguish stake-inclusive returns, losses, pending and refunds',()=>{
 assert.deepEqual(betSummary({status:'true',amount:1000,commission:2000}),{status:'won',stake:1000,returned:2000,net:1000});
 assert.equal(betSummary({status:'false',amount:500,commission:0}).net,-500);
 assert.equal(betSummary({status:'pending',amount:1000}).net,null);
 assert.deepEqual(betSummary({status:'refund',amount:1000,commission:1000}),{status:'refund',stake:1000,returned:1000,net:null});
 assert.equal([betSummary({status:'true',amount:1000,commission:2000}),betSummary({status:'false',amount:1000})].reduce((n,x)=>n+(x.net||0),0),0);
});

test('quick ranges use the Myanmar midnight and include exactly seven or thirty calendar dates',()=>{assert.deepEqual(playerRange('today',Date.parse('2026-11-24T17:29:59Z')),{from:'2026-11-24',to:'2026-11-24'});assert.deepEqual(playerRange('7',Date.parse('2026-11-24T17:30:00Z')),{from:'2026-11-19',to:'2026-11-25'});assert.deepEqual(playerRange('all'),{from:'',to:''})});

test('exports prevent spreadsheet formulas and history times are unambiguous Myanmar time',()=>{for(const value of ['=1+1',' +SUM(A1:A2)','-1+4','@SUM(A1)'])assert(historyCsvCell(value).startsWith('"\''));assert.equal(historyCsvCell('00001234'),'"00001234"');assert.equal(historyCsvCell('a"b'),'"a""b"');assert.equal(playerHistoryTime('2026-11-24T17:30:01Z'),'2026/11/25 00:00:01');assert.throws(()=>historyQuery({as_of:'invalid'}));assert.throws(()=>historyQuery({device_id:'-1'}));assert.equal(historyQuery({state:'failed'}).state,'failed')});
