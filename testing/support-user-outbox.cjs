// Real built user/finance interfaces with every API, websocket and write mocked.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'..'),base=process.env.CHAT_UI_BASE||'http://127.0.0.1:4399',origin=new URL(base).origin,local=['127.0.0.1','localhost'].includes(new URL(base).hostname),out=process.env.CHAT_UI_OUT||'/tmp/support-user-outbox';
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
   const req=r.request(),u=new URL(req.url()),p=u.pathname;if(u.origin!==origin)return r.abort();if(!p.startsWith('/api/'))return r.continue();reads.push(p+u.search);if(req.method()!=='GET')writes.push({path:p,body:(()=>{try{return req.postDataJSON()}catch{return{multipart:true}}})()});const json=(data,status=200)=>r.fulfill({status,json:data});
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
   if(/^\/api\/support\/(?:guest\/)?chat\/receipts\//.test(p)){const m=messages.find(m=>m.client_id===p.split('/').at(-1));return json(m?{found:true,message:m}:{found:false})}
   if(/^\/api\/support\/(?:guest\/)?chat\/(?:messages|attachments)$/.test(p)&&req.method()==='POST'){
    const raw=req.postData()||'',field=name=>new RegExp('name="'+name+'"\\r\\n\\r\\n([^\\r]*)').exec(raw)?.[1]||'',b=p.endsWith('/attachments')?{client_id:field('client_id'),text:field('text')}:req.postDataJSON();state.sent=state.sent||[];state.sent.push(b);
    if(state.rejectOnce){state.rejectOnce=false;return r.abort('connectionreset')}
    let message=messages.find(m=>m.client_id===b.client_id);
    if(!message){message={id:messages.at(-1).id+1,author_role:'user',client_id:b.client_id,body:b.text,created_at:now()};messages.push(message)}
    if(state.dropOnce){state.dropOnce=false;return r.abort('connectionreset')}
    return json({message,conversation_id:1});
   }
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
  for(const member of [true,false])for(const accepted of [true,false])await check((member?'Member':'Guest')+' reload preserves outgoing identity; accepted='+accepted,async()=>{
   const s=await setup(member,'my');try{
    s.state.enabled=false;s.state[accepted?'dropOnce':'rejectOnce']=true;const text='မူလ စာပို့မှု '+member+' '+accepted;
    await s.p.goto(origin+(member?'/customer-service':'/preview/customer-service-preview'));const draft=s.p.locator('#support-message-input'),send=s.p.locator('.support-compose-row button[type=submit]');
    await draft.waitFor();await draft.fill(text);await send.click();await s.p.waitForFunction(()=>document.querySelector('[data-support-pending]')||document.querySelector('#support-message-input')?.value==='');
    await s.p.reload();await draft.waitFor();
    if(!accepted){await s.p.locator('[data-support-retry]').waitFor();await s.p.locator('[data-support-retry]').click()}
    await s.p.waitForFunction(()=>document.querySelector('#support-message-input')?.value==='');
    assert.equal(s.messages.filter(m=>m.body===text).length,1);assert.equal(s.state.sent.length,accepted?1:2);
    assert(s.state.sent.every(m=>m.client_id===s.state.sent[0].client_id));assert.equal(await s.p.locator('.support-message.mine').count(),1);
   }finally{await s.close()}
  });
  for(const member of [true,false])await check((member?'Member':'Guest')+' rejects empty/invalid files and preserves the previous valid selection',async()=>{
   const s=await setup(member,'my');try{await s.p.goto(origin+(member?'/customer-service':'/preview/customer-service-preview'));await s.p.locator('#support-message-input').waitFor();const picker=s.p.locator('.support-composer input[type=file]');
    await picker.setInputFiles({name:'empty.txt',mimeType:'text/plain',buffer:Buffer.alloc(0)});await s.p.locator('.support-composer [role=alert]').waitFor();assert.equal(await s.p.locator('.support-selected-file').count(),0);assert(await s.p.locator('.support-compose-row button[type=submit]').isDisabled());
    await picker.setInputFiles({name:'valid.txt',mimeType:'text/plain',buffer:Buffer.from('Real content')});await s.p.locator('.support-selected-file').waitFor();await picker.setInputFiles({name:'bad.exe',mimeType:'application/octet-stream',buffer:Buffer.from('bad')});assert((await s.p.locator('.support-selected-file').innerText()).includes('valid.txt'));assert(await s.p.locator('.support-compose-row button[type=submit]').isEnabled());assert.equal(s.writes.filter(w=>w.path.endsWith('/attachments')).length,0);
   }finally{await s.close()}
  });
  for(const [member,language] of [[true,'my'],[false,'ch']])await check((member?'Member':'Guest')+' long filename keeps the writing row visible above a short keyboard viewport',async()=>{
   const s=await setup(member,language);try{s.state.enabled=false;await s.p.goto(origin+(member?'/customer-service':'/preview/customer-service-preview'));const draft=s.p.locator('#support-message-input');await draft.waitFor();await draft.fill('စစ်ပေးပါ 中文');await s.p.locator('.support-composer input[type=file]').setInputFiles({name:'转账凭证'.repeat(30)+'.txt',mimeType:'text/plain',buffer:Buffer.from('Receipt')});
    for(const [width,height] of [[390,844],[390,568],[390,320],[320,320]]){await s.p.setViewportSize({width,height});await draft.focus();await s.p.evaluate(()=>dispatchEvent(new Event('resize')));await s.p.evaluate(()=>document.fonts.ready);await s.p.waitForTimeout(150);const geometry=await draft.evaluate(e=>{const r=e.getBoundingClientRect(),b=document.querySelector('.support-compose-row button[type=submit]').getBoundingClientRect(),shell=document.querySelector('.user-support-chat').getBoundingClientRect();return{input:r.bottom,top:r.top,button:b.bottom,limit:Math.min(shell.bottom,visualViewport.height),width:document.documentElement.scrollWidth,viewport:innerWidth}});assert(geometry.input<=geometry.limit+1,JSON.stringify(geometry));assert(geometry.button<=geometry.limit+1,JSON.stringify(geometry));assert(geometry.top>=0);assert(geometry.width<=geometry.viewport+1)}
   }finally{await s.close()}
  });
  for(const member of [true,false])await check((member?'Member':'Guest')+' views images in-app and defers read receipts behind the viewer',async()=>{
   const s=await setup(member,'my');try{s.state.enabled=false;s.messages.push({id:2,author_role:'staff',body:'Receipt',created_at:now(),attachment:{id:801,name:'receipt.png',mime:'image/png',bytes:68}});await s.c.route('**/api/support/**/attachments/801',r=>r.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZQmcAAAAASUVORK5CYII=','base64')}));await s.p.goto(origin+(member?'/customer-service':'/preview/customer-service-preview'));const open=s.p.locator('[data-chat-attachment="801"] .support-image-open');await open.waitFor();await open.click();await s.p.locator('.support-image-viewer[open]').waitFor();assert.equal(s.c.pages().length,1);
    s.messages.push({id:3,author_role:'staff',body:'While viewing a receipt',created_at:now()});await s.p.evaluate(()=>dispatchEvent(new Event('galone:support-changed')));await s.p.locator('[data-chat-message="3"]').waitFor();assert(!s.writes.some(w=>w.path.endsWith('/read')&&w.body.last_id===3));await s.p.keyboard.press('Escape');await s.p.locator('.support-image-viewer').waitFor({state:'detached'});await s.p.waitForFunction(()=>document.activeElement?.classList.contains('support-image-open'));await new Promise(resolve=>setTimeout(resolve,100));assert(s.writes.some(w=>w.path.endsWith('/read')&&w.body.last_id===3));assert.equal(s.c.pages().length,1);
   }finally{await s.close()}
  });
  for(const member of [true,false])await check((member?'Member':'Guest')+' file retry requires the original bytes and retains a newer draft',async()=>{
   const s=await setup(member,'my');try{s.state.enabled=false;s.state.rejectOnce=true;await s.p.goto(origin+(member?'/customer-service':'/preview/customer-service-preview'));const draft=s.p.locator('#support-message-input'),picker=s.p.locator('.support-composer input[type=file]');await draft.waitFor();await draft.fill('Original attachment');await picker.setInputFiles({name:'original.txt',mimeType:'text/plain',buffer:Buffer.from('AAAA')});await s.p.locator('.support-compose-row button[type=submit]').click();await s.p.locator('[data-support-pending]').waitFor();await s.p.reload();await s.p.locator('[data-support-retry]').waitFor();await draft.fill('New unsent draft');await picker.setInputFiles({name:'original.txt',mimeType:'text/plain',buffer:Buffer.from('BBBB')});await s.p.locator('.support-composer [role=alert]').waitFor();assert.equal(await s.p.locator('.support-selected-file').count(),0);assert.equal(s.state.sent.length,1);await picker.setInputFiles({name:'original.txt',mimeType:'text/plain',buffer:Buffer.from('AAAA')});await s.p.locator('.support-selected-file').waitFor();await s.p.locator('[data-support-retry]').click();await s.p.waitForFunction(()=>document.querySelector('.support-composer')?.getAttribute('aria-busy')==='false'&&!document.querySelector('[data-support-pending]'));assert.equal(await draft.inputValue(),'New unsent draft');assert.equal(s.state.sent.length,2);assert.equal(s.state.sent[0].client_id,s.state.sent[1].client_id);assert.equal(s.state.sent[1].text,'Original attachment');assert.equal(s.messages.filter(m=>m.body==='Original attachment').length,1);
   }finally{await s.close()}
  });
  assert.deepEqual(report.errors,[]);
 }finally{await browser.close();if(server)await new Promise(resolve=>server.close(resolve));fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2))}
})().catch(error=>{console.error(error.stack);process.exitCode=1});
