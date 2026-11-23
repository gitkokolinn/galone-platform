import test from 'node:test';
import assert from 'node:assert/strict';
import {broadcastReport} from '../admin/live-staff/liveHealth.js';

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
