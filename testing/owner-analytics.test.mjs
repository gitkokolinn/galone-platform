import test from 'node:test';
import assert from 'node:assert/strict';
import {ownerRange,ownerInteger,ownerUserScope} from '../api/src/services/ownerAnalytics.js';
const now=new Date('2026-11-27T05:30:00Z'),app={wsConnections:new Map([['1',new Set(['a','b'])],['2',new Set()]])};
test('Myanmar calendar ranges include midnight and clamp current-day reads to one explicit snapshot',()=>{
 const r=ownerRange({from:'2026-11-26',to:'2026-11-27'},now);
 assert.equal(r.from,'2026-11-25 17:30:00');assert.equal(r.until,'2026-11-27 05:30:00');assert.equal(r.days,2);
 const past=ownerRange({from:'2026-11-20',to:'2026-11-20'},now);assert.equal(past.until,'2026-11-20 17:30:00');
 const precise=ownerRange({},new Date('2026-11-27T05:30:00.321Z'));assert.equal(precise.until,'2026-11-27 05:30:00.321');
 for(const q of [{from:'2026-02-30'},{from:'2026-11-27',to:'2026-11-20'},{from:'2020-01-01',to:'2026-11-20'},{from:'2026-11-28'},{as_of:'invalid'}])assert.throws(()=>ownerRange(q,now));
});
test('whole amounts accept existing keyboard numerals and reject decimal, exponent and unsafe values',()=>{
 assert.equal(ownerInteger('၁၀၀၀၀'),10000);assert.equal(ownerInteger('１０００'),1000);assert.equal(ownerInteger('-100',{signed:true}),-100);
 for(const x of ['1.5','1e3','1,000','NaN','9007199254740992',true])assert.throws(()=>ownerInteger(x));
});
test('combined scopes bind every predicate and keep historical unknown visits out of inactive-app lists',()=>{
 const r=ownerRange({from:'2026-11-20'},now),s=ownerUserScope(app,{q:"%' OR 1=1 --",activity:'inactive',inactive_days:7,account_state:'restricted',win_state:'lost',deposit_min:'1000',sort:'net_low'},r);
 assert.equal((s.sql.match(/\?/g)||[]).length,s.params.length);assert(!s.sql.includes("%' OR 1=1 --"));assert.match(s.sql,/a.last_played_at</);assert.match(s.sql,/g.payout/);
 const unknown=ownerUserScope(app,{activity:'not_visited'},r);assert.match(unknown.sql,/owner_analytics_meta/);assert.equal((unknown.sql.match(/\?/g)||[]).length,unknown.params.length);
 const online=ownerUserScope(app,{activity:'online'},r);assert.equal(online.params.at(-1),'1');assert.equal(online.params.filter(x=>x==='1').length,1);
});
