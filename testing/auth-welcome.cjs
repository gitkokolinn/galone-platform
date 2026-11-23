// Compiled auth/registration reward UI. Every API/WS/media/account/reward action is a fixture.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const base=process.env.AUTH_UI_BASE||'http://127.0.0.1:4201',origin=new URL(base).origin,local=['127.0.0.1','localhost'].includes(new URL(base).hostname),out=process.env.AUTH_UI_OUT||'/tmp/galone-auth-welcome';
assert(local||(process.env.AUTH_UI_HOSTED==='1'&&base==='https://galonegalone.com'),'Hosted tests require opt-in and fully mocked account/reward operations');fs.mkdirSync(out,{recursive:true});
const labels={my:require('../user/src/locales/my.json'),ch:require('../user/src/locales/ch.json')},stamp=()=>new Date().toISOString(),report={mode:'All API/WS/account/bonus/push operations mocked; no production writes',layouts:[],flows:[]};
(async()=>{const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox'],...(!local&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
 async function setup(language='my',options={}){
  const state={pushAsked:false,language,signed:!!options.member,balance:0,registers:[],logins:[],claims:0,credits:0,claimMode:options.claimMode||'success',holdAuth:false,held:[],calls:[],errors:[],bonus:{id:501,amount:options.amount||2000,bonus_type:'register',description:'Server registration reward',status:options.claimed?'claimed':'pending',created_at:stamp(),claimed_at:null}},user=()=>({user_id:'42',username:'Auth Fixture',phone:'09123456789',balance:state.balance,commission_balance:0,verified_recharge_amount:0,total_wagered:0,last_recharge_amount:0,role:'user',is_frozen:false,vip_level:1,lifetime_deposit:0,language});
  const drawing={id:999990,status:'closed',operation:'break',resultOne:'none',resultTwo:'none',resultThree:'none',game_paused:false,created_at:stamp(),ended_at:stamp(),betting_state:{type:'closed_for_today',can_bet:false,results:[]}},settings={video:'',video_status:'pause',betting_status:'open'},empty={history:[],rounds:[],notifications:[],bonuses:[],pending_withdrawals:[],pending_recharges:[],pending_commission_withdrawals:[],unread_count:0,unclaimed_count:0,count:0,one_bets:[],two_bets:[],videos:[]};
  const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',ignoreHTTPSErrors:!local,reducedMotion:'reduce'});
  await c.addInitScript(({language,member,marker})=>{localStorage.setItem('language',language);if(member)localStorage.setItem('token','auth-fixture-token');if(marker)sessionStorage.setItem('galone.registration-welcome.v1',marker)},{language,member:!!options.member,marker:options.marker||null});
  await c.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
  await c.route('**/*',async route=>{const req=route.request(),url=new URL(req.url()),p=url.pathname;if(url.origin!==origin)return route.abort();if(!p.startsWith('/api/'))return route.continue();state.calls.push({path:p,method:req.method()});const json=(data,status=200)=>route.fulfill({json:data,status}).catch(()=>{});
   if(p==='/api/auth/register'||p==='/api/auth/login'){
    assert.equal(req.method(),'POST');const data=req.postDataJSON(),signup=p.endsWith('/register');(signup?state.registers:state.logins).push(data);if(state.holdAuth)await new Promise(r=>state.held.push(r));state.signed=true;
    return json({...user(),username:signup?data.username:user().username,token:'auth-fixture-token',register_bonus:signup?state.bonus.amount:undefined});
   }
   if(p==='/api/bonus/claim/501'){
    assert.equal(req.method(),'POST');state.claims++;if(state.claimMode==='reject')return json({detail:labels[language].network_error_retry},503);
    if(state.bonus.status==='claimed')return json({detail:'Already claimed'},409);
    state.bonus.status='claimed';state.bonus.claimed_at=stamp();state.credits++;state.balance+=state.bonus.amount;
    if(state.claimMode==='drop')return route.abort('connectionreset');
    return json({status:'success',message:'',bonus_id:501,amount:state.bonus.amount,new_balance:state.balance});
   }
   if(p==='/api/user/change-language')return json({success:true});
   if(p==='/api/push/prompt/claim'){state.pushAsked=true;return json({claimed:false})}
   if(p==='/api/push/prompt'&&req.method()==='POST'){state.pushAsked=true;return json({ok:true})}
   if(req.method()!=='GET')throw Error('Unexpected fixture mutation '+p);
   if(p==='/api/auth/me')return state.signed?json(user()):json({detail:'Not signed in'},401);
   if(p==='/api/user/42')return json(user());
   if(p==='/api/user/profile/42')return json({...user(),is_agent:false,created_at:stamp(),direct_invites:0,second_level_invites:0,all_time_commission:0,today_bet_amount:0,today_bet_count:0,all_time_deposit:0,all_time_withdraw:0,all_time_bet_amount:0,all_time_bet_count:0});
   if(p==='/api/init/42')return json({user:user(),drawing,settings,recent_bets:empty,drawing_history:[],current_bets:{drawing_id:drawing.id,bets:{one:[],two:[]},total_bets:0},pending_withdrawals:[],withdraw_history:[],pending_recharges:[],recharge_history:[],private_notifications:[],unread_notification_count:0,public_notifications:[],bonuses:[state.bonus],unclaimed_bonus_count:state.bonus.status==='pending'?1:0,system_notifications:[],system_notifications_unread_count:0});
   if(p==='/api/bonuses/42')return json({bonuses:[state.bonus],unclaimed_count:state.bonus.status==='pending'?1:0,total:1});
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
  return{c,p,state,close:async()=>{state.held.splice(0).forEach(r=>r());await c.unrouteAll({behavior:'ignoreErrors'});await c.close()}};
 }
 const panel=p=>p.locator('[data-auth-panel]'),reward=p=>p.locator('[data-registration-reward]');
 async function signup(s){const p=s.p;await p.locator('input[name=username]').fill('မောင်မောင်');await p.locator('input[name=phone]').fill('၀၉၁၂၃၄၅၆၇၈၉');await p.locator('input[name=password]').fill('မြန်မာစကားဝှက်၁၂၃');await p.locator('input[name=confirmPassword]').fill('မြန်မာစကားဝှက်၁၂၃');await panel(p).getByRole('button',{name:labels[s.state.language].auth_register_action,exact:true}).click()}
 try{
  for(const language of ['my','ch'])for(const entry of ['page','modal'])for(const mode of ['login','register']){
   if(process.env.AUTH_UI_FILTER&&process.env.AUTH_UI_FILTER!==[language,entry,mode].join(':'))continue;
   const s=await setup(language),p=s.p,t=labels[language];try{
    await p.goto(base+(entry==='page'?'/'+mode+'?ref=AG001&next=%2Fprofile':'/preview?ref=AG001'));
    if(entry==='modal'&&mode==='login')await panel(p).locator('.auth-switch button').click();
    await p.locator('[data-auth-panel="'+mode+'"]').waitFor();
    for(const width of [320,360,390,430,768,1440]){await p.setViewportSize({width,height:844});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));const small=await panel(p).locator('.auth-password-toggle').evaluateAll(xs=>xs.some(e=>e.getBoundingClientRect().width<44||e.getBoundingClientRect().height<44));assert(!small,'password toggles have44px hit areas');}
    await p.setViewportSize({width:390,height:844});await p.screenshot({path:out+'/'+language+'-'+entry+'-'+mode+'.png',fullPage:true});
    if(entry==='page'){await p.setViewportSize({width:1440,height:1000});await p.screenshot({path:out+'/'+language+'-'+mode+'-desktop.png',fullPage:true});const link=await panel(p).locator('.auth-switch a').getAttribute('href');assert(link.includes('next=%2Fprofile'));assert(link.includes('ref=AG001'));}
    await panel(p).locator('.auth-submit').click();const first=mode==='login'?'identifier':'username';assert.equal(await p.locator('input[name='+first+']').getAttribute('aria-invalid'),'true');assert.equal(mode==='login'?s.state.logins.length:s.state.registers.length,0);
    for(const name of ['password',...(mode==='register'?['confirmPassword']:[])]){await p.locator('input[name='+name+']').fill('中文密码一二三');await p.locator('input[name='+name+']').locator('..').locator('.auth-password-toggle').click();assert.equal(await p.locator('input[name='+name+']').getAttribute('type'),'text')}
    await p.setViewportSize({width:390,height:420});await p.locator('input[name=password]').focus();assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    const languageMenu=entry==='page'?p.locator('.auth-toolbar .auth-language-trigger'):panel(p).locator('.auth-language-trigger');await p.locator('input[name=password]').evaluate(e=>window.__authPasswordNode=e);await languageMenu.click();await p.getByRole('button',{name:language==='my'?'中文':'မြန်မာ',exact:true}).click();const kept=await p.locator('input[name=password]').inputValue();if(kept!=='中文密码一二三'){fs.writeFileSync(out+'/language-draft-debug.json',JSON.stringify({language,entry,mode,url:p.url(),state:await p.evaluate(()=>({same:document.querySelector('input[name=password]')===window.__authPasswordNode,inputs:[...document.querySelectorAll('input')].map(e=>({name:e.name,value:e.value})),html:document.querySelector('[data-auth-panel]')?.outerHTML})),errors:s.state.errors,calls:s.state.calls},null,2));await p.screenshot({path:out+'/language-draft-debug.png'})}assert.equal(kept,'中文密码一二三');
    assert.deepEqual(s.state.errors,[]);report.layouts.push({language,entry,mode,widths:[320,360,390,430,768,1440],keyboardViewport:true,passwordHitTargets:true,validationFocus:true,switchReferralAndDestination:entry==='page',languagePreservesDraft:true,errors:s.state.errors});
   }finally{await s.close()}
  }
  if(process.env.AUTH_UI_LAYOUT_ONLY==='1'){console.log('PASS selected auth layouts');return}
  for(const language of ['my','ch'])for(const entry of ['page','modal']){
   const s=await setup(language),p=s.p,t=labels[language];try{
    await p.goto(base+(entry==='page'?'/register?ref=AG001&next=%2Fprofile':'/preview?ref=AG001'));await signup(s);await reward(p).waitFor();assert((await reward(p).innerText()).includes('2,000'));assert.equal(s.state.claims,0,'register never auto-claims');assert.equal(s.state.calls.filter(c=>c.path==='/api/push/prompt').length,0,'welcome precedes push prompt');assert.equal(await p.locator('.legacy-shell[inert]').count(),1);
    await p.screenshot({path:out+'/'+language+'-'+entry+'-welcome.png'});
    const body=s.state.registers[0];assert.equal(body.phone,'09123456789');assert.equal(body.password,'မြန်မာစကားဝှက်၁၂၃');assert.equal(body.inviteCode,'AG001');
    for(const [width,height]of [[320,568],[390,844],[768,1024],[1440,900],[568,320]]){await p.setViewportSize({width,height});await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const m=await reward(p).evaluate(e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,w:innerWidth,h:innerHeight,maxHeight:getComputedStyle(e).maxHeight,scroll:e.scrollHeight,client:e.clientHeight}});if(!(m.left>=-1&&m.right<=m.w+1&&m.top>=-1&&m.bottom<=m.h+1)){fs.writeFileSync(out+'/reward-size-failure.json',JSON.stringify({language,entry,width,height,...m},null,2));await p.screenshot({path:out+'/reward-size-failure.png'})}assert(m.left>=-1&&m.right<=m.w+1&&m.top>=-1&&m.bottom<=m.h+1,JSON.stringify(m));}
    await p.setViewportSize({width:390,height:844});await reward(p).getByRole('button',{name:t.auth_reward_claim,exact:true}).evaluate(e=>{e.click();e.click()});await p.locator('[data-registration-reward][data-reward-state=success]').waitFor();assert.equal(s.state.claims,1);assert.equal(s.state.credits,1);assert.equal(s.state.balance,2000);await p.screenshot({path:out+'/'+language+'-'+entry+'-claimed.png'});
    await reward(p).getByRole('button',{name:t.auth_reward_continue,exact:true}).click();await reward(p).waitFor({state:'detached'});await p.waitForFunction(()=>!sessionStorage.getItem('galone.registration-welcome.v1'));
    assert.equal(new URL(p.url()).pathname,entry==='page'?'/profile':'/');await p.reload();await p.locator('header').first().waitFor();assert.equal(await reward(p).count(),0);assert.equal(s.state.claims,1);assert.deepEqual(s.state.errors,[]);
    report.flows.push({language,entry,signupHandoff:true,serverReward2000:true,noAutoClaim:true,deferredPush:true,oneDoubleTapClaim:true,oneCredit:true,preservedDestination:true,noRepeatAfterReload:true});
   }finally{await s.close()}
  }
  for(const mode of ['drop','reject','later','old-login','wrong-owner','already-claimed','server-amount']){
   const seeded=['wrong-owner','already-claimed','server-amount'].includes(mode),s=await setup('my',{member:seeded,marker:seeded?(mode==='wrong-owner'?'999':'42'):null,claimed:mode==='already-claimed',amount:mode==='server-amount'?1750:2000,claimMode:['drop','reject'].includes(mode)?mode:'success'}),p=s.p,t=labels.my;
   try{
    if(mode==='old-login'){await p.goto(base+'/login?next=%2Fprofile');await p.locator('input[name=identifier]').fill('၀၉၁၂၃၄၅၆၇၈၉');await p.locator('input[name=password]').fill('မြန်မာစကားဝှက်၁၂၃');await panel(p).locator('.auth-submit').click();await p.locator('[data-account-page]').waitFor();assert.equal(await reward(p).count(),0);assert.equal(s.state.claims,0)}
    else if(seeded){await p.goto(base+'/');await p.locator('header').first().waitFor();if(mode==='server-amount'){await reward(p).waitFor();assert((await reward(p).innerText()).includes('1,750'));await reward(p).getByRole('button',{name:t.auth_reward_later,exact:true}).click()}else{await p.waitForFunction(()=>!sessionStorage.getItem('galone.registration-welcome.v1'));assert.equal(await reward(p).count(),0);assert.equal(s.state.claims,0)}}
    else{
     await p.goto(base+'/register');await signup(s);await reward(p).waitFor();
     if(mode==='later'){await reward(p).getByRole('button',{name:t.auth_reward_later,exact:true}).click();await reward(p).waitFor({state:'detached'});assert.equal(s.state.claims,0);await p.goto(base+'/notifications?tab=bonus');await p.locator('.registration-bonus[data-bonus-id="501"]').waitFor();await p.screenshot({path:out+'/later-inbox.png'});assert.equal(s.state.bonus.status,'pending')}
     else{await reward(p).getByRole('button',{name:t.auth_reward_claim,exact:true}).click();if(mode==='drop'){await p.locator('[data-registration-reward][data-reward-state=success]').waitFor();assert.equal(s.state.credits,1);assert.equal(s.state.claims,1)}else{await reward(p).getByRole('alert').waitFor();assert.equal(s.state.credits,0);await reward(p).getByRole('button',{name:t.auth_reward_view,exact:true}).click();await reward(p).waitFor({state:'detached'});await p.locator('.registration-bonus').waitFor();assert.equal(s.state.claims,1)}}
    }
    assert.deepEqual(s.state.errors,[]);report.flows.push({mode,pass:true,claimCalls:s.state.claims,credits:s.state.credits});
   }finally{await s.close()}
  }
  const slow=await setup('my');try{slow.state.holdAuth=true;await slow.p.goto(base+'/login');await slow.p.locator('input[name=identifier]').fill('09123456789');await slow.p.locator('input[name=password]').fill('slow-fixture-password');await panel(slow.p).locator('.auth-submit').evaluate(e=>{e.click();e.click()});assert.equal(await panel(slow.p).locator('.auth-submit').isDisabled(),true);await panel(slow.p).getByRole('alert').waitFor({timeout:16000});assert.equal(slow.state.logins.length,1);assert((await panel(slow.p).getByRole('alert').innerText()).includes(labels.my.auth_connection_title));assert(await panel(slow.p).locator('.auth-submit').isEnabled());assert.equal(await slow.p.locator('input[name=password]').inputValue(),'slow-fixture-password');report.flows.push({mode:'login-deadline',pass:true,onePost:true,retryEnabled:true,draftRetained:true})}finally{await slow.close()}
  console.log('PASS auth/welcome:8 MY/CH page/modal layouts across6widths, draft/language/validation/hit targets;4signup→serverbonus flows; claim/reload/doubleclick/later/lostresponse/failure/owner/server-amount/deadline guards; every account/reward operation mocked.');
 }finally{await browser.close();fs.writeFileSync(out+'/results.json',JSON.stringify(report,null,2))}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
