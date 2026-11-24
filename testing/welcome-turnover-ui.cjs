// Compiled UI; every API, account, wallet and WebSocket is an isolated fixture.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const base=process.env.WELCOME_UI_BASE||'http://127.0.0.1:4201',origin=new URL(base).origin;
assert(['localhost','127.0.0.1'].includes(new URL(base).hostname));
(async()=>{const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});let cases=0;
try{for(const language of ['my','ch']){
 const t=require('../user/src/locales/'+language+'.json'),errors=[],writes=[];let met=false;
 const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 await c.addInitScript(language=>{localStorage.setItem('language',language);localStorage.setItem('token','welcome-ui-fixture')},language);
 await c.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
 await c.route('**/*',route=>{
  const req=route.request(),url=new URL(req.url()),p=url.pathname;
  if(url.origin!==origin)return route.abort();if(!p.startsWith('/api/'))return route.continue();
  const json=data=>route.fulfill({json:data});
  if(p==='/api/user/change-language')return json({success:true});
  if(req.method()!=='GET'){writes.push(p);return route.abort()}
  const user={user_id:'42',username:'Welcome UI',phone:'09123456789',balance:10000,commission_balance:0,verified_recharge_amount:0,is_frozen:false,role:'user',vip_level:1,language};
  const drawing={id:900,status:'active',operation:'continue',resultOne:'none',resultTwo:'none',resultThree:'none',game_paused:false,betting_deadline_at:new Date(Date.now()+300000).toISOString(),betting_state:{type:'betting_open',can_bet:true,results:[]}},settings={video:'',video_status:'pause',betting_status:'open'};
  const empty={history:[],rounds:[],notifications:[],bonuses:[],pending_recharges:[],pending_withdrawals:[],pending_commission_withdrawals:[],unread_count:0,unclaimed_count:0,count:0,one_bets:[],two_bets:[],videos:[]};
  if(p==='/api/auth/me'||p==='/api/user/42'||p.startsWith('/api/user/profile/'))return json(user);
  if(p==='/api/push/prompt')return json({should_ask:false,subscribed:false});
  if(p==='/api/payment/status')return json({open:true,mode:'AUTO',timezone:'Asia/Yangon'});
  if(p.startsWith('/api/withdraw/eligibility/'))return json({canWithdraw:met,minRechargeHistoryMet:true,hasUnsettledBet:false,hasPendingWithdraw:false,reasons:met?[]:['turnover_not_met'],turnover:{required:15000,done:met?15000:8000,remaining:met?0:7000,met},wageringProgress:met?100:8000/15000*100,withdrawableAmount:met?10000:0});
  if(p.startsWith('/api/init/'))return json({...empty,user,settings,drawing,recent_bets:empty,drawing_history:[],current_bets:{drawing_id:drawing.id,bets:{one:[],two:[]},total_bets:0},private_notifications:[],public_notifications:[],unread_notification_count:0,unclaimed_bonus_count:0,system_notifications:[],system_notifications_unread_count:0});
  if(p==='/api/settings')return json(settings);if(p==='/api/drawing/current')return json(drawing);
  if(p==='/api/live-display')return json({mode:'youtube',video_status:'pause',live_ended:true});
  if(p==='/api/ticker')return json({active:false});if(p==='/api/time')return json({remaining_sec:180});return json(empty);
 });
 const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(base+'/withdraw');
 const summary=p.locator('[data-withdraw-turnover]');await summary.waitFor();
 for(const[width,height]of[[320,568],[360,640],[390,844],[768,1024]]){
  await p.setViewportSize({width,height});await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const text=await summary.innerText();assert(text.includes('8,000'));assert(text.includes('7,000'));assert(text.includes('15,000'));assert(text.includes(t.withdraw_turnover_done));
  assert.equal(await p.locator('form').count(),0,'blocked withdrawal hides account entry');
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert(await summary.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'summary fits its card');cases++;
 }
 await summary.locator('summary').click();assert((await summary.innerText()).includes(t.withdraw_turnover_rule));
 met=true;await p.reload();await p.locator('form').waitFor();assert.equal(await p.locator('[data-wallet-withdraw-state="ready"]').count(),1,'zero-deposit account may withdraw after welcome wagering');cases++;
 await p.goto(base+'/');await p.locator('[data-betting-form]').waitFor();
 assert.equal(await p.getByText(t.need_recharge_message,{exact:true}).count(),0,'10,000 balance is not blocked by a deposit prompt');cases++;
 assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);await c.close();
}console.log(JSON.stringify({passed:cases,languages:['my','ch'],productionWrites:0}));}
finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
