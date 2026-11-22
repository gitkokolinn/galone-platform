import test from 'node:test';
import assert from 'node:assert/strict';
import {getBettingState} from '../src/plugins/helpers.js';

test('settled timeout cancellation exposes refunds before the paused waiting state', () => {
  const state = getBettingState('closed', 'refund', 'refund', 'refund', 'long_refund');
  assert.equal(state.type, 'cancelled_refund');
  assert.equal(state.can_bet, false);
  assert.deepEqual(state.results, ['refund', 'refund', 'refund']);
});

test('explicit pause without settled refunds and day closing keep their own states', () => {
  assert.equal(getBettingState('closed', 'none', 'none', 'none', 'long_refund').type, 'game_paused');
  assert.equal(getBettingState('closed', 'refund', 'refund', 'refund', 'break').type, 'closed_for_today');
});

test('ordinary cancellations, betting and results keep their existing states', () => {
  assert.equal(getBettingState('closed', 'refund', 'refund', 'refund', 'continue').type, 'cancelled_refund');
  assert.equal(getBettingState('active', 'none', 'none', 'none', 'continue').type, 'betting_open');
  assert.equal(getBettingState('closed', 'none', 'none', 'none', 'continue').type, 'betting_closed_no_results');
  assert.equal(getBettingState('closed', 'ကျား', 'ဆင်', 'ငါး', 'continue').type, 'results_announced');
});
