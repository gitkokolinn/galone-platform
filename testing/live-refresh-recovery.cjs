// Compiled player, isolated API/WebSocket/YouTube responses; no production writes.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),out=process.env.LIVE_REFRESH_OUT||'/tmp/galone-live-refresh';
(async()=>{fs.mkdirSync(out,{recursive:true});const dist=root+'/user/dist';
 const server=http.createServer((req,res)=>{let file=path.resolve(dist,'.'+new URL(req.url,'http://fixture').pathname);if(!file.startsWith(dist+'/')||!fs.existsSync(file)||!fs.statSync(file).isFile())file=dist+'/index.html';res.setHeader('Content-Type',({'.html':'text/html','.js':'application/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png'})[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res)});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=process.env.LIVE_REFRESH_BASE||'http://127.0.0.1:'+server.address().port,hosted=base.startsWith('https:');assert(!hosted||(base==='https://galonegalone.com'&&process.env.LIVE_REFRESH_HOSTED==='1'),'Hosted verification requires explicit opt-in; APIs/WS/YouTube remain mocked');let browser;const results=[];
 try{browser=await chromium.launch({...(process.env.USE_BUNDLED_CHROMIUM==='1'?{}:{executablePath:'/usr/bin/chromium'}),args:['--no-sandbox'],...(hosted&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
 for(const language of ['my','ch'])for(const member of [false,true]){
  if(process.env.LIVE_REFRESH_QUICK==='1'&&(language!=='my'||member))continue;
  const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',ignoreHTTPSErrors:hosted,reducedMotion:'reduce'});await c.addInitScript(({language,member})=>{if(window!==window.top)return;localStorage.setItem('language',language);if(member)localStorage.setItem('token','refresh-fixture-only')},{language,member});
  const labels=require(root+'/user/src/locales/'+language+'.json'),errors=[],writes=[],sockets=[];let loads=0,documents=0,profiles=['healthy','ended'];
  const user={user_id:'1',username:'Refresh fixture',balance:120000,commission_balance:0,language,role:'user',is_frozen:false};
  const drawing={id:999990,status:'active',operation:'continue',resultOne:'none',resultTwo:'none',resultThree:'none',game_paused:false,created_at:new Date().toISOString(),betting_deadline_at:new Date(Date.now()+3600000).toISOString(),betting_state:{type:'betting_open',can_bet:true,results:[]}};
  const settings={video:'https://www.youtube.com/embed/REFRESHLV1A',video_status:'resume',betting_status:'open'},empty={history:[],notifications:[],bonuses:[],unread_count:0,unclaimed_count:0,one_bets:[],two_bets:[]};
  await c.routeWebSocket('**/*',socket=>{sockets.push(socket);socket.onMessage(()=>{})});
  await c.route('**/*',async route=>{const req=route.request(),url=new URL(req.url()),p=url.pathname;
   if(['www.youtube.com','www.youtube-nocookie.com'].includes(url.hostname)&&p==='/embed/REFRESHLV1A'){
    loads++;const profile=profiles.shift()||'healthy',error=profile==='error150'?150:profile==='error5'?5:null;
    return route.fulfill({contentType:'text/html',body:`<script>let sentReady=false;const emit=()=>{${error?'return;':''}parent.postMessage(JSON.stringify({event:'infoDelivery',info:{playerState:${profile==='ended'?0:1},isLive:${profile!=='recorded'},currentTime:999,duration:1000,muted:true,progressState:{isAtLiveHead:true},videoData:{video_id:'REFRESHLV1A',isLive:${profile!=='recorded'}}}}),'${base}')};addEventListener('message',e=>{let d;try{d=JSON.parse(e.data)}catch{return}if(d.event==='listening'){if(!sentReady){sentReady=true;parent.postMessage(JSON.stringify({event:'onReady'}),'${base}');${error?`parent.postMessage(JSON.stringify({event:'onError',info:${error}}),'${base}');`:''}}emit()}});setInterval(emit,250);</script>`});
   }
   if(url.origin!==base)return route.abort();if(!p.startsWith('/api/'))return route.continue();if(req.method()!=='GET')writes.push(p);let json=empty;
   if(p==='/api/auth/me'||p==='/api/user/1')json=user;
   else if(p==='/api/init/1')json={user,drawing,settings,recent_bets:empty,drawing_history:[],current_bets:{drawing_id:drawing.id,bets:{one:[],two:[]},total_bets:0},pending_withdrawals:[],withdraw_history:[],pending_recharges:[],recharge_history:[],private_notifications:[],public_notifications:[],bonuses:[],system_notifications:[],unclaimed_bonus_count:0};
   else if(p==='/api/drawing/current')json=drawing;else if(p==='/api/settings')json=settings;else if(p==='/api/ticker')json={active:false};else if(p==='/api/push/prompt')json={should_ask:false,subscribed:false};else if(p==='/api/live-display')json={...settings,mode:'youtube',live_ended:settings.video_status==='pause'};else if(p==='/api/drawing/current-bets')json={drawing_id:drawing.id,bets:{one:[],two:[]},total_bets:0};else if(p==='/api/payment/status')json={open:true};
   return route.fulfill({json});
  });
  const page=await c.newPage();page.setDefaultTimeout(15000);await page.clock.install();page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.isNavigationRequest()&&r.frame()===page.mainFrame())documents++});
  try{
   await page.goto(base+(member?'/':'/preview'));await page.locator('[data-player-phase=playing]').waitFor();await page.locator('[data-player-cover]').waitFor({state:'detached'});
   const input=page.locator('[data-amount-row] input');await input.fill('1500');await input.blur();
   await page.getByRole('button',{name:labels.refresh_video,exact:true}).click();
   await page.locator('[data-live-auto-stopped=ended]').waitFor();
   assert.equal(await page.getByText(labels.player_live_restore_help.split('\n')[0],{exact:true}).count(),0,'local player recovery must not claim staff stopped the broadcast');
   await page.screenshot({path:out+'/'+language+'-'+(member?'member':'guest')+'-reconnecting.png'});
   await page.locator('[data-player-phase=playing]').waitFor();await page.locator('[data-player-cover]').waitFor({state:'detached'});
   assert.equal(loads,3,'one local refresh failure automatically replaces only that iframe');assert.equal(documents,1);assert.equal(await input.inputValue(),'1500');assert.equal(new URL(await page.locator('iframe[data-live-player]').getAttribute('src')).searchParams.get('mute'),'1');
   const playing=async()=>{await page.locator('[data-player-phase=playing]').waitFor();await page.locator('[data-player-cover]').waitFor({state:'detached'})};
   if(language==='my'&&!member){
    for(const hold of ['offline','hidden']){
     profiles=['ended'];await page.getByRole('button',{name:labels.refresh_video,exact:true}).click();await page.locator('[data-live-auto-stopped=ended]').waitFor();
     if(hold==='offline')await c.setOffline(true);else await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});document.dispatchEvent(new Event('visibilitychange'))});
     const heldLoads=loads;await page.clock.fastForward(20000);assert.equal(loads,heldLoads,hold+' does not spend auto retries');
     if(hold==='offline')await c.setOffline(false);else await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});document.dispatchEvent(new Event('visibilitychange'))});
     await playing();assert.equal(loads,heldLoads+1);console.log('PASS automatic recovery resumes after '+hold);
    }
    profiles=['recorded'];await page.getByRole('button',{name:labels.refresh_video,exact:true}).click();await page.locator('[data-live-auto-stopped=not_live]').waitFor();assert.equal(await page.locator('iframe[data-live-player]').count(),0,'recorded document is removed');await playing();console.log('PASS recorded document remains blocked; only verified fresh Live is revealed');
    profiles=['error5'];await page.getByRole('button',{name:labels.refresh_video,exact:true}).click();await page.locator('[data-live-recovery=automatic]').waitFor();await playing();console.log('PASS transient playback error automatically recovers');
    profiles=['ended','ended','ended'];const beforeExhaustion=loads;await page.getByRole('button',{name:labels.refresh_video,exact:true}).click();await page.locator('[data-live-recovery=manual]').waitFor({timeout:25000});assert.equal(loads,beforeExhaustion+3);await page.clock.fastForward(60000);assert.equal(loads,beforeExhaustion+3,'automatic retry budget is bounded');assert.equal(await page.locator('iframe[data-live-player]').count(),0,'ended video never replays');await page.getByRole('button',{name:labels.retry,exact:true}).click();await playing();console.log('PASS exhausted retries stop, retain clear Retry and recover on demand');
    profiles=['error150'];await page.getByRole('button',{name:labels.refresh_video,exact:true}).click();await page.locator('[data-live-recovery=manual]').waitFor();const permanentLoads=loads;await page.clock.fastForward(60000);assert.equal(loads,permanentLoads,'YouTube embedding denial does not loop');await page.getByRole('button',{name:labels.retry,exact:true}).click();await playing();console.log('PASS permanent embedding errors do not retry automatically');
   }
   assert.equal(await input.inputValue(),'1500');assert.equal(documents,1);
   // Pause while a local recovery is actually pending, not after it finished.
   profiles=['ended'];await page.getByRole('button',{name:labels.refresh_video,exact:true}).click();await page.locator('[data-live-auto-stopped=ended]').waitFor();const beforePause=loads;
   settings.video_status='pause';for(const socket of sockets)socket.send(JSON.stringify({type:'live_display_changed',...settings,mode:'youtube',live_ended:true}));for(const socket of sockets)socket.send(JSON.stringify({type:'video_status',status:'pause'}));
   await page.locator('[data-live-interruption-notice]').waitFor();await page.locator('iframe[data-live-player]').waitFor({state:'detached'});await page.clock.fastForward(20000);assert.equal(loads,beforePause,'a real staff pause cancels any local recovery');
   assert.deepEqual(errors,[]);assert.deepEqual(writes.filter(p=>p!=='/api/user/change-language'),[]);await page.screenshot({path:out+'/'+language+'-'+(member?'member':'guest')+'.png'});results.push({language,member,loads,documents,automaticRecovery:true,staffPauseHonored:true,errors});console.log('PASS '+language+' '+(member?'member':'guest')+' refresh recovery, honest copy, retained amount and server pause');
  }finally{await c.close()}
 }
 fs.writeFileSync(out+'/results.json',JSON.stringify(results,null,2));
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1});
