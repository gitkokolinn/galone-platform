import test from 'node:test';import assert from 'node:assert/strict';import {startPublicRecovery} from '../shared/publicRecovery.js';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
test('fallback reads once at a time, cancels a stalled read and never changes a healthy connection',async()=>{
 let needed=true,active=0,max=0,count=0,aborted=0;
 const stop=startPublicRecovery({needed:()=>needed,intervalMs:5,timeoutMs:25,read:signal=>new Promise(resolve=>{count++;active++;max=Math.max(max,active);signal.addEventListener('abort',()=>{aborted++;active--;resolve()},{once:true})})});
 await wait(65);needed=false;await wait(35);const settled=count;await wait(25);assert.equal(count,settled);assert.equal(max,1);assert(aborted>=1);stop();
});
test('cleanup cancels the current read and leaves no orphan polling',async()=>{let count=0,aborted=false;const stop=startPublicRecovery({needed:()=>true,intervalMs:5,read:signal=>new Promise(resolve=>{count++;signal.addEventListener('abort',()=>{aborted=true;resolve()},{once:true})})});await wait(15);stop();await wait(30);assert.equal(count,1);assert(aborted)});
