import test from 'node:test';
import assert from 'node:assert/strict';
import {broadcastReport} from '../admin/live-staff/liveHealth.js';
import {requestErrorMessage, words} from '../admin/live-staff/messages.js';

test('staff Live health accepts strict top-level and nested player flags', () => {
  for (const info of [
    {isLive:true},
    {videoData:{isLive:true}},
    {videoData:{liveBroadcastDetails:{isLiveNow:true}}},
  ]) assert.equal(broadcastReport(info), 'live');
  for (const info of [null, undefined, {}, {isLive:'true'}, {isLive:1}, {videoData:{isLive:'true'}}]) {
    assert.equal(broadcastReport(info), null, JSON.stringify(info));
  }
});

test('staff Live health gives every explicit stopped flag priority over positive flags', () => {
  for (const info of [
    {isLive:false},
    {isLive:false,videoData:{isLive:true}},
    {isLive:true,videoData:{isLive:false}},
    {isLive:true,videoData:{liveBroadcastDetails:{isLiveNow:false}}},
    {videoData:{isLive:true,liveBroadcastDetails:{isLiveNow:false}}},
    {videoData:{isLive:false,liveBroadcastDetails:{isLiveNow:true}}},
  ]) assert.equal(broadcastReport(info), 'recorded', JSON.stringify(info));
});

test('staff request timeouts and native connection failures show clear localized recovery copy', () => {
  for (const error of [new DOMException('signal timed out', 'TimeoutError'), new Error('signal timed out'), new Error('The operation was aborted due to timeout')]) {
    assert.equal(requestErrorMessage(error), words.my.requestTimeout);
  }
  assert.equal(requestErrorMessage(new TypeError('Failed to fetch')), words.my.requestNetwork);
  assert.equal(requestErrorMessage(new DOMException('The operation was aborted.', 'AbortError')), words.my.requestNetwork);
  assert.equal(requestErrorMessage(new SyntaxError('Unexpected token')), words.my.requestInvalid);
  assert.equal(requestErrorMessage(new Error('ပွဲစဉ် ပြောင်းသွားပါပြီ။')), 'ပွဲစဉ် ပြောင်းသွားပါပြီ။');
});
