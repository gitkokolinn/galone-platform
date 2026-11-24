// Regression checks for confirmed player transaction/recovery faults.
const {chromium}=require('playwright');
const fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..'),out=process.env.RECOVERY_OUT||'/tmp/galone-recovery-browser',base=process.env.RECOVERY_BASE||'http://127.0.0.1:4201';
const labels={my:require(root+'/user/src/locales/my.json'),ch:require(root+'/user/src/locales/ch.json')};
const now=()=>new Date().toISOString();
const user={user_id:'1',username:'Audit Fixture',phone:'09123456789',balance:120000,commission_balance:25000,verified_recharge_amount:10000,total_wagered:10000,last_recharge_amount:10000,role:'user',is_frozen:false,vip_level:1,lifetime_deposit:10000,language:'my'};
const profile={...user,is_agent:true,all_time_commission:1000,created_at:'2026-11-01T12:00:00Z',activity_date:'2026-11-22',activity_timezone:'Asia/Yangon',direct_invites:2,second_level_invites:1,today_deposit:10000,all_time_deposit:10000,today_withdraw:0,all_time_withdraw:0,today_bet_amount:5000,today_bet_count:4,all_time_bet_amount:10000,all_time_bet_count:8,inviter_id:null,inviter_username:null,second_inviter_id:null,second_inviter_username:null};
const drawing={id:999990,status:'open',operation:'open',resultOne:'none',resultTwo:'none',resultThree:'none',game_paused:false,created_at:now(),ended_at:new Date(Date.now()+180000).toISOString(),betting_state:{type:'betting_open',can_bet:true,results:[]}};
const settings={betting_status:'open',video_status:'pause',video:'',support_telegram:{username:'FixtureSupport',url:'https://t.me/FixtureSupport'}};
const program={direct_rate:2,second_rate:1,min_deposit:10000,milestones:[{players:5,amount:10000},{players:10,amount:10000}]};
const vip={level:1,lifetime_deposit:10000,benefits:{daily_first_deposit_bonus_pct:3,loss_cashback_pct:2},next_level:{level:2,required_deposit:50000,remaining:40000,benefits:{daily_first_deposit_bonus_pct:4,loss_cashback_pct:3}},levels:[{level:1,min_deposit:0,daily_first_deposit_bonus_pct:3,loss_cashback_pct:2},{level:2,min_deposit:50000,daily_first_deposit_bonus_pct:4,loss_cashback_pct:3}],daily_bonus:{received_today:false,today_amount:0},upgrade_history:[]};
const bets={drawing_id:drawing.id,bets:{one:[],two:[]},total_bets:0};
const empty={history:[],rounds:[],notifications:[],bonuses:[],pending_withdrawals:[],pending_recharges:[],pending_commission_withdrawals:[],unread_count:0,unclaimed_count:0,count:0,one_bets:[],two_bets:[],videos:[]};
const report={baseline:'transaction-recovery',mode:'All account, money, push and WebSocket operations are mocked; static assets only are real',routes:[],reproductions:[],unhandledApi:new Set()};

const assert=require('node:assert/strict');
const local=['127.0.0.1','localhost'].includes(new URL(base).hostname);
assert(local||(process.env.RECOVERY_HOSTED==='1'&&base==='https://galonegalone.com'),'Hosted recovery checks require explicit opt-in and mock all APIs');
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox'],...(!local&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
 async function setup(member=true,language='my',fault={}){
  const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',ignoreHTTPSErrors:true,reducedMotion:'reduce',isMobile:true,hasTouch:true});
  const errors=[],requests=[],release=[],sockets=[],receipts=new Map();let debits=0;let codeRequests=0;
  await c.addInitScript(({member,language})=>{localStorage.setItem('language',language);if(member&&!localStorage.getItem('fixture:initialized')){localStorage.setItem('token','read-only-audit-fixture');localStorage.setItem('fixture:initialized','1')}},{member,language});
  await c.routeWebSocket('**/ws/**',ws=>{sockets.push(ws);ws.onMessage(()=>{})});
  await c.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url()),p=u.pathname;
   if(u.origin!==base)return route.abort();
   if(fault.chunk&&/\/assets\/profile-.*\.js$/.test(p))return route.abort('failed');
   if(!p.startsWith('/api/'))return route.continue();
   requests.push({path:p,method:req.method(),body:req.postData(),at:Date.now()});
   if(fault.balanceHold&&p==='/api/user/1')await new Promise(r=>release.push(r));
   if(p.startsWith('/api/bet/submission/')){const id=p.split('/').at(-1),receipt=receipts.get(id);return route.fulfill({status:fault.receiptUnavailable?503:receipt?200:404,json:receipt?{status:'confirmed',status_code:200,response:receipt}:{status:'unconfirmed'}})}
   if(p.startsWith('/api/bet/')&&req.method()==='POST'){
    const b=req.postDataJSON(),id=b.client_request_id;if(!id)return route.fulfill({status:400,json:{detail:'Missing intent'}});
    if(!receipts.has(id)){debits++;receipts.set(id,{status:'success',bet_id:debits,new_balance:119000})}
    if(fault.betDrop){fault.betDrop=false;return route.abort('connectionreset')}
    return route.fulfill({json:receipts.get(id)});
   }
   if(p==='/api/auth/logout'){if(fault.logoutError)return route.fulfill({status:503,json:{detail:'Unavailable'}});fault.revoked=true;return route.fulfill({json:{success:true}})}
   if(p==='/api/push/public-key'&&!fault.pushHang)return route.fulfill({json:{enabled:true,public_key:'B'+'A'.repeat(86)}});

   if(fault.cashbackError&&p.startsWith('/api/cashback/'))return route.fulfill({status:503,json:{detail:'Fixture unavailable'}});
   if(fault.agentCodeError&&p.startsWith('/api/agent/code/'))return route.fulfill({status:503,json:{detail:'Fixture unavailable'}});
   if(fault.betDrop&&p.startsWith('/api/bet/')&&req.method()==='POST'){fault.betAttempts=(fault.betAttempts||0)+1;return fault.betAttempts===1?route.abort('connectionreset'):route.fulfill({json:{status:'success',bet_id:42,new_balance:118000}})}
   if(fault.pushHang&&p==='/api/push/public-key'){await new Promise(r=>release.push(r));return route.fulfill({json:{enabled:false}})}
   const json=(data,status=200)=>route.fulfill({status,json:data});
   if(p==='/api/recharge'&&req.method()==='POST'&&fault.hangPay){await new Promise(r=>release.push(r));return json({recharge_id:987,success:true});}
   if(p==='/api/auth/login')return json({...user,token:'recovery-fixture-only'});
   if(p==='/api/auth/me')return json({...user,is_frozen:!!fault.frozen,language},fault.revoked?401:fault.session?503:200);
   if(p.startsWith('/api/user/profile/'))return json(profile);
   if(p==='/api/user/1')return json({...user,is_frozen:!!fault.frozen,language});
   if(p.startsWith('/api/init/'))return json({user:{...user,is_frozen:!!fault.frozen,language},drawing,settings,recent_bets:empty,drawing_history:[],current_bets:bets,pending_withdrawals:[],withdraw_history:[],pending_recharges:[],recharge_history:[],private_notifications:[],unread_notification_count:0,public_notifications:[],bonuses:[],unclaimed_bonus_count:0,system_notifications:fault.reminder?[{id:8,title:'တိုက်ရိုက် အချိန်ပြောင်းလဲမှု',message:'ယနေ့တိုက်ရိုက်ပွဲစဉ်ကို ခဏရပ်နားထားပါသည်။',notification_type:'reminder',read:false,created_at:now()}]:[],system_notifications_unread_count:fault.reminder?1:0});
   if(p==='/api/settings')return json(settings);
   if(p==='/api/drawing/current')return json(drawing);
   if(p==='/api/drawing/current-bets')return json(bets);
   if(p==='/api/live-display')return json({mode:'youtube',live_ended:true,video_status:'pause'});
   if(p==='/api/agent/program')return json(program);
   if(p.startsWith('/api/agent/code/')){codeRequests++;return json({code:'AG001'},fault.code&&codeRequests===1?503:200);}
   if(p.startsWith('/api/agent/network/')){if(fault.hang)await new Promise(r=>release.push(r));return json({direct_invites:[],second_invites:[],direct_count:2,second_count:1});}
   if(p.startsWith('/api/agent/milestones/'))return json({program,verified_players:2,next:{players:5,amount:10000,remaining:3},rewards:[]});
   if(p.startsWith('/api/vip/'))return json(vip);
   if(p.startsWith('/api/cashback/'))return json({unclaimed:[],unclaimed_total:0,count:0,history:[],current_rate:2,expires:false});
   if(p==='/api/payment/status')return json({open:true,timezone:'Asia/Yangon',server_time:now()});
   if(p.startsWith('/api/withdraw/eligibility/'))return json({canWithdraw:true,minRechargeHistoryMet:true,wageringRequirementMet:true,hasUnsettledBet:false,paymentOpen:true,withdrawableAmount:120000,heldAmount:0,totalWagered:10000,lastRechargeAmount:10000,requiredWagering:10000,wageringProgress:100,reasons:[],turnover:{required:10000,done:10000,remaining:0,met:true}});
   if(p==='/api/recharge/recipient')return json({id:1,method:u.searchParams.get('method')||'kpay',name:'Audit Receiver',phone:'09123456789',token:'fixture-recipient-only',expires_at:new Date(Date.now()+3600000).toISOString()});
   if(p==='/api/push/prompt')return json({should_ask:false,subscribed:false});
   if(p==='/api/support/chat/unread')return json({unread_count:0});
   if(p==='/api/support/chat')return json({conversation:{id:1,status:'open',user_read_id:0,staff_read_id:0},messages:[],has_older:false,has_newer:false,next_before:null,staff_online:true});
   if(p==='/api/support/chat/attachments'){await new Promise(r=>release.push(r));return json({detail:'cancelled fixture'},400);}
   if(p.startsWith('/api/notifications/system/'))return json({notifications:fault.reminder?[{id:8,title:'တိုက်ရိုက် အချိန်ပြောင်းလဲမှု',message:'ယနေ့တိုက်ရိုက်ပွဲစဉ်ကို ခဏရပ်နားထားပါသည်။',notification_type:'reminder',read:false,created_at:now()}]:[],unread_count:fault.reminder?1:0});
   if(p==='/api/draw-wait')return json({});
   if(p==='/api/time')return json({remaining_sec:100});
   if(req.method()!=='GET')return json({ok:true,success:true});
   report.unhandledApi.add(p);return json(empty);
  });
  const p=await c.newPage();p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));
  return {c,p,errors,requests,sockets,getDebits:()=>debits,release:()=>{release.splice(0).forEach(r=>r())},getCodeRequests:()=>codeRequests,close:async()=>{release.forEach(r=>r());await c.close()}};
 }
 try{
  report.checks=[];
  const confirm=async(s,language)=>{await s.p.locator('[data-place-bet]').click();await s.p.getByRole('dialog',{name:labels[language].confirm_bet,exact:true}).getByRole('button',{name:labels[language].confirm,exact:true}).click();await s.p.getByRole('dialog',{name:labels[language].confirm_bet,exact:true}).waitFor({state:'detached'});};
  for(const language of ['my','ch']){
   const fault={betDrop:true,receiptUnavailable:true},s=await setup(true,language,fault);try{
    await s.p.goto(base+'/');await s.p.locator('[data-bet-controls] button[aria-pressed]').first().click();const input=s.p.locator('#bet-amount');await input.fill('1000');
    await input.fill('1000.500');assert.equal(await input.inputValue(),'1000','decimal paste is rejected rather than turned into a different stake');
    await confirm(s,language);await s.p.locator('[data-bet-recovery]').waitFor();
    let posts=s.requests.filter(r=>r.path==='/api/bet/one'&&r.method==='POST');assert.equal(posts.length,1);const original=JSON.parse(posts[0].body);assert.match(original.client_request_id,/^[A-Za-z0-9-]{16,64}$/);assert.equal(s.getDebits(),1);
    await s.p.reload();await s.p.locator('[data-bet-recovery]').waitFor();await s.p.locator('[data-bet-recovery] button').click();await s.p.locator('[data-bet-recovery]').waitFor({state:'detached'});
    posts=s.requests.filter(r=>r.path==='/api/bet/one'&&r.method==='POST');assert.equal(posts.length,2);assert.deepEqual(JSON.parse(posts[1].body),original);assert.equal(s.getDebits(),1);
    fault.receiptUnavailable=false;await s.p.locator('[data-bet-controls] button[aria-pressed]').first().click();await s.p.locator('#bet-amount').fill('1000');await confirm(s,language);
    posts=s.requests.filter(r=>r.path==='/api/bet/one'&&r.method==='POST');assert.equal(posts.length,3);assert.notEqual(JSON.parse(posts[2].body).client_request_id,original.client_request_id);assert.equal(s.getDebits(),2);
    assert.deepEqual(s.errors,[]);report.checks.push({language,case:'lost response, reload, immutable retry, single debit, new explicit bet',passed:true});
   }finally{await s.close()}
   const lost=await setup(true,language,{betDrop:true});try{await lost.p.goto(base+'/');await lost.p.locator('[data-bet-controls] button[aria-pressed]').first().click();await lost.p.locator('#bet-amount').fill('1000');await confirm(lost,language);assert.equal(lost.getDebits(),1);assert.equal(lost.requests.filter(r=>r.path==='/api/bet/one'&&r.method==='POST').length,1);assert.equal(await lost.p.locator('[data-bet-recovery]').count(),0);report.checks.push({language,case:'lost response automatically reconciles committed receipt without another POST',passed:true})}finally{await lost.close()}
   const cashFault={cashbackError:true},cash=await setup(true,language,cashFault);try{
    await cash.p.goto(base+'/notifications?tab=bonus');const card=cash.p.locator('[data-cashback-card]');await card.getByRole('alert').waitFor();assert(!(await card.innerText()).includes(labels[language].cashback_none));
    const before=cash.requests.filter(x=>x.path.startsWith('/api/cashback/')).length;await cash.p.locator('.inbox-refresh').click();await cash.p.waitForTimeout(300);const after=cash.requests.filter(x=>x.path.startsWith('/api/cashback/')).length;assert(after>before);
    cashFault.cashbackError=false;await card.getByRole('button',{name:labels[language].retry,exact:true}).click();await card.getByText(labels[language].cashback_none,{exact:true}).waitFor();assert.equal(await card.getByRole('alert').count(),0);assert.deepEqual(cash.errors,[]);report.checks.push({language,case:'cashback error is distinct from empty; page refresh and card retry reload it',readsBefore:before,readsAfter:after,passed:true});
   }finally{await cash.close()}
   const bFault={balanceHold:true},balance=await setup(true,language,bFault);try{
    await balance.p.goto(base+'/');await balance.p.locator('[data-place-bet]').waitFor();for(let i=0;i<100&&!balance.requests.some(x=>x.path==='/api/user/1');i++)await balance.p.waitForTimeout(50);
    assert(balance.requests.some(x=>x.path==='/api/user/1'));balance.sockets.at(-1).send(JSON.stringify({type:'balance_update',data:{balance:150000.75}}));await balance.p.locator('[data-header-balance]').getByText(/150,000/).waitFor();
    bFault.balanceHold=false;balance.release();await balance.p.waitForTimeout(500);const text=await balance.p.locator('[data-header-balance]').innerText();assert(text.includes('150,000'));assert(!text.includes('.75'));assert(!text.includes('120,000'));assert.deepEqual(balance.errors,[]);report.checks.push({language,case:'new socket balance survives late HTTP; balance has no decimal text',text,passed:true});
   }finally{await balance.close()}
   const profileRace=await setup(true,language);try{
    const waiters=[];let reading=false;await profileRace.c.route('**/api/user/profile/1',async route=>{reading=true;await new Promise(r=>waiters.push(r));await route.fulfill({json:profile})});
    await profileRace.c.route('**/api/user/1',route=>route.fulfill({json:{...user,balance:150000}}));
    await profileRace.p.goto(base+'/profile');for(let i=0;i<100&&!reading;i++)await profileRace.p.waitForTimeout(25);assert(reading);for(let i=0;i<100&&!profileRace.sockets.length;i++)await profileRace.p.waitForTimeout(25);profileRace.sockets.at(-1).send(JSON.stringify({type:'balance_update',data:{balance:150000}}));await profileRace.p.locator('[data-header-balance]').getByText(/150,000/).waitFor();waiters.splice(0).forEach(r=>r());await profileRace.p.locator('.account-wallet').waitFor();const walletText=await profileRace.p.locator('.account-wallet').innerText();assert(walletText.includes('150,000'));assert(!walletText.includes('120,000'));assert.deepEqual(profileRace.errors,[]);report.checks.push({language,case:'profile wallet uses canonical balance after a stale full-profile response',passed:true});
   }finally{await profileRace.close()}
   const lFault={frozen:true,logoutError:true},logout=await setup(true,language,lFault);try{
    await logout.p.goto(base+'/');await logout.p.getByRole('button',{name:labels[language].logout,exact:true}).click();await logout.p.waitForURL('**/preview');assert.equal(await logout.p.evaluate(()=>localStorage.getItem('token')),null);const notice=logout.p.locator('[data-logout-confirmation]');await notice.waitFor();assert((await notice.innerText()).includes(labels[language].logout_server_unconfirmed));
    await logout.p.waitForTimeout(250);await logout.p.reload();await notice.waitFor();assert.equal(await logout.p.evaluate(()=>localStorage.getItem('token')),null);
    await logout.p.goto(base+'/login');await logout.p.locator('input[name=identifier]').fill('09123456789');await logout.p.locator('input[name=password]').fill('Disposable fixture password');await logout.p.locator('.auth-submit').click();await logout.p.locator('[data-auth-panel=login]').getByRole('alert').waitFor();assert.equal(logout.requests.filter(x=>x.path==='/api/auth/login').length,0,'a new login cannot discard unconfirmed old revocation');assert(await logout.p.evaluate(()=>!!localStorage.getItem('session:logout-pending')));
    lFault.logoutError=false;await notice.getByRole('button').click();await notice.waitFor({state:'detached'});assert(logout.requests.some(x=>x.path==='/api/auth/me'));assert.deepEqual(logout.errors,[]);report.checks.push({language,case:'local logout plus visible server failure; reload and canonical retry confirm revocation',passed:true});
   }finally{await logout.close()}
  }
  for(const [width,height] of [[390,844],[768,1024]]){
   const s=await setup(true,'my');try{await s.p.setViewportSize({width,height});await s.p.goto(base+'/');await s.p.locator('[data-header-balance]').waitFor();await s.p.waitForTimeout(500);const resources=await s.p.evaluate(()=>performance.getEntriesByType('resource').map(r=>new URL(r.name).pathname));assert(!resources.includes('/brand-myanmar.webp'));assert(resources.some(r=>r.includes('brand-myanmar-96.webp')));assert(!resources.some(r=>/vip\d\.png$/.test(r)));if(width<400)assert(!resources.some(r=>/\/vip\//.test(r)));else assert(resources.some(r=>r==='/vip/vip1-96.webp'));report.checks.push({case:'responsive optimized header assets',width,assets:resources.filter(r=>/brand-|\/vip\//.test(r)),passed:true})}finally{await s.close()}
  }
 }finally{await browser.close();report.unhandledApi=[...report.unhandledApi];fs.writeFileSync(out+'/results.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report.checks,null,2));}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
