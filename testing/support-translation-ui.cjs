// Real built user/finance interfaces with every API, websocket and write mocked.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'..'),base=process.env.CHAT_UI_BASE||'http://127.0.0.1:4399',origin=new URL(base).origin,local=['127.0.0.1','localhost'].includes(new URL(base).hostname),out=process.env.CHAT_UI_OUT||'/tmp/support-translation-ui';
assert(local||(origin==='https://galonegalone.com'&&process.env.CHAT_UI_HOSTED==='1'),'Hosted checks require opt-in and mock every business action');fs.mkdirSync(out,{recursive:true});
const now=()=>new Date().toISOString(),report={checks:[],errors:[],mode:'Real static assets; all account, chat, translation, finance and socket actions mocked'};
(async()=>{let server;const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox'],...(!local&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
 if(local){server=http.createServer((req,res)=>{if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end()}const pathname=new URL(req.url,origin).pathname,finance=pathname.startsWith('/finance-staff'),dir=path.join(root,finance?'admin/dist-finance-staff':'user/dist');let file=path.resolve(dir,'.'+(finance?pathname.replace(/^\/finance-staff/,''):pathname));if(!file.startsWith(dir+'/')||!fs.existsSync(file)||!fs.statSync(file).isFile())file=dir+'/index.html';res.setHeader('Content-Type',({'.html':'text/html','.js':'application/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res)});await new Promise(resolve=>server.listen(Number(new URL(base).port),'127.0.0.1',resolve))}
 const check=async(name,fn)=>{await fn();report.checks.push(name);console.log('PASS '+name)};
 async function setup(member=true,language='ch',finance=false){
  const c=await browser.newContext({viewport:finance?{width:1440,height:900}:{width:390,height:844},serviceWorkers:'block',ignoreHTTPSErrors:!local,reducedMotion:'reduce'}),writes=[],reads=[],receipts=new Map(),state={translation:'error',enabled:true,owner:false,stale:false,drop:false,frozen:true,version:3};
  const source='ငွေ 10,000 ကျပ်၊ ဖုန်း +959123456၊ အမှတ် AG001 ကို စစ်ဆေးပေးပါ။',translated='请核对 10,000 缅币，电话 +959123456，编号 AG001。',messages=[{id:1,author_role:'staff',body:source,created_at:now()}];
  const user={user_id:1,username:'Fixture Player',phone:'09123456789',balance:120000,commission_balance:25000,verified_recharge_amount:10000,role:'user',is_frozen:false,language,vip_level:1};
  const settings={betting_status:'close',video_status:'pause',video:''},drawing={id:999990,status:'open',operation:'open',resultOne:'none',resultTwo:'none',resultThree:'none',game_paused:true,created_at:now(),betting_state:{type:'game_paused',can_bet:false,results:[]}},empty={history:[],rounds:[],notifications:[],bonuses:[],pending_withdrawals:[],pending_recharges:[],pending_commission_withdrawals:[],unread_count:0,unclaimed_count:0,count:0,one_bets:[],two_bets:[],videos:[]};
  const payment={revision:1,server_time:now(),services:{deposit:{open:true,mode:'AUTO'},withdraw:{open:true,mode:'AUTO'}}};
  await c.addInitScript(({member,language})=>{localStorage.setItem('language',language);if(member)localStorage.setItem('token','fixture-only-no-account');window.AudioContext=undefined;window.webkitAudioContext=undefined},{member,language});
  await c.routeWebSocket('**/*',s=>s.onMessage(()=>{}));
  await c.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url()),p=u.pathname;if(u.origin!==origin)return r.abort();if(!p.startsWith('/api/'))return r.continue();reads.push(p+u.search);if(req.method()!=='GET')writes.push({path:p,body:req.postDataJSON()});const json=(data,status=200)=>r.fulfill({status,json:data});
   if(p==='/api/finance-staff/session')return json({staff:{id:7,actor:'finance#7',name:'Fixture Finance',role:'finance_staff'},csrf:'fixture-csrf'});
   if(p==='/api/finance-staff/config')return json({environment:'production',real_money:true,permissions:{unfreeze:'finance_origin'},notifications:{},rejections:{},large_amount:500000});
   if(p==='/api/finance-staff/summary')return json({environment:'production',real_money:true,payment,deposit:{pending_count:0,pending_amount:0,today_count:0,today_amount:0},withdraw:{pending_count:0,pending_amount:0,today_count:0,today_amount:0},commission:{pending_count:0,pending_amount:0},open_alerts:0,my_withdrawals:0,holds:0});
   if(p==='/api/finance-staff/payment')return json(payment);
   if(p==='/api/finance-staff/users')return json({data:[{user_id:42,username:'Fixture Player',phone:user.phone,balance:120000,is_frozen:state.frozen,open_alerts:0}],total:1,page:1,total_pages:1});
   if(p==='/api/finance-staff/users/42/unfreeze'){
    assert.equal(req.headers()['x-finance-csrf'],'fixture-csrf');const b=req.postDataJSON();assert.equal(b.expected_version,3);assert(b.operation_id.length>=12);assert(b.reason.length>5);
    if(state.owner)return json({detail:'အဓိကစီမံခန့်ခွဲသူကသာ ပြန်ဖွင့်နိုင်ပါသည်။'},403);
    if(state.stale){state.version=4;return json({detail:'အကောင့်ပိတ်ထားမှု ပြောင်းသွားပါပြီ။ ပြန်စစ်ပေးပါ။'},409)}
    state.frozen=false;state.version++;receipts.set(b.operation_id,{action:'unfreeze',user_id:42});if(state.drop){state.drop=false;return r.abort('connectionreset')}return json({ok:true,result:'unfreeze'});
   }
   if(p.startsWith('/api/finance-staff/operations/')){const receipt=receipts.get(p.split('/').at(-1));return json(receipt?{found:true,...receipt}:{found:false})}
   if(p==='/api/finance-staff/users/42')return json({user:{...user,user_id:42,is_frozen:state.frozen,freeze_reason:'စမ်းသပ် စစ်ဆေးချက်',account_freeze_by:state.owner?'owner#1':'finance#7',account_freeze_version:state.version,can_unfreeze:state.frozen&&!state.owner,account_restricted:true,can_release_account_review:false,account_restriction_reason:'သီးခြား ငွေစာရင်းစစ်ဆေးမှု',account_review_version:1,withdrawable_amount:20000,withdrawal_restricted_amount:100000,withdraw_hold:0,turnover_remaining:0,deposited:0,withdrawn:0},deposits:[],withdrawals:[],risks:[],notes:[],notifications:[],bets:[]});
   if(p.startsWith('/api/finance-staff/'))return json({data:[],total:0,total_pages:1,page:1});
   if(p==='/api/support/guest/session')return json({guest:{id:1,owner_id:'guest:1',name:'Fixture Guest',language}});
   if(/\/chat\/messages\/\d+\/translation$/.test(p)){assert.equal(req.method(),'POST');assert.equal(req.postDataJSON().language,language);return state.translation==='error'?json({detail:'Fixture provider unavailable'},503):json({status:'ready',target:language,text:translated})}
   if(/^\/api\/support\/(?:guest\/)?chat$/.test(p))return json({translation_enabled:state.enabled,conversation:{id:1,status:'open',user_read_id:0,staff_read_id:0},messages:messages.filter(m=>m.id>Number(u.searchParams.get('after')||0)),has_older:false,has_newer:false,next_before:null,staff_online:true});
   if(/^\/api\/support\/(?:guest\/)?chat\/(?:unread|read)$/.test(p))return json({ok:true,unread_count:0,staff_online:true});
   if(p==='/api/user/change-language')return json({success:true});
   if(p==='/api/auth/me'||p==='/api/user/1')return json(user);
   if(p.startsWith('/api/init/'))return json({user,drawing,settings,recent_bets:empty,drawing_history:[],current_bets:{drawing_id:drawing.id,bets:{one:[],two:[]},total_bets:0},pending_withdrawals:[],withdraw_history:[],pending_recharges:[],recharge_history:[],private_notifications:[],unread_notification_count:0,public_notifications:[],bonuses:[],unclaimed_bonus_count:0,system_notifications:[],system_notifications_unread_count:0});
   if(p==='/api/settings')return json(settings);if(p==='/api/drawing/current')return json(drawing);if(p==='/api/live-display')return json({mode:'youtube',live_ended:true,video_status:'pause'});if(p==='/api/push/prompt')return json({should_ask:false,subscribed:false});if(p==='/api/time')return json({remaining_sec:0});
   if(req.method()!=='GET')throw Error('Unexpected mocked write '+p);return json(empty);
  });
  const p=await c.newPage();p.setDefaultTimeout(12000);p.on('pageerror',e=>report.errors.push(e.message));return{c,p,state,writes,reads,source,translated,messages,close:()=>c.close()};
 }
 try{
  for(const member of [true,false])await check((member?'Member':'Guest')+' sees automatic Chinese replies, original text and retry without losing a typed reply',async()=>{
   const s=await setup(member);try{await s.p.goto(origin+(member?'/customer-service':'/preview/customer-service-preview'));const message=s.p.locator('[data-chat-message="1"]'),draft=s.p.locator('#support-message-input');await draft.waitFor();await message.locator('.support-translation-note button').waitFor();assert.equal(await message.locator('.support-translated-copy>p').innerText(),s.source);await draft.fill('我正在输入的回复');s.state.translation='ready';await message.locator('.support-translation-note button').click();await s.p.waitForFunction(text=>document.querySelector('[data-chat-message="1"] .support-translated-copy>p')?.textContent===text,s.translated);assert.equal(await draft.inputValue(),'我正在输入的回复');await message.locator('summary').click();assert.equal(await message.locator('details p').innerText(),s.source);
    for(const size of [{width:320,height:568},{width:390,height:844},{width:844,height:390}]){await s.p.setViewportSize(size);assert(await s.p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await s.p.screenshot({path:path.join(out,(member?'member':'guest')+'-translation-'+size.width+'.png')})}
    assert.equal(s.writes.filter(w=>w.path.endsWith('/messages')).length,0);assert(s.writes.filter(w=>w.path.endsWith('/translation')).every(w=>w.path.includes(member?'/support/chat/':'/support/guest/chat/')));
   }finally{await s.close()}
  });
  await check('Same-language replies and an unconfigured provider leave original chat intact without translation requests',async()=>{
   for(const language of ['my','ch']){const s=await setup(true,language);try{s.state.enabled=language==='my';await s.p.goto(origin+'/customer-service');await s.p.locator('#support-message-input').waitFor();assert.equal(await s.p.locator('[data-chat-message="1"] .support-translated-copy>p').innerText(),s.source);assert.equal(await s.p.locator('.support-translation-note').count(),0);assert.equal(s.writes.filter(w=>w.path.endsWith('/translation')).length,0)}finally{await s.close()}}
  });
  for(const mode of ['success','stale','lost-response','owner'])await check('Finance login unfreeze: '+mode,async()=>{
   const s=await setup(false,'my',true);try{s.state.owner=mode==='owner';s.state.stale=mode==='stale';s.state.drop=mode==='lost-response';await s.p.goto(origin+'/finance-staff/');await s.p.getByRole('button',{name:'ကစားသူအကောင့်များ',exact:true}).click();await s.p.getByRole('button',{name:'အကောင့် 42 ကြည့်မည်',exact:true}).click();const panel=s.p.locator('.user-panel'),button=panel.getByRole('button',{name:'အကောင့်ဝင်ခွင့် ပြန်ဖွင့်မည်',exact:true}).first();
    if(mode==='owner'){assert.equal(await button.count(),0);assert((await panel.innerText()).includes('အဓိကစီမံခန့်ခွဲသူ'));assert.equal(s.writes.length,0);return}
    await button.click();const dialog=s.p.locator('.finance-modal'),confirm=dialog.getByRole('button',{name:'အတည်ပြုမည်',exact:true});assert(await confirm.isDisabled());await dialog.locator('textarea').fill('စစ်ဆေးပြီး အကောင့်ဝင်ခွင့် ပြန်ဖွင့်ပေးရန်');await dialog.locator('[data-finance-draft=saved]').waitFor();assert((await dialog.innerText()).includes('ငွေစာရင်း စစ်ဆေးရေးကန့်သတ်ချက်'));await s.p.screenshot({path:path.join(out,'unfreeze-confirm-'+mode+'.png')});await confirm.click();
    if(mode==='stale'){await dialog.getByText('အကောင့်ပိတ်ထားမှု ပြောင်းသွားပါပြီ။ ပြန်စစ်ပေးပါ။',{exact:true}).waitFor();await s.p.waitForFunction(()=>{const buttons=[...document.querySelectorAll('.finance-modal button')];return buttons.some(b=>b.textContent==='အတည်ပြုမည်'&&b.disabled)});assert(s.state.frozen)}else{await dialog.waitFor({state:'detached'});assert(!s.state.frozen);assert((await panel.innerText()).includes('သီးခြား ငွေစာရင်းစစ်ဆေးမှု'))}
    assert.equal(s.writes.filter(w=>w.path.endsWith('/unfreeze')).length,1);
   }finally{await s.close()}
  });
  assert.deepEqual(report.errors,[]);
 }finally{await browser.close();if(server)await new Promise(resolve=>server.close(resolve));fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2))}
})().catch(error=>{console.error(error.stack);process.exitCode=1});
