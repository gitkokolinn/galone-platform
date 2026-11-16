import test from 'node:test';
import assert from 'node:assert/strict';
import {restoreSession} from '../../admin/shared/restoreSession.js';
test('staff bootstrap retries offline/503 failures without declaring a saved login signed out',async()=>{
 let calls=0;const staff={staff:{id:7},csrf:'preserved'};
 const result=await restoreSession(async()=>{if(++calls===1)throw TypeError('offline');if(calls===2)throw Object.assign(Error('unavailable'),{status:503});return staff},{retryMs:1});assert.equal(calls,3);assert.equal(result,staff);
});
test('only an explicit 401 opens login; unmount cancels retry and discards late success',async()=>{
 assert.equal(await restoreSession(async()=>{throw Object.assign(Error('revoked'),{status:401})}),null);
 const abort=new AbortController();let calls=0;
 const pending=restoreSession(async()=>{calls++;throw Error('offline')},{signal:abort.signal,retryMs:10000});abort.abort();assert.equal(await pending,undefined);assert.equal(calls,1);
 const late=new AbortController();assert.equal(await restoreSession(async()=>{late.abort();return{staff:{id:1}}},{signal:late.signal}),undefined);
});
