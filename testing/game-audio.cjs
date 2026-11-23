// Hosted/local production assets, isolated API/WS/media fixtures and silent FakeAudio.
// No real account, chat, payment, game or audio actions reach production services.
// Run against a built public-preview fixture: AUDIO_BASE=http://127.0.0.1:4201 node testing/game-audio.cjs
// Optional filters: AUDIO_LANGUAGE=my|ch AUDIO_MODE=member|guest AUDIO_OUT=/tmp/evidence
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const base=process.env.AUDIO_BASE||'http://127.0.0.1:4201',origin=new URL(base).origin;
const local=['127.0.0.1','localhost'].includes(new URL(base).hostname);
assert(!process.env.AUDIO_LANGUAGE||['my','ch'].includes(process.env.AUDIO_LANGUAGE),'AUDIO_LANGUAGE must be my or ch');
assert(!process.env.AUDIO_MODE||['member','guest'].includes(process.env.AUDIO_MODE),'AUDIO_MODE must be member or guest');
assert(local||(process.env.AUDIO_HOSTED==='1'&&origin==='https://galonegalone.com'),'Hosted audio checks require explicit opt-in and mock every API/WS/media action');
const out=process.env.AUDIO_OUT||'/tmp/galone-game-audio';
const labels={my:require('../user/src/locales/my.json'),ch:require('../user/src/locales/ch.json')};
const LOG='galone:game-audio-test-log:v1';
const iso=()=>new Date().toISOString();
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
fs.mkdirSync(out,{recursive:true});

(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox'],...(!local&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
 const report={mode:'all browser API, WebSocket and media mocked; FakeAudio never plays real sound',cases:[]};
 try{
  for(const language of ['my','ch'].filter(x=>!process.env.AUDIO_LANGUAGE||x===process.env.AUDIO_LANGUAGE)){
   for(const member of [true,false].filter(x=>!process.env.AUDIO_MODE||(x?'member':'guest')===process.env.AUDIO_MODE)){
    const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',ignoreHTTPSErrors:!local,reducedMotion:'reduce'});
    const errors=[],requests=[],sockets=[];let round=730000;
    const fresh=()=>({id:++round,status:'active',operation:'continue',resultOne:'none',resultTwo:'none',resultThree:'none',game_paused:false,created_at:iso(),ended_at:null,result_publish_at:null,betting_deadline_at:new Date(Date.now()+180000).toISOString(),betting_state:{type:'betting_open',can_bet:true,results:[]}});
    let drawing=fresh();
    const user={user_id:'1',username:'audio_fixture',phone:'09123456789',balance:10000,commission_balance:0,verified_recharge_amount:10000,is_frozen:false,vip_level:1,lifetime_deposit:10000,language,role:'user'};
    const settings={video:'https://www.youtube.com/embed/UXPLAYER01A',video_status:'resume',betting_status:'open'};
    const empty={history:[],rounds:[],notifications:[],bonuses:[],pending_withdrawals:[],pending_recharges:[],pending_commission_withdrawals:[],unread_count:0,unclaimed_count:0,count:0,one_bets:[],two_bets:[],videos:[]};
    const payment=()=>({open:true,mode:'AUTO',reason:null,revision:1,server_time:iso(),services:{deposit:{open:true,mode:'AUTO'},withdraw:{open:true,mode:'AUTO'}}});
    const snapshot=()=>({...drawing,server_time:iso()});
    const bets=()=>({drawing_id:drawing.id,bets:{one:[],two:[]},total_bets:0});
    await c.addInitScript(({language,member,key})=>{
     if(window!==window.top)return; // Third-party fake player frames have no app storage.
     localStorage.setItem('language',language);
     if(localStorage.getItem('animal_draw_muted')===null)localStorage.setItem('animal_draw_muted','false');
     if(member)localStorage.setItem('token','audio-fixture-no-real-account');
     const playing=new Set(),doc=Date.now()+'-'+Math.random();let serial=0;
     const visible=selector=>[...document.querySelectorAll(selector)].some(el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return r.width>0&&r.height>0&&s.display!=='none'&&s.visibility!=='hidden'});
     const log=(method,audio)=>{
      let rows=[];try{rows=JSON.parse(sessionStorage.getItem(key)||'[]')}catch{}
      rows.push({method,src:audio.src,id:audio.id,at:Date.now(),active:playing.size,hidden:document.hidden,muted:localStorage.getItem('animal_draw_muted')==='true',result:visible('[data-round-results]'),refund:visible('[data-result-tone="refund"]'),replay:visible('[data-tilted-replay]'),ended:visible('[data-game-ended]'),paused:visible('[data-game-paused]'),resultText:document.querySelector('[data-round-results]')?.textContent||'',roundText:document.querySelector('[data-live-round]')?.textContent||''});
      sessionStorage.setItem(key,JSON.stringify(rows));
     };
     class FakeAudio extends EventTarget{
      constructor(src=''){super();this.src=src;this.id=doc+':'+(++serial);this.currentTime=0;this.volume=1;this.preload='none';this.paused=true;}
      play(){this.paused=false;playing.add(this.id);log('play',this);return Promise.resolve()}
      pause(){if(!this.paused){this.paused=true;playing.delete(this.id);log('pause',this)}}
      load(){}
     }
     window.Audio=FakeAudio;
    },{language,member,key:LOG});
    await c.routeWebSocket('**/*',ws=>{sockets.push(ws);ws.onMessage(()=>{})});
    await c.route('**/*',async route=>{
     const req=route.request(),u=new URL(req.url()),p=u.pathname;
     if(['www.youtube.com','www.youtube-nocookie.com'].includes(u.hostname))return route.fulfill({contentType:'text/html',body:`<!doctype html><body style="margin:0;background:#152c20"><script>
      const emit=()=>parent.postMessage(JSON.stringify({event:'infoDelivery',info:{playerState:1,currentTime:998,duration:1000,videoData:{video_id:'UXPLAYER01A',isLive:true}}}),'${origin}');
      addEventListener('message',e=>{let m;try{m=JSON.parse(e.data)}catch{return}if(m.event==='listening')parent.postMessage(JSON.stringify({event:'onReady'}),'${origin}');if(m.event==='command')emit()});setInterval(emit,200);
     </script></body>`});
     if(u.origin!==origin)return route.abort();
     if(p==='/health')return route.fulfill({json:{status:'ok',database:true,real_money:false}});
     if(p.endsWith('.mp3'))return route.fulfill({contentType:'audio/mpeg',body:Buffer.alloc(0)});
     if(/^\/api\/drawing\/replay-media\/[a-f0-9]{64}\.mp4$/.test(p))return route.fulfill({contentType:'video/mp4',body:fs.readFileSync(path.join(__dirname,'../api/testing/fixtures/tilted-sample.mp4'))});
     if(!p.startsWith('/api/'))return route.continue();
     requests.push({path:p,method:req.method()});const json=data=>route.fulfill({json:data});
     if(p==='/api/auth/me'||p==='/api/user/1')return json(user);
     if(p.startsWith('/api/init/'))return json({user,drawing:snapshot(),settings,payment_status:payment(),payment_open:true,recent_bets:empty,drawing_history:[],current_bets:bets(),pending_withdrawals:[],withdraw_history:[],pending_recharges:[],recharge_history:[],private_notifications:[],unread_notification_count:0,public_notifications:[],bonuses:[],unclaimed_bonus_count:0,system_notifications:[],system_notifications_unread_count:0});
     if(p==='/api/settings')return json({...settings,payment_status:payment(),payment_open:true});
     if(p==='/api/drawing/current')return json(snapshot());
     if(p==='/api/drawing/current-bets')return json(bets());
     if(p==='/api/live-display')return json({mode:'youtube',video_status:'resume',live_ended:false});
     if(p==='/api/payment/status')return json(payment());
     if(p==='/api/time')return json({remaining_sec:180});
     if(p==='/api/draw-wait')return json({drawing_id:drawing.id,elapsed_sec:0});
     if(p==='/api/push/prompt')return json({should_ask:false,subscribed:false});
     if(p.startsWith('/api/drawing/results-with-status/'))return json({drawing_id:drawing.id,user_id:'1',total_won:0,has_won:false,bets:{one_number:[],two_number:[]}});
     if(p.startsWith('/api/withdraw/eligibility/'))return json({canWithdraw:true,minRechargeHistoryMet:true,wageringRequirementMet:true,hasUnsettledBet:false,paymentOpen:true,turnover:{required:10000,done:10000,remaining:0,met:true}});
     if(p.startsWith('/api/vip/'))return json({level:1,lifetime_deposit:10000,benefits:{daily_first_deposit_bonus_pct:3,loss_cashback_pct:2},levels:[]});
     if(req.method()!=='GET')return json({ok:true,success:true});
     return json(empty);
    });
    const p=await c.newPage();p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));
    const home=origin+(member?'/':'/preview');
    const logs=()=>p.evaluate(key=>JSON.parse(sessionStorage.getItem(key)||'[]'),LOG);
    const played=async effect=>(await logs()).filter(row=>row.method==='play'&&(!effect||row.src.split('?')[0].endsWith('/'+effect+'.mp3')));
    const send=message=>{for(const socket of sockets)try{socket.send(JSON.stringify(message))}catch{}};
    const update=()=>send({type:'drawing_update',data:snapshot()});
    const stable=()=>p.waitForTimeout(150);
    const count=async(effect,n,label)=>assert.equal((await played(effect)).length,n,label);
    const waitCue=async(effect,n)=>{await p.waitForFunction(({key,effect,n})=>JSON.parse(sessionStorage.getItem(key)||'[]').filter(x=>x.method==='play'&&x.src.split('?')[0].endsWith('/'+effect+'.mp3')).length===n,{key:LOG,effect,n});};
    const soundAt=async(effect,n,field)=>{await waitCue(effect,n);const cue=(await played(effect))[n-1];assert(cue[field],effect+' must start with its matching visible '+field+' presentation: '+JSON.stringify(cue));assert.equal(cue.active,1,'only one game voice may play');return cue;};
    const activeCount=()=>p.evaluate(key=>{const active=new Set();for(const e of JSON.parse(sessionStorage.getItem(key)||'[]')){if(e.method==='play')active.add(e.id);else active.delete(e.id)}return active.size},LOG);
    try{
     // A fresh tab landing directly on the night card must stay quiet even if
     // the first render briefly presents a generic waiting placeholder.
     Object.assign(drawing,{status:'closed',operation:'break',ended_at:iso(),betting_state:{type:'closed_for_today',can_bet:false,results:[]}});
     await p.goto(home,{waitUntil:'domcontentloaded'});await p.locator('[data-game-ended]').waitFor();await stable();
     assert.equal((await played()).length,0,'initial night snapshot is quiet');
     drawing=fresh();await p.reload({waitUntil:'domcontentloaded'});await p.locator('[data-player-phase="playing"]').waitFor();await stable();
     assert.equal((await played()).length,0,'initial open snapshot is quiet');
     // One closed transition; repeated payloads and event fan-out cannot add voices.
     Object.assign(drawing,{status:'closed',closed_at:iso(),draw_started_at:iso(),betting_state:{type:'betting_closed_no_results',can_bet:false,results:[]}});update();send({type:'betting_closed',drawing_id:drawing.id});await waitCue('close',1);
     for(let i=0;i<3;i++){update();send({type:'betting_closed',drawing_id:drawing.id})}await stable();await count('close',1,'duplicate close events remain one cue');
     // Wrong-round public result events must not create a voice or overlay.
     send({type:'results_announced',drawing_id:drawing.id-1,results:['ကျား','ဆင်','ငါး']});await stable();await count('resultsOpened',0,'old-round results are silent');assert.equal(await p.locator('[data-round-results]').count(),0);
     // Server holds a legitimate private outcome for the existing10second margin.
     const publishAt=Date.now()+10000;Object.assign(drawing,{result_publish_at:new Date(publishAt).toISOString()});update();
     await p.waitForTimeout(9900);await count('resultsOpened',0,'private pending result does not announce early');assert.equal(await p.locator('[data-round-results]').count(),0);assert.equal(await p.locator('[data-player-phase="playing"]').count(),1);
     await pause(Math.max(0,publishAt-Date.now()+30));
     const resultAt=Date.now();Object.assign(drawing,{result_publish_at:null,ended_at:iso(),resultOne:'ကျား',resultTwo:'ဆင်',resultThree:'ငါး',betting_state:{type:'results_announced',can_bet:false,results:['ကျား','ဆင်','ငါး']}});update();send({type:'results_announced',drawing_id:drawing.id,results:drawing.betting_state.results});
     await p.locator('[data-round-results]').waitFor();await soundAt('resultsOpened',1,'result');
     for(let i=0;i<3;i++){update();send({type:'results_announced',drawing_id:drawing.id,results:drawing.betting_state.results})}await stable();await count('resultsOpened',1,'same result sounds once');
     // SPA navigation and hard reload may show the remaining notice, without replay.
     await p.evaluate(url=>{history.pushState({},'',url);dispatchEvent(new PopStateEvent('popstate'))},member?'/how-to-play':'/preview/how-to-play-preview');await p.locator('[data-persistent-home][data-home-active="false"]').waitFor();await stable();
     await p.evaluate(url=>{history.pushState({},'',url);dispatchEvent(new PopStateEvent('popstate'))},member?'/':'/preview');await p.locator('[data-round-results]').waitFor();await stable();await count('resultsOpened',1,'navigation never re-announces the same result');
     await p.reload({waitUntil:'domcontentloaded'});await p.locator('[data-round-results]').waitFor();await stable();await count('resultsOpened',1,'reload never re-announces the same result');
     await pause(Math.max(0,resultAt+10200-Date.now()));await p.locator('[data-round-results]').waitFor({state:'detached'});
     drawing=fresh();update();send({type:'betting_opened',drawing_id:drawing.id});await waitCue('start',1);for(let i=0;i<2;i++){update();send({type:'betting_opened',drawing_id:drawing.id})}await stable();await count('start',1,'new-round duplicate events sound once');
     console.log('PASS '+language+' '+(member?'member':'guest')+': quiet bootstrap, one closed cue, stale/duplicate result rejection, existing10second margin, visible-result audio, navigation/reload dedup');
     // Saved mute stops the current voice; reopening sound is never backfilled.
     await p.locator('button[aria-controls="account-navigation"],button[aria-controls="guest-navigation"]').click();
     await p.getByRole('switch',{name:labels[language].mute,exact:true}).click();await stable();assert.equal(await activeCount(),0,'mute stops the current announcement');
     if(await p.locator('[data-navigation-menu]').count())await p.locator('[data-navigation-menu]').getByRole('button',{name:labels[language].close,exact:true}).click();
     Object.assign(drawing,{status:'closed',closed_at:iso(),betting_state:{type:'betting_closed_no_results',can_bet:false,results:[]}});update();send({type:'betting_closed',drawing_id:drawing.id});await stable();await count('close',1,'muted transition is silent');
     await p.reload({waitUntil:'domcontentloaded'});await p.locator('[data-live-region]').waitFor();await stable();await count('close',1,'saved mute survives reload');
     await p.locator('button[aria-controls="account-navigation"],button[aria-controls="guest-navigation"]').click();await p.getByRole('switch',{name:labels[language].unmute,exact:true}).click();await stable();await count('close',1,'unmute cannot replay suppressed transition');
     if(await p.locator('[data-navigation-menu]').count())await p.locator('[data-navigation-menu]').getByRole('button',{name:labels[language].close,exact:true}).click();
     // Immediate cancellation gets one matching refund sound and an original10s notice.
     const cancelledAt=Date.now();Object.assign(drawing,{operation:'long_refund',cancel_reason:'timeout',game_paused:true,resultOne:'refund',resultTwo:'refund',resultThree:'refund',ended_at:iso(),betting_state:{type:'cancelled_refund',can_bet:false,results:['refund','refund','refund']}});update();send({type:'drawing_cancelled',drawing_id:drawing.id,reason:'timeout'});await p.locator('[data-result-tone="refund"]').waitFor();await soundAt('cancelled',1,'refund');
     for(let i=0;i<3;i++){update();send({type:'drawing_cancelled',drawing_id:drawing.id,reason:'timeout'})}await stable();await count('cancelled',1,'duplicate cancellations sound once');
     await pause(Math.max(0,cancelledAt+10200-Date.now()));await p.locator('[data-game-paused]').waitFor();await count('cancelled',1,'notice expiry never adds another cancellation');
     // Tilted evidence is public only after the same server-held10second
     // margin. Waiting→video must not repeat its cancellation announcement.
     drawing=fresh();update();send({type:'betting_opened',drawing_id:drawing.id});await waitCue('start',2);
     const tiltedAt=Date.now()+10000;Object.assign(drawing,{status:'closed',closed_at:iso(),draw_started_at:iso(),result_publish_at:new Date(tiltedAt).toISOString(),betting_state:{type:'betting_closed_no_results',can_bet:false,results:[]}});update();
     await p.waitForTimeout(9900);await count('cancelled',1,'private tilted evidence has no early cancellation cue');assert.equal(await p.locator('[data-tilted-replay]').count(),0);assert.equal(await p.locator('[data-player-phase="playing"]').count(),1);
     await pause(Math.max(0,tiltedAt-Date.now()+30));
     Object.assign(drawing,{result_publish_at:null,ended_at:iso(),cancel_reason:'an_sao',resultOne:'refund',resultTwo:'refund',resultThree:'refund',betting_state:{type:'cancelled_refund',can_bet:false,results:['refund','refund','refund']},tilted_video:{status:'waiting',url:null,duration_ms:null,published_at:null,show_until_at:null}});update();
     await p.locator('[data-replay-waiting]').waitFor();await soundAt('cancelled',2,'replay');
     drawing.tilted_video={status:'showing',url:'/api/drawing/replay-media/'+'a'.repeat(64)+'.mp4',duration_ms:120000,published_at:iso(),show_until_at:new Date(Date.now()+120000).toISOString()};update();
     const video=p.locator('[data-tilted-video]');await video.waitFor();await stable();await count('cancelled',2,'evidence video never repeats cancellation');assert.equal(await activeCount(),1,'muted video leaves one active game voice');
     await video.evaluate(el=>{el.muted=false;el.volume=1;el.dispatchEvent(new Event('volumechange'))});await stable();assert.equal(await activeCount(),0,'manual evidence-video unmute stops game voice');
     // Night close and explicit restart cannot leave a delayed8second end cue behind.
     drawing=fresh();update();send({type:'betting_opened',drawing_id:drawing.id});await waitCue('start',3);
     Object.assign(drawing,{status:'closed',operation:'break',ended_at:iso(),game_paused:false,betting_state:{type:'closed_for_today',can_bet:false,results:[]}});update();send({type:'closed_for_today',drawing_id:drawing.id});await p.locator('[data-game-ended]').waitFor();await soundAt('end',1,'ended');
     send({type:'closed_for_today',drawing_id:drawing.id});drawing=fresh();update();send({type:'betting_opened',drawing_id:drawing.id});await waitCue('start',4);await p.waitForTimeout(8300);await count('end',1,'day-close/restart never repeats end or leaves a stale end timer');
     const history=await logs();assert(history.filter(row=>row.method==='play').every(row=>row.src.startsWith(language==='my'?'/myanmarSongs/':'/songs/')),'every voice uses selected-language assets');assert(history.filter(row=>row.method==='play').every(row=>row.active===1&&!row.muted&&!row.hidden));assert(history.filter(row=>row.method==='play'&&row.src.split('?')[0].endsWith('/resultsOpened.mp3')).every(row=>row.result));assert(history.filter(row=>row.method==='play'&&row.src.split('?')[0].endsWith('/cancelled.mp3')).every(row=>row.refund||row.replay));
     assert.deepEqual(errors,[]);assert(requests.filter(req=>req.method!=='GET').every(req=>req.path==='/api/user/change-language'),'no payment/chat/account actions');
     fs.writeFileSync(path.join(out,language+'-'+(member?'member':'guest')+'.json'),JSON.stringify({history,requests,errors},null,2));await p.screenshot({path:path.join(out,language+'-'+(member?'member':'guest')+'.png')});
     report.cases.push({language,member,plays:history.filter(row=>row.method==='play').length,errors:0});console.log('PASS '+language+' '+(member?'member':'guest')+': saved mute/no backlog, visible cancellation once for10seconds, tilted10second margin/video unmute, one active voice and no stale end cue after restart');
    }catch(error){fs.writeFileSync(path.join(out,language+'-'+(member?'member':'guest')+'-failure.json'),JSON.stringify({history:await logs().catch(()=>[]),requests,errors,error:error.stack},null,2));await p.screenshot({path:path.join(out,language+'-'+(member?'member':'guest')+'-failure.png')}).catch(()=>{});throw error}finally{await c.unrouteAll({behavior:'ignoreErrors'});await c.close()}
   }
  }
 }finally{await browser.close();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2))}
})().catch(error=>{console.error(error.stack);process.exitCode=1});
