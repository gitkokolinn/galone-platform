import test from 'node:test';
import assert from 'node:assert/strict';
import {bindForegroundResume} from '../shared/foregroundResume.js';

function fixture(options={}) {
  const doc = new EventTarget(), win = new EventTarget(), calls = [], timers = new Map();
  let at = 1000, sequence = 0;
  doc.visibilityState = 'visible'; win.navigator = {onLine: true};
  const stop = bindForegroundResume(x => calls.push(x), {document: doc, window: win,
    now: () => at, setTimer: fn => {timers.set(++sequence, fn); return sequence},
    clearTimer: id => timers.delete(id),...options});
  const event = (target, name, extra = {}) => target.dispatchEvent(Object.assign(new Event(name), extra));
  const flush = (elapsed = 0) => {at += elapsed; for (const [id, fn] of [...timers]) {timers.delete(id); fn()}};
  return {doc, win, calls, timers, stop, event, flush};
}

test('one return coalesces visibility, focus, pageshow and online without duplicate work', () => {
  const f = fixture(); f.doc.visibilityState = 'hidden'; f.event(f.doc, 'visibilitychange');
  f.flush(60000); f.doc.visibilityState = 'visible';
  for (const [target, name] of [[f.doc,'visibilitychange'],[f.win,'focus'],[f.win,'pageshow'],[f.win,'online']]) f.event(target,name);
  f.flush(); assert.equal(f.calls.length,1); assert.equal(f.calls[0].hiddenFor,60000);
  f.event(f.win,'focus'); f.flush(100); assert.equal(f.calls.length,1); f.stop();
});
test('a new return after ten minutes is a new recovery, without a duration-based reload flag', () => {
  const f=fixture(); f.event(f.win,'focus'); f.flush();
  f.doc.visibilityState='hidden'; f.event(f.doc,'visibilitychange'); f.flush(600000);
  f.doc.visibilityState='visible'; f.event(f.doc,'visibilitychange'); f.flush();
  assert.equal(f.calls.length,2); assert.deepEqual(f.calls[1],{hiddenFor:600000,reason:'visibilitychange',persisted:false}); f.stop();
});
test('offline/hidden events do not recover; visible online resumes once', () => {
  const f=fixture(); f.win.navigator.onLine=false; f.event(f.win,'offline'); f.event(f.win,'focus'); f.flush();
  assert.equal(f.calls.length,0); f.win.navigator.onLine=true; f.doc.visibilityState='hidden'; f.event(f.win,'online'); f.flush();
  assert.equal(f.calls.length,0); f.doc.visibilityState='visible'; f.event(f.doc,'visibilitychange'); f.event(f.win,'online'); f.flush();
  assert.equal(f.calls.length,1); f.stop();
});
test('BFCache page restoration carries its persisted marker and cancels hidden queued work', () => {
  const f=fixture(); f.event(f.win,'focus'); f.event(f.win,'pagehide'); f.doc.visibilityState='hidden'; f.flush(5000);
  assert.equal(f.calls.length,0); f.doc.visibilityState='visible'; f.event(f.win,'pageshow',{persisted:true}); f.flush();
  assert.equal(f.calls[0].persisted,true); assert.equal(f.calls[0].hiddenFor,5000); f.stop();
});
test('cleanup discards queued callbacks and removes event listeners', () => {
  const f=fixture(); f.event(f.win,'focus'); f.stop(); f.flush(); f.event(f.win,'online'); f.flush();
  assert.equal(f.calls.length,0); assert.equal(f.timers.size,0);
});
test('media resumes synchronously before data timers and duplicate visible events do not replay it', () => {
  const f=fixture({immediate:true});
  f.doc.visibilityState='hidden';f.event(f.doc,'visibilitychange');f.flush(60000);
  f.doc.visibilityState='visible';f.event(f.doc,'visibilitychange');
  assert.deepEqual(f.calls,[{hiddenFor:60000,reason:'visibilitychange',persisted:false}]);
  assert.equal(f.timers.size,0,'media does not wait for the data reconciliation queue');
  for(const name of ['focus','pageshow','online'])f.event(f.win,name);
  assert.equal(f.calls.length,1);
  f.doc.visibilityState='hidden';f.event(f.doc,'freeze');f.flush(600000);
  f.doc.visibilityState='visible';f.event(f.doc,'resume');
  assert.equal(f.calls.length,2);assert.equal(f.calls[1].hiddenFor,600000);
  f.stop();f.event(f.win,'focus');assert.equal(f.calls.length,2);
});
