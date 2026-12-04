// Compiled guest/member forms; all account, bet, API, socket and audio actions mocked.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const base=process.env.OPEN_BET_BASE||'http://127.0.0.1:4202',origin=new URL(base).origin;
const local=['localhost','127.0.0.1'].includes(new URL(base).hostname);
assert(local||(process.env.OPEN_BET_HOSTED==='1'&&origin==='https://galonegalone.com'));
(async()=>{const browser=await chromium.launch({...(process.env.USE_BUNDLED_CHROMIUM==='1'?{}:{executablePath:'/usr/bin/chromium'}),args:['--no-sandbox'],...(!local&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});const cases=[];
try{for(const language of ['my','ch'])for(const member of [false,true])for(const selected of [1,2,3]){
 const t=require('../user/src/locales/'+language+'.json'),errors=[],unexpected=[],bets=[];let balance=20000000000,owner='42',rejectBet=false;const now=()=>new Date().toISOString();
 const user=()=>({user_id:owner,username:'Large UI',phone:'09123456789',balance,commission_balance:0,verified_recharge_amount:5000,is_frozen:false,role:'user',vip_level:1,language});
 const recent={one_bets:[{amount:3000,created_at:'2026-12-03T01:00:00Z'}],two_bets:[{amount:2000,created_at:'2026-12-03T02:00:00Z'}]};
 const drawing={id:900,status:'active',operation:'continue',resultOne:'none',resultTwo:'none',resultThree:'none',game_paused:false,created_at:now(),betting_deadline_at:new Date(Date.now()+300000).toISOString(),betting_state:{type:'betting_open',can_bet:true,results:[]}},settings={video:'',video_status:'pause',betting_status:'open'};
 const empty={history:[],rounds:[],notifications:[],bonuses:[],pending_recharges:[],pending_withdrawals:[],pending_commission_withdrawals:[],unread_count:0,unclaimed_count:0,count:0,one_bets:[],two_bets:[],videos:[]};
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',ignoreHTTPSErrors:!local});
 await context.addInitScript(({language,member})=>{if(window!==window.top)return;localStorage.setItem('language',language);if(member)localStorage.setItem('token','large-ui-fixture');window.Audio=class extends EventTarget{constructor(src){super();this.src=src;this.currentTime=0;this.volume=1}play(){return Promise.resolve()}pause(){}}},{language,member});
 await context.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
 await context.route('**/*',route=>{
  const req=route.request(),url=new URL(req.url()),p=url.pathname,json=data=>route.fulfill({json:data});if(url.origin!==origin)return route.abort();
  if(!p.startsWith('/api/'))return ['GET','HEAD'].includes(req.method())?route.continue():route.abort();
  if(p==='/api/user/change-language')return json({success:true});
  if(['/api/bet/one','/api/bet/two','/api/bet/three'].includes(p)&&req.method()==='POST'){
   if(rejectBet)return route.fulfill({status:400,json:{detail:t.betting_closed,action_rejected:true}});
   assert(member);const body=req.postDataJSON(),total=body.amount*(p.endsWith('/three')?3:1);assert(total<=balance);balance-=total;bets.push({path:p,body,total});recent[p.endsWith('/one')?'one_bets':'two_bets'].unshift({amount:body.amount,created_at:now()});return json({status:'success',bet_id:77,bet_ids:[77,78,79],total_amount:total,new_balance:balance,message:'Fixture receipt'});
  }
  if(req.method()!=='GET'){unexpected.push(p);return route.abort()}
  if(p==='/api/auth/me'||p==='/api/user/'+owner||p.startsWith('/api/user/profile/'))return json(user());
  if(p==='/api/bets/recent/'+owner)return json(owner==='42'?recent:empty);
  if(p.startsWith('/api/init/'))return json({...empty,user:user(),settings,drawing,recent_bets:owner==='42'?recent:empty,drawing_history:[],current_bets:{drawing_id:900,bets:{one:[],two:[]},total_bets:0},private_notifications:[],public_notifications:[],unread_notification_count:0,unclaimed_bonus_count:0,system_notifications:[],system_notifications_unread_count:0});
  if(p==='/api/settings')return json(settings);if(p==='/api/drawing/current')return json(drawing);if(p==='/api/drawing/current-bets')return json({drawing_id:900,bets:{one:[],two:[]},total_bets:0});
  if(p==='/api/live-display')return json({mode:'youtube',video_status:'pause',live_ended:true});if(p==='/api/ticker')return json({active:false});if(p==='/api/payment/status')return json({open:true});if(p==='/api/time')return json({remaining_sec:180});if(p==='/api/push/prompt')return json({should_ask:false,subscribed:false});return json(empty);
 });
 const page=await context.newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));await page.goto(base+(member?'/':'/preview'));const form=page.locator('[data-betting-form]');await form.waitFor();
 for(let i=0;i<selected;i++)await form.locator('button[aria-pressed]').nth(i).click();
 const input=page.locator(member?'#bet-amount':'#guest-bet-amount'),button=page.locator('[data-place-bet]');
 assert.equal(await input.inputValue(),member?'2000':'1000','initial stake uses this account history only');
 for(const amount of ['100001','150000','2000000000']){await input.fill(amount);await input.blur();assert(await button.isEnabled(),`${language} ${member} ${selected}: ${amount}`);assert.equal(await button.getAttribute('data-bet-state'),'ready')}
 for(const width of [320,390,768]){await page.setViewportSize({width,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))}
 for(const amount of ['499','500.5']){await input.fill(amount);assert(await button.isDisabled());assert.equal(bets.length,0)}
 if(member){
  await input.fill('20000000001');assert(await button.isDisabled());await input.fill('150000');await input.blur();await button.click();await page.getByRole('dialog',{name:t.confirm_bet,exact:true}).getByRole('button',{name:t.confirm,exact:true}).click();await page.getByRole('dialog',{name:t.confirm_bet,exact:true}).waitFor({state:'detached'});assert.equal(bets.length,1);assert.equal(bets[0].body.amount,150000);assert.equal(bets[0].path,'/api/bet/'+(selected===1?'one':selected===2?'two':'three'));assert.equal(bets[0].total,150000*(selected===3?3:1));
  assert.equal(await input.inputValue(),'150000','confirmed amount remains in the form');
  await page.reload();await input.waitFor();assert.equal(await input.inputValue(),'150000','reload restores the per-choice amount');
  await input.fill('7000');await page.reload();await input.waitFor();assert.equal(await input.inputValue(),'150000','an unsubmitted draft is not remembered');
  if(selected===1){
   rejectBet=true;await form.locator('button[aria-pressed]').first().click();await input.fill('6000');await input.blur();await button.click();await page.getByRole('dialog',{name:t.confirm_bet,exact:true}).getByRole('button',{name:t.confirm,exact:true}).click();await page.getByRole('dialog',{name:t.confirm_bet,exact:true}).waitFor({state:'detached'});assert.equal(bets.length,1);await page.reload();await input.waitFor();assert.equal(await input.inputValue(),'150000','rejected bets do not replace the saved amount');rejectBet=false;
   owner='43';await page.reload();await input.waitFor();assert.equal(await input.inputValue(),'1000','another account cannot inherit the previous amount');owner='42';await page.reload();await input.waitFor();assert.equal(await input.inputValue(),'150000');
  }
 }
 else{await input.fill('150000');await input.blur();await button.click();await page.locator('[data-auth-panel="login"]').waitFor();assert.equal(bets.length,0)}
 if(selected===1){await page.goto(base+(member?'/how-to-play':'/preview/how-to-play-preview'));for(const key of ['limits','withdraw']){await page.getByText(t['guide_faq_'+key+'_title'],{exact:true}).click();await page.getByText(t['guide_faq_'+key],{exact:true}).waitFor();}assert(!t.guide_faq_limits.includes('100,000'));}
 assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);cases.push({language,member,selected,passed:true});await context.close();
}console.log(JSON.stringify({cases,productionWrites:0}));}finally{await browser.close()}})().catch(error=>{console.error(error);process.exitCode=1});
