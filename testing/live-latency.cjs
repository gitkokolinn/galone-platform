// Live-edge drift and warm internal-navigation regressions.
// Every API, WebSocket, YouTube and media response is isolated and mocked.
// LATENCY_BASE=http://127.0.0.1:4201 node testing/live-latency.cjs
// Optional LATENCY_LANGUAGE=my|ch LATENCY_MODE=guest|member
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const base=process.env.LATENCY_BASE||'http://127.0.0.1:4201',origin=new URL(base).origin;
const local=['localhost','127.0.0.1'].includes(new URL(base).hostname);
assert(local||(process.env.LATENCY_HOSTED==='1'&&origin==='https://galonegalone.com'),'Hosted checks require explicit opt-in; all APIs/WS/media remain mocked');
assert(!process.env.LATENCY_LANGUAGE||['my','ch'].includes(process.env.LATENCY_LANGUAGE));
assert(!process.env.LATENCY_MODE||['guest','member'].includes(process.env.LATENCY_MODE));
const out=process.env.LATENCY_OUT||'/tmp/galone-live-latency';
const labels={my:require('../user/src/locales/my.json'),ch:require('../user/src/locales/ch.json')};
const iso=()=>new Date().toISOString();
const media='/api/drawing/replay-media/'+'a'.repeat(64)+'.mp4';
fs.mkdirSync(out,{recursive:true});

(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox'],...(!local&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
 const report={mode:'All API/WS/YouTube/native media mocked; no real account or game actions',cases:[]};
 try{
  for(const language of ['my','ch'].filter(x=>!process.env.LATENCY_LANGUAGE||x===process.env.LATENCY_LANGUAGE)){
   for(const member of [false,true].filter(x=>!process.env.LATENCY_MODE||(x?'member':'guest')===process.env.LATENCY_MODE)){
    const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',ignoreHTTPSErrors:!local,reducedMotion:'reduce'});
    const errors=[],requests=[],ytLoads=[],sockets=[],recoveries=[];let round=840000;
    const fresh=()=>({id:++round,status:'active',operation:'continue',resultOne:'none',resultTwo:'none',resultThree:'none',game_paused:false,created_at:iso(),ended_at:null,result_publish_at:null,tilted_video:null,betting_deadline_at:new Date(Date.now()+3600000).toISOString(),betting_state:{type:'betting_open',can_bet:true,results:[]}});
    let drawing=fresh(),liveDisplay={mode:'youtube',video_status:'resume',live_ended:false};
    const settings={video:'https://www.youtube.com/embed/LATENCYLIVE',video_status:'resume',betting_status:'open'};
    const user={user_id:'1',username:'latency_fixture',phone:'09123456789',balance:10000,commission_balance:0,verified_recharge_amount:10000,is_frozen:false,vip_level:1,lifetime_deposit:10000,language,role:'user'};
    const empty={history:[],rounds:[],notifications:[],bonuses:[],pending_withdrawals:[],pending_recharges:[],pending_commission_withdrawals:[],unread_count:0,unclaimed_count:0,count:0,one_bets:[],two_bets:[],videos:[]};
    const payment=()=>({open:true,mode:'AUTO',revision:1,server_time:iso(),services:{deposit:{open:true,mode:'AUTO'},withdraw:{open:true,mode:'AUTO'}}});
    const snapshot=()=>({...drawing,server_time:iso()});
    await context.addInitScript(({language,member})=>{
     if(window!==window.top)return;
     localStorage.setItem('language',language);localStorage.setItem('animal_draw_muted','false');
     if(member)localStorage.setItem('token','latency-fixture-no-real-account');
     class FakeAudio extends EventTarget{constructor(src=''){super();this.src=src;this.currentTime=0;this.volume=1;this.preload='none'}play(){return Promise.resolve()}pause(){}load(){}}
     window.Audio=FakeAudio;
     window.__ytStates={};window.__ytCommands=[];window.__ytProbes=[];window.__ytControls=[];window.__loadingFlashes=[];window.__watchReturn=false;
     addEventListener('message',event=>{let message;try{message=typeof event.data==='string'?JSON.parse(event.data):event.data}catch{return}if(!message||message.fixture!=='live-latency-fixture')return;window.__ytStates[message.doc]=message;if(message.kind==='command')window.__ytCommands.push(message);if(message.kind==='listen')window.__ytProbes.push(message);if(message.kind==='control')window.__ytControls.push(message)});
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
       const id=${JSON.stringify(id)},doc=id+':'+Math.random(),F={muted:true,state:1,live:true,position:999,duration:1000,ticks:true,includePosition:true,includeDuration:true,includeState:true,includeLive:true,replyFresh:true,allowPlay:true,clampSeek:null,reportedId:id};let readySent=false;
       const status=(kind,command,args)=>parent.postMessage(JSON.stringify({fixture:'live-latency-fixture',info:{},kind,command,args,id,doc,...F,at:Date.now()}),${JSON.stringify(origin)});
       const emit=(full=false)=>{const info={muted:F.muted,videoData:{video_id:F.reportedId}};if(full||F.includeState)info.playerState=F.state;if(full||F.includePosition)info.currentTime=F.position;if(full||F.includeDuration)info.duration=F.duration;if(full||F.includeLive)info.videoData.isLive=F.live;status('telemetry');parent.postMessage(JSON.stringify({event:full?'initialDelivery':'infoDelivery',info}),${JSON.stringify(origin)})};
       addEventListener('message',event=>{let message;try{message=typeof event.data==='string'?JSON.parse(event.data):event.data}catch{return}if(message?.fixtureControl){Object.assign(F,message.values);status('control');if(message.emit!==false)emit();return}if(message.event==='listening'){status('listen');if(!readySent){readySent=true;parent.postMessage(JSON.stringify({event:'onReady'}),${JSON.stringify(origin)})}emit(F.replyFresh)}if(message.event==='command'){if(message.func==='mute')F.muted=true;if(message.func==='unMute')F.muted=false;if(message.func==='playVideo'&&F.allowPlay)F.state=1;if(message.func==='pauseVideo')F.state=2;if(message.func==='seekTo'&&typeof message.args?.[0]==='number')F.position=Number.isFinite(F.clampSeek)?F.clampSeek:message.args[0];status('command',message.func,message.args);emit()}});
       setInterval(()=>{if(F.ticks)emit()},150);emit();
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
    const commands=()=>page.evaluate(()=>window.__ytCommands);
    const seeks=async()=>(await commands()).filter(row=>row.command==='seekTo');
    const control=async(values,emit=true)=>{await page.locator('iframe[data-live-player]').evaluate((element,data)=>element.contentWindow.postMessage({fixtureControl:true,...data},new URL(element.src).origin),{values,emit});await stable();};
    const canonical={state:1,live:true,position:999,duration:1000,ticks:false,includePosition:true,includeDuration:true,includeState:true,includeLive:true,replyFresh:true,allowPlay:true,reportedId:'LATENCYLIVE',muted:true};
    const healthy=()=>control(canonical);
    const count=async(n,label)=>assert.equal((await seeks()).length,n,label);
    const waitSeeks=n=>page.waitForFunction(n=>window.__ytCommands.filter(row=>row.command==='seekTo').length===n,n);
    const currentFrame=()=>page.locator('iframe[data-live-player]');
    const assertIdentity=async(frame,label)=>{assert.equal(await currentFrame().count(),1,label+': one iframe');assert(await frame.evaluate(element=>element.isConnected&&element===document.querySelector('iframe[data-live-player]')),label+': original iframe');assert.equal(ytLoads.length,1,label+': no additional YouTube document');};
    const navigate=async url=>page.evaluate(url=>{history.pushState({},'',url);dispatchEvent(new PopStateEvent('popstate'))},url);
    const home=member?'/':'/preview',away=member?'/how-to-play':'/preview/how-to-play-preview';
    const park=async()=>{await navigate(away);await page.locator('[data-persistent-home][data-home-active="false"]').waitFor({state:'attached'});await page.locator('[data-play-guide]').waitFor();};
    const unpark=async()=>{await navigate(home);await page.locator('[data-persistent-home][data-home-active="true"]').waitFor();};
    const freshFlags={includePosition:true,includeDuration:true,includeState:true,includeLive:true,replyFresh:true};
    const guard=async(label,values)=>{await healthy();await page.clock.fastForward(4500);const before=(await seeks()).length;await control({...values,position:988,ticks:false,replyFresh:false});await count(before,label+' cannot seek');await healthy();await page.locator('[data-player-phase="playing"]').waitFor();};
    const recoveryScenario=async mode=>{
     const expectedDocs=ytLoads.length,retained=await currentFrame().elementHandle(),startSeeks=(await seeks()).length;
     const same=async label=>{assert.equal(await currentFrame().count(),1,label+': retained one iframe');assert(await retained.evaluate(element=>element.isConnected&&element===document.querySelector('iframe[data-live-player]')),label+': same iframe until Retry');assert.equal(ytLoads.length,expectedDocs,label+': no automatic document reload');};
     await healthy();await park();await control({position:996,ticks:false,includePosition:false,includeDuration:false,includeState:false,includeLive:false,replyFresh:false},false);await page.clock.fastForward(mode==='unknown'?16000:3000);
     await control({position:996,ticks:false,includePosition:true,includeDuration:true,includeState:true,includeLive:mode==='clamped',live:true,replyFresh:mode==='clamped',clampSeek:mode==='clamped'?996:null},false);await unpark();await page.locator('[data-live-freshness-pending="true"]').waitFor();await control({ticks:true});await same(mode+' pending');
     if(mode==='unknown'){
      // Ineligible windows cannot age a visible-online recovery deadline.
      await page.evaluate(()=>{window.__latencyHidden=true;document.dispatchEvent(new Event('visibilitychange'))});await page.clock.fastForward(20000);assert.equal(await page.locator('[data-live-error]').count(),0,'hidden freshness wait does not fail');await same('hidden pending');await page.evaluate(()=>{window.__latencyHidden=false;document.dispatchEvent(new Event('visibilitychange'))});
      await page.evaluate(()=>{Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>false});dispatchEvent(new Event('offline'))});await page.clock.fastForward(20000);assert.equal(await page.locator('[data-live-error]').count(),0,'offline freshness wait does not fail');await same('offline pending');await page.evaluate(()=>{Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>true});dispatchEvent(new Event('online'))});
      Object.assign(drawing,{status:'closed',operation:'continue',resultOne:'refund',resultTwo:'refund',resultThree:'refund',cancel_reason:'an_sao',ended_at:new Date(Date.now()-15000).toISOString(),betting_state:{type:'cancelled_refund',can_bet:false,results:['refund','refund','refund']},tilted_video:{status:'waiting',url:null,duration_ms:null,published_at:null,show_until_at:null}});update();await page.locator('[data-replay-waiting]').waitFor();await page.clock.fastForward(20000);assert.equal(await page.locator('[data-live-error]').count(),0,'native evidence owner cannot spend freshness budget');await same('native owner pending');drawing.tilted_video={...drawing.tilted_video,status:'complete'};update();await page.locator('[data-tilted-replay]').waitFor({state:'detached'});drawing=fresh();update();
      await park();await page.clock.fastForward(20000);assert.equal(await page.locator('[data-live-error]').count(),0,'parked route cannot spend freshness budget');await same('parked pending');await unpark();await page.locator('[data-live-freshness-pending="true"]').waitFor();assert.equal((await seeks()).length,startSeeks,'unknown Live metadata is never automatically sought');
     }else assert((await seeks()).length>startSeeks,'confirmed Live attempts a safe catch-up before recovery failure');
     await page.clock.fastForward(12000);assert.equal(await page.locator('[data-live-error]').count(),0,'freshness recovery has a bounded grace period');await page.clock.fastForward(4500);await page.locator('[data-live-error]').waitFor();await same(mode+' bounded failure');
     const retry=page.locator('[data-live-error]').getByRole('button',{name:labels[language].retry,exact:true});assert((await retry.boundingBox()).height>=44,'manual Retry is touch-sized');
     if(mode==='unknown')assert.equal((await seeks()).length,startSeeks,'missing Live confirmation cannot cause a speculative seek');
     // Late genuine edge evidence must recover the retained iframe. A stale
     // error must not force the viewer into an unnecessary document reload.
     await control({state:3,position:999,includeLive:true,replyFresh:true,clampSeek:null});await control({state:1});await page.locator('[data-live-error]').waitFor({state:'detached'});await same(mode+' late same-document recovery');
     // A separate unresolved episode still has an explicit, touch-sized Retry.
     await healthy();await park();await control({position:996,ticks:false,includePosition:false,includeDuration:false,includeState:false,includeLive:false,replyFresh:false},false);await page.clock.fastForward(16000);await unpark();await page.locator('[data-live-freshness-pending="true"]').waitFor();await page.clock.fastForward(16500);await page.locator('[data-live-error]').waitFor();await same(mode+' unresolved retry');await page.screenshot({path:path.join(out,language+'-'+(member?'member':'guest')+'-freshness-'+mode+'.png')});
     await retry.click();await page.locator('[data-player-phase="playing"]').waitFor();await page.locator('[data-live-error]').waitFor({state:'detached'});await stable();assert.equal(ytLoads.length,expectedDocs+1,'only explicit Retry creates a replacement document');assert.equal(await retained.evaluate(element=>element.isConnected),false,'Retry releases the failed document');await waitMuted(true);recoveries.push({mode,documentLoadsBefore:expectedDocs,documentLoadsAfter:ytLoads.length});
    };
    try{
     await page.goto(origin+home,{waitUntil:'domcontentloaded'});await page.locator('[data-player-phase="playing"]').waitFor();await page.locator('[data-home-active="true"]').waitFor();await stable();
     const frame=await currentFrame().elementHandle();await assertIdentity(frame,'initial Live');assert.equal(new URL(await currentFrame().getAttribute('src')).searchParams.get('mute'),'1');await count(0);
     // Header preferences control announcements, never the YouTube Live audio.
     for(let i=0;i<2;i++){await page.locator('button[aria-controls="account-navigation"],button[aria-controls="guest-navigation"]').click();await page.locator('[data-menu-audio]').click();await page.locator('[data-navigation-menu]').getByRole('button',{name:labels[language].close,exact:true}).click();await stable()}
     assert.equal(await page.evaluate(()=>localStorage.getItem('animal_draw_muted')),'false');await waitMuted(true);
     const muteBefore=(await commands()).filter(row=>row.command==='mute').length;await control({muted:false});await waitMuted(true);assert((await commands()).filter(row=>row.command==='mute').length>muteBefore,'self-unmuting Live telemetry is corrected');
     await control({position:997.5});await count(0);await control({position:996});await waitSeeks(1);assert.equal((await seeks())[0].args[0],999,'4s drift catches up to edge minus1s');
     const trigger=await page.evaluate(()=>window.__ytControls.at(-1));assert((await seeks())[0].at-trigger.at<=1000,'fresh drift is corrected promptly');
     await control({position:996});await count(1);await healthy();await page.clock.fastForward(4200);await control({position:996});await waitSeeks(2);assert.equal((await seeks())[1].args[0],999);await healthy();
     await guard('recorded',{live:false});await guard('paused',{state:2,allowPlay:false});await guard('invalid duration',{duration:0});await guard('wrong video id',{reportedId:'WRONGPLAYER'});
     // Valid-looking messages from the wrong window cannot move the player.
     await healthy();await page.clock.fastForward(4500);let before=(await seeks()).length;
     await page.evaluate(()=>dispatchEvent(new MessageEvent('message',{origin:'https://www.youtube.com',source:window,data:JSON.stringify({event:'infoDelivery',info:{playerState:1,currentTime:1,duration:1000,videoData:{video_id:'LATENCYLIVE',isLive:true}}})})));await stable();await count(before);
     // Duration can expire independently of fresh position/state/Live packets.
     await healthy();await control({includeDuration:false,replyFresh:false});await page.clock.fastForward(3000);before=(await seeks()).length;await control({position:988});await count(before);await healthy();
     await control({includeLive:false,replyFresh:false});await page.clock.fastForward(16000);before=(await seeks()).length;await control({position:988});await count(before);await healthy();
     console.log('PASS '+language+' '+(member?'member':'guest')+': >2.5s drift/edge−1s/4s cooldown, strict fresh Live/state/timeline and sender/ID guards, always-muted Live');
     // Public, already-expired refund is a presentation guard, not a new result.
     Object.assign(drawing,{status:'closed',operation:'continue',resultOne:'refund',resultTwo:'refund',resultThree:'refund',cancel_reason:'an_sao',ended_at:new Date(Date.now()-15000).toISOString(),betting_state:{type:'cancelled_refund',can_bet:false,results:['refund','refund','refund']},tilted_video:{status:'waiting',url:null,duration_ms:null,published_at:null,show_until_at:null}});update();await page.locator('[data-replay-waiting]').waitFor();before=(await seeks()).length;await control({position:980});await page.clock.fastForward(6000);await count(before);await assertIdentity(frame,'native replay owner');
     drawing.tilted_video={...drawing.tilted_video,status:'complete'};update();await page.locator('[data-tilted-replay]').waitFor({state:'detached'});drawing=fresh();update();await waitSeeks(before+1);await page.locator('[data-player-phase="playing"]').waitFor();await assertIdentity(frame,'replay return');await healthy();
     // Hidden/offline samples are consumed without seeking. Fresh foreground
     // probes may catch up immediately even inside the prior cooldown window.
     await page.evaluate(()=>{window.__latencyHidden=true;Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>window.__latencyHidden?'hidden':'visible'});Object.defineProperty(document,'hidden',{configurable:true,get:()=>window.__latencyHidden});document.dispatchEvent(new Event('visibilitychange'))});before=(await seeks()).length;await control({position:970});await page.clock.fastForward(3000);await count(before);
     let probes=await page.evaluate(()=>window.__ytProbes.length);await page.evaluate(()=>{window.__latencyHidden=false;document.dispatchEvent(new Event('visibilitychange'));dispatchEvent(new Event('pageshow'))});await waitSeeks(before+1);assert((await page.evaluate(()=>window.__ytProbes.length))>probes,'foreground requests fresh timeline metadata');await assertIdentity(frame,'foreground catch-up');await healthy();
     await page.evaluate(()=>{Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>false});dispatchEvent(new Event('offline'))});before=(await seeks()).length;await control({position:970});await page.clock.fastForward(3000);await count(before);await page.evaluate(()=>{Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>true});dispatchEvent(new Event('online'))});await waitSeeks(before+1);await assertIdentity(frame,'online catch-up');await healthy();
     // A healthy retained player needs neither a new document nor a spinner.
     await control({ticks:true});await park();await assertIdentity(frame,'internal page');await page.clock.fastForward(6000);await page.evaluate(()=>{window.__watchReturn=true;window.__loadingFlashes=[]});await unpark();await page.locator('[data-player-phase="playing"]').waitFor();await stable();assert.deepEqual(await page.evaluate(()=>window.__loadingFlashes),[],'healthy internal route return does not reconnect');await page.evaluate(()=>window.__watchReturn=false);await assertIdentity(frame,'healthy internal route return');
     // Withheld metadata while parked must be requested anew on route return.
     await park();await control({position:970,ticks:false,includePosition:false,includeDuration:false,includeState:false,includeLive:false,replyFresh:false},false);await page.clock.fastForward(3000);before=(await seeks()).length;probes=await page.evaluate(()=>window.__ytProbes.length);await control(freshFlags,false);await unpark();await waitSeeks(before+1);assert((await page.evaluate(()=>window.__ytProbes.length))>probes,'route return requests fresh timeline metadata');await assertIdentity(frame,'stale internal route return');await waitMuted(true);
     await recoveryScenario('unknown');await recoveryScenario('clamped');
     // The final real ended signal remains an honest stop, not a catch-up seek.
     before=(await seeks()).length;await control({state:0,allowPlay:false,live:false});await page.locator('[data-live-auto-stopped="ended"]').waitFor();await count(before);await page.evaluate(()=>{dispatchEvent(new Event('pageshow'));dispatchEvent(new Event('online'))});await stable();assert.equal(await currentFrame().count(),0,'foreground cannot revive an ended feed');
     const history=await commands();assert(history.every(row=>row.command!=='unMute'),'USER/GUEST Live always muted');assert.deepEqual(errors,[]);assert(requests.filter(row=>row.method!=='GET').every(row=>row.path==='/api/user/change-language'),'no business actions');
     fs.writeFileSync(path.join(out,language+'-'+(member?'member':'guest')+'.json'),JSON.stringify({language,member,ytLoads,recoveries,commands:history,requests,errors},null,2));await page.screenshot({path:path.join(out,language+'-'+(member?'member':'guest')+'.png')});report.cases.push({language,member,documentLoads:ytLoads.length,recoveries:recoveries.length,seeks:(await seeks()).length,errors:0});console.log('PASS '+language+' '+(member?'member':'guest')+': native/hidden/offline guards, fresh foreground/route catch-up, same warm iframe, bounded freshness Retry and late in-place recovery, healthy return without loading and actual ended stop');
    }catch(error){fs.writeFileSync(path.join(out,language+'-'+(member?'member':'guest')+'-failure.json'),JSON.stringify({error:error.stack,ytLoads,requests,errors,state:await ytState().catch(()=>null),commands:await page.evaluate(()=>window.__ytCommands).catch(()=>[])},null,2));await page.screenshot({path:path.join(out,language+'-'+(member?'member':'guest')+'-failure.png')}).catch(()=>{});throw error}
    finally{await context.unrouteAll({behavior:'ignoreErrors'});await context.close()}
   }
  }
 }finally{await browser.close();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2))}
})().catch(error=>{console.error(error.stack);process.exitCode=1});
