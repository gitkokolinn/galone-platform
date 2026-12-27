const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const base=process.env.NIGHT_BASE||'http://127.0.0.1:4201',origin=new URL(base).origin;
const local=['localhost','127.0.0.1'].includes(new URL(base).hostname);
assert(local||(process.env.NIGHT_HOSTED==='1'&&origin==='https://galonegalone.com'),'Hosted checks require opt-in and fully mocked APIs/WS');
(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox'],...(!local&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
 try{
  for(const language of ['my','ch'].filter(x=>!process.env.NIGHT_LANGUAGE||x===process.env.NIGHT_LANGUAGE))for(const authenticated of [true,false].filter(x=>!process.env.NIGHT_MODE||(x?'user':'guest')===process.env.NIGHT_MODE)){
   const t=require('../user/src/locales/'+language+'.json'),mode=authenticated?'user':'guest',errors=[],writes=[],sockets=[];
   let drawing={id:99999901,status:'closed',operation:'break',game_paused:false,resultOne:'none',resultTwo:'none',resultThree:'none',betting_state:{type:'closed_for_today',can_bet:false,results:[]}};
   const user={user_id:'1',username:'night_fixture',phone:'09123456789',balance:10000,commission_balance:0,verified_recharge_amount:5000,is_frozen:false,vip_level:1,lifetime_deposit:5000,language};
   const settings={video:'',video_status:'pause',betting_status:'open'};
   const empty={history:[],rounds:[],notifications:[],bonuses:[],pending_withdrawals:[],pending_recharges:[],pending_commission_withdrawals:[],unread_count:0,unclaimed_count:0,count:0,one_bets:[],two_bets:[],videos:[]};
   const bets={drawing_id:drawing.id,bets:{one:[],two:[]},total_bets:0};
   const api=path=>{
    if(path==='/api/auth/me'||path==='/api/user/1')return user;
    if(path.startsWith('/api/init/'))return {user,drawing,settings,recent_bets:empty,drawing_history:[],current_bets:bets,pending_withdrawals:[],withdraw_history:[],pending_recharges:[],recharge_history:[],private_notifications:[],unread_notification_count:0,public_notifications:[],bonuses:[],unclaimed_bonus_count:0,system_notifications:[],system_notifications_unread_count:0};
    if(path==='/api/drawing/current')return drawing;
    if(path==='/api/drawing/current-bets')return bets;
    if(path==='/api/settings')return settings;
    if(path==='/api/live-display')return {mode:'youtube',live_ended:true,video_status:'pause'};
    if(path==='/api/payment/status')return {open:true,timezone:'Asia/Yangon'};
    if(path==='/api/push/prompt')return {should_ask:false,subscribed:false};
    if(path==='/api/time')return {remaining_sec:180};
    if(path==='/api/draw-wait')return {drawing_id:drawing.id,elapsed_sec:0};
    if(path.startsWith('/api/withdraw/eligibility/'))return {canWithdraw:true,minRechargeHistoryMet:true,hasUnsettledBet:false,paymentOpen:true,turnover:{required:5000,done:5000,remaining:0,met:true}};
    if(path.startsWith('/api/vip/'))return {level:1,lifetime_deposit:5000,benefits:{daily_first_deposit_bonus_pct:3,loss_cashback_pct:2},next_level:null,levels:[{level:1,min_deposit:0,daily_first_deposit_bonus_pct:3,loss_cashback_pct:2}]};
    return empty;
   };
   const c=await browser.newContext({viewport:{width:390,height:844},locale:'my-MM',serviceWorkers:'block',ignoreHTTPSErrors:!local,reducedMotion:'no-preference'});
   try{
    await c.addInitScript(({origin,language,authenticated})=>{if(location.origin!==origin)return;localStorage.setItem('language',language);if(authenticated)localStorage.setItem('token','fixture-only-no-real-account');},{origin,language,authenticated});
    await c.routeWebSocket('**/ws/**',ws=>{sockets.push(ws);ws.onMessage(()=>{})});
    await c.route('**/*',async route=>{
     const req=route.request(),u=new URL(req.url());
     if(u.origin!==origin)return route.abort();
     if(!u.pathname.startsWith('/api/'))return route.continue();
     if(u.pathname==='/api/user/change-language')return route.fulfill({json:{success:true}});
     if(!['GET','HEAD','OPTIONS'].includes(req.method())){writes.push(u.pathname);return route.abort()}
     return route.fulfill({json:api(u.pathname)});
    });
    const p=await c.newPage();p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));
    await p.goto(base+(authenticated?'/':'/preview'),{waitUntil:'domcontentloaded'});
    const night=p.locator('[data-game-ended-theme=night]');await night.waitFor();
    await p.evaluate(()=>document.fonts.ready);
    assert.equal(await night.getByRole('heading',{name:t.today_betting_closed,exact:true}).count(),1);
    assert((await night.innerText()).includes(t.betting_ended_rest));
    assert((await night.innerText()).includes(t.good_luck_tomorrow));
    assert((await night.innerText()).includes(t.game_ended_time_range));
    // nichedAdded
    if(language==='my')assert.equal(t.game_ended_time_range,'နေ့လယ် 12:00 မှ ည 12:00 အထိ');
    assert(!/[၀-၉]/.test(await night.innerText()),'English schedule digits');
    assert.equal(await night.locator('iframe,video').count(),0);
    const names=el=>el.getAnimations({subtree:true}).filter(a=>a.playState==='running').map(a=>a.animationName);
    const nightMotion=await night.evaluate(names);
    assert(nightMotion.includes('game-ended-moon-drift'),'moon gently floats');
    assert(nightMotion.includes('game-ended-moon-glow'),'moon glow breathes');
    assert.equal(nightMotion.filter(x=>x==='game-ended-sparkle').length,2,'two stars twinkle');
    await p.emulateMedia({reducedMotion:'reduce'});
    assert.deepEqual(await night.evaluate(names),[],'night scene respects reduced motion');
    const checkLayout=async(region,cardSelector,state)=>{
     await p.setViewportSize({width:390,height:844});
     await region.screenshot({path:`/tmp/galone-${state}-${mode}-${language}.png`});
     for(const size of [{width:320,height:568},{width:360,height:640},{width:390,height:844},{width:430,height:932},{width:768,height:1024},{width:1440,height:900},{width:844,height:390},{width:390,height:420}]){
      await p.setViewportSize(size);await p.waitForTimeout(150);await p.evaluate(()=>document.fonts.ready);
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'page overflow '+JSON.stringify(size));
      const geometry=await region.evaluate((el,selector)=>{const card=el.querySelector(selector),s=getComputedStyle(el);return {height:el.clientHeight,innerHeight:el.clientHeight-parseFloat(s.paddingTop)-parseFloat(s.paddingBottom),cardHeight:card.getBoundingClientRect().height,cardWidth:card.clientWidth,cardScrollWidth:card.scrollWidth}},cardSelector);
      assert(geometry.cardScrollWidth<=geometry.cardWidth+1,`${state} card horizontal overflow`);
      assert(geometry.cardHeight<=geometry.innerHeight+1,`${state} content needs no scrolling at ${size.width}x${size.height}: ${JSON.stringify(geometry)}`);
      if(size.width===320)await region.screenshot({path:`/tmp/galone-${state}-small-${mode}-${language}.png`});
      if(size.width===1440)assert(Math.abs((await region.boundingBox()).width-size.width*.45)<2,'desktop Live width retained');
     }
     await p.setViewportSize({width:390,height:844});
    };
    await checkLayout(night,'.game-ended-card','night');
    drawing={...drawing,game_paused:true,betting_state:{type:'game_paused',can_bet:false,results:[]}};
    for(const ws of sockets)ws.send(JSON.stringify({type:'drawing_update',data:drawing}));
    const paused=p.locator('[data-game-paused]');await paused.waitFor();
    assert.equal(await p.locator('[data-game-ended]').count(),0);
    assert.equal(await paused.getByRole('heading',{name:t.pause_title,exact:true}).count(),1);
    assert((await paused.innerText()).includes(t.pause_body));
    assert(!(await paused.innerText()).includes('⏸'),'no pause emoji in the waiting title');
    assert.equal(await paused.locator('[data-game-waiting-indicator] span').count(),3);
    assert.equal(await paused.locator('svg,iframe,video').count(),0);
    assert.deepEqual(await paused.evaluate(names),[],'paused waiting respects reduced motion');
    await p.emulateMedia({reducedMotion:'no-preference'});
    const pauseMotion=await paused.evaluate(names);
    assert.equal(pauseMotion.filter(x=>x==='live-waiting-dot').length,3,'waiting dots animate');
    assert(pauseMotion.includes('live-waiting-text'),'paused heading gently pulses');
    await p.emulateMedia({reducedMotion:'reduce'});
    await checkLayout(paused,'.game-paused-card','paused');
    drawing={...drawing,status:'active',operation:'continue',game_paused:false,betting_state:{type:'betting_open',can_bet:true,results:[]}};
    for(const ws of sockets)ws.send(JSON.stringify({type:'drawing_update',data:drawing}));
    await p.waitForFunction(()=>!document.querySelector('[data-game-paused],[data-game-ended]'));
    assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
    console.log(`PASS ${language}/${mode}: night moon/glow/stars, paused waiting dots/text, unchanged copy and schedule, eight sizes without scrolling, reduced motion and automatic status transitions; all APIs/WS mocked`);
   }finally{await c.unrouteAll({behavior:'ignoreErrors'});await c.close()}
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(String(e.message).split('\n').slice(0,5).join('\n'));process.exitCode=1});
