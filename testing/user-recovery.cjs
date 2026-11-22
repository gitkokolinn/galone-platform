const {chromium}=require('playwright');
const fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..'),out=process.env.RECOVERY_OUT||'/tmp/galone-recovery-browser',base=process.env.RECOVERY_BASE||'http://127.0.0.1:4201';
const labels={my:require(root+'/user/src/locales/my.json'),ch:require(root+'/user/src/locales/ch.json')};
const now=()=>new Date().toISOString();
const user={user_id:'1',username:'Audit Fixture',phone:'09123456789',balance:120000,commission_balance:25000,verified_recharge_amount:10000,total_wagered:10000,last_recharge_amount:10000,role:'user',is_frozen:false,vip_level:1,lifetime_deposit:10000,language:'my'};
const profile={...user,is_agent:true,all_time_commission:1000,created_at:'2026-11-01T12:00:00Z',activity_date:'2026-11-22',activity_timezone:'Asia/Yangon',direct_invites:2,second_level_invites:1,today_deposit:10000,all_time_deposit:10000,today_withdraw:0,all_time_withdraw:0,today_bet_amount:5000,today_bet_count:4,all_time_bet_amount:10000,all_time_bet_count:8,inviter_id:null,inviter_username:null,second_inviter_id:null,second_inviter_username:null};
const drawing={id:999990,status:'closed',operation:'break',resultOne:'ကျား',resultTwo:'ဆင်',resultThree:'ငါး',game_paused:false,created_at:now(),ended_at:now(),betting_state:{type:'closed_for_today',can_bet:false,results:[]}};
const settings={betting_status:'open',video_status:'pause',video:'',support_telegram:{username:'FixtureSupport',url:'https://t.me/FixtureSupport'}};
const program={direct_rate:2,second_rate:1,min_deposit:10000,milestones:[{players:5,amount:10000},{players:10,amount:10000}]};
const vip={level:1,lifetime_deposit:10000,benefits:{daily_first_deposit_bonus_pct:3,loss_cashback_pct:2},next_level:{level:2,required_deposit:50000,remaining:40000,benefits:{daily_first_deposit_bonus_pct:4,loss_cashback_pct:3}},levels:[{level:1,min_deposit:0,daily_first_deposit_bonus_pct:3,loss_cashback_pct:2},{level:2,min_deposit:50000,daily_first_deposit_bonus_pct:4,loss_cashback_pct:3}],daily_bonus:{received_today:false,today_amount:0},upgrade_history:[]};
const bets={drawing_id:drawing.id,bets:{one:[],two:[]},total_bets:0};
const empty={history:[],rounds:[],notifications:[],bonuses:[],pending_withdrawals:[],pending_recharges:[],pending_commission_withdrawals:[],unread_count:0,unclaimed_count:0,count:0,one_bets:[],two_bets:[],videos:[]};
const report={baseline:'bc906097bdf0acf398dff485e7f5f36d91cea1bd',mode:'read-only; every API/WS intercepted; no production actions',routes:[],reproductions:[],unhandledApi:new Set()};

const assert=require('node:assert/strict');
const local=['127.0.0.1','localhost'].includes(new URL(base).hostname);
assert(local||(process.env.RECOVERY_HOSTED==='1'&&base==='https://galonegalone.com'),'Hosted recovery checks require explicit opt-in and mock all APIs');
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox'],...(!local&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
 async function setup(member=true,language='my',fault={}){
  const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',ignoreHTTPSErrors:true,reducedMotion:'reduce',isMobile:true,hasTouch:true});
  const errors=[],requests=[],release=[];let codeRequests=0;
  await c.addInitScript(({member,language})=>{localStorage.setItem('language',language);if(member)localStorage.setItem('token','read-only-audit-fixture');},{member,language});
  await c.routeWebSocket('**/ws/**',ws=>ws.onMessage(()=>{}));
  await c.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url()),p=u.pathname;
   if(u.origin!==base)return route.abort();
   if(fault.chunk&&/\/assets\/profile-.*\.js$/.test(p))return route.abort('failed');
   if(!p.startsWith('/api/'))return route.continue();
   requests.push({path:p,method:req.method(),body:req.postData()});
   const json=(data,status=200)=>route.fulfill({status,json:data});
   if(p==='/api/recharge'&&req.method()==='POST'&&fault.hangPay){await new Promise(r=>release.push(r));return json({recharge_id:987,success:true});}
   if(p==='/api/auth/login')return json({...user,token:'recovery-fixture-only'});
   if(p==='/api/auth/me')return json({...user,language},fault.session?503:200);
   if(p.startsWith('/api/user/profile/'))return json(profile);
   if(p==='/api/user/1')return json({...user,language});
   if(p.startsWith('/api/init/'))return json({user:{...user,language},drawing,settings,recent_bets:empty,drawing_history:[],current_bets:bets,pending_withdrawals:[],withdraw_history:[],pending_recharges:[],recharge_history:[],private_notifications:[],unread_notification_count:0,public_notifications:[],bonuses:[],unclaimed_bonus_count:0,system_notifications:fault.reminder?[{id:8,title:'တိုက်ရိုက် အချိန်ပြောင်းလဲမှု',message:'ယနေ့တိုက်ရိုက်ပွဲစဉ်ကို ခဏရပ်နားထားပါသည်။',notification_type:'reminder',read:false,created_at:now()}]:[],system_notifications_unread_count:fault.reminder?1:0});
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
   if(p==='/api/time')return json({remaining_sec:0});
   if(req.method()!=='GET')return json({ok:true,success:true});
   report.unhandledApi.add(p);return json(empty);
  });
  const p=await c.newPage();p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));
  return {c,p,errors,requests,getCodeRequests:()=>codeRequests,close:async()=>{release.forEach(r=>r());await c.unrouteAll({behavior:'ignoreErrors'});await c.close()}};
 }
 try{
  for(const language of ['my','ch']){
   const t=labels[language];
   const bad=await setup(true,language);await bad.p.goto(base+'/not-a-page',{waitUntil:'domcontentloaded'});await bad.p.getByRole('heading',{name:t.page_missing_title,exact:true}).waitFor();await bad.p.getByRole('link',{name:t.page_home,exact:true}).waitFor();await bad.close();
   const chunk=await setup(true,language,{chunk:true});await chunk.p.goto(base+'/profile',{waitUntil:'domcontentloaded'});await chunk.p.getByRole('heading',{name:t.page_error_title,exact:true}).waitFor();await chunk.p.getByRole('button',{name:t.page_retry,exact:true}).waitFor();await chunk.p.screenshot({path:path.join(out,'chunk-'+language+'.png')});await chunk.close();
   const reminder=await setup(true,language,{reminder:true});await reminder.p.goto(base+'/notifications?tab=system',{waitUntil:'domcontentloaded'});await reminder.p.locator('.inbox-row').first().waitFor();assert.equal(await reminder.p.locator('.inbox-context-link').count(),0);await reminder.close();
   const guest=await setup(false,language);await guest.p.goto(base+'/withdraw?from=notice',{waitUntil:'domcontentloaded'});await guest.p.waitForURL(/login\?next=/);assert.equal(new URL(guest.p.url()).searchParams.get('next'),'/withdraw?from=notice');await guest.p.locator('input[name=identifier]').fill('fixture');await guest.p.locator('input[name=password]').fill('Password#2026');await guest.p.locator('button[type=submit]').click();await guest.p.waitForURL(base+'/withdraw?from=notice');assert.equal(guest.errors.length,0);await guest.close();
   const chat=await setup(true,language);await chat.p.goto(base+'/customer-service',{waitUntil:'domcontentloaded'});await chat.p.locator('#support-message-input').waitFor();await chat.p.locator('input[type=file]').setInputFiles({name:'unsupported.exe',mimeType:'application/x-msdownload',buffer:Buffer.from('not executable')});assert.equal(await chat.p.locator('.support-selected-file').count(),0);assert(await chat.p.getByRole('button',{name:t.support_send,exact:true}).isDisabled());await chat.p.getByRole('alert').waitFor();
   await chat.p.locator('input[type=file]').setInputFiles({name:'receipt.txt',mimeType:'text/plain',buffer:Buffer.from('local fixture receipt')});await chat.p.getByRole('button',{name:t.support_send,exact:true}).click();await chat.p.getByRole('button',{name:t.support_upload_cancel,exact:true}).click();await chat.p.getByText(t.support_upload_cancelled,{exact:true}).waitFor();const first=chat.requests.find(r=>r.path==='/api/support/chat/attachments');assert(first);assert.equal(chat.errors.length,0);await chat.close();
   report.reproductions.push({language,notFound:true,chunkRecovery:true,contextualActions:true,loginDestination:true,fileGuard:true,uploadCancellation:true});
  }
  await Promise.all(['my','ch'].map(async language=>{
   const h=await setup(true,language,{hangPay:true}),t=labels[language];await h.p.goto(base+'/recharge',{waitUntil:'domcontentloaded'});for(const[id,value]of Object.entries({accountHolderName:'Fixture Sender',phoneNumber:'09123456789',transactionId:'00001',amount:'5000'}))await h.p.locator('#recharge-'+id).fill(value);await h.p.locator('.wallet-submit button').click();const dialog=h.p.getByRole('dialog',{name:t.wallet_review_title,exact:true});await dialog.getByRole('button',{name:t.wallet_send_request,exact:true}).click();await h.p.locator('[data-payment-receipt]').waitFor({timeout:16000});assert.equal(await h.p.locator('[data-payment-review][aria-busy=true]').count(),0);const posts=h.requests.filter(r=>r.path==='/api/recharge'&&r.method==='POST');assert.equal(posts.length,1);assert(JSON.parse(posts[0].body).client_request_id);assert(await h.p.locator('[data-payment-receipt]').getByRole('button',{name:t.close,exact:true}).isEnabled());await h.p.screenshot({path:path.join(out,'deadline-'+language+'.png')});await h.close();
   const agent=await setup(true,language,{hang:true});await agent.p.goto(base+'/agent-center',{waitUntil:'domcontentloaded'});await agent.p.getByRole('button',{name:t.refresh,exact:true}).first().waitFor({timeout:16000});assert.equal(agent.errors.length,0);await agent.close();report.reproductions.push({language,boundedPayment:true,requestIdentity:true,boundedAgentFetch:true});
  }));
 }finally{await browser.close();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2));}
 console.log('PASS: user recovery, payment deadline and chat fault checks (MY/CH)');
})().catch(e=>{console.error(e.stack);process.exitCode=1});
