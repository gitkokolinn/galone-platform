// Every session, notification, wallet and socket action is intercepted. No
// customer, deposit, message or push is created on a hosted application.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'..'),out=process.env.DEPOSIT_CORRECTION_OUT||'/tmp/galone-deposit-correction';
(async()=>{let server,browser;const checks=[];fs.mkdirSync(out,{recursive:true});try{
 const dist=root+'/user/dist';server=http.createServer((req,res)=>{if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end()}let file=path.resolve(dist,'.'+new URL(req.url,'http://fixture').pathname);if(!file.startsWith(dist+'/')||!fs.existsSync(file)||!fs.statSync(file).isFile())file=dist+'/index.html';res.setHeader('Content-Type',({'.html':'text/html','.js':'application/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res)});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=process.env.DEPOSIT_CORRECTION_BASE||'http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({...(process.env.USE_BUNDLED_CHROMIUM==='1'?{}:{executablePath:'/usr/bin/chromium'}),args:['--no-sandbox']});
 for(const[language,method,width]of [['my','kpay',390],['ch','wave',320]]){
  const t=require('../user/src/locales/'+language+'.json'),errors=[],writes=[],c=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
  const user={user_id:'1',username:'tx_fixture',phone:'09123456789',balance:23000,commission_balance:0,vip_level:1,first_time_bonus:'claimed',push_prompted_at:'2026-01-01T00:00:00Z',language};
  const context={reason_code:'wrong_transaction_number',request_id:81,method};
  const notice={id:51,user_id:'1',type:'recharge',read:false,message:language==='my'?'ငွေလွှဲလုပ်ငန်းစဉ်နံပါတ် နောက်ဆုံး 5 လုံး မမှန်ပါ။':'转账流水号末5位不正确。',myanmar_message:'ငွေသွင်းတောင်းဆိုချက် #81 ကို ပယ်ဖျက်ထားပါသည်။ နောက်ဆုံး 5 လုံးကို ပြန်စစ်ပေးပါ။',chinese_message:'充值申请 #81 已取消，请核对流水号末5位。',context,created_at:'2026-12-06T01:00:00Z',mode:'info'};
  const history=[{id:81,amount:5000,method,status:'cancelled',transaction_number:'99999',created_at:'2026-12-06T01:00:00Z',reason:'reference incorrect'},{id:82,amount:10000,method:'kpay',status:'completed',transaction_number:'12345',created_at:'2026-12-06T02:00:00Z'}];
  await c.addInitScript(({language})=>{localStorage.setItem('language',language);localStorage.setItem('token','fixture-only-no-real-account')},{language});await c.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
  await c.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url()),p=u.pathname;if(u.origin!==base)return route.abort();if(!p.startsWith('/api/'))return route.continue();const json=(value,status=200)=>route.fulfill({json:value,status});
   if(req.method()!=='GET'){
    writes.push({path:p,method:req.method(),body:req.postData()});
    if(p.startsWith('/api/notifications/mark-')){notice.read=true;return json({updated:1})}
    if(p==='/api/user/change-language'||p==='/api/push/locale')return json({success:true});
    throw Error('Unexpected mutation '+p);
   }
   const empty={history:[],rounds:[],notifications:[],bonuses:[],pending_recharges:[],pending_withdrawals:[],pending_commission_withdrawals:[],unread_count:0,unclaimed_count:0,count:0,bets:{one:[],two:[]},total_bets:0,one_bets:[],two_bets:[],videos:[]},settings={video:'',video_status:'pause',betting_status:'closed'};
   if(p==='/api/auth/me'||p==='/api/user/1'||p.startsWith('/api/user/profile/'))return json(user);
   if(p.startsWith('/api/init/'))return json({...empty,user,settings,drawing:null,recent_bets:empty,drawing_history:[],current_bets:{bets:{one:[],two:[]},total_bets:0},pending_recharges:[],recharge_history:history,pending_withdrawals:[],withdraw_history:[],pending_commission_withdrawals:[],commission_withdraw_history:[],private_notifications:[notice],unread_notification_count:notice.read?0:1,public_notifications:[],unclaimed_bonus_count:0,system_notifications:[],system_notifications_unread_count:0});
   if(p==='/api/settings')return json(settings);if(p==='/api/drawing/current')return json({drawing:null});if(p==='/api/live-display')return json({mode:'youtube',video_status:'pause'});if(p==='/api/payment/status')return json({open:true,mode:'AUTO'});if(p==='/api/push/prompt')return json({should_ask:false,subscribed:false});
   if(p==='/api/recharge/recipient')return json({id:1,method:u.searchParams.get('method'),name:'Receiver',phone:'09900000001',token:'fixture-recipient',expires_at:new Date(Date.now()+1800000).toISOString()});
   if(p==='/api/recharge/history/1')return json({history,count:history.length});
   if(p==='/api/notifications/item/private/51')return json({notification:notice});if(p==='/api/notifications/private/1')return json({notifications:[notice],unread_count:notice.read?0:1,count:1,has_more:false});
   return json(empty);
  });
  const p=await c.newPage();p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
  try{
   await p.goto(base+'/notifications?tab=private&notification=51');const card=p.locator('[data-notification-kind=private][data-notification-id="51"]').first();await card.waitFor();
   assert((await card.innerText()).includes(t.tx_correction_title));const guide=card.locator('[data-transaction-number-guide]');await guide.waitFor();assert((await guide.innerText()).includes('00123'));assert((await guide.innerText()).includes(t.tx_guide_no_second_transfer));assert((await guide.innerText()).includes(method==='wave'?'WavePay':'KBZPay'));
   const rows=card.locator('[data-payment-request]');assert.equal(await rows.count(),1);assert.equal(await rows.getAttribute('data-payment-request'),'81');
   const link=card.locator('[data-deposit-correction-link]');assert.equal(await link.getAttribute('href'),`/recharge?help=transaction&method=${method}`);await link.click();
   const details=p.locator('[data-wallet-help]');await details.waitFor();await p.waitForFunction(()=>document.querySelector('[data-wallet-help]')?.open===true);await p.evaluate(()=>document.fonts.ready);
   const formGuide=details.locator('[data-transaction-number-guide]');assert((await formGuide.innerText()).includes(method==='wave'?'WavePay':'KBZPay'));assert.equal(await formGuide.locator('ol li').count(),3);assert((await formGuide.innerText()).includes('…00123 → 00123'));
   await p.waitForFunction(()=>{const r=document.querySelector('[data-wallet-help] summary').getBoundingClientRect();return r.y>=0&&r.y<innerHeight});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await p.screenshot({path:out+`/guide-${language}-${method}-${width}.png`});assert.equal(await formGuide.locator('img').count(),method==='kpay'?1:0);await details.locator('[data-transaction-guide-fill]').click();const input=p.locator('#recharge-transactionId');assert(await input.evaluate(e=>e===document.activeElement));await input.fill('00123');assert.equal(await input.inputValue(),'00123');assert.equal(await details.getAttribute('open'),null);
   assert.equal(writes.filter(w=>/^\/api\/recharge(?:$|\/)/.test(w.path)).length,0);assert.deepEqual(errors,[]);checks.push(language+': scoped notification, correct bank, visible guide, leading zeroes, no automatic payment submission');
   await p.goto(base+'/recharge');await details.waitFor();assert.equal(await details.getAttribute('open'),null);checks.push(language+': ordinary recharge visits keep help collapsed');
  }catch(error){await p.screenshot({path:out+`/failure-${language}.png`});fs.writeFileSync(out+`/failure-${language}.json`,JSON.stringify({url:p.url(),errors,writes,body:await p.locator('body').innerText()},null,2));throw error}finally{await c.close()}
 }
 fs.writeFileSync(out+'/results.json',JSON.stringify({checks},null,2));for(const line of checks)console.log('PASS '+line);
 }finally{await browser?.close();if(server)await new Promise(r=>server.close(r))}})().catch(e=>{console.error(e.stack);process.exitCode=1});
