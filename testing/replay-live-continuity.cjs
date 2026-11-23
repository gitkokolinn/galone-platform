// Browser regression: retain an already-connected YouTube player under replay
// and other game-only presentation cards. Every API/WS/media request is mocked.
// REPLAY_BASE=http://127.0.0.1:4201 node testing/replay-live-continuity.cjs
// Optional REPLAY_LANGUAGE=my|ch REPLAY_MODE=guest|member REPLAY_MARGIN=0
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const base=process.env.REPLAY_BASE||'http://127.0.0.1:4201',origin=new URL(base).origin;
const local=['localhost','127.0.0.1'].includes(new URL(base).hostname);
assert(local||(process.env.REPLAY_HOSTED==='1'&&origin==='https://galonegalone.com'),'Hosted checks require explicit opt-in; all APIs/WS/media remain mocked');
assert(!process.env.REPLAY_LANGUAGE||['my','ch'].includes(process.env.REPLAY_LANGUAGE));
assert(!process.env.REPLAY_MODE||['guest','member'].includes(process.env.REPLAY_MODE));
const out=process.env.REPLAY_OUT||'/tmp/galone-replay-live-continuity';
const labels={my:require('../user/src/locales/my.json'),ch:require('../user/src/locales/ch.json')};
const iso=()=>new Date().toISOString(),pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const media='/api/drawing/replay-media/'+'a'.repeat(64)+'.mp4';
fs.mkdirSync(out,{recursive:true});

(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox'],...(!local&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
 const report={mode:'All API/WS/YouTube/native media mocked; no real account or game actions',cases:[]};
 let marginChecked=process.env.REPLAY_MARGIN==='0';
 try{
  for(const language of ['my','ch'].filter(x=>!process.env.REPLAY_LANGUAGE||x===process.env.REPLAY_LANGUAGE)){
   for(const member of [false,true].filter(x=>!process.env.REPLAY_MODE||(x?'member':'guest')===process.env.REPLAY_MODE)){
    const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',ignoreHTTPSErrors:!local,reducedMotion:'reduce'});
    const errors=[],requests=[],ytLoads=[],sockets=[],fullscreenLayouts=[];let round=840000;
    const fresh=()=>({id:++round,status:'active',operation:'continue',resultOne:'none',resultTwo:'none',resultThree:'none',game_paused:false,created_at:iso(),ended_at:null,result_publish_at:null,tilted_video:null,betting_deadline_at:new Date(Date.now()+180000).toISOString(),betting_state:{type:'betting_open',can_bet:true,results:[]}});
    let drawing=fresh(),liveDisplay={mode:'youtube',video_status:'resume',live_ended:false};
    const settings={video:'https://www.youtube.com/embed/CONTINUITYA',video_status:'resume',betting_status:'open'};
    const user={user_id:'1',username:'replay_fixture',phone:'09123456789',balance:10000,commission_balance:0,verified_recharge_amount:10000,is_frozen:false,vip_level:1,lifetime_deposit:10000,language,role:'user'};
    const empty={history:[],rounds:[],notifications:[],bonuses:[],pending_withdrawals:[],pending_recharges:[],pending_commission_withdrawals:[],unread_count:0,unclaimed_count:0,count:0,one_bets:[],two_bets:[],videos:[]};
    const payment=()=>({open:true,mode:'AUTO',revision:1,server_time:iso(),services:{deposit:{open:true,mode:'AUTO'},withdraw:{open:true,mode:'AUTO'}}});
    const snapshot=()=>({...drawing,server_time:iso()});
    await context.addInitScript(({language,member})=>{
     if(window!==window.top)return;
     localStorage.setItem('language',language);localStorage.setItem('animal_draw_muted','false');
     if(member)localStorage.setItem('token','replay-fixture-no-real-account');
     class FakeAudio extends EventTarget{constructor(src=''){super();this.src=src;this.currentTime=0;this.volume=1;this.preload='none'}play(){return Promise.resolve()}pause(){}load(){}}
     window.Audio=FakeAudio;
     window.__ytStates={};window.__ytCommands=[];window.__loadingFlashes=[];window.__watchReturn=false;
     addEventListener('message',event=>{let message;try{message=typeof event.data==='string'?JSON.parse(event.data):event.data}catch{return}if(!message||message.fixture!=='replay-continuity')return;window.__ytStates[message.doc]=message;if(message.kind==='command')window.__ytCommands.push(message)});
     const visible=element=>{if(!element)return false;const rect=element.getBoundingClientRect(),style=getComputedStyle(element);return rect.width>0&&rect.height>0&&style.display!=='none'&&style.visibility!=='hidden'};
     const sample=()=>{if(!window.__watchReturn||[...document.querySelectorAll('[data-tilted-replay],[data-game-paused],[data-game-ended],[data-round-results]')].some(visible))return;const loading=document.querySelector('[data-live-loading-state]');if(visible(loading))window.__loadingFlashes.push({at:Date.now(),state:loading.dataset.liveLoadingState,text:loading.textContent})};
     new MutationObserver(sample).observe(document,{childList:true,subtree:true,attributes:true});
    },{language,member});
    await context.routeWebSocket('**/*',socket=>{sockets.push(socket);socket.onMessage(()=>{})});
    await context.route('**/*',async route=>{
     const request=route.request(),url=new URL(request.url()),pathname=url.pathname;
     if(['www.youtube.com','www.youtube-nocookie.com'].includes(url.hostname)){
      const id=pathname.split('/embed/')[1]?.split('/')[0]||'';
      ytLoads.push({id,at:Date.now()});
      return route.fulfill({contentType:'text/html',body:`<!doctype html><body style="margin:0;background:#163724"><script>
       const id=${JSON.stringify(id)},doc=id+':'+Math.random();let muted=true,state=1,live=true,resumeMode='instant',position=998,duration=1000;let readySent=false;
       const status=(kind,command,args)=>parent.postMessage(JSON.stringify({fixture:'replay-continuity',info:{},kind,command,args,id,doc,muted,state,live,resumeMode,position,duration,at:Date.now()}),${JSON.stringify(origin)});
       const emit=()=>{status('telemetry');parent.postMessage(JSON.stringify({event:'infoDelivery',info:{playerState:state,currentTime:position,duration,videoData:{video_id:id,isLive:live}}}),${JSON.stringify(origin)})};
       addEventListener('message',event=>{let message;try{message=typeof event.data==='string'?JSON.parse(event.data):event.data}catch{return}if(message?.fixtureControl){if(typeof message.state==='number')state=message.state;if(typeof message.live==='boolean')live=message.live;if(typeof message.resumeMode==='string')resumeMode=message.resumeMode;if(typeof message.currentTime==='number')position=message.currentTime;if(typeof message.duration==='number')duration=message.duration;emit();return}if(message.event==='listening'){if(!readySent){readySent=true;parent.postMessage(JSON.stringify({event:'onReady'}),${JSON.stringify(origin)})}emit()}if(message.event==='command'){if(message.func==='mute')muted=true;if(message.func==='unMute')muted=false;if(message.func==='playVideo')state=resumeMode==='buffer'?3:1;if(message.func==='pauseVideo')state=2;if(message.func==='seekTo'&&typeof message.args?.[0]==='number')position=message.args[0];status('command',message.func,message.args);emit()}});
       setInterval(emit,150);emit();
      </script></body>`});
     }
     if(url.origin!==origin)return route.abort();
     if(pathname===media)return route.fulfill({contentType:'video/mp4',body:fs.readFileSync(path.join(__dirname,'../api/testing/fixtures/tilted-sample.mp4'))});
     if(pathname.endsWith('.mp3'))return route.fulfill({contentType:'audio/mpeg',body:Buffer.alloc(0)});
     if(pathname==='/health')return route.fulfill({json:{status:'ok',database:true,real_money:false}});
     if(!pathname.startsWith('/api/'))return route.continue();
     requests.push({path:pathname,method:request.method(),at:Date.now()});
     const json=data=>route.fulfill({json:data});
     if(pathname==='/api/auth/me'||pathname==='/api/user/1')return json(user);
     if(pathname.startsWith('/api/init/'))return json({user,drawing:snapshot(),settings,payment_status:payment(),payment_open:true,recent_bets:empty,drawing_history:[],current_bets:{drawing_id:drawing.id,bets:{one:[],two:[]},total_bets:0},pending_withdrawals:[],withdraw_history:[],pending_recharges:[],recharge_history:[],private_notifications:[],unread_notification_count:0,public_notifications:[],bonuses:[],unclaimed_bonus_count:0,system_notifications:[],system_notifications_unread_count:0});
     if(pathname==='/api/settings')return json({...settings,payment_status:payment(),payment_open:true});
     if(pathname==='/api/drawing/current')return json(snapshot());
     if(pathname==='/api/drawing/current-bets')return json({drawing_id:drawing.id,bets:{one:[],two:[]},total_bets:0});
     if(pathname==='/api/live-display')return json(liveDisplay);
     if(pathname==='/api/payment/status')return json(payment());
     if(pathname==='/api/time')return json({remaining_sec:180});
     if(pathname==='/api/draw-wait')return json({drawing_id:drawing.id,elapsed_sec:0});
     if(pathname==='/api/push/prompt')return json({should_ask:false,subscribed:false});
     if(pathname.startsWith('/api/drawing/results-with-status/'))return json({drawing_id:drawing.id,user_id:'1',total_won:0,has_won:false,bets:{one_number:[],two_number:[]}});
     if(pathname.startsWith('/api/withdraw/eligibility/'))return json({canWithdraw:true,paymentOpen:true});
     if(pathname.startsWith('/api/vip/'))return json({level:1,lifetime_deposit:10000,benefits:{},levels:[]});
     if(request.method()!=='GET')return json({ok:true,success:true});
     return json(empty);
    });
    const page=await context.newPage();await page.clock.install();page.setDefaultTimeout(12000);page.on('pageerror',error=>errors.push(error.message));
    const send=message=>{for(const socket of sockets)try{socket.send(JSON.stringify(message))}catch{}};
    const update=()=>send({type:'drawing_update',data:snapshot()});
    const stable=()=>page.waitForTimeout(180);
    const currentId=()=>new URL(settings.video).pathname.split('/embed/')[1];
    const ytState=()=>page.evaluate(id=>Object.values(window.__ytStates).filter(value=>value.id===id).sort((a,b)=>b.at-a.at)[0],currentId());
    const waitMuted=muted=>page.waitForFunction(({id,muted})=>Object.values(window.__ytStates).some(state=>state.id===id&&state.muted===muted),{id:currentId(),muted});
    const setMuted=async muted=>{await page.locator('button[aria-controls="account-navigation"],button[aria-controls="guest-navigation"]').click();const toggle=page.locator('[data-menu-audio]');if((await toggle.getAttribute('aria-checked')==='true')===muted)await toggle.click();await page.locator('[data-navigation-menu]').getByRole('button',{name:labels[language].close,exact:true}).click();await stable();assert.equal(await page.evaluate(()=>localStorage.getItem('animal_draw_muted')),String(muted));};
    const assertIdentity=async(frame,loads,label)=>{assert.equal(await page.locator('iframe[data-live-player]').count(),1,label+': one retained iframe');assert(await frame.evaluate(element=>element.isConnected&&element===document.querySelector('iframe[data-live-player]')),label+': original iframe element remains');assert.equal(ytLoads.length,loads,label+': no extra YouTube document request');};
    const assertFullscreenLayout=async()=>{
     for(const size of [{width:320,height:568},{width:390,height:844}]){
      await page.setViewportSize(size);await stable();const exit=page.getByRole('button',{name:labels[language].exit_fullscreen,exact:true});assert.equal(await exit.count(),1,'one accessible replay fullscreen exit');
      const layout=await exit.evaluate(button=>{const rect=button.getBoundingClientRect(),header=document.querySelector('[data-tilted-replay] header'),text=[];if(header){const walker=document.createTreeWalker(header,NodeFilter.SHOW_TEXT);while(walker.nextNode()){if(!walker.currentNode.textContent.trim())continue;const range=document.createRange();range.selectNodeContents(walker.currentNode);for(const box of range.getClientRects())if(box.width&&box.height)text.push({x:box.x,y:box.y,width:box.width,height:box.height})}}return {fullscreen:!!document.fullscreenElement,inert:!!button.closest('[inert]'),hidden:!!button.closest('[aria-hidden="true"]'),viewport:{width:innerWidth,height:innerHeight},button:{x:rect.x,y:rect.y,width:rect.width,height:rect.height},overlap:text.filter(box=>Math.min(rect.right,box.x+box.width)-Math.max(rect.left,box.x)>.5&&Math.min(rect.bottom,box.y+box.height)-Math.max(rect.top,box.y)>.5)}});
      assert(layout.fullscreen&&!layout.inert&&!layout.hidden,'fullscreen replay exit remains outside the inert background');assert(layout.button.width>=44&&layout.button.height>=44,'fullscreen exit retains a usable touch target');assert(layout.button.x>=0&&layout.button.y>=0&&layout.button.x+layout.button.width<=layout.viewport.width+1&&layout.button.y+layout.button.height<=layout.viewport.height+1,'fullscreen exit stays inside viewport');assert.deepEqual(layout.overlap,[],'fullscreen exit does not overlap replay heading/round text');fullscreenLayouts.push(layout);await page.screenshot({path:path.join(out,language+'-'+(member?'member':'guest')+'-fullscreen-'+size.width+'.png')});
     }
     await page.setViewportSize({width:390,height:844});await stable();
    };
    const control=async values=>{await page.locator('iframe[data-live-player]').evaluate((element,values)=>element.contentWindow.postMessage({fixtureControl:true,...values},new URL(element.src).origin),values);await stable();};
    const evidence=status=>({status,url:status==='waiting'?null:media,duration_ms:120000,published_at:status==='waiting'?null:iso(),show_until_at:status==='waiting'?null:new Date(Date.now()+120000).toISOString()});
    const publicReplay=(status,age=15000)=>{Object.assign(drawing,{status:'closed',operation:'continue',result_publish_at:null,ended_at:new Date(Date.now()-age).toISOString(),cancel_reason:'an_sao',resultOne:'refund',resultTwo:'refund',resultThree:'refund',betting_state:{type:'cancelled_refund',can_bet:false,results:['refund','refund','refund']},tilted_video:evidence(status)});update();};
    const finishReplay=async(frame,loads,watch,expectPaused=false,resume)=>{
     // A completed clip can remain on a refunded round until staff starts next.
     drawing.tilted_video={...drawing.tilted_video,status:'complete'};drawing.ended_at=new Date(Date.now()-15000).toISOString();update();await page.locator('[data-tilted-replay]').waitFor({state:'detached'});if(expectPaused)await page.locator('[data-game-paused]').waitFor();await stable();await assertIdentity(frame,loads,'complete replay / paused game card');
     if(watch)await page.evaluate(()=>{window.__loadingFlashes=[];window.__watchReturn=true});
     drawing=fresh();update();send({type:'betting_opened',drawing_id:drawing.id});if(resume)await resume();await page.locator('[data-player-phase="playing"]').waitFor();await stable();await assertIdentity(frame,loads,'same-stream Live return');
     if(watch){assert.deepEqual(await page.evaluate(()=>window.__loadingFlashes),[],'already-connected Live return never flashes a loading card');await page.evaluate(()=>window.__watchReturn=false)}
    };
    try{
     await page.goto(origin+(member?'/':'/preview'),{waitUntil:'domcontentloaded'});await page.locator('[data-player-phase="playing"]').waitFor();await stable();
     const frame=await page.locator('iframe[data-live-player]').elementHandle(),loads=ytLoads.length;assert.equal(loads,1,'one initial YouTube document');
     // Menu clicks change announcement preferences; YouTube Live remains muted.
     await setMuted(true);await setMuted(false);await waitMuted(true);
     await page.getByRole('button',{name:labels[language].fullscreen,exact:true}).click();await page.waitForFunction(()=>!!document.fullscreenElement);await assertIdentity(frame,loads,'enter Live fullscreen');
     if(!marginChecked){
      marginChecked=true;const publishAt=Date.now()+10000,queuedClip=evidence('showing');
      Object.assign(drawing,{status:'closed',closed_at:iso(),draw_started_at:iso(),result_publish_at:new Date(publishAt).toISOString(),betting_state:{type:'betting_closed_no_results',can_bet:false,results:[]}});update();
      await page.waitForTimeout(9900);assert.equal(await page.locator('[data-tilted-replay]').count(),0,'queued private clip is absent before the public viewing margin');await assertIdentity(frame,loads,'private10second margin');
      await pause(Math.max(0,publishAt-Date.now()+25));publicReplay('showing',0);drawing.tilted_video=queuedClip;update();
     }else publicReplay('waiting');
     await page.locator('[data-tilted-replay]').waitFor();await stable();await assertIdentity(frame,loads,'public replay entry');await waitMuted(true);const replayCommands=await page.evaluate(()=>window.__ytCommands.length);
     if(drawing.tilted_video.status==='waiting'){drawing.tilted_video=evidence('showing');update()}
     const video=page.locator('[data-tilted-video]');await video.waitFor();await video.evaluate(element=>{element.muted=false;element.volume=1;element.dispatchEvent(new Event('volumechange'))});await stable();await waitMuted(true);await assertIdentity(frame,loads,'native evidence playing');
     await assertFullscreenLayout();await page.getByRole('button',{name:labels[language].exit_fullscreen,exact:true}).click();await page.waitForFunction(()=>!document.fullscreenElement);await assertIdentity(frame,loads,'click replay fullscreen exit');
     // Sound toggles during evidence update the preference without leaking Live.
     await setMuted(true);await setMuted(false);await waitMuted(true);assert((await page.evaluate(index=>window.__ytCommands.slice(index),replayCommands)).every(row=>row.command!=='unMute'),'changing saved preference never unmutes underlying Live during evidence');
     await finishReplay(frame,loads,true);await waitMuted(true);
     console.log('PASS '+language+' '+(member?'member':'guest')+': original iframe/document retained through replay/complete/paused and Live return; no loading flash, native replay isolation and announcement preference preserved with Live always muted');
     // Night/game-only cards also cover the stream without changing its URL.
     Object.assign(drawing,{status:'closed',operation:'break',ended_at:iso(),betting_state:{type:'closed_for_today',can_bet:false,results:[]}});update();await page.locator('[data-game-ended]').waitFor();await assertIdentity(frame,loads,'night/game-only cover');await waitMuted(true);
     drawing=fresh();update();send({type:'betting_opened',drawing_id:drawing.id});await page.locator('[data-player-phase="playing"]').waitFor();await stable();await assertIdentity(frame,loads,'night cover return');await waitMuted(true);
     // A mobile browser may pause the covered iframe. Keep it without automatic
     // play/reload attempts; resume the same document when the cover goes away.
     await setMuted(true);publicReplay('waiting');await page.locator('[data-replay-waiting]').waitFor();await waitMuted(true);await assertIdentity(frame,loads,'second waiting replay');
     const before=await page.evaluate(()=>window.__ytCommands.filter(row=>['playVideo','seekTo'].includes(row.command)).length),seeksBefore=await page.evaluate(()=>window.__ytCommands.filter(row=>row.command==='seekTo').length);await control({state:1,live:true,currentTime:400,duration:1000});await control({state:2,live:true,resumeMode:'buffer'});await page.evaluate(()=>{dispatchEvent(new Event('pageshow'));document.dispatchEvent(new Event('visibilitychange'))});await page.clock.fastForward(35000);await stable();assert.equal(await page.evaluate(()=>window.__ytCommands.filter(row=>['playVideo','seekTo'].includes(row.command)).length),before,'covered Live never plays or seeks while evidence/native pause is active');await assertIdentity(frame,loads,'covered mobile pause');
     drawing.tilted_video=evidence('showing');update();await page.locator('[data-tilted-video]').waitFor();await finishReplay(frame,loads,true,true,async()=>{
      await page.locator('[data-player-phase="buffering"]').waitFor();await page.waitForTimeout(250);assert.equal(await page.locator('[data-live-loading-state]:visible').count(),0,'brief2→3→1 native resume keeps the known frame without a spinner');await control({state:1,live:true,resumeMode:'instant'});
     });await waitMuted(true);assert((await page.evaluate(()=>window.__ytCommands.filter(row=>row.command==='seekTo').length))>seeksBefore,'revealed playing Live corrects accumulated drift');
     // A stalled resume is bounded: after grace, show honest buffering state.
     publicReplay('waiting');await page.locator('[data-replay-waiting]').waitFor();await control({state:2,live:true,resumeMode:'buffer'});await finishReplay(frame,loads,false,true,async()=>{
      await page.locator('[data-player-phase="buffering"]').waitFor();await page.clock.fastForward(1700);await page.locator('[data-live-loading-state="buffering"]').waitFor();await assertIdentity(frame,loads,'persistent buffering after reveal grace');await control({state:1,live:true,resumeMode:'instant'});
     });await waitMuted(true);
     // Real ending underneath evidence must survive the cover's removal.
     // Retention never revives an ended YouTube document as a live stream.
     publicReplay('waiting');await page.locator('[data-replay-waiting]').waitFor();await control({state:0,live:false});await page.locator('[data-live-auto-stopped="ended"]').waitFor();assert.equal(await page.locator('iframe[data-live-player]').count(),0,'genuine ending still stops the covered player');
     drawing.tilted_video={...drawing.tilted_video,status:'complete'};update();await page.locator('[data-tilted-replay]').waitFor({state:'detached'});drawing=fresh();update();send({type:'betting_opened',drawing_id:drawing.id});await stable();assert.equal(await page.locator('iframe[data-live-player]').count(),0,'removing replay never revives a genuinely ended same-stream player');assert.equal(ytLoads.length,loads,'ending/return does not silently reload the same ended document');
     // A genuinely different stream needs a different iframe and handshake.
     settings.video='https://www.youtube.com/embed/CONTINUITYB';send({type:'stream_changed',video:settings.video});await page.locator('iframe[data-live-player][src*="CONTINUITYB"]').waitFor();await page.locator('[data-player-phase="playing"]').waitFor();assert.equal(ytLoads.length,loads+1,'real stream-ID change creates one replacement');assert.equal(await frame.evaluate(element=>element.isConnected),false,'old stream is released');
     const replacement=await page.locator('iframe[data-live-player]').elementHandle();
     // Buffering/offline may legitimately show a loading card, without a reload.
     await page.evaluate(()=>{Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>false});dispatchEvent(new Event('offline'))});await control({state:3,live:true});await page.locator('[data-live-loading-state="buffering"]').waitFor();await assertIdentity(replacement,loads+1,'offline buffering');
     await page.evaluate(()=>{Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>true});dispatchEvent(new Event('online'))});await control({state:1,live:true});await page.locator('[data-player-phase="playing"]').waitFor();await assertIdentity(replacement,loads+1,'online resume');
     // Night's intentional pause must not turn a true ended0 signal back into
     // paused2 and cancel the three-second ending confirmation.
     Object.assign(drawing,{status:'closed',operation:'break',ended_at:iso(),betting_state:{type:'closed_for_today',can_bet:false,results:[]}});update();await page.locator('[data-game-ended]').waitFor();await control({state:0,live:false});await page.locator('[data-live-auto-stopped="ended"]').waitFor();assert.equal(await page.locator('iframe[data-live-player]').count(),0,'night pause does not mask real ended telemetry');
     drawing=fresh();update();send({type:'betting_opened',drawing_id:drawing.id});await stable();assert.equal(await page.locator('iframe[data-live-player]').count(),0,'night return never revives a genuinely ended document');assert.equal(ytLoads.length,loads+1,'night ending does not cause a hidden same-stream reload');
     // Recorded/non-live signals also remain effective after replacement.
     settings.video='https://www.youtube.com/embed/CONTINUITYC';send({type:'stream_changed',video:settings.video});await page.locator('iframe[data-live-player][src*="CONTINUITYC"]').waitFor();await page.locator('[data-player-phase="playing"]').waitFor();await control({state:1,live:false});await page.locator('[data-live-auto-stopped="not_live"]').waitFor();assert.equal(await page.locator('iframe[data-live-player]').count(),0,'recorded/non-live stream is not retained as Live');
     assert.deepEqual(errors,[]);assert((await page.evaluate(()=>window.__ytCommands)).every(row=>row.command!=='unMute'),'USER/GUEST YouTube Live never receives an unMute command');assert(requests.filter(row=>row.method!=='GET').every(row=>row.path==='/api/user/change-language'),'no business actions submitted');
     const result={language,member,ytLoads,fullscreenLayouts,commands:await page.evaluate(()=>window.__ytCommands),requests,errors};fs.writeFileSync(path.join(out,language+'-'+(member?'member':'guest')+'.json'),JSON.stringify(result,null,2));await page.screenshot({path:path.join(out,language+'-'+(member?'member':'guest')+'.png')});
     report.cases.push({language,member,documentLoads:ytLoads.length,fullscreenLayouts:fullscreenLayouts.length,errors:0});console.log('PASS '+language+' '+(member?'member':'guest')+': covered pause/resume retains identity and saved mute; real stream change, offline buffering, ended and recorded checks remain effective');
    }catch(error){fs.writeFileSync(path.join(out,language+'-'+(member?'member':'guest')+'-failure.json'),JSON.stringify({error:error.stack,ytLoads,requests,errors,state:await ytState().catch(()=>null),commands:await page.evaluate(()=>window.__ytCommands).catch(()=>[])},null,2));await page.screenshot({path:path.join(out,language+'-'+(member?'member':'guest')+'-failure.png')}).catch(()=>{});throw error}
    finally{await context.unrouteAll({behavior:'ignoreErrors'});await context.close()}
   }
  }
 }finally{await browser.close();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2))}
})().catch(error=>{console.error(error.stack);process.exitCode=1});
