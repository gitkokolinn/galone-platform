import test from 'node:test';
import assert from 'node:assert/strict';
import {createLiveEdgeSync,readLiveStatus} from '../shared/livePlayback.js';
import {liveResultDelaySeconds} from '../api/src/services/liveResultTiming.js';
import {roundReminder} from '../admin/live-staff/roundReminders.js';

const sample=(overrides={})=>({playerState:1,currentTime:90,duration:100,videoData:{isLive:true},...overrides});
const clock=()=>{let at=1000;return {sync:createLiveEdgeSync(()=>at),advance:ms=>{at+=ms},now:()=>at}};

const stalledLive=()=>{
  const c=clock();let position=100;
  c.sync.observe({playerState:1,currentTime:position,duration:0,videoData:{isLive:true,allowLiveDvr:false}});
  const step=(ms=250)=>{c.advance(ms);position+=ms/1000;c.sync.observe({playerState:1,currentTime:position,duration:0});};
  for(let i=0;i<8;i++)step();
  c.sync.observe({playerState:3,currentTime:position});c.advance(6000);
  c.sync.observe({playerState:1,currentTime:position});step();
  return {...c,step};
};

test('a continuously advancing Live is never periodically restarted',()=>{
  const {sync,advance}=clock();sync.observe({playerState:1,currentTime:100,duration:0,videoData:{isLive:true,allowLiveDvr:false}});
  for(let i=1;i<=240;i++){
    advance(1000);sync.observe({currentTime:100+i,duration:0});
    assert(sync.lagSeconds()<0.01);assert.equal(sync.needsFreshStart({allowed:true}),false);
  }
});

test('six seconds lost to buffering are detected despite a non-DVR Live-head report',()=>{
  const {sync,step}=stalledLive();assert.equal(sync.lagSeconds(),6);
  assert.equal(sync.needsFreshStart({allowed:true}),false,'wait for stable resumed motion');
  for(let i=0;i<11;i++){step();assert.equal(sync.needsFreshStart({allowed:true}),false);}
  step();assert.equal(sync.needsFreshStart({allowed:true}),true,'recover the lost time without refreshing the app');
});

test('recovery waits for the round-safe window and respects a cross-generation cooldown',()=>{
  const {sync,step,now}=stalledLive();
  for(let i=0;i<40;i++){step();assert.equal(sync.needsFreshStart({allowed:false}),false);}
  assert.equal(sync.needsFreshStart({allowed:true}),false,'a closed/drawing interval cannot pre-spend the stable-motion wait');
  for(let i=0;i<12;i++)step();assert.equal(sync.needsFreshStart({allowed:true}),true);
  const lastRestartAt=now();
  for(let i=0;i<239;i++){step();assert.equal(sync.needsFreshStart({allowed:true,lastRestartAt}),false);}
  step();assert.equal(sync.needsFreshStart({allowed:true,lastRestartAt}),false);
  for(let i=0;i<12;i++)step();assert.equal(sync.needsFreshStart({allowed:true,lastRestartAt}),true);
});

test('a fresh seekable window corrects measured loss before an iframe restart',()=>{
  const {sync,advance}=clock();
  const info=(p,end)=>({playerState:1,currentTime:p,duration:200,videoData:{isLive:true,allowLiveDvr:true},progressState:{isAtLiveHead:true,seekableStart:10,seekableEnd:end,allowSeeking:true}});
  sync.observe(info(100,102));advance(1000);sync.observe(info(101,103));
  sync.observe({playerState:3,currentTime:101});advance(6000);sync.observe(info(101,109));
  advance(250);assert.equal(sync.observe(info(101.25,109.25),{allowCatchUp:true}),108.25,'never target the ingestion duration200');
  advance(250);sync.observe(info(108.25,109.25));assert.equal(sync.lagSeconds(),0);assert.equal(sync.needsFreshStart({allowed:true}),false);
});

test('frozen, recorded, ended and rebased timelines cannot trigger a speculative restart',()=>{
  for(const stop of [{playerState:3},{playerState:0},{isLive:false},{currentTime:0}]){
    const {sync,step}=stalledLive();step();sync.observe(stop);
    assert.equal(sync.needsFreshStart({allowed:true}),false,JSON.stringify(stop));
  }
  const {sync,advance}=stalledLive();advance(10000);assert.equal(sync.needsFreshStart({allowed:true}),false,'a frozen frame is not resumed playback');
});

test('YouTube Live head is playable even when the ingestion duration is ahead of available media',()=>{
  const {sync,advance}=clock();
  for(let n=0;n<12;n++){
    assert.equal(sync.observe(sample({currentTime:970+n,duration:1000+n,progressState:{isAtLiveHead:true,current:970+n,seekableStart:500,seekableEnd:972+n,allowSeeking:true}})),null,'do not seek past the player-confirmed playable Live head');
    assert.equal(sync.isCurrent(),true);assert.equal(sync.hasFreshFrame(),true);advance(1000);
  }
});

test('a confirmed non-DVR Live can play without a finite duration and must never be sought',()=>{
  const {sync}=clock();
  assert.equal(sync.observe(sample({currentTime:12,duration:0,videoData:{isLive:true,allowLiveDvr:false}})),null);
  assert.equal(sync.hasFreshFrame(),true);assert.equal(sync.isCurrent(),true);
  assert.equal(sync.observe({currentTime:13,duration:0}),null);assert.equal(sync.hasFreshFrame(),true);
  sync.observe({playerState:3});assert.equal(sync.hasFreshFrame(),false);
  sync.observe({playerState:1,progressState:{isAtLiveHead:false}});assert.equal(sync.hasFreshFrame(),false,'an explicit behind-head report cannot be waived by non-DVR metadata');
  sync.observe({progressState:{isAtLiveHead:true}});assert.equal(sync.hasFreshFrame(),true);
  sync.observe({videoData:{isLive:false,allowLiveDvr:false}});assert.equal(sync.hasFreshFrame(),false);
});

test('catch-up seeks target the available media window rather than the ingestion duration',()=>{
  const {sync,advance}=clock();
  const progressState={isAtLiveHead:false,seekableStart:900,seekableEnd:970,allowSeeking:true};
  assert.equal(sync.observe(sample({currentTime:920,duration:1000,progressState})),969);
  assert.equal(sync.hasFreshFrame(),false);
  advance(4100);
  assert.equal(sync.observe(sample({currentTime:969,duration:1000,progressState:{...progressState,isAtLiveHead:true}})),null);
  assert.equal(sync.hasFreshFrame(),true);
  assert.equal(sync.observe(sample({currentTime:920,progressState:{...progressState,allowSeeking:false}})),null,'the widget can explicitly prohibit seeking');
});

test('Live-head and non-DVR evidence expires and resume clears it',()=>{
  const {sync,advance}=clock();
  sync.observe(sample({currentTime:970,progressState:{isAtLiveHead:true,seekableStart:500,seekableEnd:972}}));
  advance(6001);sync.observe({playerState:1,currentTime:971,duration:1001});
  assert.equal(sync.hasFreshFrame(),false,'a stale Live-head flag cannot reveal old footage');
  sync.observe({progressState:{isAtLiveHead:true}});assert.equal(sync.hasFreshFrame(),true);
  sync.requestFresh();assert.equal(sync.hasFreshFrame(),false);
  sync.observe({playerState:1,currentTime:12,duration:0});assert.equal(sync.hasFreshFrame(),false,'fresh metadata must prove a replacement stream');
  sync.observe({videoData:{isLive:true,allowLiveDvr:false}});assert.equal(sync.hasFreshFrame(),true);
  advance(15001);sync.observe({playerState:1,currentTime:13,duration:0});assert.equal(sync.hasFreshFrame(),false);
});

test('an expired or malformed playable window never falls back to an unreachable ingestion edge',()=>{
  const {sync,advance}=clock();
  sync.observe(sample({currentTime:920,progressState:{isAtLiveHead:false,seekableStart:500,seekableEnd:970,allowSeeking:true}}));
  advance(4100);
  assert.equal(sync.observe(sample({currentTime:920})),null,'wait for a fresh available window instead of seeking to999');
  assert.equal(sync.observe(sample({currentTime:920,progressState:{seekableStart:500,seekableEnd:0}})),null);
  assert.equal(sync.observe(sample({currentTime:920,progressState:{seekableStart:500,seekableEnd:970}})),969);
  advance(16000);
  sync.observe(sample({currentTime:920,progressState:{isAtLiveHead:false,seekableStart:500,seekableEnd:970,allowSeeking:false}}));
  advance(16000);
  assert.equal(sync.observe(sample({currentTime:920,progressState:{seekableStart:500,seekableEnd:970}})),null,'no unsupported seek after an explicit prohibition ages');
});

test('unchanged Live/state flags stay valid while fresh delta packets prove advancing playback',()=>{
  const {sync,advance}=clock();
  sync.observe(sample({currentTime:970,progressState:{isAtLiveHead:true,seekableStart:500,seekableEnd:972}}));
  for(let n=1;n<=60;n++){
    advance(1000);
    assert.equal(sync.observe({currentTime:970+n,duration:1000+n}),null);
    assert.equal(sync.isCurrent(),true,'YouTube sends unchanged state/Live flags only once; second '+n);
  }
  sync.observe({playerState:3});assert.equal(sync.hasFreshFrame(),false,'buffering immediately overrides motion');
  sync.observe({playerState:1,isLive:false});assert.equal(sync.hasFreshFrame(),false,'explicit VOD immediately overrides motion');
});

test('late non-DVR playback recovers from delta packets without another complete initialDelivery',()=>{
  const {sync,advance}=clock();
  sync.observe({playerState:3,currentTime:0,duration:0,videoData:{isLive:true,allowLiveDvr:false}});
  advance(20000);sync.observe({playerState:1,currentTime:12,duration:0});
  assert.equal(sync.hasFreshFrame(),false,'an old flag alone is insufficient before fresh motion');
  advance(250);assert.equal(sync.observe({currentTime:12.25,duration:0}),null);
  assert.equal(sync.hasFreshFrame(),true);assert.equal(sync.isCurrent(),true);
  advance(20000);sync.requestFresh();
  sync.observe({playerState:1,currentTime:25,duration:0});assert.equal(sync.hasFreshFrame(),false);
  advance(250);sync.observe({currentTime:25.25,duration:0});assert.equal(sync.hasFreshFrame(),true,'the same iframe retains unchanged stream capabilities across resume');
});

test('delta motion cannot renew stale metadata after a seek backwards or a frozen frame',()=>{
  const {sync:backwards}=clock();
  backwards.observe(sample({currentTime:970,progressState:{isAtLiveHead:true,seekableStart:500,seekableEnd:972}}));
  backwards.observe({currentTime:100});assert.equal(backwards.hasFreshFrame(),false,'a backwards jump invalidates the old head claim');
  const {sync,advance}=clock();
  sync.observe(sample({currentTime:970,progressState:{isAtLiveHead:true}}));
  advance(1000);sync.observe({currentTime:971,duration:1001});
  advance(16000);sync.observe({currentTime:971,duration:1001});assert.equal(sync.isCurrent(),false);
  sync.observe({currentTime:100});assert.equal(sync.isCurrent(),false);
  sync.observe({isLive:false,playerState:1,currentTime:101});assert.equal(sync.hasFreshFrame(),false);
});

test('Live normalization accepts explicit top/nested booleans, false wins, malformed values never prove Live',()=>{
  for(const info of [{isLive:true},{videoData:{isLive:true}},{videoData:{liveBroadcastDetails:{isLiveNow:true}}},{isLive:true,videoData:{isLive:true}}])assert.equal(readLiveStatus(info),true,JSON.stringify(info));
  for(const info of [{isLive:false},{isLive:true,videoData:{isLive:false}},{isLive:false,videoData:{isLive:true}},{isLive:'true',videoData:{isLive:false}},{isLive:true,videoData:{liveBroadcastDetails:{isLiveNow:false}}}])assert.equal(readLiveStatus(info),false,JSON.stringify(info));
  for(const info of [null,{},[],{isLive:'true'},{isLive:1},{isLive:null},{isLive:true,videoData:{isLive:'true'}},{isLive:true,videoData:null},{videoData:{liveBroadcastDetails:{isLiveNow:'true'}}},{isLiveContent:true},{videoData:{isLiveContent:true}},{videoData:{isLiveContent:false}}])assert.equal(readLiveStatus(info),undefined,JSON.stringify(info));
  assert.equal(readLiveStatus(Object.create({isLive:true})),undefined,'inherited flags are not widget evidence');
});

test('top-level Live and initial state remain usable through sparse timeline packets until the five-second heartbeat',()=>{
  const {sync,advance}=clock();
  assert.equal(sync.observe({isLive:true,playerState:1,currentTime:0,duration:100}),99);
  assert.equal(sync.observe({currentTime:99,duration:100}),null);assert.equal(sync.isCurrent(),true);
  for(let second=1;second<=5;second++){advance(1000);assert.equal(sync.observe({currentTime:99,duration:100}),null);assert.equal(sync.isCurrent(),true,'sparse timeline at'+second+'s');}
  assert.equal(sync.observe({isLive:true,playerState:1}),null,'heartbeat refreshes proof without inventing a seek');
  advance(4001);assert.equal(sync.observe({currentTime:90,duration:100}),99,'sparse current position can correct drift after refreshed state proof');
});

test('paused, ended and explicit non-Live reports invalidate sparse playback immediately',()=>{
  for(const blocked of [{playerState:2},{playerState:0},{isLive:false},{videoData:{isLive:false}},{isLive:true,videoData:{isLive:false}}]){
    const {sync}=clock();sync.observe({isLive:true,playerState:1,currentTime:99,duration:100});assert.equal(sync.observe(blocked),null);assert.equal(sync.isCurrent(),false);assert.equal(sync.observe({currentTime:0,duration:100}),null,JSON.stringify(blocked));
  }
  const {sync}=clock();assert.equal(sync.observe({playerState:1,currentTime:0,duration:100,videoData:{isLiveContent:true}}),null,'an archived Live content flag cannot authorize a seek');
});

test('confirmed Live corrects drift above2.5seconds to one second behind the reported edge',()=>{
  const {sync}=clock();
  assert.equal(sync.observe(sample({currentTime:97.5})),null,'the healthy boundary is inclusive');
  assert.equal(sync.isCurrent(),true);
  assert.equal(sync.observe(sample({currentTime:97.49})),99,'small accumulated drift is corrected');
  assert.equal(sync.isCurrent(),false,'issuing a seek does not assume playback already reached it');
  assert.equal(sync.observe(sample({currentTime:99})),null);
  assert.equal(sync.isCurrent(),true,'fresh playback acknowledgement confirms the current edge');
});

test('duplicate drift samples are limited to one seek per4000milliseconds',()=>{
  const {sync,advance}=clock();
  assert.equal(sync.observe(sample()),99);
  assert.equal(sync.observe(sample()),null);
  advance(3999);assert.equal(sync.observe(sample()),null);
  advance(1);assert.equal(sync.observe(sample()),99);
});

test('only explicit boolean Live confirmation can authorize a seek',()=>{
  for(const videoData of [{},{isLive:false},{isLive:'true'},{isLive:1},null,{isLive:false,liveBroadcastDetails:{isLiveNow:true}}]){
    const {sync}=clock();assert.equal(sync.observe(sample({videoData})),null,JSON.stringify(videoData));assert.equal(sync.isCurrent(),false);
  }
  const {sync}=clock();
  assert.equal(sync.observe(sample({videoData:{liveBroadcastDetails:{isLiveNow:true}}})),99);
  assert.equal(sync.observe(sample({videoData:{isLive:false}})),null,'recorded/VOD information invalidates prior Live confirmation');
  assert.equal(sync.isCurrent(),false);
});

test('malformed explicit fields and nonplaying states invalidate previously healthy cached telemetry',()=>{
  const cases=[
    ...[0,2,3,-1,5,NaN,'1',null].map(playerState=>({playerState})),
    ...[0,-1,NaN,Infinity,'100',null].map(duration=>({duration})),
    ...[-1,101,NaN,Infinity,'1',null].map(currentTime=>({currentTime})),
    ...[{isLive:'true'},{isLive:null},null].map(videoData=>({videoData})),
  ];
  for(const invalid of cases){
    const {sync}=clock();assert.equal(sync.observe(sample({currentTime:99})),null);assert.equal(sync.isCurrent(),true);
    assert.equal(sync.observe(sample({...invalid,currentTime:Object.hasOwn(invalid,'currentTime')?invalid.currentTime:90})),null,JSON.stringify(invalid));
    assert.equal(sync.isCurrent(),false,JSON.stringify(invalid));
  }
  const {sync}=clock();for(const value of [null,undefined,false,0,'not metadata',[]])assert.equal(sync.observe(value),null);
});

test('Live, player state, duration and position each need their own fresh evidence',()=>{
  const specs=[
    {ttl:1500,refresh:()=>({duration:100,playerState:1,videoData:{isLive:true}})},
    {ttl:2500,refresh:()=>({currentTime:99,playerState:1,videoData:{isLive:true}})},
    {ttl:6000,refresh:()=>({currentTime:99,duration:100,videoData:{isLive:true}})},
    {ttl:15000,refresh:()=>({currentTime:99,duration:100,playerState:1})},
  ];
  for(const {ttl,refresh}of specs){
    const {sync,advance}=clock();sync.observe(sample({currentTime:99}));advance(ttl);assert.equal(sync.observe(refresh()),null);assert.equal(sync.isCurrent(),true,'freshness boundary'+ttl);
    advance(1);assert.equal(sync.observe(refresh()),null);assert.equal(sync.isCurrent(),false,'expired evidence'+ttl);
    assert.equal(sync.observe(sample({currentTime:99})),null);assert.equal(sync.isCurrent(),true,'fresh complete telemetry recovers');
  }
  const {sync,advance}=clock();sync.observe(sample({currentTime:99}));advance(2501);
  assert.equal(sync.observe({currentTime:90,playerState:1,videoData:{isLive:true}}),null,'stale duration cannot correct a live edge');
});

test('fresh display evidence can omit Live flag while seeking still requires confirmation',()=>{
  const {sync}=clock();
  assert.equal(sync.observe(sample({currentTime:99,videoData:{}})),null);
  assert.equal(sync.hasFreshFrame(),true,'fresh healthy timeline avoids a false route-return spinner');
  assert.equal(sync.isCurrent(),false,'display readiness does not authorize a Live-edge seek');
  assert.equal(sync.observe({currentTime:90}),null,'missing Live confirmation cannot seek');
  assert.equal(sync.observe(sample({currentTime:99,videoData:{isLive:false}})),null);
  assert.equal(sync.hasFreshFrame(),false,'explicit recorded/VOD metadata blocks display readiness');
  sync.requestFresh();assert.equal(sync.hasFreshFrame(),false,'resume clears old display evidence too');
  const {sync:display,advance}=clock();display.observe(sample({currentTime:99,videoData:{}}));advance(1501);
  display.observe({duration:100,playerState:1});assert.equal(display.hasFreshFrame(),false,'stale position cannot reveal a cached frame');
  display.observe({currentTime:99});assert.equal(display.hasFreshFrame(),true);
  display.observe({duration:0});assert.equal(display.hasFreshFrame(),false,'malformed timeline blocks display readiness');
  display.observe(sample({currentTime:101,videoData:{}}));assert.equal(display.hasFreshFrame(),false,'position beyond reported edge is invalid');
});

test('covered/offline observations update evidence without queuing a deferred seek',()=>{
  const {sync}=clock();
  assert.equal(sync.observe(sample(),{allowSeek:false}),null);
  assert.equal(sync.observe({}),null,'uncovering alone does not replay the old position');
  assert.equal(sync.observe({playerState:1}),null,'state-only delivery cannot trigger a queued correction');
  assert.equal(sync.observe({currentTime:90}),99,'a new valid position may correct fresh confirmed Live');
  const {sync:blocked}=clock();blocked.observe(sample({currentTime:99}));
  assert.equal(blocked.observe(sample({videoData:{isLive:false}}),{allowSeek:false}),null);
  assert.equal(blocked.observe({currentTime:90}),null,'a false Live flag received while covered remains effective');
});

test('fresh resume invalidates old eligibility and bypasses cooldown once until acknowledged current',()=>{
  const {sync}=clock();assert.equal(sync.observe(sample()),99);
  sync.requestFresh();assert.equal(sync.isCurrent(),false);
  for(const partial of [{currentTime:90},{duration:100},{playerState:1},{videoData:{isLive:true}}])assert.equal(sync.observe(partial),null,'fresh metadata alone is not a new seek position');
  assert.equal(sync.observe({currentTime:90}),99,'fresh full eligibility allows one immediate resume catch-up');
  sync.requestFresh();assert.equal(sync.observe(sample()),null,'repeated resume requests cannot defeat cooldown before acknowledgement');
  assert.equal(sync.observe(sample({currentTime:99})),null);assert.equal(sync.isCurrent(),true);
  sync.requestFresh();assert.equal(sync.observe({currentTime:90}),null,'a new resume boundary again requires fresh metadata');
  assert.equal(sync.observe(sample()),99,'a later genuine resume may correct new fresh drift');
});

test('result viewing margin is bounded and missing-result reminders stop after acceptance',()=>{
  for(const value of [undefined,'','invalid','-1','121','1.5'])assert.equal(liveResultDelaySeconds({LIVE_RESULT_DELAY_SECONDS:value}),10);
  for(const value of ['0','15','30','120'])assert.equal(liveResultDelaySeconds({LIVE_RESULT_DELAY_SECONDS:value}),Number(value));
  const drawing={id:1,status:'closed',resultOne:'none',draw_started_at:new Date(0).toISOString()};
  assert.equal(roundReminder({...drawing,result_publish_at:new Date(90000).toISOString()},60000),null);
  assert.equal(roundReminder(drawing,60000)?.kind,'result');
});
