// Compiled UI; every API, account, wallet and WebSocket is an isolated fixture.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const base=process.env.WELCOME_UI_BASE||'http://127.0.0.1:4201',origin=new URL(base).origin;
assert(['localhost','127.0.0.1'].includes(new URL(base).hostname));
(async()=>{const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});let cases=0;
try{for(const language of ['my','ch']){
 const t=require('../user/src/locales/'+language+'.json'),errors=[],writes=[];let met=false,partial=false,minimum=false,completed=false,large=false,pendingBet=false;
 const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 await c.addInitScript(language=>{localStorage.setItem('language',language);localStorage.setItem('token','welcome-ui-fixture')},language);
 await c.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
 await c.route('**/*',route=>{
  const req=route.request(),url=new URL(req.url()),p=url.pathname;
  if(url.origin!==origin)return route.abort();if(!p.startsWith('/api/'))return route.continue();
  const json=data=>route.fulfill({json:data});
  if(p==='/api/user/change-language')return json({success:true});
  if(req.method()!=='GET'){writes.push(p);return route.abort()}
  const user={user_id:'42',username:'Welcome UI',phone:'09123456789',balance:minimum?13000:partial?30000:10000,commission_balance:0,verified_recharge_amount:0,is_frozen:false,role:'user',vip_level:1,language};
  const drawing={id:900,status:'active',operation:'continue',resultOne:'none',resultTwo:'none',resultThree:'none',game_paused:false,betting_deadline_at:new Date(Date.now()+300000).toISOString(),betting_state:{type:'betting_open',can_bet:true,results:[]}},settings={video:'',video_status:'pause',betting_status:'open'};
  const empty={history:[],rounds:[],notifications:[],bonuses:[],pending_recharges:[],pending_withdrawals:[],pending_commission_withdrawals:[],unread_count:0,unclaimed_count:0,count:0,one_bets:[],two_bets:[],videos:[]};
  if(p==='/api/auth/me'||p==='/api/user/42'||p.startsWith('/api/user/profile/'))return json(user);
  if(p==='/api/push/prompt')return json({should_ask:false,subscribed:false});
  if(p==='/api/payment/status')return json({open:true,mode:'AUTO',timezone:'Asia/Yangon'});
  if(p.startsWith('/api/withdraw/eligibility/'))return json({hasCompletedWithdrawal:completed,canWithdraw:!minimum&&(met||partial),minRechargeHistoryMet:true,hasUnsettledBet:pendingBet,hasPendingWithdraw:false,reasons:minimum?['cleared_below_minimum']:met||partial?[]:['turnover_not_met'],messages:minimum?{cleared_below_minimum:{my:'ထုတ်ခွင့်ရငွေ 3,000 ကျပ်။ အနည်းဆုံး 5,000 ကျပ် လိုပါတယ်။',ch:'已满足条件的余额3,000缅元，最低提现5,000缅元。'}}:{},turnover:{required:large?2234567890:minimum?20000:15000,done:large?1234567890:minimum?10000:met?15000:8000,remaining:large?1000000000:minimum?10000:met?0:7000,met:minimum?false:met},wageringProgress:met?100:8000/15000*100,withdrawableAmount:minimum?0:partial?20000:met?10000:0,clearedAmount:minimum?3000:partial?20000:met?10000:0,restrictedAmount:minimum||partial?10000:met?0:10000});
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
 const assertRules=async root=>{
  assert((await root.innerText()).includes(t.withdraw_req_deposit_body));
  assert((await root.innerText()).includes(t.withdraw_req_counted_body));
  assert((await root.innerText()).includes(t.withdraw_req_protected));
  assert.equal(await root.locator('[data-welcome-requirement]').count(),completed?0:1);
  if(!completed)assert((await root.innerText()).includes(t.withdraw_req_welcome_body));
 };
 const checkLayout=async(root,label)=>{
  for(const[width,height]of[[320,568],[360,640],[390,844],[768,1024]]){
   await p.setViewportSize({width,height});await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label+' page fits');
   assert(await root.evaluate(el=>[el,...el.querySelectorAll('article,dt,dd,strong,p')].every(n=>n.scrollWidth<=n.clientWidth+1)),label+' cards and text fit');
   const amounts=await root.locator('.withdraw-req-stats dd').all();for(const stat of amounts)assert(await stat.isVisible());
   const boxes=await Promise.all(amounts.map(stat=>stat.boundingBox()));assert(Math.abs(boxes[0].y-boxes[1].y)<1,label+' amounts align when translated labels wrap');
   cases++;
  }
 };
 await summary.locator('summary').click();await assertRules(summary);await checkLayout(summary,'expanded blocker');
 assert.equal(await summary.getByRole('progressbar').getAttribute('aria-valuenow'),'53');
 if(process.env.WELCOME_UI_SCREENSHOTS){await p.setViewportSize({width:390,height:844});await summary.screenshot({path:process.env.WELCOME_UI_SCREENSHOTS+'/requirements-first-'+language+'.png'});}
 completed=true;await p.reload();await summary.waitFor();await summary.locator('summary').click();await assertRules(summary);cases++;
 large=true;await p.reload();await summary.waitFor();await summary.locator('summary').click();await checkLayout(summary,'large amounts');assert((await summary.innerText()).includes('1,234,567,890'));large=false;
 met=true;await p.reload();await p.locator('form').waitFor();assert.equal(await p.locator('[data-wallet-withdraw-state="ready"]').count(),0,'ready withdrawal hides the redundant status card');cases++;
 assert.equal(await p.locator('[data-wallet-conditions]').count(),0,'fully cleared form has no wagering details box');assert.equal(await p.locator('[data-wallet-help]').count(),0,'ready balance form has no redundant help card');
 partial=true;met=false;await p.reload();await p.locator('#withdraw-form').waitFor();
 for(const[width,height]of[[320,568],[360,640],[390,844],[768,1024]]){
  await p.setViewportSize({width,height});await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  assert.equal(await p.locator('[data-wallet-withdraw-state]').count(),0,'partial clearance shows the form without status cards');
  assert.equal(await p.locator('[data-withdraw-turnover]').count(),0);
  assert((await p.locator('.wallet-header').innerText()).includes('30,000'));
  assert((await p.locator('.wallet-field-help').allInnerTexts()).join(' ').includes('20,000'));
  assert.equal(await p.locator('[data-wallet-conditions]').getAttribute('open'),null);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));cases++;
 }
 await p.setViewportSize({width:390,height:844});
 if(process.env.WELCOME_UI_SCREENSHOTS)await p.screenshot({path:process.env.WELCOME_UI_SCREENSHOTS+'/partial-'+language+'.png'});
 await p.locator('[data-wallet-conditions] summary').click();
 const panel=p.locator('[data-wallet-conditions]');await assertRules(panel);assert((await panel.innerText()).includes(t.withdraw_req_restricted_label));assert((await panel.innerText()).includes('10,000'));await checkLayout(panel,'expanded partial');
 const panelProgress=panel.getByRole('progressbar');assert.equal(await panelProgress.getAttribute('aria-valuenow'),'53');
 if(process.env.WELCOME_UI_SCREENSHOTS){await p.setViewportSize({width:390,height:844});await panel.screenshot({path:process.env.WELCOME_UI_SCREENSHOTS+'/requirements-returning-'+language+'.png'});}
 completed=false;await p.reload();await p.locator('#withdraw-form').waitFor();await panel.locator('summary').click();await assertRules(panel);cases++;
 await p.locator('[data-wallet-conditions] summary').click();
 const fill=async amount=>{await p.locator('#withdraw-accountHolderName').fill('Local Receiver');await p.locator('#withdraw-phoneNumber').fill('09123456789');await p.locator('#withdraw-amount').fill(amount);await p.locator('.wallet-submit button').click()};
 await fill('25000');assert.equal(await p.locator('#withdraw-amount-error').innerText(),t.wallet_available_limit.replace('{amount}','20,000'));assert.equal(await p.getByRole('dialog',{name:t.wallet_review_title,exact:true}).count(),0);cases++;
 await p.reload();await p.locator('#withdraw-form').waitFor();await fill('20000');const review=p.getByRole('dialog',{name:t.wallet_review_title,exact:true});await review.waitFor();assert((await review.innerText()).includes('20,000'));await review.getByRole('button',{name:t.notice_close,exact:true}).click();cases++;
 pendingBet=true;await p.reload();await p.locator('#withdraw-form').waitFor();
 for(const[width,height]of[[320,568],[390,844],[768,1024]]){
  await p.setViewportSize({width,height});assert.equal(await p.locator('[data-wallet-withdraw-state]').count(),0,'pending bet does not block cleared cash');
  const note=p.locator('[data-withdraw-pending-note]');assert.equal(await note.innerText(),t.wallet_pending_bets_excluded);assert((await p.locator('[data-withdraw-available]').innerText()).includes('20,000'));
  assert.equal(await p.getByText(t.wallet_block_round,{exact:true}).count(),0);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));cases++;
 }
 await p.setViewportSize({width:390,height:844});await fill('20000');await review.waitFor();await review.getByRole('button',{name:t.notice_close,exact:true}).click();pendingBet=false;cases++;
 minimum=true;await p.reload();await p.locator('[data-wallet-withdraw-state="blocked"]').waitFor();
 assert.equal(await p.locator('#withdraw-form').count(),0);const minimumReasons=p.locator('[data-wallet-withdraw-state] li');assert.equal(await minimumReasons.count(),1);const minimumText=await minimumReasons.innerText();assert(minimumText.includes('3,000')&&minimumText.includes('5,000'));cases++;
 minimum=false;
 await p.goto(base+'/');await p.locator('[data-betting-form]').waitFor();
 assert.equal(await p.getByText(t.need_recharge_message,{exact:true}).count(),0,'10,000 balance is not blocked by a deposit prompt');cases++;
 assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);await c.close();
}console.log(JSON.stringify({passed:cases,languages:['my','ch'],productionWrites:0}));}
finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
