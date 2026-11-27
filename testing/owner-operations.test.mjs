import test from 'node:test';
import assert from 'node:assert/strict';
import {nextCashbackCheck,trackOwnerJob,ownerOperationsAttention} from '../api/src/services/ownerOperations.js';
import cashbackJob from '../api/src/plugins/cashback-job.js';
test('folded operation attention counts current failures and clears recovered workers',()=>{
 const app={decorate(name,value){this[name]=value},supportTranslationSettings:{status:()=>({read_error:true})}};
 const job=trackOwnerJob(app,'cashback');job.fail();assert.equal(ownerOperationsAttention(app,2),4);
 job.success();assert.equal(ownerOperationsAttention(app,2),3);
 app.supportTranslationSettings.status=()=>({read_error:false});assert.equal(ownerOperationsAttention(app,0),0);
});
test('cashback monitoring uses Myanmar noon, recognizes a completed day and does not hide an overdue run',()=>{
 assert.deepEqual(nextCashbackCheck(new Date('2026-11-28T05:00:00Z'),'2026-11-27'),{next_at:'2026-11-28T05:30:00.000Z',due:false});
 assert.deepEqual(nextCashbackCheck(new Date('2026-11-28T06:00:00Z'),'2026-11-27'),{next_at:'2026-11-28T05:30:00.000Z',due:true});
 assert.deepEqual(nextCashbackCheck(new Date('2026-11-28T06:00:00Z'),'2026-11-28'),{next_at:'2026-11-29T05:30:00.000Z',due:false});
 assert.deepEqual(nextCashbackCheck(new Date('2026-11-27T20:00:00Z'),'2026-11-27'),{next_at:'2026-11-28T05:30:00.000Z',due:false});
});
test('job monitoring retains independent workers and clears the failure state only after success',()=>{
 const app={decorate(name,value){this[name]=value}},a=trackOwnerJob(app,'cashback'),b=trackOwnerJob(app,'automation');assert.equal(app.ownerJobRuns.size,2);a.start();a.fail();a.finish();assert.equal(app.ownerJobRuns.get('cashback').failed,true);assert.equal(app.ownerJobRuns.get('cashback').running,false);b.start();b.success();b.finish();assert.equal(app.ownerJobRuns.get('cashback').failed,true);a.start();a.success();a.finish();assert.equal(app.ownerJobRuns.get('cashback').failed,false);
});
test('a successful check of an already completed cashback day clears an earlier connection warning',async t=>{
 const previous=process.env.CASHBACK_SCHEDULER;process.env.CASHBACK_SCHEDULER='on';
 t.mock.timers.enable({apis:['Date','setTimeout','setInterval'],now:new Date('2026-11-28T06:00:00Z')});let close;
 const app={decorate(name,value){this[name]=value},log:{info(){},error(error){throw error}},addHook(name,fn){close=fn},mysql:{async getConnection(){return{async query(sql){if(sql.includes('GET_LOCK'))return[[{got:1}]];if(sql.includes('SELECT run_date'))return[[{run_date:'2026-11-28'}]];if(sql.includes('RELEASE_LOCK'))return[[{released:1}]];throw Error('Unexpected SQL')},release(){}}}}};
 try{await cashbackJob(app);app.ownerJobRuns.get('cashback').failed=true;t.mock.timers.tick(20000);await new Promise(setImmediate);assert.equal(app.ownerJobRuns.get('cashback').failed,false);assert(app.ownerJobRuns.get('cashback').last_success_at)}
 finally{await close?.();if(previous===undefined)delete process.env.CASHBACK_SCHEDULER;else process.env.CASHBACK_SCHEDULER=previous}
});
