// Compiled auth/registration reward UI. Every API/WS/media/account/reward action is a fixture.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const base=process.env.AUTH_UI_BASE||'http://127.0.0.1:4201',origin=new URL(base).origin,local=['127.0.0.1','localhost'].includes(new URL(base).hostname),out=process.env.AUTH_UI_OUT||'/tmp/galone-auth-welcome';
assert(local||(process.env.AUTH_UI_HOSTED==='1'&&base==='https://galonegalone.com'),'Hosted tests require opt-in and fully mocked account/reward operations');fs.mkdirSync(out,{recursive:true});
const labels={my:require('../user/src/locales/my.json'),ch:require('../user/src/locales/ch.json')},stamp=()=>new Date().toISOString(),pushOnly=process.env.AUTH_UI_PUSH_ONLY==='1',report={mode:'All API/WS/account/bonus/push operations mocked; no production writes',layouts:[],flows:[],preview:[]};
(async()=>{const browser=await chromium.launch({...(process.env.USE_BUNDLED_CHROMIUM==='1'?{}:{executablePath:'/usr/bin/chromium'}),args:['--no-sandbox'],...(!local&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
 async function setup(language='my',options={}){
  const state={pushAsked:false,pushAnswers:[],bonusReadFails:false,language,signed:!!options.member,balance:0,registers:[],logins:[],claims:0,credits:0,claimMode:options.claimMode||'success',holdAuth:false,held:[],holdClaim:false,claimWaiters:[],calls:[],errors:[],bonus:{id:501,amount:options.amount||2000,bonus_type:'register',description:'Server registration reward',status:options.claimed?'claimed':'pending',created_at:stamp(),claimed_at:null}},user=()=>({user_id:'42',username:'Auth Fixture',phone:'09123456789',balance:state.balance,commission_balance:0,verified_recharge_amount:0,total_wagered:0,last_recharge_amount:0,role:'user',is_frozen:false,vip_level:1,lifetime_deposit:0,language});
  const drawing={id:999990,status:'closed',operation:'break',resultOne:'none',resultTwo:'none',resultThree:'none',game_paused:false,created_at:stamp(),ended_at:stamp(),betting_state:{type:'closed_for_today',can_bet:false,results:[]}},settings={video:'',video_status:'pause',betting_status:'open'},empty={history:[],rounds:[],notifications:[],bonuses:[],pending_withdrawals:[],pending_recharges:[],pending_commission_withdrawals:[],unread_count:0,unclaimed_count:0,count:0,one_bets:[],two_bets:[],videos:[]};
  const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',ignoreHTTPSErrors:!local,reducedMotion:'reduce'});
  await c.addInitScript(({language,member,marker})=>{localStorage.setItem('language',language);if(member)localStorage.setItem('token','auth-fixture-token');if(marker)sessionStorage.setItem('galone.registration-welcome.v1',marker)},{language,member:!!options.member,marker:options.marker||null});
  if(options.push)await c.addInitScript(()=>{const fake={permission:'default',requestPermission:async()=>{window.__permissionCalls=(window.__permissionCalls||0)+1;fake.permission='denied';return 'denied'}};Object.defineProperty(window,'Notification',{value:fake,configurable:true});Object.defineProperty(navigator.serviceWorker,'register',{value:async()=>({}),configurable:true});Object.defineProperty(navigator.serviceWorker,'ready',{value:Promise.resolve({}),configurable:true})});
  await c.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
  await c.route('**/*',async route=>{const req=route.request(),url=new URL(req.url()),p=url.pathname;if(url.origin!==origin)return route.abort();if(!p.startsWith('/api/'))return route.continue();state.calls.push({path:p,method:req.method()});const json=(data,status=200)=>route.fulfill({json:data,status}).catch(()=>{});
   if(p==='/api/auth/welcome-check'||p.startsWith('/api/bonus/protection/'))return json({required:false});
   if(p==='/api/auth/register'||p==='/api/auth/login'){
    assert.equal(req.method(),'POST');const data=req.postDataJSON(),signup=p.endsWith('/register');(signup?state.registers:state.logins).push(data);if(state.holdAuth)await new Promise(r=>state.held.push(r));state.signed=true;
    return json({...user(),username:signup?data.username:user().username,token:'auth-fixture-token',register_bonus:signup?state.bonus.amount:undefined});
   }
   if(p==='/api/bonus/claim/501'){
    assert.equal(req.method(),'POST');state.claims++;if(state.claimMode==='reject')return json({detail:labels[language].network_error_retry},503);
    if(state.bonus.status==='claimed')return json({detail:'Already claimed'},409);
    state.bonus.status='claimed';state.bonus.claimed_at=stamp();state.credits++;state.balance+=state.bonus.amount;
    if(state.holdClaim)await new Promise(r=>state.claimWaiters.push(r));
    if(state.claimMode==='drop')return route.abort('connectionreset');
    return json({status:'success',message:'',bonus_id:501,amount:state.bonus.amount,new_balance:state.balance});
   }
   if(p==='/api/user/change-language')return json({success:true});
   if(p==='/api/push/prompt/claim'){state.pushAsked=true;return json({claimed:!!options.push})}
   if(p==='/api/push/prompt'&&req.method()==='POST'){state.pushAnswers.push(req.postDataJSON().answer);state.pushAsked=true;return json({ok:true})}
   if(req.method()!=='GET')throw Error('Unexpected fixture mutation '+p);
   if(p==='/api/auth/me')return state.signed?json(user()):json({detail:'Not signed in'},401);
   if(p==='/api/user/42')return json(user());
   if(p==='/api/user/profile/42')return json({...user(),is_agent:false,created_at:stamp(),direct_invites:0,second_level_invites:0,all_time_commission:0,today_bet_amount:0,today_bet_count:0,all_time_deposit:0,all_time_withdraw:0,all_time_bet_amount:0,all_time_bet_count:0});
   if(p==='/api/init/42')return json({user:user(),drawing,settings,recent_bets:empty,drawing_history:[],current_bets:{drawing_id:drawing.id,bets:{one:[],two:[]},total_bets:0},pending_withdrawals:[],withdraw_history:[],pending_recharges:[],recharge_history:[],private_notifications:[],unread_notification_count:0,public_notifications:[],bonuses:[state.bonus],unclaimed_bonus_count:state.bonus.status==='pending'?1:0,system_notifications:[],system_notifications_unread_count:0});
   if(p==='/api/bonuses/42')return state.bonusReadFails?json({detail:labels[language].network_error_retry},503):json({bonuses:[state.bonus],unclaimed_count:state.bonus.status==='pending'?1:0,total:1});
   if(p==='/api/settings')return json(settings);
   if(p==='/api/drawing/current')return json(drawing);
   if(p==='/api/drawing/current-bets')return json({drawing_id:drawing.id,bets:{one:[],two:[]},total_bets:0});
   if(p==='/api/live-display')return json({mode:'youtube',video_status:'pause',live_ended:true});
   if(p==='/api/payment/status')return json({open:false,mode:'AUTO',server_time:stamp()});
   if(p==='/api/ticker')return json({active:false});
   if(p==='/api/support/chat/unread')return json({unread_count:0});
   if(p==='/api/push/prompt')return json({should_ask:!state.pushAsked,subscribed:false});
   if(p==='/api/vip/42')return json({level:1,lifetime_deposit:0,benefits:{daily_first_deposit_bonus_pct:3,loss_cashback_pct:2},next_level:null,levels:[{level:1,min_deposit:0,daily_first_deposit_bonus_pct:3,loss_cashback_pct:2}],daily_bonus:{received_today:false,today_amount:0},upgrade_history:[]});
   if(p==='/api/agent/code/42')return json({code:'AG042'});
   if(p==='/api/cashback/42')return json({unclaimed:[],unclaimed_total:0,count:0,history:[],current_rate:2,expires:false});
   if(p==='/api/draw-wait')return json({});if(p==='/api/time')return json({remaining_sec:0});
   return json(empty);
  });
  const p=await c.newPage();p.setDefaultTimeout(15000);p.on('pageerror',e=>state.errors.push(e.message));
  return{c,p,state,close:async()=>{state.held.splice(0).forEach(r=>r());state.claimWaiters.splice(0).forEach(r=>r());await c.unrouteAll({behavior:'ignoreErrors'});await c.close()}};
 }
 const panel=p=>p.locator('[data-auth-panel]'),reward=p=>p.locator('[data-registration-reward]');
 async function signup(s){const p=s.p;await p.locator('input[name=username]').fill('မောင်မောင်');await p.locator('input[name=phone]').fill('၀၉၁၂၃၄၅၆၇၈၉');await p.locator('input[name=password]').fill('မြန်မာစကားဝှက်၁၂၃');await p.locator('input[name=confirmPassword]').fill('မြန်မာစကားဝှက်၁၂၃');await panel(p).getByRole('button',{name:labels[s.state.language].auth_register_action,exact:true}).click()}
 async function settled(p){await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))}
 async function within(p,loc){return loc.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1})}
 async function mandatory(p){assert.equal(await reward(p).locator('button').count(),1,'one claim/recheck action only');await p.keyboard.press('Escape');await p.locator('.welcome-reward-overlay').click({position:{x:2,y:2}});assert(await reward(p).isVisible());assert.equal(await p.locator('[data-home-active=true]').count(),0,'game does not open before reward confirmation');assert.equal(await p.locator('.legacy-shell[inert]').count(),1)}
 try{
  for(const language of (pushOnly?[]:['my','ch']))for(const entry of ['page','modal'])for(const mode of ['login','register']){
   if(process.env.AUTH_UI_FILTER&&process.env.AUTH_UI_FILTER!==[language,entry,mode].join(':'))continue;
   const s=await setup(language),p=s.p,t=labels[language];try{
    await p.goto(base+(entry==='page'?'/'+mode+'?ref=AG001&next=%2Fprofile':'/preview?ref=AG001'));
    if(entry==='modal'&&mode==='login')await panel(p).locator('.auth-switch button').click();
    await p.locator('[data-auth-panel="'+mode+'"]').waitFor();
    const geometry=[];
    for(const [width,height] of [[320,568],[360,640],[390,700],[430,844],[768,1024],[1440,900]]){
     await p.setViewportSize({width,height});await settled(p);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert(!(await panel(p).locator('.auth-password-toggle').evaluateAll(xs=>xs.some(e=>e.getBoundingClientRect().width<44||e.getBoundingClientRect().height<44))),'44px password targets');
     await panel(p).evaluate(e=>e.scrollTop=0);await p.locator('.auth-page-scroll').evaluateAll(xs=>xs.forEach(e=>e.scrollTop=0));
     const visible=await within(p,panel(p).locator('.auth-submit'));assert(visible,JSON.stringify({language,entry,mode,width,height,button:await panel(p).locator('.auth-submit').boundingBox()}));
     assert(await within(p,panel(p).locator('[data-auth-register-reward]')),'prominent 2,000 gift is above inputs and visible');const gift=panel(p).locator('.signup-gift-copy');assert.equal(await gift.innerText(),t.signup_gift_message.replace('{amount}','2,000 '+t.currency_short));assert.equal(await gift.locator('strong').evaluate(e=>getComputedStyle(e).display),'inline');
     geometry.push({width,height,submitWithoutScroll:visible});if(width===320)await p.screenshot({path:out+'/'+language+'-'+entry+'-'+mode+'-small.png'});
    }
    await p.setViewportSize({width:390,height:700});await settled(p);await p.screenshot({path:out+'/'+language+'-'+entry+'-'+mode+'.png'});
    if(entry==='page'){const link=await panel(p).locator('.auth-switch a').getAttribute('href');assert(link.includes('next=%2Fprofile'));assert(link.includes('ref=AG001'));}
    await panel(p).locator('.auth-submit').click();const first=mode==='login'?'identifier':'username';assert.equal(await p.locator('input[name='+first+']').getAttribute('aria-invalid'),'true');assert.equal(mode==='login'?s.state.logins.length:s.state.registers.length,0);
    for(const name of ['password',...(mode==='register'?['confirmPassword']:[])]){await p.locator('input[name='+name+']').fill('中文密码一二三');await p.locator('input[name='+name+']').locator('..').locator('.auth-password-toggle').click();assert.equal(await p.locator('input[name='+name+']').getAttribute('type'),'text')}
    await p.setViewportSize({width:390,height:420});await p.locator('input[name=password]').focus();assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    const languageMenu=entry==='page'?p.locator('.auth-toolbar .auth-language-trigger'):panel(p).locator('.auth-language-trigger');await languageMenu.click();await p.getByRole('button',{name:language==='my'?'中文':'မြန်မာ',exact:true}).click();assert.equal(await p.locator('input[name=password]').inputValue(),'中文密码一二三');
    assert.deepEqual(s.state.errors,[]);report.layouts.push({language,entry,mode,geometry,keyboardViewport:true,passwordHitTargets:true,validationFocus:true,languagePreservesDraft:true,errors:[]});
   }finally{await s.close()}
  }
  if(process.env.AUTH_UI_LAYOUT_ONLY==='1'){console.log('PASS selected compact auth layouts');return}
  for(const language of (pushOnly?[]:['my','ch'])){
   const s=await setup(language),p=s.p;try{
    await p.goto(base+'/preview');const offer=p.locator('[data-preview-welcome]');await offer.waitFor();
    for(const width of [320,360,390,430,768,1440]){await p.setViewportSize({width,height:700});await settled(p);assert(await within(p,offer));assert(await offer.evaluate(e=>{const r=e.getBoundingClientRect(),stage=document.querySelector('.route-stage').getBoundingClientRect();return getComputedStyle(e).position!=='fixed'&&r.bottom<=stage.top+1}));assert.equal(await offer.locator('.signup-gift-copy').innerText(),labels[language].signup_gift_message.replace('{amount}','2,000 '+labels[language].currency_short));}
    await p.setViewportSize({width:390,height:700});await p.screenshot({path:out+'/'+language+'-preview.png'});await offer.click();await p.locator('[data-auth-panel=register]').waitFor();assert.deepEqual(s.state.errors,[]);report.preview.push({language,normalFlowNoOverlay:true,sixWidths:true,opensSignup:true});
   }finally{await s.close()}
  }
  for(const language of (pushOnly?[]:['my','ch']))for(const entry of ['page','modal']){
   const s=await setup(language),p=s.p,t=labels[language];try{
    await p.goto(base+(entry==='page'?'/register?ref=AG001&next=%2Fprofile':'/preview?ref=AG001'));await signup(s);await reward(p).waitFor();assert((await reward(p).innerText()).includes('2,000'));assert.equal(s.state.claims,0);await mandatory(p);
    await p.screenshot({path:out+'/'+language+'-'+entry+'-welcome.png'});const body=s.state.registers[0];assert.equal(body.phone,'09123456789');assert.equal(body.password,'မြန်မာစကားဝှက်၁၂၃');assert.equal(body.inviteCode,'AG001');
    for(const [width,height]of [[320,568],[390,700],[768,1024],[1440,900],[568,320]]){await p.setViewportSize({width,height});await settled(p);assert(await within(p,reward(p)));assert(await within(p,reward(p).locator('.auth-submit')))}
    await p.reload();await reward(p).waitFor();await mandatory(p);assert.equal(s.state.claims,0,'reload cannot skip or claim automatically');await p.setViewportSize({width:390,height:700});
    await reward(p).getByRole('button',{name:t.auth_reward_claim,exact:true}).evaluate(e=>{e.click();e.click()});await reward(p).waitFor({state:'detached'});assert.equal(s.state.claims,1);assert.equal(s.state.credits,1);await p.screenshot({path:out+'/'+language+'-'+entry+'-claimed.png'});
    assert.equal(await p.getByRole('button',{name:t.auth_reward_continue,exact:true}).count(),0,'no continue button');assert.equal(new URL(p.url()).pathname,entry==='page'?'/profile':'/');await p.reload();await p.locator('header').first().waitFor();assert.equal(await reward(p).count(),0);assert.equal(s.state.claims,1);assert.deepEqual(s.state.errors,[]);report.flows.push({language,entry,mandatoryClaim:true,reloadCannotSkip:true,noAutoClaim:true,oneDoubleTapClaim:true,credits:1,preservedDestination:true,automaticContinuation:true,noRepeatAfterReload:true});
   }finally{await s.close()}
  }
  for(const mode of (pushOnly?[]:['drop','reject','pending-login','already-claimed','server-amount','new-tab','failed-recheck'])){
   const seeded=['already-claimed','server-amount','new-tab'].includes(mode),s=await setup('my',{member:seeded,claimed:mode==='already-claimed',amount:mode==='server-amount'?1750:2000,claimMode:['drop','reject','failed-recheck'].includes(mode)?mode==='drop'?'drop':'reject':'success'}),p=s.p,t=labels.my;
   try{
    if(mode==='pending-login'){await p.goto(base+'/login');await p.locator('input[name=identifier]').fill('၀၉၁၂၃၄၅၆၇၈၉');await p.locator('input[name=password]').fill('မြန်မာစကားဝှက်၁၂၃');await panel(p).locator('.auth-submit').click();await reward(p).waitFor();await mandatory(p)}
    else if(seeded){await p.goto(base+'/');await p.locator('header').first().waitFor();if(mode==='already-claimed')assert.equal(await reward(p).count(),0);else{await reward(p).waitFor();await mandatory(p);if(mode==='server-amount')assert((await reward(p).innerText()).includes('1,750'));}}
    else{
     await p.goto(base+'/register');await signup(s);await reward(p).waitFor();if(mode==='failed-recheck')s.state.bonusReadFails=true;await reward(p).getByRole('button',{name:t.auth_reward_claim,exact:true}).click();
     if(mode==='drop'){await reward(p).waitFor({state:'detached'});assert.equal(s.state.credits,1);assert.equal(s.state.claims,1)}
     else{await reward(p).getByRole('alert').waitFor();await mandatory(p);assert.equal(s.state.credits,0);assert.equal(s.state.claims,1);await reward(p).getByRole('button',{name:t.auth_reward_recheck,exact:true}).click();if(mode==='failed-recheck'){await reward(p).getByRole('alert').waitFor();assert.equal(s.state.claims,1);s.state.bonusReadFails=false;await reward(p).getByRole('button',{name:t.auth_reward_recheck,exact:true}).click()}await reward(p).getByRole('button',{name:t.auth_reward_claim,exact:true}).waitFor();assert.equal(s.state.claims,1,'checking never reposts a claim');s.state.claimMode='success';await reward(p).getByRole('button',{name:t.auth_reward_claim,exact:true}).click();await reward(p).waitFor({state:'detached'});assert.equal(s.state.credits,1)}
    }
    assert.deepEqual(s.state.errors,[]);report.flows.push({mode,pass:true,claimCalls:s.state.claims,credits:s.state.credits});
   }finally{await s.close()}
  }
  if(!pushOnly){const s=await setup('my',{member:true}),p=s.p;try{
   s.state.holdClaim=true;await p.goto(base+'/');await reward(p).waitFor();await reward(p).getByRole('button',{name:labels.my.auth_reward_claim,exact:true}).click();await p.waitForFunction(()=>document.querySelector('[data-registration-reward]')?.getAttribute('aria-busy')==='true');
   // Rendering busy precedes the intercepted POST reaching the fixture. Wait
   // for its held server response before asserting exactly one submission.
   for(let n=0;n<100&&!s.state.claimWaiters.length;n++)await p.waitForTimeout(50);
   assert.equal(s.state.claims,1);assert.equal(s.state.claimWaiters.length,1);await mandatory(p);assert(await reward(p).locator('button').isDisabled());s.state.claimWaiters.splice(0).forEach(r=>r());await reward(p).waitFor({state:'detached'});await p.locator('[data-home-active=true]').waitFor();assert.equal(s.state.credits,1);assert.equal(await p.getByRole('button',{name:labels.my.auth_reward_continue,exact:true}).count(),0);assert.deepEqual(s.state.errors,[]);report.flows.push({mode:'held-claim-response',heldUntilServerReceipt:true,automaticContinuation:true,credits:1})}finally{await s.close()}}
  for(const language of ['my','ch']){
   const s=await setup(language,{push:true}),p=s.p,t=labels[language];try{
    await p.goto(base+'/register');await signup(s);const prompt=p.locator('[data-push-prompt]');await prompt.waitFor();
    for(const key of ['push_prompt_question','push_prompt_step_one','push_prompt_step_two'])assert((await prompt.innerText()).includes(t[key]));
    assert.equal(await prompt.getByRole('button').count(),1);assert.equal(await p.evaluate(()=>window.__permissionCalls||0),0);assert.equal(await reward(p).count(),0,'welcome yields to notification prompt');
    for(const [width,height]of [[320,568],[390,700],[768,1024],[1440,900]]){await p.setViewportSize({width,height});await settled(p);assert(await within(p,prompt.locator(':scope > div')));assert(await within(p,prompt.getByRole('button')));assert(await prompt.getByRole('button').evaluate(e=>e.getBoundingClientRect().height>=44))}
    await p.setViewportSize({width:390,height:700});await settled(p);await p.screenshot({path:out+'/'+language+'-push-single-action.png'});
    await p.keyboard.press('Escape');await prompt.click({position:{x:2,y:2}});assert(await prompt.isVisible(),'no Escape or backdrop dismissal');assert.equal(await p.evaluate(()=>window.__permissionCalls||0),0);assert.deepEqual(s.state.pushAnswers,[]);
    await p.keyboard.press('Tab');assert(await prompt.evaluate(e=>e.contains(document.activeElement)));await prompt.getByRole('button',{name:t.push_prompt_enable,exact:true}).evaluate(e=>{e.click();e.click()});
    await prompt.waitFor({state:'detached'});await reward(p).waitFor();await mandatory(p);assert.equal(await p.evaluate(()=>window.__permissionCalls||0),1);assert.deepEqual(s.state.pushAnswers,['denied']);assert.equal(s.state.claims,0);assert.deepEqual(s.state.errors,[]);
    report.flows.push({mode:'push-single-action',language,approvedCopy:true,oneButtonOnly:true,noEscapeOrBackdropDismissal:true,fourSizes:true,onePermissionRequestOnDoubleTap:true,browserDecisionRespected:true,mandatoryRewardAfter:true});
   }finally{await s.close()}
  }
  if(!pushOnly){const slow=await setup('my');try{slow.state.holdAuth=true;await slow.p.goto(base+'/login');await slow.p.locator('input[name=identifier]').fill('09123456789');await slow.p.locator('input[name=password]').fill('slow-fixture-password');await panel(slow.p).locator('.auth-submit').evaluate(e=>{e.click();e.click()});await panel(slow.p).getByRole('alert').waitFor({timeout:16000});assert.equal(slow.state.logins.length,1);assert(await panel(slow.p).locator('.auth-submit').isEnabled());assert.equal(await slow.p.locator('input[name=password]').inputValue(),'slow-fixture-password');report.flows.push({mode:'login-deadline',pass:true,onePost:true,draftRetained:true})}finally{await slow.close()}}
  console.log(pushOnly?'PASS approved notification prompt MY/CH:one button,exact copy,4sizes,no Escape/backdrop dismissal,one permission request on double tap,browser decision respected,mandatory reward after; all actions mocked.':'PASS compact auth:8 MY/CH layouts,2preview,4signup,8reward safety,2single-action push prompts,deadline; all account/reward/push operations mocked.');
 }finally{await browser.close();fs.writeFileSync(out+'/results.json',JSON.stringify(report,null,2))}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
