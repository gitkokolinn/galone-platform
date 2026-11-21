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
 for(const language of ['my','ch']){
  const labels=language==='my'?my:ch;
  const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce',ignoreHTTPSErrors:!local});
  const sockets=[],writes=[],errors=[];
  const longFeedMessage=(language==='my'?'မိတ်ဆွေ အမည်ရှည်ပါသော ကစားသမား၏ လှုပ်ရှားမှုစာအပြည့်အစုံ 10,000 ကျပ် — ':'玩家完整姓名和完整游戏动态消息 10,000 缅币 — ').repeat(8)+'END';
  await c.addInitScript(({token,language,origin})=>{if(location.origin!==origin)return;localStorage.setItem('language',language);localStorage.setItem('token',token)},{token:user.token,language,origin:new URL(base).origin});
  await c.routeWebSocket(/\/ws\//,ws=>{sockets.push(ws);ws.onMessage(()=>{})});
  const drawing={id:20000001,status:'active',operation:'continue',resultOne:'none',resultTwo:'none',resultThree:'none',created_at:new Date().toISOString(),game_paused:false,tilted_video:null,betting_deadline_at:new Date(Date.now()+300000).toISOString(),betting_state:{type:'betting_open',can_bet:true,results:[]}};
  await c.route('**/*',async r=>{
   const u=new URL(r.request().url()),method=r.request().method();
   if(u.hostname==='www.youtube.com')return r.fulfill({contentType:'text/html',body:`<body style="margin:0;background:linear-gradient(#233d30,#15291e);color:white;font:12px sans-serif;display:grid;place-items:center;height:100vh"><div>9:16 LIVE<br>LOCAL FIXTURE</div><script>setInterval(()=>parent.postMessage(JSON.stringify({event:'onStateChange',info:1}),'${new URL(base).origin}'),100)</script></body>`});
   if(u.origin!==new URL(base).origin)return r.abort();
   if(!u.pathname.startsWith('/api/'))return r.continue();
   if(!['GET','HEAD','OPTIONS'].includes(method)){
    if(u.pathname==='/api/user/change-language')return r.fulfill({json:{success:true}});
    writes.push(u.pathname);return r.abort();
   }
   if(u.pathname==='/api/push/prompt')return r.fulfill({json:{should_ask:false,subscribed:false}});
   if(u.pathname==='/api/live-display')return r.fulfill({json:{mode:'youtube',live_ended:false,video_status:'resume'}});
   if(u.pathname==='/api/drawing/current')return r.fulfill({json:drawing});
   if(u.pathname==='/api/settings'){const response=await r.fetch();return r.fulfill({response,json:{...await response.json(),video:'https://www.youtube.com/embed/layout-probe',video_status:'resume',betting_status:'open'}})}
   if(u.pathname.startsWith('/api/init/')){
    const response=await r.fetch(),data=await response.json();
    Object.assign(data,{drawing,private_notifications:[],bonuses:[],unclaimed_bonus_count:0,drawing_history:[],public_notifications:[{message:longFeedMessage,timestamp:new Date().toISOString()}]});
    Object.assign(data.user,{balance:10000,verified_recharge_amount:5000,is_frozen:false});
    if(data.settings)Object.assign(data.settings,{video:'https://www.youtube.com/embed/layout-probe',video_status:'resume',betting_status:'open'});
    return r.fulfill({response,json:data});
   }
   return r.continue();
  });
  const p=await c.newPage();p.setDefaultTimeout(16000);p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base+'/');await p.locator('[data-live-player-shell][data-player-phase=playing]').waitFor();
  const frame=await p.locator('[data-live-player]').elementHandle();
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

   await p.locator('[data-activity-toggle]').click();
   await p.waitForFunction(()=>{const shell=document.querySelector('[data-live-player-shell]')?.getBoundingClientRect();return shell&&shell.width>30&&shell.height>50&&Math.abs(shell.width/shell.height-9/16)<0.002},{},{timeout:2000});
   await pause(60);
   assert.equal(await p.locator('[data-activity-toggle]').count(),0);
   const toolbar=await p.locator('[data-live-toolbar]').boundingBox(),region=await p.locator('[data-live-region]').boundingBox();
   assert(Math.abs(toolbar.width-region.width)<2,'activity must not squeeze the status line');
   assert(toolbar.height<=60,'short round/status labels retain a compact toolbar');
   const geometry=await p.locator('[data-live-toolbar]').evaluate(e=>({width:e.clientWidth,scroll:e.scrollWidth,children:[...e.children].map(n=>({width:n.clientWidth,scroll:n.scrollWidth}))}));
   assert(geometry.scroll<=geometry.width+1,JSON.stringify(geometry));
   assert(geometry.children.every(n=>n.scroll<=n.width+1),'no clipped status or round text');
   for(const selector of ['[data-live-player-shell]','[data-live-status]','[data-live-round]'])assert(await p.locator(selector).isVisible());
   const shell=await p.locator('[data-live-player-shell]').boundingBox(),surface=await p.locator('.user-live-video-surface').boundingBox();
   assert(Math.abs(shell.width/shell.height-9/16)<0.01,JSON.stringify({reason:'complete portrait player',size,shell,surface}));
   assert(shell.width<=surface.width+1&&shell.height<=surface.height+1,JSON.stringify({size,shell,surface}));
   const activity=await p.locator('[data-live-activity]').boundingBox();
   assert(activity.width>=region.width*0.4-2,'open feed reclaims at least 40% of the Live region');
   assert(Math.abs(shell.width-surface.width)<2,'no unused side gaps beside the portrait when the feed is open');
   const live=await p.locator('[data-live-indicator]').boundingBox(),viewers=await p.locator('[data-live-viewers]').boundingBox();
   assert(live.y+live.height<=viewers.y+1,'live label and viewer count are stacked vertically');
   const tools=p.locator('[data-live-tools] button');
   const refresh=await tools.first().boundingBox(),fullscreen=await tools.last().boundingBox();
   assert(refresh.y+refresh.height<=fullscreen.y+1&&Math.abs(refresh.x-fullscreen.x)<1,'refresh and fullscreen are stacked vertically');
   const rail=await p.locator('[data-live-rail]').boundingBox();
   assert(rail.x+rail.width<=shell.x+1,'vertical controls never cover the video');
   assert(viewers.y+viewers.height<=refresh.y+1,'all four items fit without overlapping');
   const feed=p.locator('[data-feed-scroll]'),entry=feed.locator('[data-feed-entry] p').filter({hasText:longFeedMessage});
   await entry.waitFor();assert.equal(await entry.innerText(),longFeedMessage,'the full message is retained');
   const lines=await entry.evaluate(el=>{const range=document.createRange();range.selectNodeContents(el);return new Set([...range.getClientRects()].map(r=>Math.round(r.y))).size});
   assert.equal(lines,1,'long Myanmar and Chinese feed messages remain on one line');
   assert.equal(await entry.evaluate(el=>getComputedStyle(el).whiteSpace),'nowrap');
   await feed.evaluate(el=>el.scrollLeft=el.scrollWidth);
   const reachable=await entry.evaluate(el=>{const range=document.createRange(),text=el.firstChild;range.setStart(text,text.length-3);range.setEnd(text,text.length);const last=range.getBoundingClientRect(),viewport=el.closest('[data-feed-scroll]').getBoundingClientRect();return last.x>=viewport.x-1&&last.right<=viewport.right+1});
   assert(reachable,'the end of a long message is reachable by horizontal scrolling');
   await feed.evaluate(el=>el.scrollLeft=0);
   if(size.width===390&&size.height===844)await p.screenshot({path:`/tmp/galone-wide-feed-${language}.png`});
   assert.equal(await frame.evaluate(e=>e.isConnected),true,'opening activity never reloads Live');
   assert.equal((await p.locator('[data-activity-close]').boundingBox()).width,44);
   await p.locator('[data-activity-close]').click();
   assert.equal((await p.locator('[data-activity-toggle]').innerText()).trim(),'','activity uses an accessible icon, without the long caption');
   const dock=p.locator('[data-bet-dock]');
   for(const scroll of [0,200,10000]){
    await p.locator('#main-content').evaluate((e,top)=>e.scrollTop=top,scroll);
    const box=await dock.boundingBox();assert(box.y>=0&&Math.abs(box.y+box.height-size.height)<2,'action always visible at viewport bottom');
   }
   await p.getByRole('button',{name:language==='my'?'ကျား':'虎',exact:true}).click();
   const notice=p.locator('[data-selection-notice]');await notice.waitFor();
   assert.equal(await notice.evaluate(e=>getComputedStyle(e).position),'static');
   assert.equal(await p.locator('#galone-notice-stack [data-selection-notice]').count(),0);
   const liveBox=await p.locator('[data-live-region]').boundingBox(),noticeBox=await notice.boundingBox();
   assert(noticeBox.y>=liveBox.y+liveBox.height-1||noticeBox.x>=liveBox.x+liveBox.width-1,'selection never covers Live');
   assert.equal(await p.locator('[data-place-bet]').isEnabled(),true);
   assert.equal(await p.locator('[data-place-bet]').evaluate(e=>getComputedStyle(e).fontSize),'12px');
   await p.locator('[data-place-bet]').click();await p.getByRole('dialog',{name:labels.confirm_bet,exact:true}).waitFor();
   assert.equal(await dock.isVisible(),false,'dock does not obstruct confirmation');
   await p.keyboard.press('Escape');await dock.waitFor();
   await p.getByRole('button',{name:language==='my'?'ကျား':'虎',exact:true}).click();
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal overflow');
   if(size.width===390){await p.locator('#main-content').evaluate(e=>e.scrollTop=0);await p.screenshot({path:`/tmp/galone-home-${language}.png`})}
  }
  await p.setViewportSize({width:390,height:844});
  await p.locator('#bet-amount').fill('100');
  await p.locator('[data-amount-heading] [role=alert]').waitFor();
  assert.equal(await p.locator('[data-place-bet]').isDisabled(),true);
  await p.locator('#bet-amount').fill('1000');
  await p.locator('#bet-amount').blur();
  const animals=language==='my'?['ကျား','ဆင်','ငါး','လိပ်']:['虎','象','鱼','龟'];
  for(const animal of animals.slice(0,3))await p.getByRole('button',{name:animal,exact:true}).click();
  assert((await p.locator('[data-place-bet]').innerText()).includes('3,000'),'three combinations use the total in the pinned action');
  await p.getByRole('button',{name:animals[3],exact:true}).click();
  await p.locator('[data-selection-notice]').getByText(labels.max_animals_selected,{exact:true}).waitFor();
  assert.equal(await p.locator('[data-betting-form] button[aria-pressed=true]').count(),3);
  for(const animal of animals.slice(0,3))await p.getByRole('button',{name:animal,exact:true}).click();
  assert.equal(await p.locator('[data-place-bet]').isDisabled(),true);
  await p.locator('[data-notification-bell]').click();await p.locator('[data-notification-drawer]').waitFor();
  assert.equal(await p.locator('[data-bet-dock]').isVisible(),false);
  await p.keyboard.press('Escape');await p.locator('[data-bet-dock]').waitFor();
  for(const index of [1,2,3]){await p.locator('[data-lobby-tabs] button').nth(index).click();await p.locator('[data-bet-dock]').waitFor({state:'detached'});}
  await p.locator('[data-lobby-tabs] button').first().click();await p.locator('[data-bet-dock]').waitFor();
  assert.equal(await frame.evaluate(e=>e.isConnected),true,'tabs preserve Live');
  await p.setViewportSize({width:320,height:568});await p.locator('#main-content').evaluate(e=>e.scrollTop=0);
  await p.locator('[data-activity-toggle]').click();
  Object.assign(drawing,{resultOne:'ကျား',resultTwo:'ဆင်',resultThree:'ငါး',betting_state:{type:'results_announced',can_bet:false,results:['ကျား','ဆင်','ငါး']}});
  for(const ws of sockets)ws.send(JSON.stringify({type:'drawing_update',data:drawing}));
  await p.locator('[data-feed-results]').waitFor();
  await p.waitForFunction(()=>[...document.querySelectorAll('[data-result-animals] img')].length===3&&[...document.querySelectorAll('[data-result-animals] img')].every(img=>{const b=img.getBoundingClientRect();return img.complete&&b.width>12&&Math.abs(b.width-b.height)<2}));
  assert(await p.locator('[data-result-animals]').evaluate(el=>el.scrollWidth<=el.clientWidth),'main result cards fit the narrower portrait column');
  const feedImages=await p.locator('[data-feed-results]').evaluate(e=>({width:e.clientWidth,scroll:e.scrollWidth,children:[...e.children].map(n=>n.getBoundingClientRect().width)}));
  assert(feedImages.scroll<=feedImages.width,'all three result images fit inside the narrow activity feed');
  assert(feedImages.children.every(width=>width>12),'result images remain visible');
  assert.equal(await p.locator('[data-activity-close]').isVisible(),true);
  await p.locator('[data-activity-close]').click();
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
  await p.screenshot({path:`/tmp/galone-home-closed-${language}.png`});
  assert.deepEqual(writes,[],'no financial writes');assert.deepEqual(errors,[]);
  console.log(`PASS ${language}: portrait Live, unsqueezed open/closed status and timer, icon activity, inline selection, pinned action while scrolling, confirmation, eight viewport sizes, landscape, short keyboard viewport, tab cleanup and notification drawer, wide single-line scrollable feed, vertical controls, compact adjacent controls and no duplicate balances, no financial writes`);
  await c.unrouteAll({behavior:'wait'});await c.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(String(e.stack).split('\n').slice(0,5).join('\n'));process.exitCode=1});
