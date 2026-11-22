const {chromium}=require('playwright');
const assertBetDockPinned=require('./assert-bet-dock.cjs');
const fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..'),out=process.env.GUEST_OUT||'/tmp/galone-guest-browser',base=process.env.GUEST_BASE||'http://127.0.0.1:4201';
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
assert(local||(process.env.GUEST_HOSTED==='1'&&base==='https://galonegalone.com'),'Hosted recovery checks require explicit opt-in and mock all APIs');
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox'],...(!local&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
 async function setup(member=true,language='my',fault={}){
  const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',ignoreHTTPSErrors:true,reducedMotion:'reduce',isMobile:true,hasTouch:true});
  const errors=[],requests=[],release=[],guestMessages=[],guestSockets=[];let codeRequests=0;
  await c.addInitScript(({member,language})=>{localStorage.setItem('language',language);if(member)localStorage.setItem('token','read-only-audit-fixture');},{member,language});
  await c.routeWebSocket('**/api/support/guest/events',ws=>{guestSockets.push(ws);ws.onMessage(()=>{});ws.send(JSON.stringify({type:'ready'}))});
  await c.routeWebSocket('**/ws/**',ws=>ws.onMessage(()=>{}));
  await c.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url()),p=u.pathname;
   if(u.origin!==base)return route.abort();
   if(fault.chunk&&/\/assets\/profile-.*\.js$/.test(p))return route.abort('failed');
   if(!p.startsWith('/api/'))return route.continue();
   requests.push({path:p,method:req.method(),body:req.postData()});
   const json=(data,status=200)=>{if(data===drawing)data={...drawing,server_time:now()};else if(data?.drawing===drawing)data={...data,drawing:{...drawing,server_time:now()}};return route.fulfill({status,json:data})};
   if(p==='/api/recharge'&&req.method()==='POST'&&fault.hangPay){await new Promise(r=>release.push(r));return json({recharge_id:987,success:true});}
   if(p==='/api/auth/login')return json({...user,token:'recovery-fixture-only'});
   if(p==='/api/support/guest/session')return json({guest:{id:81,owner_id:'guest:81',name:'ဧည့်သည် #81',language}});
   if(p==='/api/support/guest/chat')return json({conversation:{id:901,status:'open',user_read_id:0,staff_read_id:0},messages:guestMessages,has_older:false,has_newer:false,next_before:null,staff_online:true});
   if(p==='/api/support/guest/chat/messages'){const body=req.postDataJSON();if(body.owner_id!=='guest:81')throw Error('guest owner mismatch');const message={id:guestMessages.length+1,author_role:'user',client_id:body.client_id,body:body.text,created_at:now()};guestMessages.push(message);return json({conversation_id:901,message});}
   if(p==='/api/support/guest/chat/attachments'&&req.method()==='POST'){const message={id:guestMessages.length+1,author_role:'user',client_id:'fixture-attachment',body:'',created_at:now(),attachment:{id:71,name:'help.txt',mime:'text/plain',bytes:15}};guestMessages.push(message);return json({conversation_id:901,message});}
   if(p==='/api/support/guest/chat/attachments/71')return route.fulfill({contentType:'text/plain',body:'Guest support file'});
   if(p==='/api/support/guest/chat/read')return json({ok:true});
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
  return {c,p,errors,requests,guestMessages,guestSockets,getCodeRequests:()=>codeRequests,close:async()=>{release.forEach(r=>r());await c.unrouteAll({behavior:'ignoreErrors'});await c.close()}};
 }

 try{
  for(const language of ['my','ch']){
   const h=await setup(false,language),p=h.p,t=labels[language],text=language==='my'?'အကောင့်မဖွင့်ဘဲ မေးမြန်းချင်ပါတယ်။':'我还没有注册，想咨询客服。';
   await p.goto(base+'/preview/customer-service-preview',{waitUntil:'domcontentloaded'});await p.locator('#support-message-input').waitFor();assert.equal(await p.locator('.support-guest-badge').innerText(),t.support_guest_label);assert.equal(await p.locator('.user-support-shell a[href^="/login"]').count(),0);
   await p.locator('#support-message-input').fill(text);await p.getByRole('button',{name:t.support_send,exact:true}).click();await p.locator('.support-message.mine').getByText(text,{exact:true}).waitFor();
   h.guestMessages.push({id:2,author_role:'staff',body:'မင်္ဂလာပါ 你好',created_at:now()});for(const socket of h.guestSockets)socket.send(JSON.stringify({type:'chat_changed',conversation_id:901}));await p.getByText('မင်္ဂလာပါ 你好',{exact:true}).waitFor({timeout:2500});
   await p.locator('input[type=file]').setInputFiles({name:'help.txt',mimeType:'text/plain',buffer:Buffer.from('Guest support file')});await p.getByRole('button',{name:t.support_send,exact:true}).click();await p.locator('[data-chat-attachment="71"]').waitFor();
   await p.reload({waitUntil:'domcontentloaded'});await p.getByText(text,{exact:true}).waitFor();assert.equal(await p.locator('.support-message.mine').count(),2);
   await p.goto(base+'/customer-service',{waitUntil:'domcontentloaded'});await p.waitForURL(base+'/preview/customer-service-preview');await p.locator('#support-message-input').waitFor();
   for(const width of [320,390,768,1440]){await p.setViewportSize({width,height:844});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}
   assert(!h.requests.some(r=>['/api/auth/register','/api/auth/login'].includes(r.path)));assert(h.requests.some(r=>r.path==='/api/support/guest/chat/messages'));assert.equal(h.errors.length,0);await p.screenshot({path:path.join(out,'guest-chat-'+language+'.png')});await h.close();console.log('PASS '+language+': guest contact, immediate reply, files, history reload, direct entry and responsive layout');
  }
  for(const language of ['my','ch'])for(const member of [true,false]){
   Object.assign(drawing,{id:991000,status:'closed',operation:'long_refund',resultOne:'refund',resultTwo:'refund',resultThree:'refund',cancel_reason:'timeout',game_paused:true,tilted_video:null,ended_at:new Date(Date.now()-6000).toISOString(),betting_state:{type:'cancelled_refund',can_bet:false,results:['refund','refund','refund']}});
   const h=await setup(member,language),p=h.p,home=base+(member?'/':'/preview');await p.goto(home,{waitUntil:'domcontentloaded'});await p.locator('[data-result-tone="refund"]').first().waitFor();
   const read=()=>p.evaluate(()=>JSON.parse(sessionStorage.getItem('galone:round-notice-deadlines:v1')||'[]').find(r=>r[0]===991000)?.[1]);let deadline;for(let i=0;i<20&&!(deadline=await read());i++)await p.waitForTimeout(20);assert(Number.isFinite(deadline));
   await p.goto(base+(member?'/profile':'/preview/how-to-play-preview'),{waitUntil:'domcontentloaded'});await p.goto(home,{waitUntil:'domcontentloaded'});assert((await read())<=deadline,'a remount may shorten but never extend the original deadline');await p.waitForTimeout(Math.max(0,deadline-Date.now()+100));await p.locator('[data-game-paused]').waitFor();assert.equal(await p.locator('[data-result-tone="refund"]').count(),0);
   for(const[width,height]of[[320,568],[360,740],[390,844],[430,932],[768,1024],[844,390],[390,420],[1440,900]]){await p.setViewportSize({width,height});await p.waitForTimeout(100);await assertBetDockPinned(p,language+' '+(member?'member':'guest')+' after auto cancellation '+width+'x'+height);assert.equal(await p.locator('[data-place-bet]').getAttribute('data-bet-state'),'paused');assert.equal(await p.locator('[data-place-bet]').isDisabled(),true)}
   await p.setViewportSize({width:390,height:844});await p.screenshot({path:path.join(out,'auto-cancel-dock-'+language+'-'+(member?'member':'guest')+'.png')});
   await p.reload({waitUntil:'domcontentloaded'});await p.locator('[data-game-paused]').waitFor();await assertBetDockPinned(p,'reload after expired auto cancellation');assert.equal(await p.locator('[data-result-tone="refund"]').count(),0);assert((await read())<=deadline,'a remount may shorten but never extend the original deadline');assert.equal(h.errors.length,0);await h.close();console.log('PASS '+language+' '+(member?'member':'guest')+': cancellation deadline survives navigation/reload; paused action stays pinned without scrolling at eight sizes');
  }
  for(const language of ['my','ch']){
   Object.assign(drawing,{id:991100,status:'closed',operation:'continue',resultOne:'refund',resultTwo:'refund',resultThree:'refund',cancel_reason:'an_sao',game_paused:false,tilted_video:{status:'waiting',url:null,duration_ms:null,published_at:null,show_until_at:null},ended_at:now(),betting_state:{type:'cancelled_refund',can_bet:false,results:['refund','refund','refund']}});
   const captures=[];
   for(const member of [true,false]){const h=await setup(member,language),p=h.p;await p.goto(base+(member?'/':'/preview'),{waitUntil:'domcontentloaded'});await p.locator('[data-tilted-replay]').waitFor();const sizes=[];for(const[width,height]of[[320,568],[390,844],[768,1024],[1440,900]]){await p.setViewportSize({width,height});await p.waitForTimeout(100);sizes.push(await p.locator('[data-refund-title]').evaluate(el=>({font:getComputedStyle(el).fontSize,color:getComputedStyle(el).color,text:el.textContent})));assert(await p.locator('[data-tilted-replay]').evaluate(el=>el.scrollWidth<=el.clientWidth+1));}captures.push(sizes);assert.equal(h.errors.length,0);await p.screenshot({path:path.join(out,'tilted-'+language+'-'+(member?'member':'guest')+'.png')});await h.close()}
   assert.deepEqual(captures[0],captures[1],'shared public tilted presentation must match');console.log('PASS '+language+': member/preview tilted presentation matches across four widths');
  }
 }finally{await browser.close();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2));}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
