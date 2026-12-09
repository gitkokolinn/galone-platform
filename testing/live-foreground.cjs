// Compiled guest/member app-return acceptance; every account/API/WS/YouTube operation is mocked.
// Live-edge drift and warm internal-navigation regressions.
// Every API, WebSocket, YouTube and media response is isolated and mocked.
// LATENCY_BASE=http://127.0.0.1:4201 node testing/live-latency.cjs
// Optional LATENCY_LANGUAGE=my|ch LATENCY_MODE=guest|member
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
let base=process.env.LATENCY_BASE||'http://127.0.0.1:4201',origin=new URL(base).origin;
const local=['localhost','127.0.0.1'].includes(new URL(base).hostname);
assert(local||(process.env.LATENCY_HOSTED==='1'&&origin==='https://galonegalone.com'),'Hosted checks require explicit opt-in; all APIs/WS/media remain mocked');
assert(!process.env.LATENCY_LANGUAGE||['my','ch'].includes(process.env.LATENCY_LANGUAGE));
assert(!process.env.LATENCY_MODE||['guest','member'].includes(process.env.LATENCY_MODE));
const out=process.env.LATENCY_OUT||'/tmp/galone-live-foreground';
const labels={my:require('../user/src/locales/my.json'),ch:require('../user/src/locales/ch.json')};
const iso=()=>new Date().toISOString();
const media='/api/drawing/replay-media/'+'a'.repeat(64)+'.mp4';
fs.mkdirSync(out,{recursive:true});

(async()=>{
 let host;
 if(!process.env.LATENCY_BASE){
  const http=require('node:http'),dist=path.resolve(__dirname,'../user/dist');
  host=http.createServer((req,res)=>{let f=path.resolve(dist,'.'+new URL(req.url,base).pathname);if(!f.startsWith(dist+'/')||!fs.existsSync(f)||!fs.statSync(f).isFile())f=dist+'/index.html';res.setHeader('content-type',({'.html':'text/html','.js':'application/javascript','.css':'text/css','.woff2':'font/woff2','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'})[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(res)});
  await new Promise(r=>host.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+host.address().port;origin=base;
 }
 const browser=await chromium.launch({...(process.env.USE_BUNDLED_CHROMIUM==='1'?{}:{executablePath:'/usr/bin/chromium'}),args:['--no-sandbox'],...(!local&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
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
    await context.routeWebSocket('**/*',socket=>{sockets.push(socket);socket.onMessage(raw=>{try{if(JSON.parse(raw).type==='ping')socket.send(JSON.stringify({type:'pong'}))}catch{}})});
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
    try{
     await page.goto(origin+home,{waitUntil:'domcontentloaded'});await page.locator('[data-player-phase="playing"]').waitFor();await stable();const frame=await currentFrame().elementHandle();await healthy();await assertIdentity(frame,'initial');
     const leave=async milliseconds=>{await page.evaluate(()=>{window.__latencyHidden=true;Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>window.__latencyHidden?'hidden':'visible'});Object.defineProperty(document,'hidden',{configurable:true,get:()=>window.__latencyHidden});document.dispatchEvent(new Event('visibilitychange'))});await page.clock.fastForward(milliseconds)};
     const back=()=>page.evaluate(()=>{window.__latencyHidden=false;document.dispatchEvent(new Event('visibilitychange'));dispatchEvent(new Event('pageshow'));dispatchEvent(new Event('focus'));dispatchEvent(new Event('online'))});
     await control({ticks:false,includePosition:false,includeDuration:false,includeState:false,includeLive:false,replyFresh:false},false);await leave(60000);await control({state:2},false);
     const starts=(await commands()).filter(x=>x.command==='playVideo').length;await back();await page.locator('[data-live-resuming]').waitFor();await page.clock.runFor(500);await assertIdentity(frame,'one-minute app return');assert.equal((await commands()).filter(x=>x.command==='playVideo').length-starts,1,'one foreground play recovers a decoder paused behind cached PLAYING');
     const prior=(await seeks()).length;await control({...canonical,position:990});await waitSeeks(prior+1);await page.locator('[data-live-freshness-pending="true"]').waitFor({state:'detached'});await assertIdentity(frame,'soft edge correction');await waitMuted(true);
     for(const awayFor of [5000,180000,600000]){await control({...canonical,ticks:true});await leave(awayFor);await control({...canonical,ticks:true});await back();await page.clock.runFor(500);await assertIdentity(frame,'healthy return '+awayFor);assert.equal(await page.locator('[data-player-cover]').count(),0,'healthy retained playback has no loading overlay')}
     await healthy();await control({ticks:false,includePosition:false,includeDuration:false,includeState:false,includeLive:false,replyFresh:false},false);await leave(30000);await back();await page.locator('[data-live-resuming]').waitFor();await page.clock.runFor(5000);await assertIdentity(frame,'bounded in-place recovery first');await page.clock.runFor(4000);await page.locator('[data-player-phase="playing"]').waitFor();assert.equal(ytLoads.length,2,'an actually unresponsive frame gets one controlled replacement');assert.equal(await frame.evaluate(e=>e.isConnected),false);await waitMuted(true);
     assert.deepEqual(errors,[]);assert(requests.filter(x=>x.method!=='GET').every(x=>x.path==='/api/user/change-language'));
     const result={language,role:member?'member':'guest',healthyReturnsMs:[5000,60000,180000,600000],softCorrection:true,documents:ytLoads.length,muted:true,errors};report.cases.push(result);console.log('PASS foreground Live '+JSON.stringify(result));
    }catch(error){fs.writeFileSync(path.join(out,language+'-'+(member?'member':'guest')+'-failure.json'),JSON.stringify({error:error.stack,ytLoads,requests,errors,state:await ytState().catch(()=>null),commands:await page.evaluate(()=>window.__ytCommands).catch(()=>[])},null,2));await page.screenshot({path:path.join(out,language+'-'+(member?'member':'guest')+'-failure.png')}).catch(()=>{});throw error}
    finally{await context.unrouteAll({behavior:'ignoreErrors'});await context.close()}
   }
  }
 }finally{await browser.close();if(host)await new Promise(r=>host.close(r));fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2))}
})().catch(error=>{console.error(error.stack);process.exitCode=1});
