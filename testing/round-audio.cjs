const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const ts=require('../user/node_modules/typescript');
const exported={};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname,'../user/src/utils/roundAudio.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:exported});
const {createRoundAudioController}=exported;
function memory(){const data=new Map();return{getItem:key=>data.get(key)||null,setItem:(key,value)=>data.set(key,value),data}}
function fixture(storage=memory()){
 const state={language:'my',muted:false,visible:true},voices=[];
 const controller=createRoundAudioController({storage,language:()=>state.language,muted:()=>state.muted,visible:()=>state.visible,createAudio:src=>{
  const listeners=new Map();const voice={src,plays:0,pauses:0,currentTime:0,volume:1,preload:'',playing:false,
   addEventListener:(name,fn)=>{if(!listeners.has(name))listeners.set(name,new Set());listeners.get(name).add(fn)},
   removeEventListener:(name,fn)=>listeners.get(name)?.delete(fn),
   dispatch:name=>{for(const fn of [...listeners.get(name)||[]])fn()},
   play(){this.plays++;this.playing=true;return this.pending||Promise.resolve()},pause(){this.pauses++;this.playing=false}};
  voices.push(voice);return voice;
 }});
 return{state,voices,controller,storage,owner:{},plays:()=>voices.reduce((n,v)=>n+v.plays,0)};
}
test('a committed phase plays once across duplicate frames/subscribers; a new phase supersedes it',()=>{
 const f=fixture(),other={};assert(f.controller.present(f.owner,1,'closed'));const close=f.voices[0];
 assert(!f.controller.present(f.owner,1,'closed'));assert(!f.controller.present(other,1,'closed'));assert.equal(f.plays(),1);
 f.controller.release(f.owner);assert(close.playing,'ownership transferred to the current mounted subscriber');
 assert(f.controller.present(other,1,'result'));assert.equal(close.pauses,1);assert.equal(close.currentTime,0);
 assert.equal(f.voices.filter(v=>v.playing).length,1);f.controller.release(other);assert.equal(f.voices.filter(v=>v.playing).length,0);
});
test('per-round ledger persists across navigation/reload without suppressing a newer round',()=>{
 const storage=memory(),first=fixture(storage);first.controller.present(first.owner,4,'result');first.controller.release(first.owner);
 const second=fixture(storage);assert(!second.controller.present(second.owner,4,'result'));assert(second.controller.present(second.owner,5,'result'));assert.equal(second.plays(),1);
});
test('muted, hidden and initial snapshot cues are consumed rather than replayed after interaction',()=>{
 const f=fixture();f.state.muted=true;assert(!f.controller.present(f.owner,6,'closed'));f.state.muted=false;
 assert(!f.controller.present(f.owner,6,'closed'));f.state.visible=false;assert(!f.controller.present(f.owner,6,'result'));
 f.state.visible=true;assert(!f.controller.present(f.owner,6,'result'));assert(!f.controller.present(f.owner,7,'open',false));
 assert(!f.controller.present(f.owner,7,'open'));assert.equal(f.plays(),0);assert(f.controller.present(f.owner,7,'closed'));
 f.state.muted=true;f.controller.present(f.owner,7,'closed');assert.equal(f.voices.filter(v=>v.playing).length,0);
});
test('waiting/paused and invalid round IDs never sound and stop a stale voice',()=>{
 const f=fixture();for(const round of [null,undefined,0,-1,NaN,Infinity,1.5])assert(!f.controller.present(f.owner,round,'result'));
 assert.equal(f.plays(),0);f.controller.present(f.owner,9,'result');f.controller.present(f.owner,9,'paused');assert.equal(f.voices.filter(v=>v.playing).length,0);
 f.controller.present(f.owner,10,'open');f.controller.present(f.owner,null,'waiting');assert.equal(f.voices.filter(v=>v.playing).length,0);
});
test('language changes stop the old voice without replaying it; the next cue uses the selected assets',()=>{
 const f=fixture();f.controller.present(f.owner,11,'open');assert.equal(new URL(f.voices[0].src,'https://fixture.test').pathname,'/myanmarSongs/start.mp3');
 f.state.language='ch';f.controller.present(f.owner,11,'open');assert(!f.voices[0].playing);assert.equal(f.plays(),1);
 f.controller.present(f.owner,11,'closed');assert.equal(f.voices[1].src,'/songs/close.mp3');assert.equal(f.plays(),2);
});
test('warming fetches likely voices without playing and reuses them when a phase commits',()=>{
 const f=fixture();f.controller.warm(['close','cancelled']);assert.equal(f.voices.length,2);assert.equal(f.plays(),0);
 assert.equal(f.voices[0].preload,'auto');f.controller.present(f.owner,12,'closed');assert.equal(f.voices.length,2);assert.equal(f.voices[0].plays,1);
 f.state.muted=true;f.controller.warm(['end']);assert.equal(f.voices.length,2);
});
test('a delayed play promise cannot revive a superseded voice',async()=>{
 const f=fixture();f.controller.warm(['close']);let release;const old=f.voices[0];old.pending=new Promise(resolve=>release=resolve);
 f.controller.present(f.owner,13,'closed');f.controller.present(f.owner,13,'result');assert.equal(old.pauses,1);
 old.playing=true;release();await new Promise(resolve=>setImmediate(resolve));assert.equal(old.pauses,2);assert(!old.playing);assert.equal(f.voices.filter(v=>v.playing).length,1);
});
test('an old pending play cannot pause a newer round reusing the prepared voice',async()=>{
 const f=fixture();f.controller.warm(['close']);let release;const voice=f.voices[0];voice.pending=new Promise(resolve=>release=resolve);
 f.controller.present(f.owner,101,'closed');f.controller.present(f.owner,102,'closed');assert.equal(voice.plays,2);
 release();await new Promise(resolve=>setImmediate(resolve));assert(voice.playing,'the current round keeps its cached voice');assert.equal(voice.pauses,1);
});
test('a rejected autoplay attempt does not queue a stale announcement for the next click',async()=>{
 const f=fixture();f.controller.warm(['close']);f.voices[0].pending=Promise.reject(new Error('blocked'));
 f.controller.present(f.owner,14,'closed');await Promise.resolve();assert(!f.controller.present(f.owner,14,'closed'));assert.equal(f.plays(),1);
});
test('ledger is bounded and malformed/unavailable browser storage remains safe',()=>{
 const f=fixture();for(let id=1;id<=300;id++)f.controller.present(f.owner,id,'open',false);
 const ledger=JSON.parse([...f.storage.data.values()][0]);assert.equal(ledger.length,240);assert.equal(ledger[0],'61:open');assert.equal(ledger.at(-1),'300:open');
 for(const storage of [{getItem:()=>'{bad',setItem:()=>{}},{getItem:()=>'{"x":1}',setItem:()=>{}},{getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}}]){
  const next=fixture(storage);assert(next.controller.present(next.owner,1,'result'));
 }
});
test('completed/error voice cleanup cannot clear a newer announcement',()=>{
 const f=fixture();f.controller.present(f.owner,16,'closed');const old=f.voices[0];f.controller.present(f.owner,16,'result');
 old.dispatch('ended');assert(f.voices[1].playing);f.voices[1].dispatch('ended');f.controller.stop();assert(!f.controller.present(f.owner,16,'result'));
});

test('browser visibility/mute stops the channel; in-memory Chinese selection works when localStorage is denied',()=>{
 const browserExports={},document=new EventTarget(),window=new EventTarget(),voices=[];document.hidden=false;document.readyState='complete';document.images=[];window.requestIdleCallback=()=>1;window.cancelIdleCallback=()=>{};
 class Audio extends EventTarget{
  constructor(src){super();this.src=src;this.currentTime=0;this.volume=1;this.plays=0;this.pauses=0;voices.push(this)}
  play(){this.plays++;return Promise.resolve()}pause(){this.pauses++}
 }
 vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname,'../user/src/utils/roundAudio.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:browserExports,document,window,Audio,sessionStorage:memory(),localStorage:{getItem(){throw Error('denied')}}});
 const owner={};browserExports.presentGameAudio(owner,201,'closed',true,false,'ch');const close=voices.find(v=>v.plays);
 assert.equal(close.src,'/songs/close.mp3');document.hidden=true;document.dispatchEvent(new Event('visibilitychange'));assert.equal(close.pauses,1);
 browserExports.presentGameAudio(owner,201,'result',true,false,'ch');document.hidden=false;
 browserExports.presentGameAudio(owner,201,'result',true,false,'ch');assert.equal(voices.reduce((n,v)=>n+v.plays,0),1,'returning foreground cannot replay a hidden result');
 browserExports.presentGameAudio(owner,202,'open',true,false,'ch');const start=voices.find(v=>v.src==='/songs/start.mp3');assert.equal(start.plays,1);
 browserExports.setGameAudioMuted(true);assert.equal(start.pauses,1);browserExports.setGameAudioMuted(false);browserExports.presentGameAudio(owner,202,'open',true,false,'ch');assert.equal(start.plays,1);
 browserExports.presentGameAudio(owner,202,'closed',true,false,'ch');window.dispatchEvent(new Event('pagehide'));assert.equal(close.pauses,2);
});

test('every trimmed Myanmar announcement has a fresh cache URL while other-language URLs stay unchanged',()=>{
 const effects=['start','close','resultsOpened','cancelled','end'];
 for(const language of ['my','ch']){
  const f=fixture();f.state.language=language;f.controller.warm(effects);
  assert.equal(f.voices.length,effects.length);
  for(const [i,voice] of f.voices.entries()){
   const url=new URL(voice.src,'https://fixture.test');
   assert.equal(url.pathname,`${language==='my'?'/myanmarSongs':'/songs'}/${effects[i]}.mp3`);
   if(language==='my')assert(url.searchParams.get('v'),'previously cached unversioned media must not be reused');
   else assert.equal(url.search,'');
  }
 }
});
