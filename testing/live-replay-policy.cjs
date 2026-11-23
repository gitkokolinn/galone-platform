const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ts=require('../user/node_modules/typescript');
function load(file,globals={}){const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,...globals});return exports}
const {canAutoResumeLive,keepWarmLiveFrame,LIVE_REVEAL_GRACE_MS}=load('user/src/utils/livePlaybackCover.ts');
const playable={covered:false,playing:false,visible:true,online:true,elapsed:1000};
test('a native replay owns playback while covered; live resumes in-place only when visible and online',()=>{
 assert(canAutoResumeLive(playable));
 for(const state of [{covered:true},{playing:true},{visible:false},{online:false},{elapsed:999}])assert(!canAutoResumeLive({...playable,...state}),JSON.stringify(state));
 assert(canAutoResumeLive({...playable,elapsed:100000}));
});
test('a previously healthy replay-paused frame remains visible through a short connecting/buffering resume',()=>{
 const known={covered:false,eligible:true,phase:'connecting',expired:false,online:true,blocked:false};
 assert(keepWarmLiveFrame(known));assert(keepWarmLiveFrame({...known,phase:'buffering'}));
 assert.equal(LIVE_REVEAL_GRACE_MS,1500);
 for(const state of [{covered:true},{eligible:false},{expired:true},{online:false},{blocked:true},{phase:'ended'},{phase:'error'},{phase:'unstarted'}])assert(!keepWarmLiveFrame({...known,...state}),JSON.stringify(state));
});
test('header sound changes cannot unmute the covered live feed and never overwrite the saved preference',()=>{
 const messages=[],muted=[],store=new Map([['animal_draw_muted','false']]);
 const frames=[
  {src:'https://www.youtube.com/embed/UXPLAYER01A',dataset:{liveCovered:'true'}},
  {src:'https://www.youtube-nocookie.com/embed/UXPLAYER02A',dataset:{}},
  {src:'https://example.com/embed/UXPLAYER03A',dataset:{liveCovered:'true'}},
 ];
 for(const [id,frame]of frames.entries())frame.contentWindow={postMessage:(body,origin)=>messages.push({id,body:JSON.parse(body),origin})};
 const api=load('user/src/utils/liveAudio.ts',{URL,require:name=>{assert.equal(name,'./roundAudio');return{setGameAudioMuted:value=>muted.push(value)}},document:{querySelectorAll:()=>frames},localStorage:{getItem:key=>store.get(key),setItem(){assert.fail('temporary cover must not persist mute')}}});
 api.muteLivePlayers(false);assert.deepEqual(muted,[false]);assert.deepEqual(messages.map(m=>[m.id,m.body.func]),[[0,'mute'],[1,'unMute']]);
 frames[0].dataset.liveCovered=undefined;messages.length=0;api.muteLivePlayers(false);assert.deepEqual(messages.map(m=>m.body.func),['unMute','unMute']);
 store.set('animal_draw_muted','true');assert.equal(api.readMutePreference(),true);messages.length=0;api.muteLivePlayers(true);assert.deepEqual(messages.map(m=>m.body.func),['mute','mute']);
});
