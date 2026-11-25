// Compiled finance UI with isolated API/session fixtures only; no real staff or payments.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),base=(process.env.FINANCE_RECOVERY_BASE||'http://127.0.0.1:4277').replace(/\/$/,''),origin=new URL(base).origin,local=['127.0.0.1','localhost'].includes(new URL(base).hostname),out=process.env.FINANCE_RECOVERY_OUT||'/tmp/galone-finance-network-recovery';
assert(local||(process.env.FINANCE_RECOVERY_HOSTED==='1'&&origin==='https://galonegalone.com'),'Hosted checks need explicit opt-in and mocked API/session requests');fs.mkdirSync(out,{recursive:true});
const stamp=()=>new Date().toISOString(),wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
(async()=>{let browser,server;try{
 if(local){
  server=http.createServer((req,res)=>{
   if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end()}
   const p=new URL(req.url,base).pathname,live=p.startsWith('/live-staff/'),directory=root+'/admin/'+(live?'dist-live-staff':'dist-finance-staff');
   let file=path.resolve(directory,'.'+p.replace(live?/^\/live-staff/:/^\/finance-staff/,''));
   if(!file.startsWith(directory+'/')||!fs.existsSync(file)||!fs.statSync(file).isFile())file=directory+'/index.html';
   res.setHeader('content-type',({'.html':'text/html','.js':'application/javascript','.css':'text/css','.png':'image/png','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
  });await new Promise(resolve=>server.listen(Number(new URL(base).port),new URL(base).hostname,resolve));
 }
 browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox'],...(!local&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
 async function setup(mode='fast'){
  const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block',ignoreHTTPSErrors:!local}),errors=[],writes=[],reads=[],failed=[],active=new Map(),maximum=new Map(),releases=[];
  let signedIn=true,readMode=mode,logoutMode='fail',logoutCount=0;
  const service={open:true,mode:'AUTO',reason:null},payment={revision:1,server_time:stamp(),open:true,mode:'AUTO',services:{deposit:service,withdraw:service}};
  const row=(id=71,status='pending')=>({id,user_id:1,username:id===71?'Slow Fixture':'Current Fixture',phone:'09123456789',amount:10000,method:'kpay',status,acc_name:'Fixture',acc_number:'09123456789',transaction_number:'00071',balance:120000,withdraw_hold:0,open_alerts:0,is_frozen:false,on_hold:false,created_at:stamp()});
  await context.routeWebSocket('**/*',socket=>socket.onMessage(()=>{}));
  await context.route('**/*',async route=>{
   const request=route.request(),url=new URL(request.url()),p=url.pathname;if(url.origin!==origin)return route.abort();if(!p.startsWith('/api/'))return route.continue();
   const json=(data,status=200)=>route.fulfill({json:data,status});
   if(request.method()!=='GET'){writes.push(p);assert.equal(p,'/api/finance-staff/logout','only mocked logout is authorized');assert.equal(request.headers()['x-finance-csrf'],'fixture-csrf');logoutCount++;if(logoutMode==='success'){signedIn=false;return json({ok:true})}if(logoutMode==='gone')signedIn=false;return json({detail:'စမ်းသပ်ချိတ်ဆက်မှု မရသေးပါ။'},503)}
   if(p==='/api/finance-staff/session')return signedIn?json({staff:{id:7,name:'Fixture Finance',actor:'finance#7',role:'finance_staff'},csrf:'fixture-csrf'}):json({detail:'ဝန်ထမ်းအကောင့် ပြန်ဝင်ပေးပါ။'},401);
   if(p==='/api/finance-staff/config')return json({environment:'production',real_money:true,rejections:{},notifications:{}});
   if(p==='/api/finance-staff/summary')return json({environment:'production',real_money:true,deposit:{pending_count:1},withdraw:{pending_count:0},open_alerts:0,my_withdrawals:0,payment});
   if(p==='/api/finance-staff/payment')return json(payment);
   if(/^\/api\/finance-staff\/requests\/(deposit|withdraw)(?:\/71)?$/.test(p)){
    const key=p+url.search,kind=/\/71$/.test(p)?'detail':'list',status=url.searchParams.get('status')||'pending',n=(active.get(key)||0)+1;active.set(key,n);maximum.set(key,Math.max(maximum.get(key)||0,n));reads.push({key,kind,at:Date.now()});
    try{
     if(readMode==='hang')await new Promise(resolve=>releases.push(resolve));
     else if(readMode==='slow'&&status==='pending')await wait(6000);
     const item=row(status==='completed'?72:71,status);
     return await json(kind==='detail'?{request:item,risks:[],notes:[],audit:[],review_token:'fixture-review',review_fingerprint:'fixture-review',verification:null}:{data:[item],total:1,page:1,total_pages:1});
    }catch(error){if(!/closed|handled|abort|cancel|disposed/i.test(String(error)))throw error}
    finally{active.set(key,(active.get(key)||1)-1)}
   }
   return json({data:[],total:0,page:1,total_pages:1,ok:true});
  });
  const page=await context.newPage();page.setDefaultTimeout(18000);page.on('pageerror',error=>errors.push(error.message));page.on('requestfailed',request=>{if(request.url().includes('/api/finance-staff/requests/'))failed.push(request.url())});
  await page.goto(base+'/finance-staff/');await page.locator('[data-finance-payment-controls]').waitFor();
  return{page,errors,writes,reads,failed,maximum,set readMode(value){readMode=value},set logoutMode(value){logoutMode=value},get logoutCount(){return logoutCount},release:()=>{for(const resolve of releases.splice(0))resolve()},close:async()=>{for(const resolve of releases.splice(0))resolve();await context.unrouteAll({behavior:'ignoreErrors'});await context.close()}};
 }
 const slow=await setup('slow'),p=slow.page;
 await p.getByRole('button',{name:'စာရင်း 71 အသေးစိတ်',exact:true}).waitFor({timeout:10000});
 assert.equal(slow.failed.length,0,'5s polling cannot abort a6s list read');
 assert.equal(slow.maximum.get('/api/finance-staff/requests/deposit?status=pending&q=&page=1'),1,'same list path has one request in flight');
 await p.getByRole('button',{name:'စာရင်း 71 အသေးစိတ်',exact:true}).click();
 await p.getByRole('button',{name:'စစ်ဆေးပြီး အတည်ပြုမည်',exact:true}).waitFor({timeout:10000});
 assert.equal(slow.failed.length,0,'5s parent polling cannot abort a6s detail read');
 assert.equal(slow.maximum.get('/api/finance-staff/requests/deposit/71'),1,'same detail path has one request in flight');
 await p.getByRole('button',{name:'အသေးစိတ်ပိတ်ရန်',exact:true}).click();
 await p.locator('.finance-status-tabs').getByRole('button',{name:'အတည်ပြုပြီး',exact:true}).click();
 await p.getByRole('button',{name:'စာရင်း 72 အသေးစိတ်',exact:true}).waitFor();await wait(6500);
 assert.equal(await p.getByRole('button',{name:'စာရင်း 71 အသေးစိတ်',exact:true}).count(),0,'old pending response cannot replace a newer filtered list');
 await p.screenshot({path:out+'/slow-read-recovered.png'});assert.deepEqual(slow.errors,[]);assert.deepEqual(slow.writes,[]);await slow.close();
 console.log('PASS finance:6s list/detail responses survive5s polling, singleflight and stale path guards, all reads mocked.');

 const hung=await setup('hang');
 await hung.page.locator('.listing .callout.error').waitFor({timeout:15000});
 assert.match(await hung.page.locator('.listing .callout.error').innerText(),/[\u1000-\u109f]/);
 assert.doesNotMatch(await hung.page.locator('.listing .callout.error').innerText(),/signal timed out|TimeoutError|AbortError/);
 hung.readMode='fast';await hung.page.locator('.listing .callout.error').getByRole('button',{name:'ပြန်ဖတ်မည်',exact:true}).click();hung.release();
 await hung.page.getByRole('button',{name:'စာရင်း 71 အသေးစိတ်',exact:true}).waitFor();await hung.page.locator('.listing .callout.error').waitFor({state:'detached'});
 assert.deepEqual(hung.errors,[]);assert.deepEqual(hung.writes,[]);await hung.close();
 console.log('PASS finance: caller-cancellable read also has12s deadline, localized error and manual recovery.');

 const logout=await setup();await logout.page.locator('[data-finance-logout]').evaluate(button=>{button.click();button.click()});
 await logout.page.locator('[data-finance-logout-error]').waitFor();assert.equal(logout.logoutCount,1,'double click sends one logout');assert.equal(await logout.page.locator('.shared-finance').count(),1,'failed logout with valid session keeps dashboard');assert.equal(await logout.page.locator('.login-card').count(),0);
 await wait(500);assert.equal(logout.logoutCount,1,'failed logout is never retried automatically');
 await logout.page.screenshot({path:out+'/logout-failed-current-session.png'});
 logout.logoutMode='success';await logout.page.locator('[data-finance-logout-retry]').click();await logout.page.locator('.login-card').waitFor();assert.equal(logout.logoutCount,2);assert.deepEqual(logout.errors,[]);await logout.close();
 const gone=await setup();gone.logoutMode='gone';await gone.page.locator('[data-finance-logout]').click();await gone.page.locator('.login-card').waitFor();assert.equal(gone.logoutCount,1);assert.deepEqual(gone.errors,[]);await gone.close();
 console.log('PASS finance:503logout preserves current verified session+Retry; acknowledgement or canonical401 clears it; no automatic logout repeats or browser errors.');

 // Native fetch deadline errors must be localized in the actual Live bundle,
 // rather than leaking browser text such as "signal timed out" into notices.
 const live=await browser.newContext({viewport:{width:1024,height:900},serviceWorkers:'block',ignoreHTTPSErrors:!local}),liveErrors=[],liveWrites=[],liveReleases=[];let stateMode='hang';
 await live.routeWebSocket('**/*',socket=>socket.onMessage(()=>{}));
 await live.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url()),p=url.pathname;if(url.origin!==origin)return route.abort();if(!p.startsWith('/api/'))return route.continue();
  assert.equal(request.method(),'GET','Live network recovery never performs a staff operation');
  if(request.method()!=='GET')liveWrites.push(p);
  const json=data=>route.fulfill({json:data});
  if(p==='/api/live-staff/session')return json({staff:{id:3,name:'Fixture Live',username:'fixture-live'},csrf:'fixture-live-csrf'});
  if(p==='/api/live-staff/state'){
   try{if(stateMode==='hang')await new Promise(resolve=>liveReleases.push(resolve));return await json({drawing:null,live:{video:'',video_status:'pause',revision:1},events:[],cursor:0,server_time:stamp()})}
   catch(error){if(!/closed|handled|abort|cancel|disposed/i.test(String(error)))throw error;return}
  }
  return json({ok:true});
 });
 const livePage=await live.newPage();livePage.on('pageerror',error=>liveErrors.push(error.message));await livePage.goto(base+'/live-staff/');
 const nativeNotice=livePage.locator('[data-operation-notice="error"]');await nativeNotice.waitFor({timeout:11500});
 assert.match(await nativeNotice.innerText(),/[\u1000-\u109f]/);assert.doesNotMatch(await nativeNotice.innerText(),/signal timed out|TimeoutError|AbortError|Failed to fetch/i);
 await livePage.screenshot({path:out+'/live-timeout-localized.png'});
 stateMode='fast';for(const resolve of liveReleases.splice(0))resolve();await livePage.getByRole('button',{name:'ပြန်ချိတ်မည်',exact:true}).click();
 await livePage.getByText('ဆက်သွယ်မှု ပြတ်နေသည်။ ခလုတ်များကို ခဏပိတ်ထားပါမည်။',{exact:true}).waitFor({state:'detached'});
 assert.deepEqual(liveErrors,[]);assert.deepEqual(liveWrites,[]);await live.unrouteAll({behavior:'ignoreErrors'});await live.close();
 console.log('PASS Live: native8s request timeout shows localized recovery copy, manual retry reconnects, no real account or staff operations.');
}finally{await browser?.close();if(server)await new Promise(resolve=>server.close(resolve))}})().catch(error=>{console.error(error.stack);process.exitCode=1});
