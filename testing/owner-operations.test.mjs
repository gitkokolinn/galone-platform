import test from 'node:test';
import assert from 'node:assert/strict';
import {nextCashbackCheck,trackOwnerJob} from '../api/src/services/ownerOperations.js';
test('cashback monitoring uses Myanmar noon, recognizes a completed day and does not hide an overdue run',()=>{
 assert.deepEqual(nextCashbackCheck(new Date('2026-11-28T05:00:00Z'),'2026-11-27'),{next_at:'2026-11-28T05:30:00.000Z',due:false});
 assert.deepEqual(nextCashbackCheck(new Date('2026-11-28T06:00:00Z'),'2026-11-27'),{next_at:'2026-11-28T05:30:00.000Z',due:true});
 assert.deepEqual(nextCashbackCheck(new Date('2026-11-28T06:00:00Z'),'2026-11-28'),{next_at:'2026-11-29T05:30:00.000Z',due:false});
 assert.deepEqual(nextCashbackCheck(new Date('2026-11-27T20:00:00Z'),'2026-11-27'),{next_at:'2026-11-28T05:30:00.000Z',due:false});
});
test('job monitoring retains independent workers and clears the failure state only after success',()=>{
 const app={decorate(name,value){this[name]=value}},a=trackOwnerJob(app,'cashback'),b=trackOwnerJob(app,'automation');assert.equal(app.ownerJobRuns.size,2);a.start();a.fail();a.finish();assert.equal(app.ownerJobRuns.get('cashback').failed,true);assert.equal(app.ownerJobRuns.get('cashback').running,false);b.start();b.success();b.finish();assert.equal(app.ownerJobRuns.get('cashback').failed,true);a.start();a.success();a.finish();assert.equal(app.ownerJobRuns.get('cashback').failed,false);
});
