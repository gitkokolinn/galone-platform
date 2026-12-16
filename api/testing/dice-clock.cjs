const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('../user/node_modules/typescript');
const exportsObject = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('user/src/utils/diceClock.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { exports: exportsObject, Date, Math, Number });
const { diceClock, DICE_HOLD_AT, DICE_RESULT_AT, DICE_END_AT } = exportsObject;

const T0 = Date.parse('2026-01-01T00:00:00.000Z');
const iso = (offsetSeconds) => new Date(T0 + offsetSeconds * 1000).toISOString();
// An 89-second betting round: created at 0, betting closes at 89, automatic result at 94.
const round = { betting_deadline_at: iso(89) };

test('clock runs continuously while betting is open and reaches the result second when the result is due', () => {
  const at = (s) => diceClock(round, false, T0 + s * 1000);
  assert.ok(Math.abs(at(0) - 77) < 1e-9, 'round start = 171 - 94');
  assert.ok(Math.abs(at(10) - at(0) - 10) < 1e-9, 'one scene second per real second');
  assert.ok(Math.abs(at(89) - 166) < 1e-9, 'betting closes 5 seconds before the result is due');
});

test('clock waits (never fast-spins) while the result is still unknown', () => {
  assert.equal(diceClock(round, false, T0 + 94 * 1000), DICE_HOLD_AT);
  assert.equal(diceClock(round, false, T0 + 400 * 1000), DICE_HOLD_AT);
});

test('closing early or an explicit auto_result_at re-anchors the expected result time', () => {
  assert.equal(diceClock({ ...round, closed_at: iso(60) }, false, T0 + 65 * 1000), DICE_HOLD_AT);
  assert.ok(Math.abs(diceClock({ ...round, auto_result_at: iso(100) }, false, T0 + 90 * 1000) - 161) < 1e-9);
});

test('long betting rounds start at zero instead of going negative', () => {
  assert.equal(diceClock({ betting_deadline_at: iso(300) }, false, T0), 0);
});

test('a published result plays from the server ended_at, so late viewers join mid-animation', () => {
  const ended = { ...round, ended_at: iso(100) };
  assert.equal(diceClock(ended, true, T0 + 100 * 1000), DICE_RESULT_AT);
  assert.equal(diceClock(ended, true, T0 + 110 * 1000), DICE_RESULT_AT + 10, 'reveal (181) lands ten seconds after the result');
  assert.equal(diceClock(ended, true, T0 + 500 * 1000), DICE_END_AT, 'stays on the final frame until the next round');
  assert.equal(diceClock(ended, true, T0 + 90 * 1000), DICE_HOLD_AT, 'client clock skew never runs the scene backwards');
});

test('result known before ended_at arrives falls back to when the client first saw it', () => {
  assert.equal(diceClock(round, true, T0 + 96 * 1000, T0 + 95 * 1000), DICE_RESULT_AT + 1);
  assert.equal(diceClock(round, true, T0 + 96 * 1000), null);
});

test('rounds without timing are left alone', () => {
  assert.equal(diceClock({}, false, T0), null);
});
