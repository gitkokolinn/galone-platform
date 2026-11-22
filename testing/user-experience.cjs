const{chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..'),my=require('../user/src/locales/my.json'),ch=require('../user/src/locales/ch.json');
const base=process.env.USER_UX_BASE||'http://127.0.0.1:4192',origin=new URL(base).origin;
assert(['127.0.0.1','localhost'].includes(new URL(base).hostname),'Dummy action tests are localhost only');
async function api(url,body){const r=await fetch('http://127.0.0.1:4000'+url,{method:body?'POST':'GET',headers:{'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});assert.equal(r.status,200,url);return r.json()}
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
(async()=>{
 const health=await api('/health');assert.equal(health.mode,'local-testing');assert.equal(health.real_money,false);
 const suffix=String(Date.now()).slice(-9),user=await api('/api/auth/register',{username:'uxphase'+suffix,phone:'096'+suffix,password:'UxBrowser#2026',language:'my'});
 fs.writeFileSync('/tmp/galone-phase2-session.json',JSON.stringify(user),{mode:0o600});
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
 const result=[],allErrors=[];
 function createModel(){return{balance:12000,commission:2000,longName:'玩家 မြန်မာ '+('အကောင့်🙂'.repeat(8)),profileFailed:false,clipboardFailed:false,pushStored:false,sendFails:false,cancelFails:false,loadBetsFails:false,deposit:[],withdraw:[],walletRefreshFailed:false,requests:[],messages:[{id:1,author_role:'staff',body:'မင်္ဂလာပါ။ 您好。',created_at:'2026-11-16T17:20:00Z'},{id:2,author_role:'staff',body:'ဒုတိယနေ့ စာ။ 新的一天。',created_at:'2026-11-16T18:10:00Z'}],staffRead:0,staffOnline:true,hasOlder:true,pendingBet:true,chatWrites:[],readWrites:[],claims:0,frameLoads:0}}
 async function context(member=true,touch=true){
  const model=createModel(),c=await browser.newContext({viewport:{width:390,height:844},isMobile:touch,hasTouch:touch,timezoneId:'America/Los_Angeles',serviceWorkers:'block',reducedMotion:'reduce'}),errors=[];
  await c.addInitScript(({origin,token})=>{
   if(location.origin!==origin)return;
   if(!sessionStorage.getItem('ux-seeded')){sessionStorage.setItem('ux-seeded','1');localStorage.setItem('language','my');if(token)localStorage.setItem('token',token)}
   window.__clipboard=[];window.__clipboardFailed=false;
   Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{if(window.__clipboardFailed)throw new DOMException('fixture denial','NotAllowedError');window.__clipboard.push(value)}}});
   const subscription={endpoint:'https://push.example.test/current-device',toJSON:()=>({endpoint:'https://push.example.test/current-device',keys:{auth:'test-only',p256dh:'test-only'}})};
   const registration={pushManager:{getSubscription:async()=>subscription,subscribe:async()=>subscription}};
   if(navigator.serviceWorker){navigator.serviceWorker.register=async()=>registration;navigator.serviceWorker.getRegistration=async()=>registration;Object.defineProperty(navigator.serviceWorker,'ready',{configurable:true,get:()=>Promise.resolve(registration)})}
   if(window.Notification){Object.defineProperty(Notification,'permission',{configurable:true,get:()=> 'granted'});Notification.requestPermission=async()=> 'granted'}
  },{origin,token:member?user.token:null});
  const drawing=data=>Object.assign(data,{id:90000001,status:'active',operation:'continue',resultOne:'none',resultTwo:'none',resultThree:'none',ended_at:null,closed_at:null,game_paused:false,tilted_video:null,betting_deadline_at:new Date(Date.now()+300000).toISOString(),betting_state:{type:'betting_open',can_bet:true,results:[],message:'',icon:''}});
  const settings=data=>Object.assign(data,{video_status:'playing',video:'https://www.youtube.com/embed/UXPLAYER01A',betting_status:'open'});
  const eligibility=()=>({canWithdraw:true,minRechargeHistoryMet:true,wageringRequirementMet:true,totalWagered:5000,lastRechargeAmount:5000,requiredWagering:5000,wageringProgress:100,reasons:[],message:{my:'အချက်အလက်ကို စစ်ဆေးနိုင်ပါတယ်။',ch:'请核对信息。'},turnover:{done:2500,required:5000,remaining:2500,met:false},paymentOpen:true,hasPendingWithdraw:model.withdraw.some(x=>x.status==='pending'),hasUnsettledBet:false,withdrawableAmount:model.balance,heldAmount:0});
  const snapshot=(older=false)=>({conversation:{id:77,status:'open',user_read_id:0,staff_read_id:model.staffRead},messages:older?[{id:0,author_role:'staff',body:'အရင်နေ့စာ။ 更早的消息。',created_at:'2026-11-15T12:00:00Z'}]:model.messages,staff_online:model.staffOnline,has_older:older?false:model.hasOlder,has_newer:false,next_before:older?null:1});
  await c.route('**/api/**',async route=>{try{
   const request=route.request(),url=new URL(request.url()),p=url.pathname,method=request.method();
   const json=(data,status=200)=>route.fulfill({status,json:data});
   if(method==='POST'&&p.includes('change-language'))return json({success:true});
   if(p==='/api/push/prompt')return json({should_ask:false,subscribed:false});
   if(p==='/api/push/public-key')return json({enabled:true,public_key:Buffer.alloc(65,1).toString('base64url')});
   if(p.startsWith('/api/push/subscription-status/')){assert.equal(url.searchParams.get('endpoint_hash'),createHash('sha256').update('https://push.example.test/current-device').digest('hex'));return json({subscribed:model.pushStored})}
   if(p==='/api/push/subscribe'&&method==='POST'){model.requests.push({p,body:request.postDataJSON()});model.pushStored=true;return json({success:true})}
   if(p==='/api/payment/status')return json({open:true,mode:'open',message:{my:'ဝန်ဆောင်မှု ဖွင့်ထားပါတယ်။',ch:'服务已开放。'},timezone:'Asia/Yangon',server_time:new Date().toISOString()});
   if(p==='/api/live-display')return json({mode:'live',status:'playing'});
   if(p==='/api/support/chat/unread')return json({unread_count:0});
   if(p==='/api/support/chat'&&method==='GET')return json(snapshot(url.searchParams.has('before')));
   if(p==='/api/support/chat/read'&&method==='POST'){model.readWrites.push(request.postDataJSON());return json({success:true})}
   if(p==='/api/support/chat/messages'&&method==='POST'){
    const body=request.postDataJSON();model.chatWrites.push(body);let msg=model.messages.find(m=>m.client_id===body.client_id);
    if(!msg){msg={id:20,author_role:'user',body:body.text,client_id:body.client_id,created_at:new Date().toISOString()};model.messages.push(msg)}
    await pause(200);return model.sendFails?json({detail:'fixture outage'},503):json({message:msg,conversation_id:77});
   }
   if(p==='/api/drawing/current-bets')return model.loadBetsFails?json({detail:'fixture outage'},503):json({drawing_id:90000001,bets:{one:model.pendingBet?[{id:90,result:'ကျား',amount:500,commission:0,status:'pending',created_at:new Date().toISOString()}]:[],two:[]}});
   if(p==='/api/drawing/bet-betted-history')return json({rounds:[]});
   if(p==='/api/bet/clear'&&method==='POST'){
    model.requests.push({p,body:request.postDataJSON()});await pause(200);if(model.cancelFails)return json({detail:'fixture outage'},503);model.pendingBet=false;model.balance+=500;return json({success:true});
   }
   if(p.startsWith('/api/withdraw/eligibility/'))return json(eligibility());
   if(p==='/api/recharge/recipient')return json({id:1,method:url.searchParams.get('method')||'kpay',name:'UX Receiver',phone:'09012345678',token:'fake-recipient-token',expires_at:new Date(Date.now()+3600000).toISOString()});
   if(p.startsWith('/api/recharge/pending/'))return json({pending_recharges:model.deposit.filter(x=>x.status==='pending')});
   if(p.startsWith('/api/recharge/history/')&&model.walletRefreshFailed)return json({detail:'fixture outage'},503);
   if(p.startsWith('/api/recharge/history/'))return json({history:model.deposit,count:model.deposit.length});
   if(p.startsWith('/api/withdraw/history/'))return json({history:model.withdraw,count:model.withdraw.length});
   if(p.startsWith('/api/withdraw/pending/')||p.startsWith('/api/withdraw/pendings/'))return json({pending_withdrawals:model.withdraw.filter(x=>x.status==='pending')});
   if(p==='/api/recharge'&&method==='POST'){
    const body=request.postDataJSON();model.requests.push({p,body});model.deposit=[{id:201,amount:Number(body.amount),method:body.method,acc_name:body.acc_name,acc_number:body.acc_number,transaction_number:body.transaction_number,status:'pending',created_at:new Date().toISOString()}];await pause(200);return json({recharge_id:201,message:'SERVER ACK SHOULD NOT LEAK'});
   }
   if(p==='/api/withdraw'&&method==='POST'){
    const body=request.postDataJSON();model.requests.push({p,body});model.withdraw=[{id:301,amount:Number(body.amount),method:body.method,acc_name:body.acc_name,acc_number:body.acc_number,status:'pending',created_at:new Date().toISOString()}];model.balance-=Number(body.amount);await pause(200);return json({withdraw_id:301,held_amount:Number(body.amount),message:'SERVER ACK SHOULD NOT LEAK'});
   }
   if(!['GET','HEAD','OPTIONS'].includes(method)){model.requests.push({unexpected:true,p,method});return route.abort()}
   if(p===`/api/user/profile/${user.user_id}`){if(model.profileFailed)return json({detail:'fixture outage'},503);const response=await route.fetch(),data=await response.json();Object.assign(data,{username:model.longName,balance:model.balance,commission_balance:model.commission});return route.fulfill({response,json:data})}
   if(p.startsWith('/api/init/')){const response=await route.fetch(),data=await response.json();data.drawing=drawing(data.drawing||{});if(data.settings)settings(data.settings);Object.assign(data.user,{balance:model.balance,commission_balance:model.commission,verified_recharge_amount:5000});data.pending_recharges=model.deposit.filter(x=>x.status==='pending');data.recharge_history=model.deposit;data.pending_withdrawals=model.withdraw.filter(x=>x.status==='pending');data.withdraw_history=model.withdraw;return route.fulfill({response,json:data})}
   if(p===`/api/user/${user.user_id}`){const response=await route.fetch(),data=await response.json();return route.fulfill({response,json:{...data,balance:model.balance,commission_balance:model.commission,verified_recharge_amount:5000}})}
   if(p==='/api/settings'||p==='/api/drawing/current'){const response=await route.fetch(),data=await response.json();return route.fulfill({response,json:p==='/api/settings'?settings(data):drawing(data)})}
   return route.continue();
  }catch(error){console.error('Fixture route failed:',new URL(route.request().url()).pathname,error.message);await route.abort().catch(()=>{})}});
  await c.route('https://www.youtube.com/embed/**',async route=>{
   model.frameLoads++;const html=`<!doctype html><html><body style="margin:0;background:#123c2d;color:white">LOCAL LIVE FIXTURE<script>
    let allowPlay=false,state=-1;const origin=${JSON.stringify(origin)};
    const send=(event,info)=>parent.postMessage(JSON.stringify({event,info}),origin);
    addEventListener('message',event=>{let data=event.data;try{if(typeof data==='string')data=JSON.parse(data)}catch{return}
      if(data?.fixture){if(data.fixture.nonLive) setInterval(()=>send('infoDelivery',{playerState:1,videoData:{video_id:'UXPLAYER01A',isLive:false}}),400);if(data.fixture.allowPlay!==undefined)allowPlay=data.fixture.allowPlay;if(data.fixture.event){if(data.fixture.event==='onStateChange')state=data.fixture.info;send(data.fixture.event,data.fixture.info)}return}
      if(data?.event==='listening')send('onReady',{});
      if(data?.event==='command'&&data.func==='playVideo'&&allowPlay){state=1;send('onStateChange',1);send('infoDelivery',{playerState:1,videoData:{video_id:'UXPLAYER01A',isLive:true}})}
    });
    </script></body></html>`;return route.fulfill({contentType:'text/html',body:html});
  });
  await c.routeWebSocket('**/ws/**',ws=>ws.onMessage(()=>{}));
  const page=await c.newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));
  const overflow=async label=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),label);
  const language=async value=>page.evaluate(value=>{localStorage.setItem('language',value);window.dispatchEvent(new Event('galone:language'))},value);
  const emit=async value=>page.locator('[data-live-player]').evaluate((frame,value)=>frame.contentWindow.postMessage({fixture:value},'https://www.youtube.com'),value);
  async function close(){await c.unrouteAll({behavior:'wait'});await c.close();allErrors.push(...errors);assert.deepEqual(errors,[]);assert(!model.requests.some(x=>x.unexpected),'unexpected write');assert.equal(model.claims,0)}
  return{page,c,model,errors,overflow,language,emit,close};
 }
 try{
  // Autoplay recovery never requires a start click. All YouTube
  // documents below are fulfilled locally, including their trusted messages.
  for(const member of [false,true]){
   console.log('TEST Live mode:',member?'member':'guest');const h=await context(member),{page:p,model,emit}=h;
   await p.goto(base+(member?'/':'/preview'));await p.locator('[data-live-player][src*="UXPLAYER01A"]').waitFor({state:'attached'});
   const surface=p.locator('.user-live-video-surface'),shell=p.locator('[data-live-player-shell]');
   if(member){await p.locator('[data-activity-toggle]').click();await p.waitForFunction(()=>{const cover=document.querySelector('[data-player-cover]')?.getBoundingClientRect(),body=document.querySelector('[data-live-body]')?.getBoundingClientRect();return cover&&body&&Math.abs(cover.width-body.width)<2},{},{timeout:2000});await p.locator('[data-activity-close]').click();}
   for(const size of [{width:320,height:568},{width:390,height:844},{width:768,height:1024},{width:1440,height:900}]){
    await p.setViewportSize(size);await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));await h.overflow('live '+JSON.stringify(size));
    const viewport=await surface.boundingBox(),box=await shell.boundingBox(),cover=await p.locator('[data-player-cover]').boundingBox(),body=await p.locator('[data-live-body]').boundingBox();
    assert(viewport&&box&&cover);assert(Math.abs(box.width/box.height-9/16)<0.01&&box.width<=viewport.width+1&&box.height<=viewport.height+1,'complete portrait player fits the surface');assert(Math.abs(cover.width-body.width)<2&&Math.abs(cover.height-body.height)<2,'cover fills the complete Live area');assert((await p.locator('.game-live-region').first().boundingBox()).height>=199,'compact Live retains a usable viewport');assert.equal(await p.locator('[data-live-player]').isVisible(),true,'opaque cover hides a browser-visible embed');assert(parseFloat(await p.locator('[data-player-cover] p').first().evaluate(e=>getComputedStyle(e).fontSize))>=14);
   }
   await p.setViewportSize({width:390,height:844});
   await p.evaluate(()=>dispatchEvent(new MessageEvent('message',{origin:'https://www.youtube.com',source:window,data:JSON.stringify({event:'onStateChange',info:1})})));
   assert.notEqual(await shell.getAttribute('data-player-phase'),'playing','spoofed source cannot reveal a video');
   await emit({event:'onAutoplayBlocked'});await emit({allowPlay:true});assert.equal(await p.getByRole('button',{name:my.player_start,exact:true}).count(),0);await p.locator('[data-player-phase=playing]').waitFor();await p.locator('[data-live-player]').waitFor({state:'visible'});
   await emit({allowPlay:false});await pause(400);await emit({event:'onStateChange',info:3});await p.waitForFunction(()=>document.querySelector('[data-player-phase=buffering]')&&getComputedStyle(document.querySelector('[data-live-player]')).visibility==='visible'&&document.querySelector('[data-player-cover]'));await emit({event:'onStateChange',info:1});await p.locator('[data-player-phase=playing]').waitFor();
   const old=await p.locator('[data-live-player]').elementHandle(),loads=model.frameLoads;await p.getByRole('button',{name:my.refresh_video,exact:true}).click();await p.locator('[data-player-cover]').waitFor();await p.waitForFunction(()=>!!document.querySelector('[data-live-player]'));assert.equal(await old.evaluate(e=>e.isConnected),false);assert.equal(await p.locator('[data-live-player]').isVisible(),true,'opaque cover hides a browser-visible embed');await p.waitForTimeout(100);assert(model.frameLoads>loads);
   await p.getByRole('button',{name:my.fullscreen,exact:true}).click();await p.waitForFunction(()=>!!document.fullscreenElement);await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));const full=await p.locator('[data-live-body]').boundingBox(),overlay=await p.locator('[data-player-cover]').boundingBox();assert(Math.abs(full.width-overlay.width)<2&&Math.abs(full.height-overlay.height)<2,JSON.stringify({full,overlay}));await p.getByRole('button',{name:my.exit_fullscreen,exact:true}).click();await p.waitForFunction(()=>!document.fullscreenElement);
   await emit({allowPlay:true,event:'onStateChange',info:1});await p.locator('[data-player-phase=playing]').waitFor();
   await emit({nonLive:true});await p.locator('[data-live-auto-stopped=not_live]').waitFor();assert.equal(await p.locator('[data-live-player]').count(),0);
   await h.close();result.push((member?'member':'guest')+' Live full cover, four sizes, automatic playback, buffering, refresh removes old frame, fullscreen and live-only stop');
  }
  console.log('PASS Live viewport, refresh, controls and safety in guest/member modes');
  if(process.env.USER_UX_LIVE_ONLY==='true')return;

  const h=await context(true),{page:p,model}=h;
  await p.goto(base+'/profile');await p.locator('[data-account-page]').waitFor();await p.getByRole('heading',{name:model.longName,exact:true}).waitFor();
  for(const width of [320,390,768,1440]){await p.setViewportSize({width,height:900});await h.overflow('profile '+width)}await p.setViewportSize({width:390,height:844});
  await p.getByRole('button',{name:my.account_copy_id,exact:true}).click();await p.getByText(my.account_id_copied,{exact:true}).waitFor();assert.equal(await p.evaluate(()=>window.__clipboard.at(-1)),String(user.user_id));await p.locator('[data-submission-notice]').getByRole('button',{name:my.close,exact:true}).click();
  await p.evaluate(()=>window.__clipboardFailed=true);await p.getByRole('button',{name:my.account_copy_invite,exact:true}).click();await p.getByText(my.account_copy_failed,{exact:true}).waitFor();assert(await p.getByText(base+'/preview?invite='+user.user_id,{exact:true}).isVisible());await p.locator('[data-submission-notice]').getByRole('button',{name:my.close,exact:true}).click();await p.evaluate(()=>window.__clipboardFailed=false);
  model.profileFailed=true;await p.getByRole('button',{name:my.refresh,exact:true}).click();await p.getByText(my.account_refresh_failed,{exact:true}).waitFor();assert(await p.getByRole('heading',{name:model.longName,exact:true}).isVisible());model.profileFailed=false;model.balance=98765432101234;await p.getByRole('button',{name:my.refresh,exact:true}).click();await p.getByText(model.balance.toLocaleString(),{exact:true}).first().waitFor();await h.overflow('large balance');
  assert.equal(await p.getByRole('button',{name:my.account_push_enable,exact:true}).isDisabled(),false,'a cached permission is not delivery confirmation');await p.getByRole('button',{name:my.account_push_enable,exact:true}).click();await p.getByRole('button',{name:my.account_push_enabled,exact:true}).waitFor();assert(model.pushStored);assert.equal(model.requests.filter(x=>x.p==='/api/push/subscribe').length,1);
  await p.locator('[data-submission-notice]').getByRole('button',{name:my.close,exact:true}).click();await p.locator('[data-account-rewards]').click();await p.locator('[data-notification-drawer]').waitFor();await p.locator('[data-notification-tabs]').getByRole('button',{name:new RegExp(my.bonuses_tab)}).waitFor();assert.equal(model.claims,0);await p.keyboard.press('Escape');
  await h.language('ch');await p.getByRole('heading',{name:ch.profile,exact:true}).waitFor();await p.getByRole('button',{name:ch.account_copy_id,exact:true}).waitFor();await h.overflow('Chinese profile');await p.screenshot({path:root+'/testing-results/user-ux-profile.png'});await h.language('my');
  console.log('PASS account data, huge multilingual values, clipboard success/denial, stale-data recovery, scoped push state and reward destination');

  await p.goto(base+'/customer-service');await p.getByRole('heading',{name:my.support_chat_title,exact:true}).waitFor();await p.locator('[data-chat-message="2"]').waitFor();assert.equal(await p.locator('.support-date').count(),2,'MMT midnight does not use the device time zone');
  const input=p.locator('#support-message-input');await input.fill('你好 မေးခွန်း');await input.press('Enter');assert((await input.inputValue()).endsWith('\n'));assert.equal(model.chatWrites.length,0,'mobile Enter is a newline');
  model.sendFails=true;await p.getByRole('button',{name:my.support_send,exact:true}).evaluate(e=>{e.click();e.click()});await p.getByText(my.support_send_failed,{exact:true}).waitFor();assert.equal(model.chatWrites.length,1);assert((await input.inputValue()).includes('你好'));
  model.sendFails=false;await p.getByRole('button',{name:my.support_send,exact:true}).click();await p.getByText(my.support_sent_confirmation,{exact:true}).waitFor();assert.equal(model.chatWrites.length,2);assert.equal(model.chatWrites[0].client_id,model.chatWrites[1].client_id);assert.equal(await p.locator('[data-chat-message="20"]').count(),1);assert.equal(await input.inputValue(),'');await p.locator('[data-chat-message="20"]').getByText(my.support_sent,{exact:true}).waitFor();
  model.staffRead=20;await p.evaluate(()=>dispatchEvent(new Event('galone:support-changed')));await p.locator('[data-chat-message="20"]').getByText(my.support_read,{exact:true}).waitFor();
  await input.fill(('စာသား 文字\n').repeat(12));for(const height of [320,240]){await p.setViewportSize({width:390,height});await input.focus();await p.evaluate(()=>dispatchEvent(new Event('resize')));await pause(150);const box=await input.boundingBox(),send=await p.getByRole('button',{name:my.support_send,exact:true}).boundingBox();assert(box&&send);assert(box.y>=0&&box.y+box.height<=height+1,'textarea within keyboard viewport');assert(send.y+send.height<=height+1,'send within keyboard viewport');await h.overflow('chat keyboard '+height);if(height===240)await p.screenshot({path:root+'/testing-results/user-ux-chat-keyboard.png'})}
  await p.locator('.support-keyboard-dismiss').click();assert.notEqual(await p.locator('body').getAttribute('data-support-keyboard'),'true');await p.setViewportSize({width:390,height:844});await input.fill('');
  await h.language('ch');await p.getByRole('heading',{name:ch.support_chat_title,exact:true}).waitFor();await p.getByPlaceholder(ch.support_message_placeholder,{exact:true}).waitFor();await h.overflow('Chinese support');await h.language('my');
  console.log('PASS chat MMT dates, mobile newline, uncertain send retains draft, same-ID retry, actual receipts, short keyboard viewports and Chinese');

  await p.goto(base+'/');await p.locator('[data-lobby-tabs]').getByRole('button',{name:my.my_bets_tab,exact:true}).click();const cancel=p.getByRole('button',{name:my.confirm_cancel_bet,exact:true});await cancel.waitFor();await cancel.click();await p.getByRole('dialog',{name:my.confirm_cancel_bet,exact:true}).waitFor();await p.keyboard.press('Escape');assert.equal(model.requests.filter(x=>x.p==='/api/bet/clear').length,0);
  await cancel.click();model.cancelFails=true;await p.getByRole('dialog').getByRole('button',{name:my.confirm_cancel,exact:true}).click();await p.getByText(my.bets_cancel_uncertain,{exact:true}).waitFor();assert(await cancel.isVisible());await p.locator('[data-submission-notice]').getByRole('button',{name:my.close,exact:true}).click();
  model.cancelFails=false;await cancel.click();await p.getByRole('dialog').getByRole('button',{name:my.confirm_cancel,exact:true}).evaluate(e=>{e.click();e.click()});await p.getByText(my.bets_cancelled_notice,{exact:true}).waitFor();assert.equal(model.requests.filter(x=>x.p==='/api/bet/clear').length,2);assert.equal(model.pendingBet,false);await p.locator('[data-submission-notice]').getByRole('button',{name:my.close,exact:true}).click();
  model.loadBetsFails=true;await p.locator('[data-my-bets]').getByRole('button',{name:my.refresh,exact:true}).first().click();await p.getByRole('alert').filter({hasText:my.bets_refresh_failed}).waitFor();model.loadBetsFails=false;
  console.log('PASS cancellation dialog, Escape, single submit, acknowledged error/success and list retry');

  model.balance=12000;await p.goto(base+'/recharge');await p.getByText('UX Receiver',{exact:true}).waitFor();await p.locator('#recharge-accountHolderName').fill('UX Payer');await p.locator('#recharge-phoneNumber').fill('09012345678');await p.locator('#recharge-transactionId').evaluate(e=>{const clipboardData=new DataTransfer();clipboardData.setData('text','123456789');e.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData}))});assert.equal(await p.locator('#recharge-transactionId').inputValue(),'56789');await p.locator('#recharge-amount').fill('၅၀၀၀');assert.equal(await p.locator('#recharge-amount').inputValue(),'5000');
  await p.locator('#recharge-form').getByRole('button',{name:my.wallet_review_button,exact:true}).click();let review=p.getByRole('dialog',{name:my.wallet_review_title,exact:true});await review.waitFor();await review.getByText(my.wallet_sender_name,{exact:true}).waitFor();assert.equal(model.requests.filter(x=>x.p==='/api/recharge').length,0);await p.keyboard.press('Escape');assert.equal(await p.locator('#recharge-amount').inputValue(),'5000');
  await p.getByRole('button',{name:my.copy,exact:true}).click();await p.locator('#recharge-form').getByRole('button',{name:my.wallet_review_button,exact:true}).click();await p.setViewportSize({width:390,height:320});let rect=await review.boundingBox();assert(rect&&rect.y>=0&&rect.y+rect.height<=321,'payment review fits short viewport');await review.getByRole('button',{name:my.wallet_send_request,exact:true}).evaluate(e=>{e.click();e.click()});await p.locator('#wallet-latest-request').getByText('#201',{exact:false}).waitFor();await p.setViewportSize({width:390,height:844});assert.equal(model.requests.filter(x=>x.p==='/api/recharge').length,1);assert.equal(model.requests.find(x=>x.p==='/api/recharge').body.transaction_number,'56789');assert.equal(await p.getByText('SERVER ACK SHOULD NOT LEAK',{exact:true}).count(),0);await pause(2300);await p.locator('[data-submission-notice]').getByText(my.wallet_request_sent,{exact:true}).waitFor();assert.equal(await p.locator('#recharge-form button[type=submit]').isDisabled(),true);
  await p.reload();await p.locator('#wallet-latest-request').getByText('#201',{exact:false}).waitFor();assert.equal(await p.locator('#recharge-form button[type=submit]').isDisabled(),true);model.deposit[0].status='completed';model.balance=17000;await p.locator('#wallet-latest-request summary').click();await p.getByRole('button',{name:my.wallet_check_status,exact:true}).click();await p.locator('#wallet-latest-request').getByText(my.completed,{exact:false}).waitFor();await p.locator('[data-header-balance]').filter({hasText:'17,000'}).waitFor();assert.equal(await p.locator('#recharge-form button[type=submit]').isDisabled(),false);await h.overflow('deposit status');model.walletRefreshFailed=true;await p.getByRole('button',{name:my.wallet_check_status,exact:true}).click();await p.getByRole('alert').filter({hasText:my.wallet_status_failed}).waitFor();assert(await p.locator('#wallet-latest-request').getByText(my.completed,{exact:false}).isVisible());model.walletRefreshFailed=false;await p.screenshot({path:root+'/testing-results/user-ux-payment-status.png'});
  await h.language('ch');await p.goto(base+'/withdraw');await p.locator('#withdraw-accountHolderName').fill('UX Receiver');await p.locator('#withdraw-phoneNumber').fill('09012345678');await p.locator('#withdraw-amount').fill('5000');await p.locator('#withdraw-amount').press('Enter');review=p.getByRole('dialog',{name:ch.wallet_review_title,exact:true});await review.waitFor();await review.getByText(ch.wallet_recipient_name,{exact:true}).waitFor();assert.equal(model.requests.filter(x=>x.p==='/api/withdraw').length,0);await review.getByRole('button',{name:ch.wallet_send_request,exact:true}).evaluate(e=>{e.click();e.click()});await p.locator('#wallet-latest-request').getByText('#301',{exact:false}).waitFor();assert.equal(model.requests.filter(x=>x.p==='/api/withdraw').length,1);assert.equal(await p.getByText('SERVER ACK SHOULD NOT LEAK',{exact:true}).count(),0);assert.equal(await p.locator('#withdraw-form button[type=submit]').isDisabled(),true);await p.locator('[data-header-balance]').filter({hasText:'12,000'}).waitFor();model.withdraw[0].status='cancelled';model.withdraw[0].cancel_reason={my:'အကောင့်အချက်အလက် ပြန်စစ်ပါ။',ch:'请核对收款账户信息。'};model.balance=17000;await p.locator('#wallet-latest-request summary').click();await p.getByRole('button',{name:ch.wallet_check_status,exact:true}).click();await p.getByText('请核对收款账户信息。',{exact:false}).first().waitFor();await p.locator('[data-header-balance]').filter({hasText:'17,000'}).waitFor();await h.overflow('withdrawal rejection');await h.language('my');
  console.log('PASS deposit/withdrawal review, normalized digits, single confirmation, pending lock, selected-language receipts, status and balance sync');


  await h.close();
  const desktop=await context(true,false);await desktop.page.goto(base+'/customer-service');await desktop.page.locator('#support-message-input').fill('中文输入');await desktop.page.locator('#support-message-input').dispatchEvent('keydown',{key:'Enter',keyCode:229,isComposing:false});assert.equal(desktop.model.chatWrites.length,0);await desktop.page.setViewportSize({width:1440,height:900});await desktop.page.locator('#support-message-input').press('Enter');await desktop.page.getByText(my.support_sent_confirmation,{exact:true}).waitFor();assert.equal(desktop.model.chatWrites.length,1);await desktop.close();
  assert.deepEqual(allErrors,[]);result.push('account, chat, cancellation and responsive feedback scenarios');fs.mkdirSync(root+'/testing-results',{recursive:true});fs.writeFileSync(root+'/testing-results/user-experience.json',JSON.stringify({passed:result},null,2));console.log('PASS all user UX cases; only local fixture writes, no real bets, payments, pushes or chat sent');
 }finally{await browser.close()}
})().catch(error=>{console.error(String(error.stack||error.message).replace(/Bearer\s+[A-Za-z0-9_.-]+/g,'Bearer [REDACTED]'));process.exitCode=1});
