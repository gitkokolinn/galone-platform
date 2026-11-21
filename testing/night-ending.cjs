const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const base=process.env.NIGHT_BASE||'http://127.0.0.1:4201',origin=new URL(base).origin;
const local=['localhost','127.0.0.1'].includes(new URL(base).hostname);
(async()=>{
 let user;
 if(process.env.NIGHT_SESSION)user=JSON.parse(fs.readFileSync(process.env.NIGHT_SESSION,'utf8'));
 else{
  assert(local,'Hosted checks require an existing session');
  assert.equal((await(await fetch(base+'/health')).json()).real_money,false);
  const suffix=String(Date.now()).slice(-9),r=await fetch(base+'/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'night'+suffix,phone:'095'+suffix,password:'NightUI#2026',language:'my'})});
  assert.equal(r.status,200);user=await r.json();
 }
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox'],...(!local&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
 try{
  for(const language of ['my','ch'])for(const authenticated of [true,false]){
   const t=require('../user/src/locales/'+language+'.json'),mode=authenticated?'user':'guest',errors=[],writes=[];
   let drawing={id:99999901,status:'closed',operation:'break',game_paused:false,resultOne:'none',resultTwo:'none',resultThree:'none',betting_state:{type:'closed_for_today',can_bet:false,results:[]}};
   const c=await browser.newContext({viewport:{width:390,height:844},locale:'my-MM',serviceWorkers:'block',ignoreHTTPSErrors:!local});
   await c.addInitScript(({origin,language,token})=>{if(location.origin===origin){localStorage.setItem('language',language);if(token)localStorage.setItem('token',token);else localStorage.removeItem('token')}},{origin,language,token:authenticated?user.token:null});
   await c.routeWebSocket('**/ws/**',ws=>ws.onMessage(()=>{}));
   await c.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url()),p=u.pathname;
    if(u.origin!==origin)return route.abort();
    if(!p.startsWith('/api/'))return route.continue();
    if(p==='/api/user/change-language')return route.fulfill({json:{success:true}});
    if(!['GET','HEAD','OPTIONS'].includes(req.method())){writes.push(p);return route.abort()}
    if(p==='/api/push/prompt')return route.fulfill({json:{should_ask:false,subscribed:false}});
    if(p==='/api/drawing/current')return route.fulfill({json:drawing});
    if(p.startsWith('/api/init/')){
     const response=await route.fetch(),data=await response.json();
     return route.fulfill({response,json:{...data,drawing,private_notifications:[],unread_notification_count:0,system_notifications:[],system_notifications_unread_count:0,bonuses:[],unclaimed_bonus_count:0,public_notifications:[]}});
    }
    return route.continue();
   });
   const p=await c.newPage();p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));
   await p.goto(base+(authenticated?'/':'/preview'));
   const region=p.locator('[data-game-ended-theme=night]'),card=region.locator('.game-ended-card');await region.waitFor();
   await p.evaluate(()=>document.fonts.ready);
   assert.equal(await region.getByRole('heading',{name:t.today_betting_closed,exact:true}).count(),1);
   assert.equal(await region.getByText(t.good_luck_tomorrow,{exact:true}).count(),1);
   assert((await region.innerText()).includes(t.game_ended_time_range));
   assert(!(await region.innerText()).includes('00:00'),'no 24-hour-only midnight label');
   if(language==='my')assert.equal(t.game_ended_time_range,'နေ့လယ် 12:00 မှ ည 12:00 အထိ');
   assert((await region.innerText()).includes(t.betting_ended_rest));
   assert(!/[၀-၉]/.test(await region.innerText()),'English schedule digits');
   for(const size of [{width:320,height:568},{width:360,height:640},{width:390,height:844},{width:430,height:932},{width:768,height:1024},{width:1440,height:900},{width:844,height:390}]){
    await p.setViewportSize(size);await p.waitForTimeout(80);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'page overflow '+JSON.stringify(size));
    assert(await card.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'night card overflow');
    const box=await region.boundingBox();assert(box.width>0&&box.height>0);
    if(size.width===1440)assert(Math.abs(box.width-size.width*.45)<2,'desktop live column width retained');
   }
   await p.setViewportSize({width:390,height:844});
   await region.screenshot({path:`/tmp/galone-night-${mode}-${language}.png`});
   assert.equal(await region.evaluate(el=>getComputedStyle(el,'::before').animationName),'game-ended-stars');
   await p.emulateMedia({reducedMotion:'reduce'});
   assert.equal(await region.evaluate(el=>getComputedStyle(el,'::before').animationName),'none','reduced motion disables twinkling');
   // A manual pause remains its own status, independent of end-of-day night mode.
   drawing={...drawing,game_paused:true,betting_state:{type:'game_paused',can_bet:false,results:[]}};
   await p.reload();await p.locator('[data-game-paused]').waitFor();
   assert.equal(await p.locator('[data-game-ended]').count(),0);
   assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
   await c.unrouteAll({behavior:'wait'});await c.close();console.log(`PASS ${language}/${mode}: night ending at seven phone/tablet/desktop/landscape sizes, one clear status and English schedule, reduced motion, separate manual pause; zero financial or live-round mutations`);
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(String(e.stack).split('\n').slice(0,8).join('\n'));process.exitCode=1});
