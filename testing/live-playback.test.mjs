import test from 'node:test';
import assert from 'node:assert/strict';
import {createLiveEdgeSync} from '../shared/livePlayback.js';
import {liveResultDelaySeconds} from '../api/src/services/liveResultTiming.js';
import {roundReminder} from '../admin/live-staff/roundReminders.js';

test('confirmed Live catches drift without seeking healthy or recorded video',()=>{
  let now=1000;const sync=createLiveEdgeSync(()=>now);
  const info={playerState:1,currentTime:80,duration:100,videoData:{isLive:true}};
  assert.equal(sync.observe({...info,videoData:{}}),null);
  assert.equal(sync.observe({...info,playerState:3}),null);
  assert.equal(sync.observe(info),98);
  now+=1000;assert.equal(sync.observe(info),null,'rate limit seeks');
  now+=15000;assert.equal(sync.observe({...info,currentTime:98}),null);
  assert.equal(sync.observe({...info,videoData:{isLive:false}}),null);
  assert.equal(sync.observe({...info,videoData:{liveBroadcastDetails:{isLiveNow:true}}}),98);
});
test('invalid/stale telemetry and paused/ended video cannot cause a Live seek',()=>{
  let now=100;const sync=createLiveEdgeSync(()=>now);
  const live={videoData:{isLive:true},duration:100,playerState:1};
  assert.equal(sync.observe({...live,currentTime:NaN}),null);
  now+=5001;assert.equal(sync.observe({currentTime:1}),null);
  for(const currentTime of [-1,101,Infinity,'1',null])assert.equal(sync.observe({...live,currentTime}),null);
  for(const playerState of [0,2,3,-1,5])assert.equal(sync.observe({...live,currentTime:1,playerState}),null);
  assert.equal(sync.observe({...live,currentTime:1}),98);
});
test('result viewing margin is bounded and missing-result reminders stop after acceptance',()=>{
  for(const value of [undefined,'','invalid','-1','121','1.5'])assert.equal(liveResultDelaySeconds({LIVE_RESULT_DELAY_SECONDS:value}),10);
  for(const value of ['0','15','30','120'])assert.equal(liveResultDelaySeconds({LIVE_RESULT_DELAY_SECONDS:value}),Number(value));
  const drawing={id:1,status:'closed',resultOne:'none',draw_started_at:new Date(0).toISOString()};
  assert.equal(roundReminder({...drawing,result_publish_at:new Date(90000).toISOString()},60000),null);
  assert.equal(roundReminder(drawing,60000)?.kind,'result');
});
