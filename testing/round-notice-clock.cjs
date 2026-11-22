const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('../user/node_modules/typescript');
const exportsObject = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('user/src/utils/roundNoticeClock.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { exports: exportsObject });
const { createRoundNoticeClock } = exportsObject;

test('cancellation and a delayed refund result share the original ten-second window', () => {
  let now = 1000;
  const deadline = createRoundNoticeClock(() => now);
  assert.equal(deadline(21), 11000);
  now += 3000;
  assert.equal(deadline(21) - now, 7000);
  now += 7000;
  assert.equal(deadline(21) - now, 0);
});

test('duplicate, late and refreshed payloads cannot reopen an expired notice', () => {
  let now = 0;
  const deadline = createRoundNoticeClock(() => now);
  deadline(31);
  for (now of [10000, 12000, 24000, 60000]) assert(deadline(31) <= now);
});

test('another cancelled round receives its own window even if status never changed', () => {
  let now = 0;
  const deadline = createRoundNoticeClock(() => now);
  assert.equal(deadline(41), 10000);
  now = 2000;
  assert.equal(deadline(42), 12000);
  assert.equal(deadline(41), 10000);
});


test('reading expiry does not start a notice or carry an old cancellation into a new round', () => {
  let now = 0;
  const deadline = createRoundNoticeClock(() => now);
  assert.equal(deadline.hasExpired(51), false);
  now = 5000;
  assert.equal(deadline.hasExpired(51), false);
  assert.equal(deadline(51), 15000);
  now = 14999;
  assert.equal(deadline.hasExpired(51), false);
  now = 15000;
  assert.equal(deadline.hasExpired(51), true);
  assert.equal(deadline.hasExpired(52), false);
  assert.equal(deadline(52), 25000);
  assert.equal(deadline(51), 15000);
});

function memory(){const data=new Map();return{getItem:key=>data.get(key)||null,setItem:(key,value)=>data.set(key,value)}}
test('leaving, remounting and reloading retain the same cancellation deadline',()=>{
 let now=1000;const storage=memory(),first=createRoundNoticeClock(()=>now,storage);assert.equal(first(61),11000);
 now=4000;const reentered=createRoundNoticeClock(()=>now,storage);assert.equal(reentered(61),11000);
 now=12000;const reload=createRoundNoticeClock(()=>now,storage);assert(reload.hasExpired(61));assert.equal(reload(61),11000);
});
test('a fresh browser entering an old auto-cancelled round skips the already expired presentation',()=>{
 let now=500000;const clock=createRoundNoticeClock(()=>now,null);
 assert(clock.hasExpired(71,100000,112000),'server clock avoids client timezone/clock differences');
 assert(clock(71,100000,112000)<=now);assert(!clock.hasExpired(72));
});
test('authoritative settlement timing shortens a fallback window and late snapshots never extend it',()=>{
 let now=1000;const clock=createRoundNoticeClock(()=>now,memory());assert.equal(clock(81),11000);
 now=4000;assert.equal(clock(81,10000,15000),9000);now=5000;assert.equal(clock(81,10000,15000),9000);
 now=9000;assert(clock.hasExpired(81,10000,20000));
});
