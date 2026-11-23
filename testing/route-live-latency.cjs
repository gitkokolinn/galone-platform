// Retained Live navigation, fresh-edge return and always-muted playback.
// Every API, socket, YouTube document and Audio object is an isolated fixture.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const base=process.env.ROUTE_LIVE_BASE||'http://127.0.0.1:4201',origin=new URL(base).origin;
const local=['localhost','127.0.0.1'].includes(new URL(base).hostname);
assert(local||(process.env.ROUTE_LIVE_HOSTED==='1'&&origin==='https://galonegalone.com'),'Hosted checks require explicit opt-in and fully mocked APIs/media');
const out=process.env.ROUTE_LIVE_OUT||'/tmp/galone-route-live-latency';fs.mkdirSync(out,{recursive:true});
const pause=ms=>new Promise(r=>setTimeout(r,ms)),iso=()=>new Date().toISOString();
(async()=>{const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox'],...(!local&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
 const report={mode:'all API/WS/media mocked; no real account, financial or game actions',cases:[]};
 try{for(const language of ['my','ch'].filter(x=>!process.env.ROUTE_LIVE_LANGUAGE||x===process.env.ROUTE_LIVE_LANGUAGE))for(const member of [true,false].filter(x=>!process.env.ROUTE_LIVE_MODE||(x?'member':'guest')===process.env.ROUTE_LIVE_MODE)){
  const t=require('../user/src/locales/'+language+'.json'),home=member?'/':'/preview',away=member?'/recharge':'/preview/how-to-play-preview';
  const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',ignoreHTTPSErrors:!local,reducedMotion:'reduce'});
  const errors=[],writes=[],loads=[],sockets=[];
  const user={user_id:'1',username:'route_fixture',phone:'09123456789',balance:120000,commission_balance:25000,verified_recharge_amount:10000,is_frozen:false,vip_level:1,lifetime_deposit:10000,language,role:'user'};
  let round=880000,drawing;const fresh=()=>({id:++round,status:'active',operation:'continue',resultOne:'none',resultTwo:'none',resultThree:'none',game_paused:false,created_at:iso(),betting_deadline_at:new Date(Date.now()+180000).toISOString(),betting_state:{type:'betting_open',can_bet:true,results:[]}});drawing=fresh();
  const settings={video:'https://www.youtube.com/embed/ROUTEPLAY1A',video_status:'resume',betting_status:'open'},liveDisplay={mode:'youtube',live_ended:false,video_status:'resume'};
  const empty={history:[],rounds:[],notifications:[],bonuses:[],pending_recharges:[],pending_withdrawals:[],pending_commission_withdrawals:[],unread_count:0,unclaimed_count:0,count:0,one_bets:[],two_bets:[],videos:[]};
  const payment=()=>({open:true,mode:'AUTO',revision:1,server_time:iso(),services:{deposit:{open:true,mode:'AUTO'},withdraw:{open:true,mode:'AUTO'}}});
  const bets=()=>({drawing_id:drawing.id,bets:{one:[],two:[]},total_bets:0});
  const profile={...user,is_agent:true,all_time_commission:1000,created_at:iso(),activity_date:'2026-11-23',activity_timezone:'Asia/Yangon',direct_invites:2,second_level_invites:1,today_deposit:10000,all_time_deposit:10000,today_withdraw:0,all_time_withdraw:0,today_bet_amount:5000,today_bet_count:4,all_time_bet_amount:10000,all_time_bet_count:8,inviter_id:null,inviter_username:null,second_inviter_id:null,second_inviter_username:null};
  await c.addInitScript(({language,member,home})=>{
   if(window!==window.top)return;localStorage.setItem('language',language);localStorage.setItem('animal_draw_muted','false');if(member)localStorage.setItem('token','route-fixture-only');
   window.__routeAudio=[];window.__ytLatest=null;window.__ytCommands=[];window.__watchReturn=false;window.__returnLoading=[];window.__staleFrames=[];
   class FakeAudio extends EventTarget{constructor(src=''){super();this.src=src;this.volume=1;this.currentTime=0;this.preload='none'}play(){window.__routeAudio.push({src:this.src,pathname:location.pathname,at:Date.now()});return Promise.resolve()}pause(){}load(){}}window.Audio=FakeAudio;
   addEventListener('message',e=>{let d;try{d=typeof e.data==='string'?JSON.parse(e.data):e.data}catch{return}if(d?.fixture!=='route-live')return;window.__ytLatest=d;if(d.kind==='command')window.__ytCommands.push(d)});
   const sample=()=>{
    if(window.__watchReturn&&location.pathname===home){
     const frame=document.querySelector('[data-live-player]'),data=window.__ytLatest;
     if(frame){const r=frame.getBoundingClientRect();if(r.width&&r.height){const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);if(hit?.closest('[data-live-player-container]')&&data&&data.duration-data.position>3)window.__staleFrames.push({at:Date.now(),behind:data.duration-data.position});}}
     const cover=document.querySelector('[data-live-loading-state]');if(cover&&cover.getBoundingClientRect().width&&cover.getBoundingClientRect().height)window.__returnLoading.push(Date.now());
    }
    requestAnimationFrame(sample);
   };requestAnimationFrame(sample);
  },{language,member,home});
  await c.routeWebSocket('**/*',ws=>{sockets.push(ws);ws.onMessage(()=>{})});
  await c.route('**/*',async route=>{const req=route.request(),u=new URL(req.url()),p=u.pathname;
   if(['www.youtube.com','www.youtube-nocookie.com'].includes(u.hostname)){
    const id=p.split('/embed/')[1]?.split('/')[0]||'';loads.push({id,at:Date.now()});
    return route.fulfill({contentType:'text/html',body:`<!doctype html><body style="margin:0;background:#16462b"><script>
     const id=${JSON.stringify(id)},doc=id+':'+Math.random();let state=1,live=true,position=999,duration=1000,muted=true,blockMeta=false,bufferSeek=false;
     const report=(kind,command,args)=>parent.postMessage(JSON.stringify({fixture:'route-live',kind,command,args,id,doc,state,live,position,duration,muted,at:Date.now()}),${JSON.stringify(origin)});
     const emit=()=>{report('telemetry');if(!blockMeta)parent.postMessage(JSON.stringify({event:'infoDelivery',info:{playerState:state,currentTime:position,duration,muted,volume:100,videoData:{video_id:id,isLive:live}}}),${JSON.stringify(origin)})};
     window.fixtureControl=d=>{if(typeof d.state==='number')state=d.state;if(typeof d.live==='boolean')live=d.live;if(typeof d.position==='number')position=d.position;if(typeof d.duration==='number')duration=d.duration;if(typeof d.muted==='boolean')muted=d.muted;if(typeof d.blockMeta==='boolean')blockMeta=d.blockMeta;if(typeof d.bufferSeek==='boolean')bufferSeek=d.bufferSeek;emit()};
     addEventListener('message',e=>{let m;try{m=typeof e.data==='string'?JSON.parse(e.data):e.data}catch{return}if(m.event==='listening'){parent.postMessage(JSON.stringify({event:'onReady'}),${JSON.stringify(origin)});emit()}if(m.event!=='command')return;if(m.func==='mute')muted=true;if(m.func==='unMute')muted=false;if(m.func==='pauseVideo')state=2;if(m.func==='playVideo')state=1;if(m.func==='seekTo'){const target=m.args[0];if(bufferSeek){state=3;setTimeout(()=>{position=target;state=1;emit()},250)}else position=target}report('command',m.func,m.args);emit()});setInterval(emit,150);emit();
    </script></body>`});
   }
   if(u.origin!==origin)return route.abort();if(p.endsWith('.mp3'))return route.fulfill({contentType:'audio/mpeg',body:Buffer.alloc(0)});if(!p.startsWith('/api/'))return route.continue();
   const json=(data,status=200)=>route.fulfill({json:data,status});
   if(!['GET','HEAD','OPTIONS'].includes(req.method())){writes.push({path:p,body:req.postData()});if(p==='/api/user/change-language'||p==='/api/auth/logout')return json({success:true});return json({detail:'Unexpected fixture mutation'},409)}
   if(p==='/api/auth/me'||p==='/api/user/1')return json(user);if(p.startsWith('/api/user/profile/'))return json(profile);
   if(p.startsWith('/api/init/'))return json({...empty,user,drawing:{...drawing,server_time:iso()},settings,payment_status:payment(),payment_open:true,recent_bets:empty,drawing_history:[],current_bets:bets(),recharge_history:[],withdraw_history:[],commission_withdraw_history:[],private_notifications:[],public_notifications:[],unread_notification_count:0,unclaimed_bonus_count:0,system_notifications:[],system_notifications_unread_count:0});
   if(p==='/api/settings')return json({...settings,payment_status:payment(),payment_open:true});if(p==='/api/drawing/current')return json({...drawing,server_time:iso()});if(p==='/api/live-display')return json({...liveDisplay,video:settings.video});if(p==='/api/payment/status')return json(payment());
   if(p==='/api/recharge/recipient')return json({id:1,method:'kpay',phone:'09900000001',name:'Fixture Receiver',token:'fixture-recipient',expires_at:new Date(Date.now()+1800000).toISOString()});
   if(p.startsWith('/api/withdraw/eligibility/'))return json({canWithdraw:true,paymentOpen:true,minRechargeHistoryMet:true,hasUnsettledBet:false,turnover:{required:0,done:0,remaining:0,met:true},withdrawableAmount:user.balance,heldAmount:0});
   if(p.startsWith('/api/vip/'))return json({level:1,lifetime_deposit:10000,benefits:{daily_first_deposit_bonus_pct:3,loss_cashback_pct:2},next_level:null,levels:[],daily_bonus:{received_today:false,today_amount:0},upgrade_history:[]});
   if(p==='/api/push/prompt')return json({should_ask:false,subscribed:false});if(p==='/api/draw-wait')return json({drawing_id:drawing.id,elapsed_sec:0});if(p==='/api/time')return json({remaining_sec:180});if(p==='/api/drawing/current-bets')return json(bets());
   if(p.startsWith('/api/drawing/results-with-status/'))return json({drawing_id:drawing.id,user_id:'1',total_won:0,has_won:false,bets:{one_number:[],two_number:[]}});return json(empty);
  });
  const p=await c.newPage();p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));
  const send=d=>{for(const ws of sockets)try{ws.send(JSON.stringify(d))}catch{}};
  const update=()=>send({type:'drawing_update',data:{...drawing,server_time:iso()}});
  const playing=()=>p.locator('[data-player-phase="playing"]').waitFor();
  const frame=()=>p.locator('[data-live-player]');
  const control=async data=>{const child=await(await frame().elementHandle()).contentFrame();await child.evaluate(d=>window.fixtureControl(d),data);await pause(180)};
  const sameFrame=async(stage,n=1)=>{assert.equal(await frame().count(),1,stage+': retained iframe exists');assert(await p.evaluate(()=>window.__firstFrame===document.querySelector('[data-live-player]')),stage+': identical iframe node');assert.equal(loads.length,n,stage+': no YouTube document reload')};
  const goAway=async()=>{if(member)await p.locator('[data-header-balance]').click();else{await p.locator('button[aria-controls="guest-navigation"]').click();await p.locator('[data-navigation-menu]').getByRole('button',{name:t.how_to_play_header,exact:true}).click();}await p.waitForURL(origin+away);if(member)await p.locator('#recharge-form').waitFor();else await p.locator('[data-home-navigation]').waitFor();};
  const homeLink=()=>p.locator('[data-home-navigation] a');
  try{
   await p.goto(origin+away);if(member)await p.locator('#recharge-form').waitFor();else await homeLink().waitFor();
   assert.equal(loads.length,0,'direct non-home visit does not create hidden YouTube');assert.equal(await frame().count(),0);
   await homeLink().click();await p.waitForURL(origin+home);await playing();await p.evaluate(()=>window.__firstFrame=document.querySelector('[data-live-player]'));await sameFrame('initial home');
   await goAway();await sameFrame('away page');assert.equal(await p.locator('[data-bet-dock]').count(),0,'wallet never retains a body betting action');
   assert(await p.locator('[data-persistent-home]').evaluate(e=>e.inert&&e.getAttribute('aria-hidden')==='true'),'background home is inaccessible');assert.equal(await p.locator('#main-content').count(),1);
   if(member){await p.locator('#recharge-accountHolderName').fill('Route draft');await p.locator('#recharge-phoneNumber').fill('零九一二三四五六七八九');await p.locator('#recharge-transactionId').fill('00001');await p.locator('#recharge-amount').fill('5000');await p.locator('#recharge-phoneNumber').focus();}
   const audioBefore=await p.evaluate(()=>window.__routeAudio.length);
   drawing={...drawing,status:'closed',ended_at:iso(),resultOne:'ကျား',resultTwo:'ဆင်',resultThree:'ငါး',betting_state:{type:'results_announced',can_bet:false,results:['ကျား','ဆင်','ငါး']}};update();send({type:'results_announced',drawing_id:drawing.id,results:drawing.betting_state.results});await pause(450);
   drawing=fresh();update();send({type:'betting_opened',drawing_id:drawing.id});await pause(350);
   assert.equal(await p.evaluate(()=>window.__routeAudio.length),audioBefore,'offpage round events never play announcements');
   assert((await p.locator('[data-live-round]').innerText()).includes(String(drawing.id)),'fresh context updates retained home while away');
   if(member){assert.equal(await p.locator('#recharge-accountHolderName').inputValue(),'Route draft');assert.equal(await p.locator('#recharge-phoneNumber').inputValue(),'09123456789');assert.equal(await p.evaluate(()=>document.activeElement?.id),'recharge-phoneNumber','offpage game cannot steal wallet focus');}
   await p.evaluate(()=>{window.__watchReturn=true;window.__returnLoading=[];window.__staleFrames=[]});await homeLink().click();await p.waitForURL(origin+home);await playing();await pause(350);await sameFrame('healthy return');
   assert.deepEqual(await p.evaluate(()=>window.__returnLoading),[],'healthy current Live returns without a fresh loading overlay');
   await goAway();await control({state:2,position:950,duration:1000,blockMeta:true,bufferSeek:true});await pause(1800);
   const commands=await p.evaluate(()=>window.__ytCommands.filter(x=>x.command==='playVideo').length);await pause(300);assert.equal(await p.evaluate(()=>window.__ytCommands.filter(x=>x.command==='playVideo').length),commands,'background paused video is not repeatedly restarted');
   await p.evaluate(()=>{window.__watchReturn=true;window.__returnLoading=[];window.__staleFrames=[]});await homeLink().click();await p.waitForURL(origin+home);await pause(300);
   assert.deepEqual(await p.evaluate(()=>window.__staleFrames),[],'stale buffered frame is not exposed while returning');
   await control({blockMeta:false});await p.waitForFunction(()=>window.__ytLatest?.duration-window.__ytLatest?.position<=1.5);await playing();await pause(300);await sameFrame('fresh edge after paused background');
   assert.deepEqual(await p.evaluate(()=>window.__staleFrames),[],'fresh ACK precedes exposing Live');await p.evaluate(()=>window.__watchReturn=false);
   await control({muted:false});await p.waitForFunction(()=>window.__ytLatest?.muted===true);assert.equal(await p.evaluate(()=>window.__ytCommands.filter(x=>x.command==='unMute').length),0,'Live is always muted');
   await p.locator('button[aria-controls="account-navigation"],button[aria-controls="guest-navigation"]').click();const sound=p.getByRole('switch');await sound.click();await sound.click();await pause(250);assert.equal(await p.evaluate(()=>window.__ytCommands.filter(x=>x.command==='unMute').length),0,'sound setting only controls game announcements');
   await p.locator('[data-navigation-menu]').getByRole('button',{name:t.close,exact:true}).click();
   const beforeNew=await p.evaluate(()=>window.__routeAudio.length);drawing=fresh();update();send({type:'betting_opened',drawing_id:drawing.id});await p.waitForFunction(n=>window.__routeAudio.length>n,beforeNew);
   await goAway();settings.video='https://www.youtube.com/embed/ROUTEPLAY2B';send({type:'stream_changed',video:settings.video});await p.locator('iframe[src*="ROUTEPLAY2B"]').waitFor();await pause(400);assert.equal(loads.length,2,'real stream change creates one legitimate new document');
   await homeLink().click();await playing();assert.equal(loads.length,2,'new stream stays connected on return');await p.evaluate(()=>window.__firstFrame=document.querySelector('[data-live-player]'));
   settings.video_status='pause';send({type:'video_status',status:'pause'});await p.locator('[data-live-notice]').waitFor();assert.equal(await frame().count(),0,'official pause removes live feed');
   settings.video_status='resume';send({type:'video_status',status:'resume'});await playing();assert.equal(loads.length,3);
   // Browser navigation can leave a home while a body portal owns focus.
   // Neither an unsubmitted bet confirmation nor the guest login may leak.
   await p.locator('[data-betting-form] button[aria-pressed]').first().click();
   await p.locator(member?'#bet-amount':'#guest-bet-amount').fill('1000');
   await p.locator('[data-bet-dock] button').click();await p.getByRole('dialog').waitFor();
   await p.evaluate(away=>{history.pushState({},'',away);dispatchEvent(new PopStateEvent('popstate'))},away);
   await p.locator('[data-home-navigation]').waitFor();await p.getByRole('dialog').waitFor({state:'detached'});
   assert.equal(await p.locator('[data-bet-dock]').count(),0,'route-away also releases the active confirmation and body dock');
   await homeLink().click();await playing();assert.equal(await p.getByRole('dialog').count(),0,'an unsubmitted confirmation does not reopen on return');
   // A retained fullscreen player must release the screen for the new page.
   await p.getByRole('button',{name:t.fullscreen,exact:true}).click();await p.waitForFunction(()=>!!document.fullscreenElement);
   await p.evaluate(away=>{history.pushState({},'',away);dispatchEvent(new PopStateEvent('popstate'))},away);
   await p.locator('[data-home-navigation]').waitFor();await p.waitForFunction(()=>!document.fullscreenElement);
   await homeLink().click();await playing();assert.equal(loads.length,3,'dialogs and fullscreen route changes also retain the healthy player');
   for(const width of [320,390,768,1440]){await p.setViewportSize({width,height:844});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}await p.setViewportSize({width:390,height:844});
   await p.screenshot({path:path.join(out,language+'-'+(member?'member':'guest')+'.png')});
   assert.deepEqual(errors,[]);assert(writes.every(x=>x.path==='/api/user/change-language'),'no financial/account mutations');
   report.cases.push({language,member,documentLoads:loads.length,errors:errors.length,routeIdentity:true,healthyReturnNoLoading:true,freshEdgeBeforeReveal:true,alwaysMuted:true,directOtherPageNoPlayer:true});
   console.log(`PASS ${language} ${member?'member':'guest'}: direct other-page no player, one iframe across internal navigation, fresh context/drafts/focus, no offpage dock/SFX, healthy no-loading return, stale paused return caught up before reveal, always-muted Live, legitimate source changes/stops and four widths`);
  }finally{await c.unrouteAll({behavior:'ignoreErrors'});await c.close();}
 }}finally{await browser.close();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2));}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
