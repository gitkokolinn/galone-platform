// Build output + a real cross-origin iframe. All staff API writes are fixtures.
const assert=require('node:assert/strict');const {start}=require('./live-staff-fixture.cjs');
(async()=>{const fixture=await start();let x;try{
 x=await fixture.setup({viewport:{width:390,height:844}});const health=()=>x.requests.filter(r=>r.path==='/api/live-staff/live-health');
 const waitHealth=async count=>{for(let n=0;n<100&&health().length<=count;n++)await x.p.waitForTimeout(100);assert(health().length>count)};await waitHealth(0);
 let frame=await(await x.p.locator('.video-frame iframe').elementHandle()).contentFrame();const first=JSON.parse(health()[0].body);assert.equal(first.video,x.s.live.video);assert.equal(first.revision,1);assert.equal(first.is_live,true);assert.equal(first.player_state,1);assert(first.observation.length>=8);
 // A page-origin forged packet is not the trusted iframe's playback report.
 await frame.evaluate(()=>window.setPlayerSample({state:3}));await x.p.waitForTimeout(300);let before=health().length;
 await x.p.evaluate(()=>window.postMessage(JSON.stringify({event:'infoDelivery',info:{playerState:1,currentTime:999,duration:1000,isLive:true}}),'*'));await x.p.waitForTimeout(2300);assert.equal(health().length,before,'buffering / forged packets cannot report healthy');
 await frame.evaluate(()=>window.setPlayerSample({state:1,position:1001}));await waitHealth(before);const stable=JSON.parse(health().at(-1).body);assert.equal(stable.observation,first.observation);assert(stable.position>first.position);
 await x.p.evaluate(()=>{window.__testOnline=false;Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>window.__testOnline});window.dispatchEvent(new Event('offline'))});await x.p.waitForTimeout(300);before=health().length;await frame.evaluate(()=>window.setPlayerSample({position:1003}));await x.p.waitForTimeout(2300);assert.equal(health().length,before,'offline packets cannot report healthy');
 await x.p.evaluate(()=>{window.__testOnline=true;window.dispatchEvent(new Event('online'))});await waitHealth(before);before=health().length;await x.p.locator('.refresh-live').click();await waitHealth(before);const refreshed=JSON.parse(health().at(-1).body);assert.notEqual(refreshed.observation,first.observation);assert.equal(x.requests.filter(r=>['/api/live-staff/live','/api/live-staff/live-auto-pause','/api/live-staff/round/restart'].includes(r.path)).length,0,'refresh/connection recovery never manufactures a global outage or starts a round');assert.deepEqual(x.errors,[]);
 console.log('PASS Live recovery browser: trusted iframe, advancing proof, buffering, offline, refresh identity and no global mutations');
}finally{await x?.close();await fixture.close()}})().catch(error=>{console.error(error);process.exitCode=1});
