const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const my=require('../user/src/locales/my.json'),ch=require('../user/src/locales/ch.json');
const base=process.env.HOME_LAYOUT_BASE||'http://127.0.0.1:4201';
const local=['127.0.0.1','localhost'].includes(new URL(base).hostname);
const pause=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let user;
 if(process.env.HOME_LAYOUT_SESSION)user=JSON.parse(fs.readFileSync(process.env.HOME_LAYOUT_SESSION,'utf8'));
 else{
  assert(local,'A hosted run requires an existing session; it never creates users');
  const health=await(await fetch(base+'/health')).json();assert.equal(health.real_money,false);
  const suffix=String(Date.now()).slice(-9);
  const r=await fetch(base+'/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'mobilehome'+suffix,phone:'096'+suffix,password:'HomeLayout#2026',language:'my'})});
  assert.equal(r.status,200);user=await r.json();
 }
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox'],...(!local&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
 try{
 for(const language of ['my','ch'].filter(lang=>!process.env.HOME_LAYOUT_LANG||process.env.HOME_LAYOUT_LANG===lang)){
  const labels=language==='my'?my:ch;
  const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce',ignoreHTTPSErrors:!local});
  const sockets=[],writes=[],errors=[];
  const longFeedMessage=language==='my'?'alice သည် ပွဲစဉ် 123 ၏ လောင်းကြေး 100 ခုလုံးကို ပယ်ဖျက်ပြီး 10,000 MMK ပြန်အမ်းငွေ ရရှိသည်':'alice 撤销了第 123 期的全部 100 笔注单，退款 10,000 MMK';
  const history=Array.from({length:15},(_,i)=>({message:language==='my'?`💰 player${i} သည် 10,000 MMK ငွေသွင်းသွင်းသည်`:`💰 player${i} 充值 10,000 MMK`,timestamp:new Date(Date.now()-16000+i*1000).toISOString()}));
  history.push({message:language==='my'?'chaopiao သည် ဆင် ကို 1,000 MMK လောင်းလိုက်သည်':'chaopiao 投注 象 1,000 MMK',timestamp:new Date().toISOString()});
  history.push({message:language==='my'?'player2 သည် ကျား + ဆင် ကို 10,000 MMK လောင်းလိုက်သည်':'player2 投注 虎 + 象 10,000 MMK',timestamp:new Date().toISOString()});
  history.push({message:language==='my'?'player3 သည် ကျား + ဆင် + ငါး ကို 10,000 MMK လောင်းလိုက်သည်':'player3 投注 虎 + 象 + 鱼 10,000 MMK',timestamp:new Date().toISOString()});
  history.push({message:longFeedMessage,timestamp:new Date().toISOString()});
  let holdPlayer=false,fixtureBet=false,fixtureCancelled=false;
  const historyRounds=Array.from({length:3},(_,i)=>({id:30000001+i,status:'closed',resultOne:'ကျား',resultTwo:'ဆင်',resultThree:'ငါး',created_at:new Date(Date.now()-i*60000).toISOString()}));
  const personalHistory=historyRounds.map((r,i)=>({drawing_id:r.id,total_bet_amount:999999999.75,total_won_amount:i===1?1999999999.5:0,bets:{one:[{amount:999999999.75}],two:[]}}));

  await c.addInitScript(({token,language,origin})=>{if(location.origin!==origin)return;localStorage.setItem('language',language);localStorage.setItem('token',token)},{token:user.token,language,origin:new URL(base).origin});
  await c.routeWebSocket(/\/ws\//,ws=>{sockets.push(ws);ws.onMessage(()=>{})});
  const drawing={id:20000001,status:'active',operation:'continue',resultOne:'none',resultTwo:'none',resultThree:'none',created_at:new Date().toISOString(),game_paused:false,tilted_video:null,betting_deadline_at:new Date(Date.now()+300000).toISOString(),betting_state:{type:'betting_open',can_bet:true,results:[]}};
  await c.route('**/*',async r=>{
   const u=new URL(r.request().url()),method=r.request().method();
   if(u.hostname==='www.youtube.com')return r.fulfill({contentType:'text/html',body:`<body style="margin:0;background:linear-gradient(#233d30,#15291e);color:white;font:12px sans-serif;display:grid;place-items:center;height:100vh"><div>9:16 LIVE<br>LOCAL FIXTURE</div><script>let playing=${!holdPlayer};addEventListener('message',e=>{if(e.data?.layoutPlay)playing=true});setInterval(()=>{if(playing)parent.postMessage(JSON.stringify({event:'infoDelivery',info:{playerState:1,currentTime:999,duration:1000,isLive:true}}),'${new URL(base).origin}')},100)</script></body>`});
   if(u.origin!==new URL(base).origin)return r.abort();
   if(!u.pathname.startsWith('/api/'))return r.continue();
   if(!['GET','HEAD','OPTIONS'].includes(method)){
    if(u.pathname==='/api/bet/one'){fixtureBet=true;return r.fulfill({json:{success:true,bet_id:991,new_balance:9000}})}
    if(u.pathname==='/api/bet/clear'){fixtureCancelled=true;return r.fulfill({json:{success:true}})}
    if(u.pathname==='/api/user/change-language')return r.fulfill({json:{success:true}});
    writes.push(u.pathname);return r.abort();
   }
   if(u.pathname===`/api/user/${user.user_id}`){const response=await r.fetch();return r.fulfill({response,json:{...await response.json(),balance:10000,verified_recharge_amount:5000}})}
   if(u.pathname==='/api/drawing/current-bets'&&fixtureBet)return r.fulfill({json:{bets:{one:fixtureCancelled?[]:[{id:991,result:'ကျား',amount:1000,commission:0,status:'pending',created_at:new Date().toISOString()}],two:[]}}});
   if(u.pathname==='/api/push/prompt')return r.fulfill({json:{should_ask:false,subscribed:false}});
   if(u.pathname==='/api/live-display')return r.fulfill({json:{mode:'youtube',live_ended:false,video_status:'resume'}});
   if(u.pathname==='/api/drawing/history')return r.fulfill({json:{history:historyRounds}});
   if(u.pathname==='/api/drawing/bet-history')return r.fulfill({json:{rounds:personalHistory}});
   if(u.pathname==='/api/time')return r.fulfill({json:{remaining_sec:drawing.betting_state.can_bet?Math.max(0,Math.floor((new Date(drawing.betting_deadline_at)-Date.now())/1000)):0}});
   if(u.pathname==='/api/drawing/current')return r.fulfill({json:drawing});
   if(u.pathname==='/api/settings'){const response=await r.fetch();return r.fulfill({response,json:{...await response.json(),video:'https://www.youtube.com/embed/LAYOUTLIVEA',video_status:'resume',betting_status:'open'}})}
   if(u.pathname.startsWith('/api/init/')){
    const response=await r.fetch(),data=await response.json();
    Object.assign(data,{drawing,private_notifications:[],bonuses:[],unclaimed_bonus_count:0,drawing_history:historyRounds,public_notifications:history.slice().reverse()});
    Object.assign(data.user,{balance:10000,verified_recharge_amount:5000,is_frozen:false});
    if(data.settings)Object.assign(data.settings,{video:'https://www.youtube.com/embed/LAYOUTLIVEA',video_status:'resume',betting_status:'open'});
    return r.fulfill({response,json:data});
   }
   return r.continue();
  });
  const p=await c.newPage();p.setDefaultTimeout(16000);p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base+'/');await p.evaluate(()=>document.fonts.ready);await p.locator('[data-live-player-shell][data-player-phase=playing]').waitFor();
  let frame=await p.locator('[data-live-player]').elementHandle();
  for(const size of [{width:320,height:568},{width:360,height:740},{width:390,height:844},{width:430,height:932},{width:768,height:1024},{width:844,height:390},{width:390,height:420},{width:1440,height:900}]){
   await p.setViewportSize(size);await pause(100);
   await p.locator('#main-content').evaluate(e=>e.scrollTop=0);
   await p.locator('#bet-amount').evaluate(input=>{for(let el=input.parentElement;el;el=el.parentElement)el.scrollTop=0});
   const amountInput=await p.locator('#bet-amount').boundingBox(),animal=await p.getByRole('button',{name:language==='my'?'ကျား':'虎',exact:true}).boundingBox();
   assert(amountInput.y-(animal.y+animal.height)<=42,'animals and amount stay adjacent');
   assert.equal((await p.locator('label[for=bet-amount]').innerText()).trim(),labels.bet_amount,'no balance attached to amount label');
   assert.equal(await p.locator('[data-header-balance]').count(),1);
   assert(!(await p.locator('[data-bet-dock]').innerText()).includes(labels.current_balance),'no duplicate balance in action dock');
   if(size.width===320&&size.height===568){const action=await p.locator('[data-bet-dock]').boundingBox();await p.screenshot({path:`/tmp/galone-compact-small-${language}.png`});assert(amountInput.y+amountInput.height<=action.y,'amount entry is visible without scrolling on a small phone');}

   const closedFrame=await p.locator('[data-live-player-shell]').boundingBox(),closedRegion=await p.locator('[data-live-region]').boundingBox();
   assert(Math.abs(closedFrame.x+closedFrame.width/2-(closedRegion.x+closedRegion.width/2))<2,'closed activity keeps the portrait exactly centered');
   for(const label of await p.locator('[data-lobby-tabs] .lobby-tab-label').all())assert(await label.evaluate(el=>getComputedStyle(el).whiteSpace==='nowrap'&&el.scrollWidth<=el.clientWidth+1),'all four tab labels fit one line');
   await p.locator('[data-activity-toggle]').click();
   await p.waitForFunction(()=>{const shell=document.querySelector('[data-live-player-shell]')?.getBoundingClientRect();return shell&&shell.width>30&&shell.height>50&&Math.abs(shell.width/shell.height-9/16)<0.002},{},{timeout:2000});
   await pause(60);
   assert.equal(await p.locator('[data-activity-toggle]').count(),0);
   const toolbar=await p.locator('[data-live-toolbar]').boundingBox(),region=await p.locator('[data-live-region]').boundingBox();
   assert(Math.abs(toolbar.width-region.width)<2,'activity must not squeeze the status line');
   assert.equal(toolbar.height,40,'round/status toolbar has a stable reserved height');
   const timer=p.locator('[data-live-countdown]');await timer.waitFor();assert.match(await timer.innerText(),/\d{2}:\d{2}/);assert(parseFloat(await timer.evaluate(el=>getComputedStyle(el).fontSize))>=10,'countdown remains readable without an oversized badge');
   await p.waitForFunction(()=>{const bar=document.querySelector('[data-live-toolbar]');return bar&&[...bar.children].every(n=>n.scrollWidth<=n.clientWidth+1)});
   const geometry=await p.locator('[data-live-toolbar]').evaluate(e=>({width:e.clientWidth,scroll:e.scrollWidth,children:[...e.children].map(n=>({width:n.clientWidth,scroll:n.scrollWidth}))}));
   assert(geometry.scroll<=geometry.width+1,JSON.stringify(geometry));
   assert(geometry.children.every(n=>n.scroll<=n.width+1),'no clipped status or round text: '+JSON.stringify({size,geometry}));
   const roundBox=await p.locator('[data-live-round]').boundingBox(),statusBox=await p.locator('[data-live-status]').boundingBox();
   assert(Math.abs(roundBox.y+roundBox.height/2-statusBox.y-statusBox.height/2)<3,'round, status and clock share one line');
   for(const selector of ['[data-live-player-shell]','[data-live-status]','[data-live-round]'])assert(await p.locator(selector).isVisible());
   const shell=await p.locator('[data-live-player-shell]').boundingBox(),surface=await p.locator('.user-live-video-surface').boundingBox();
   assert(Math.abs(shell.width/shell.height-9/16)<0.01,JSON.stringify({reason:'complete portrait player',size,shell,surface}));
   assert(shell.width<=surface.width+1&&shell.height<=surface.height+1,JSON.stringify({size,shell,surface}));
   const activity=await p.locator('[data-live-activity]').boundingBox();
   assert(activity.width>=region.width*0.4-2,'open feed reclaims at least 40% of the Live region');
   assert(Math.abs(shell.width-(surface.width-64))<2,'only the control rail is reserved beside the open portrait');
   const live=await p.locator('[data-live-indicator]').boundingBox(),viewers=await p.locator('[data-live-viewers]').boundingBox();
   assert(live.y+live.height<=viewers.y+1,'live label and viewer count are stacked vertically');
   assert(live.y-toolbar.y-toolbar.height>=5,'live badge has breathing space below the toolbar');
   const tools=p.locator('[data-live-tools] button');
   await tools.nth(1).waitFor();
   const {refresh,fullscreen}=await p.locator('[data-live-tools]').evaluate(e=>{const nodes=e.querySelectorAll('button'),rect=n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}};return {refresh:rect(nodes[0]),fullscreen:rect(nodes[nodes.length-1])}});
   assert(refresh.y+refresh.height<=fullscreen.y+1&&Math.abs(refresh.x-fullscreen.x)<1,'refresh and fullscreen are stacked vertically: '+JSON.stringify({size,refresh,fullscreen}));
   const rail=await p.locator('[data-live-rail]').boundingBox();
   assert(rail.x+rail.width<=shell.x+1,'vertical controls never cover the video');
   assert(viewers.y+viewers.height<=refresh.y+1,'all four items fit without overlapping');
   const feed=p.locator('[data-feed-scroll]'),entry=feed.locator('[data-feed-entry] p').filter({hasText:'alice'});
   await entry.waitFor();const summary=await entry.innerText();assert(summary.includes('10,000')&&summary.includes('#123')&&summary.length<longFeedMessage.length,'activity is shortened without changing actor, round or amount');
   assert(await feed.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'no horizontal dragging is needed');
   const ordinary=feed.locator('.activity-line').filter({hasText:'chaopiao'});await ordinary.waitFor();const ordinaryShape=await ordinary.evaluate(el=>({height:el.clientHeight,width:el.clientWidth,font:getComputedStyle(el).fontSize,text:el.textContent}));assert(ordinaryShape.height<=17,JSON.stringify({reason:'ordinary line',size,...ordinaryShape}));
   for(const actor of await feed.locator('[data-activity-actor]').all())assert(await actor.evaluate(el=>getComputedStyle(el).textOverflow!=='ellipsis'&&el.scrollHeight<=el.clientHeight+1),'actor names are fully displayed, not ellipsized');
   for(const detail of await feed.locator('[data-activity-detail]').all()){const geometry=await detail.evaluate(el=>{const p=el.parentElement.getBoundingClientRect(),b=el.getBoundingClientRect();return {fits:b.right<=p.right+1,parent:p.width,width:b.width,right:b.right,parentRight:p.right,font:getComputedStyle(el).fontSize,text:el.textContent}});assert(geometry.fits,JSON.stringify({size,...geometry}));}
   const feedBox=await feed.boundingBox();assert(Math.abs(feedBox.y-activity.y)<2&&Math.abs(feedBox.height-activity.height)<2,'no activity header or footer wastes feed space');
   assert.equal(await p.locator('[data-live-activity] button').count(),0,'only the toolbar toggles the activity panel');
   const before=await entry.boundingBox();
   const actor='latest'+size.width+'x'+size.height+('L'.repeat(size.width===320?35:2));
   const eventMessage=language==='my'?`🎉 ${actor} ပလက်ဖောင်းသို့ ဝင်ရောက်လာပါပြီ`:`🎉 ${actor} 加入平台`;
   for(const ws of sockets)ws.send(JSON.stringify({type:'public_notification',message:eventMessage,timestamp:new Date().toISOString()}));
   const newest=feed.locator('[data-feed-entry]').filter({hasText:actor}).last();await newest.waitFor();
   await p.waitForFunction(key=>{
    const feed=document.querySelector('[data-feed-scroll]'),entry=feed.querySelector('[data-feed-entry]:last-child');if(!entry)return false;
    const box=feed.getBoundingClientRect(),last=entry.getBoundingClientRect(),stamp=`${feed.scrollHeight}:${last.height}:${feed.clientWidth}`;
    const good=feed.scrollHeight-feed.clientHeight-feed.scrollTop<3&&Math.abs(last.bottom-(box.bottom-4))<5;
    const prior=feed.__stableProbe;feed.__stableProbe={key,stamp,count:good&&prior?.key===key&&prior?.stamp===stamp?prior.count+1:0};
    return good&&feed.__stableProbe.count>=6;
   },actor);
   assert((await entry.boundingBox()).y<before.y,'existing activity moves upward automatically');
   assert(await newest.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'long names do not create horizontal scrolling');
   const fullName=newest.locator('[data-activity-actor]');assert.equal(await fullName.innerText(),actor);assert(await fullName.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1),'the complete long name fits inside its own row');
   assert(await feed.locator('[data-feed-entry]').count()<=20,'feed retains the latest twenty entries');
   if(size.width===390&&size.height===844)await p.screenshot({path:`/tmp/galone-stable-feed-${language}.png`});
   assert.equal(await frame.evaluate(e=>e.isConnected),true,'opening activity never reloads Live');
   assert.equal((await p.locator('[data-activity-close]').innerText()).trim(),'');assert.equal(await p.locator('[data-activity-close]').getAttribute('aria-pressed'),'true');
   await p.locator('[data-activity-close]').click();
   assert.equal((await p.locator('[data-activity-toggle]').innerText()).trim(),'','activity uses only an icon');assert.equal(await p.locator('[data-activity-toggle]').getAttribute('aria-pressed'),'false');
   const dock=p.locator('[data-bet-dock]');
   for(const scroll of [0,200,10000]){
    await p.locator('#main-content').evaluate((e,top)=>e.scrollTop=top,scroll);
    const box=await dock.boundingBox();assert(box.y>=0&&Math.abs(box.y+box.height-size.height)<2,'action always visible at viewport bottom');
   }
   await p.getByRole('button',{name:language==='my'?'ကျား':'虎',exact:true}).click();
   const notice=p.locator('[data-selection-notice]');await notice.waitFor();
   assert.equal(await notice.evaluate(e=>getComputedStyle(e).position),'static');
   assert.equal(await p.locator('#galone-notice-stack [data-selection-notice]').count(),0);
   if(size.width<1024&&size.height>500){
    const feedback=await p.locator('[data-selection-slot]').boundingBox(),action=await dock.boundingBox();
    assert(feedback.y>=0&&feedback.y+feedback.height<=action.y,'selection feedback is fully visible above the action without scrolling');
   }
   const liveBox=await p.locator('[data-live-region]').boundingBox(),noticeBox=await notice.boundingBox();
   assert(noticeBox.y>=liveBox.y+liveBox.height-1||noticeBox.x>=liveBox.x+liveBox.width-1,'selection never covers Live');
   assert.equal(await p.locator('[data-place-bet]').isEnabled(),true);
   assert.equal(await p.locator('[data-place-bet]').evaluate(e=>getComputedStyle(e).fontSize),'12px');
   await p.locator('[data-place-bet]').click();await p.getByRole('dialog',{name:labels.confirm_bet,exact:true}).waitFor();
   assert.equal(await dock.isVisible(),false,'dock does not obstruct confirmation');
   await p.keyboard.press('Escape');await dock.waitFor();
   await p.getByRole('button',{name:language==='my'?'ကျား':'虎',exact:true}).click();
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal overflow');
   if(size.width===390&&size.height===844)await p.screenshot({path:`/tmp/galone-balanced-portrait-${language}.png`});
   if(size.width===390){await p.locator('#main-content').evaluate(e=>e.scrollTop=0);await p.screenshot({path:`/tmp/galone-home-${language}.png`})}
  }
  await p.setViewportSize({width:390,height:844});
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const amountShape=()=>p.locator('[data-amount-row]').evaluate(el=>{const box=el.getBoundingClientRect(),input=el.querySelector('input').getBoundingClientRect();return {height:box.height,inputY:input.y-box.y,width:box.width}});
  const baseline=await amountShape();
  for(const value of ['100','999999999999','20000','1000']){await p.locator('#bet-amount').fill(value);const actual=await amountShape();assert.deepEqual(actual,baseline,JSON.stringify({reason:'amount geometry',value,baseline,actual}));}
  await p.locator('#bet-amount').fill('100');
  await p.locator('[data-amount-error] [role=alert]').waitFor();
  assert.equal(await p.locator('[data-place-bet]').isDisabled(),true);
  // A keyboard may change visualViewport without changing the layout viewport.
  await p.evaluate(()=>{
   window.__nativeViewport=window.visualViewport;
   const v=Object.assign(new EventTarget(),{height:330,width:390,offsetTop:130,offsetLeft:0});
   Object.defineProperty(window,'visualViewport',{configurable:true,value:v});window.dispatchEvent(new Event('resize'));
  });
  for(const value of ['20000','999999999999','100']){
   await p.locator('#bet-amount').fill(value);await p.locator('#bet-amount').focus();await pause(120);
   const warning=await p.locator('[data-amount-error]').boundingBox();
   const field=await p.locator('#bet-amount').boundingBox();assert(field.y>=138&&field.y+field.height<=460,'typed amount stays visible above the keyboard: '+JSON.stringify({field,warning,viewport:await p.evaluate(()=>({height:innerHeight,app:document.documentElement.style.getPropertyValue('--app-viewport-height')}))}));assert(field.y+field.height<=warning.y+1,'warning never covers the typed amount');
   assert.equal(await p.locator('#bet-amount').getAttribute('aria-invalid'),'true');
   assert.equal(await p.locator('#bet-amount').getAttribute('aria-describedby'),'bet-amount-feedback');
  }
  await p.locator('#bet-amount').focus();
  await p.evaluate(()=>{Object.assign(window.visualViewport,{height:280,offsetTop:190});window.visualViewport.dispatchEvent(new Event('scroll'));window.dispatchEvent(new Event('resize'))});await pause(80);
  const pannedWarning=await p.locator('[data-amount-error]').boundingBox();
  const pannedInput=await p.locator('#bet-amount').boundingBox();assert(pannedInput.y>=197&&pannedInput.y+pannedInput.height<=471,'viewport panning keeps the typed amount visible: '+JSON.stringify({pannedInput,pannedWarning,active:await p.evaluate(()=>document.activeElement?.id)}));assert(pannedInput.y+pannedInput.height<=pannedWarning.y+1,'panned error remains below the input');
  await p.screenshot({path:`/tmp/galone-keyboard-feedback-${language}.png`});
  await p.evaluate(()=>{Object.defineProperty(window,'visualViewport',{configurable:true,value:window.__nativeViewport});window.dispatchEvent(new Event('resize'))});
  await p.locator('#bet-amount').fill('1000');
  await p.locator('#bet-amount').blur();
  await p.locator('[data-amount-error]').waitFor({state:'detached'});
  const animals=language==='my'?['ကျား','ဆင်','ငါး','လိပ်']:['虎','象','鱼','龟'];
  for(const animal of animals.slice(0,3))await p.getByRole('button',{name:animal,exact:true}).click();
  assert((await p.locator('[data-place-bet]').innerText()).includes('3,000'),'three combinations use the total in the pinned action');
  await p.getByRole('button',{name:animals[3],exact:true}).click();
  await p.locator('[data-selection-notice]').getByText(labels.max_animals_selected,{exact:true}).waitFor();
  assert.equal(await p.locator('[data-betting-form] button[aria-pressed=true]').count(),3);
  for(const animal of animals.slice(0,3))await p.getByRole('button',{name:animal,exact:true}).click();
  assert.equal(await p.locator('[data-place-bet]').isDisabled(),true);
  await p.getByRole('button',{name:animals[0],exact:true}).click();
  await p.locator('[data-place-bet]').click();
  await p.getByRole('dialog',{name:labels.confirm_bet,exact:true}).getByRole('button',{name:labels.confirm,exact:true}).click();
  const receipt=p.locator('[data-bet-notice]');await receipt.waitFor();
  assert(fixtureBet,'placement was fulfilled by the browser fixture');
  const receiptBox=await receipt.boundingBox(),liveBounds=await p.locator('[data-live-region]').boundingBox();
  assert(receiptBox.y>=liveBounds.y+liveBounds.height,'receipt never covers Live');
  assert(receiptBox.height<=90,'receipt stays compact');
  assert((await receipt.innerText()).includes('1,000'));
  assert.equal(await receipt.locator('img').count(),0,'receipt avoids large animal thumbnails');
  await receipt.getByRole('button',{name:labels.close,exact:true}).click();
  await p.locator('[data-activity-toggle]').click();
  await p.locator('[data-lobby-tabs] button').nth(1).click();
  await p.getByRole('button',{name:labels.confirm_cancel_bet,exact:true}).click();
  await p.getByRole('dialog').getByRole('button',{name:labels.confirm_cancel,exact:true}).click();
  const cancelled=p.locator('[data-submission-notice]');await cancelled.waitFor();
  assert(fixtureCancelled,'cancellation was fulfilled by the browser fixture');
  assert.equal(await p.locator('[data-live-activity]').getAttribute('aria-hidden'),'true','successful personal cancellation closes activity');
  const cancelBox=await cancelled.boundingBox();
  assert(cancelBox.y>=liveBounds.y+liveBounds.height&&cancelBox.height<=90,'cancellation confirmation is compact and outside Live');
  await cancelled.getByRole('button',{name:labels.close,exact:true}).click();
  await p.locator('[data-lobby-tabs] button').first().click();
  await p.locator('[data-notification-bell]').click();await p.locator('[data-notification-drawer]').waitFor();
  assert.equal(await p.locator('[data-bet-dock]').isVisible(),false);
  await p.keyboard.press('Escape');await p.locator('[data-bet-dock]').waitFor();
  for(const index of [1,2,3]){await p.locator('[data-lobby-tabs] button').nth(index).click();await p.locator('[data-bet-dock]').waitFor({state:'detached'});}
  await p.locator('[data-lobby-tabs] button').nth(2).click();await p.locator('[data-history-row]').first().waitFor();
  for(const width of [320,390,768,1440]){
   await p.setViewportSize({width,height:844});await pause(60);
   for(const row of await p.locator('[data-history-row]').all())assert(await row.evaluate(el=>{
    const b=el.getBoundingClientRect();return [...el.querySelectorAll('[data-history-summary], [data-history-money], [data-history-money] *')].every(n=>{const r=n.getBoundingClientRect();return r.top>=b.top-1&&r.bottom<=b.bottom+1&&r.left>=b.left-1&&r.right<=b.right+1});
   }),'large profits, losses and currency remain inside their own history row');
  }
  await p.setViewportSize({width:320,height:844});await p.screenshot({path:`/tmp/galone-history-contained-${language}.png`});
  await p.setViewportSize({width:390,height:844});
  await p.locator('[data-lobby-tabs] button').first().click();await p.locator('[data-bet-dock]').waitFor();
  assert.equal(await frame.evaluate(e=>e.isConnected),true,'tabs preserve Live');
  holdPlayer=true;const oldFrame=frame;await p.getByRole('button',{name:labels.refresh_video,exact:true}).click();
  const cover=p.locator('[data-player-cover]');await cover.waitFor();
  const coverBox=await cover.boundingBox(),bodyBox=await p.locator('[data-live-body]').boundingBox();
  assert(Math.abs(coverBox.width-bodyBox.width)<2&&Math.abs(coverBox.height-bodyBox.height)<2,'refresh status uses the full Live area');
  const caption=cover.getByRole('status');assert(await caption.evaluate(el=>el.scrollWidth<=el.clientWidth&&el.clientHeight<=48&&parseFloat(getComputedStyle(el).fontSize)>=13),'connecting caption has sufficient width');
  await p.locator('[data-live-player]').evaluate(el=>el.contentWindow.postMessage({layoutPlay:true},'https://www.youtube.com'));
  await p.locator('[data-live-player-shell][data-player-phase=playing]').waitFor();
  assert.equal(await oldFrame.evaluate(el=>el.isConnected),false);frame=await p.locator('[data-live-player]').elementHandle();holdPlayer=false;

  await p.setViewportSize({width:320,height:568});await p.locator('#main-content').evaluate(e=>e.scrollTop=0);
  await p.locator('[data-activity-toggle]').click();
  Object.assign(drawing,{resultOne:'ကျား',resultTwo:'ဆင်',resultThree:'ငါး',betting_state:{type:'results_announced',can_bet:false,results:['ကျား','ဆင်','ငါး']}});
  for(const ws of sockets)ws.send(JSON.stringify({type:'drawing_update',data:drawing}));
  await p.locator('[data-round-results=main]').waitFor();
  assert.equal(await p.locator('[data-live-activity]').getAttribute('aria-hidden'),'true','result closes the activity immediately');
  assert.equal(await p.locator('[data-activity-close],[data-activity-toggle]').count(),0,'activity cannot squeeze the active result');
  assert.equal(await p.locator('[data-feed-results]').count(),0,'one full result presentation');
  await p.waitForFunction(()=>{const result=document.querySelector('[data-round-results=main]')?.getBoundingClientRect(),body=document.querySelector('[data-live-body]')?.getBoundingClientRect();return result&&body&&Math.abs(result.width-body.width)<2},{},{timeout:3000});
  const fullResult=await p.locator('[data-round-results=main]').boundingBox(),fullBody=await p.locator('[data-live-body]').boundingBox();
  assert(Math.abs(fullResult.width-fullBody.width)<2,JSON.stringify({reason:'result takes the full width',fullResult,fullBody}));
  assert.equal(await p.locator('[data-bet-dock]').isVisible(),false,'disabled betting dock cannot cover the result');
  await p.waitForFunction(()=>[...document.querySelectorAll('[data-result-animals] img')].length===3&&[...document.querySelectorAll('[data-result-animals] img')].every(img=>{const b=img.getBoundingClientRect();return img.complete&&b.width>12&&Math.abs(b.width-b.height)<2}));
  const personal={user_id:String(user.user_id),username:'fixture',balance:10000,has_won:true,total_won:2800,bets:{one_number:[{bet_id:901,animal:'ကျား',amount:500,won:true,win_amount:1000,multiplier:2},{bet_id:902,animal:'ကြက်',amount:700,won:false,win_amount:0,multiplier:0}],two_number:[{bet_id:903,animal1:'ဆင်',animal2:'ငါး',amount:600,won:true,win_amount:1800,multiplier:3},{bet_id:904,animal1:'ကြက်',animal2:'ပုဇွန်',amount:400,won:false,win_amount:0,multiplier:0}]}};
  const sendPersonal=()=>{for(const ws of sockets)ws.send(JSON.stringify({type:'results_with_status',drawing_id:drawing.id,results:['ကျား','ဆင်','ငါး'],user:personal}))};
  sendPersonal();await p.locator('[data-personal-outcome=won]').waitFor();
  assert((await p.locator('[data-round-stake]').innerText()).includes('2,200'));
  assert((await p.locator('[data-round-payout]').innerText()).includes('2,800'));
  assert.equal(await p.locator('[data-winning-bets]>div').count(),2);
  const outcome=await p.locator('[data-personal-outcome=won]').boundingBox(),resultPanel=await p.locator('[data-round-results=main]').boundingBox();
  assert(outcome.y>=resultPanel.y&&outcome.y+outcome.height<=resultPanel.y+resultPanel.height,'personal outcome and amounts are visible without scrolling');
  const animalRow=await p.locator('[data-result-animals]').boundingBox(),resultFooter=await p.locator('[data-round-results=main] footer').boundingBox();
  assert(animalRow.y+animalRow.height<=resultFooter.y,'all three result animals remain visible with the personal outcome');
  for(const bet of await p.locator('[data-winning-bet]').all()){
   const b=await bet.boundingBox();assert(b.y>=resultPanel.y&&b.y+b.height<=resultFooter.y,'both winning bets are visible without scrolling');
  }
  for(const size of [{width:320,height:568},{width:360,height:740},{width:390,height:844},{width:430,height:932},{width:768,height:1024},{width:844,height:390},{width:390,height:420},{width:1440,height:900}]){
   await p.setViewportSize(size);await pause(70);
   const panel=await p.locator('[data-round-results=main]').boundingBox(),footer=await p.locator('[data-round-results=main] footer').boundingBox();
   for(const selector of ['[data-personal-outcome]','[data-round-net]','[data-round-stake]','[data-round-payout]','[data-result-animals]','[data-winning-bet]'])for(const item of await p.locator(selector).all()){
    const b=await item.boundingBox();assert(b.y>=panel.y-1&&b.y+b.height<=footer.y+1&&b.x>=panel.x-1&&b.x+b.width<=panel.x+panel.width+1,JSON.stringify({reason:'complete personal result',selector,size,panel,footer,item:b}));
   }
  }
  await p.setViewportSize({width:320,height:568});
  await p.screenshot({path:`/tmp/galone-personal-outcome-${language}.png`});
  personal.total_won=1000;personal.bets.two_number[0].won=false;personal.bets.two_number[0].win_amount=0;sendPersonal();await p.locator('[data-personal-outcome=lost]').waitFor();assert((await p.locator('[data-round-net]').innerText()).includes('-1,200'),'partial winning bets can still produce a net loss');assert.equal(await p.locator('[data-winning-bet]').count(),1);
  personal.bets.two_number[0].won=true;personal.bets.two_number[0].win_amount=1800;personal.bets.one_number[1].amount=1300;personal.total_won=2800;sendPersonal();await p.locator('[data-personal-outcome=even]').waitFor();assert((await p.locator('[data-round-net]').innerText()).startsWith('0'));
  personal.bets.one_number[1].amount=700;personal.has_won=false;personal.total_won=0;personal.bets.one_number.forEach(b=>{b.won=false;b.win_amount=0});personal.bets.two_number.forEach(b=>{b.won=false;b.win_amount=0});sendPersonal();
  await p.locator('[data-personal-outcome=lost]').waitFor();
  assert((await p.locator('[data-round-stake]').innerText()).includes('2,200'));
  assert.equal(await p.locator('[data-winning-bets]').count(),0);
  personal.has_won=true;personal.total_won=16*1999999999.5;
  personal.bets={one_number:Array.from({length:16},(_,i)=>({bet_id:1001+i,animal:'ကျား',amount:999999999.75,won:true,win_amount:1999999999.5,multiplier:2})),two_number:[]};
  sendPersonal();await p.locator('[data-personal-outcome=won]').waitFor();
  const winningList=p.locator('[data-winning-bets]');
  assert.equal(await winningList.locator('[data-winning-bet]').count(),1,'repeated choices fit into one row with their full summed amounts');
  assert.equal(await winningList.locator('[data-winning-bet]').getAttribute('data-winning-count'),'16');
  const beforeSummary=await p.locator('[data-personal-outcome]').boundingBox();
  assert((await winningList.innerText()).includes('31,999,999,992'),'the whole payout is retained in the compact winning row');
  assert.deepEqual(await p.locator('[data-personal-outcome]').boundingBox(),beforeSummary);
  for(const money of await p.locator('.round-winning-money').all())assert(await money.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'large winning amounts remain in their own column');
  await p.screenshot({path:`/tmp/galone-large-result-${language}.png`});
  personal.bets={one_number:[],two_number:[]};sendPersonal();await p.locator('[data-personal-outcome=not-played]').waitFor();
  assert.equal(await p.locator('[data-round-stake]').count(),0,'spectators are never told they lost');
  await p.locator('[data-round-results=main]').waitFor({state:'hidden',timeout:15000});
  Object.assign(drawing,{id:20000002,resultOne:'none',resultTwo:'none',resultThree:'none'});
  drawing.betting_deadline_at=new Date(Date.now()-30000).toISOString();drawing.betting_state={type:'betting_closed_no_results',can_bet:false,results:[]};
  for(const ws of sockets)ws.send(JSON.stringify({type:'drawing_update',data:drawing}));
  await p.locator('[data-live-toolbar][data-live-state=closed]').waitFor();
  for(const ws of sockets)ws.send(JSON.stringify({type:'draw_started',drawing_id:drawing.id,elapsed_sec:35}));
  await p.setViewportSize({width:320,height:568});await p.locator('#main-content').evaluate(e=>e.scrollTop=0);
  await p.locator('[data-activity-toggle]').click();
  assert.equal(await p.locator('[data-place-bet]').isDisabled(),true);
  assert(await p.locator('[data-live-status]').isVisible());
  assert(await p.locator('[data-live-status]').evaluate(e=>e.scrollWidth<=e.clientWidth));
  const waitIcon=p.locator('[data-draw-wait-icon]');await waitIcon.waitFor();
  await p.emulateMedia({reducedMotion:'no-preference'});assert.equal(await waitIcon.evaluate(el=>getComputedStyle(el).animationName),'waiting-hourglass');
  const firstTransform=await waitIcon.evaluate(el=>getComputedStyle(el).transform);await pause(850);
  assert.notEqual(await waitIcon.evaluate(el=>getComputedStyle(el).transform),firstTransform,'waiting hourglass visibly animates');
  await p.emulateMedia({reducedMotion:'reduce'});assert.equal(await waitIcon.evaluate(el=>getComputedStyle(el).animationName),'none');

  const send=event=>{for(const ws of sockets)ws.send(JSON.stringify(event))};
  const resume=async()=>{
   Object.assign(drawing,{id:drawing.id+1,status:'active',operation:'continue',game_paused:false,resultOne:'none',resultTwo:'none',resultThree:'none',betting_deadline_at:new Date(Date.now()+300000).toISOString(),betting_state:{type:'betting_open',can_bet:true,results:[]}});
   send({type:'drawing_update',data:drawing});send({type:'video_status',status:'resume'});send({type:'live_display_changed',data:{mode:'youtube',live_ended:false}});
   await p.locator('[data-activity-toggle]').waitFor();assert.equal(await p.locator('[data-activity-toggle]').getAttribute('aria-expanded'),'false','returning to play keeps activity closed');
  };
  // Live notices keep the entire width and cannot be squeezed by activity.
  await p.locator('[data-activity-close]').click();
  for(const event of [{type:'video_status',status:'pause'},{type:'live_display_changed',data:{mode:'youtube',live_ended:true}},{type:'live_display_changed',data:{mode:'custom',announcement:{title:{my:'ယာယီရပ်နားထားပါသည်',ch:'暂时休息'},message:{my:'ခဏနေရင် ပြန်လာပါမယ်။',ch:'稍后回来。'}}}}]){
   await p.locator('[data-activity-toggle]').click();send(event);
   await p.locator('[data-live-notice]').waitFor();assert.equal(await p.locator('[data-live-activity]').getAttribute('aria-hidden'),'true');
   assert.equal(await p.locator('[data-activity-toggle],[data-activity-close]').count(),0);
   const notice=await p.locator('[data-live-notice]').boundingBox(),body=await p.locator('[data-live-body]').boundingBox();assert(Math.abs(notice.width-body.width)<2,'pause/stop announcement uses the full width');
   await resume();
  }
  await p.locator('[data-activity-toggle]').click();
  Object.assign(drawing,{cancel_reason:'timeout',betting_state:{type:'cancelled_refund',can_bet:false,results:[]}});send({type:'drawing_update',data:drawing});
  const standalone=p.locator('[data-live-presentation=refund] [data-refund-notice]');await standalone.waitFor();
  await standalone.getByText(labels.auto_cancel_title,{exact:true}).waitFor();
  assert.equal(await p.locator('[data-live-activity]').getAttribute('aria-hidden'),'true');
  assert(await standalone.locator('[data-refund-title]').evaluate(el=>{const b=el.getBoundingClientRect();return !!document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)?.closest('[data-refund-notice]')}),'refund notice is above player controls and loading covers');
  await resume();
  await p.locator('[data-activity-toggle]').click();
  Object.assign(drawing,{game_paused:true,betting_state:{type:'game_paused',can_bet:false,results:[]}});send({type:'drawing_update',data:drawing});
  await p.locator('[data-game-paused]').waitFor();assert.equal(await p.locator('[data-round-results]').count(),0,'a game pause is not a refund');
  await resume();await p.locator('[data-activity-toggle]').click();
  Object.assign(drawing,{resultOne:'refund',resultTwo:'refund',resultThree:'refund',cancel_reason:'manual',betting_state:{type:'cancelled_refund',can_bet:false,results:['refund','refund','refund']}});send({type:'drawing_update',data:drawing});
  await p.locator('[data-result-tone=refund]').waitFor();assert.equal(await p.locator('[data-live-activity]').getAttribute('aria-hidden'),'true');
  assert.equal(await p.locator('[data-activity-toggle],[data-activity-close]').count(),0);
  const refundBody=p.locator('[data-result-tone=refund] [data-refund-body]');await refundBody.waitFor();
  await p.waitForFunction(()=>{const e=document.querySelector('[data-result-tone=refund] [data-refund-body]');return e&&parseFloat(getComputedStyle(e).fontSize)>=12},{},{timeout:3000});
  assert(parseFloat(await refundBody.evaluate(el=>getComputedStyle(el).fontSize))>=12,'refund explanation is readable after the result layout settles');
  assert.equal(await refundBody.evaluate(el=>getComputedStyle(el).opacity),'1');
  await p.screenshot({path:`/tmp/galone-full-refund-${language}.png`});
  await resume();
  await p.screenshot({path:`/tmp/galone-home-closed-${language}.png`});
  assert.deepEqual(writes,[],'no financial writes');assert.deepEqual(errors,[]);
  console.log(`PASS ${language}: portrait Live, unsqueezed open/closed status and timer, icon activity, inline selection, pinned action while scrolling, confirmation, eight viewport sizes, landscape, short keyboard viewport, tab cleanup and notification drawer, compact auto-updating feed, centered portrait, wide loading cover, animated wait indicator, stable warnings, single-line tabs and no duplicate balances, compact placement/cancellation receipts, automatic activity closure for results/refunds/game-pause/Live notices and own cancellations, full-width complete won/lost/spectator outcomes at eight sizes and compact grouped repeated winning bets without scrolling, keyboard overlay/panning errors, single-row toolbar and activities, contained large history money, no financial writes`);
  await c.unrouteAll({behavior:'wait'});await c.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(String(e.stack).split('\n').slice(0,5).join('\n'));process.exitCode=1});
