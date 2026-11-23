// Compiled owner UI; every API/socket/account/money action is an isolated mock.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'..'),base=process.env.MANUAL_ADMIN_BASE||'http://127.0.0.1:4282',local=['localhost','127.0.0.1'].includes(new URL(base).hostname),out=process.env.MANUAL_ADMIN_OUT||'/tmp/galone-admin-manual-ui';
assert(local||(process.env.MANUAL_ADMIN_HOSTED==='1'&&base==='https://galonegalone.com'),'Hosted checks require opt-in and all actions mocked');fs.mkdirSync(out,{recursive:true});
(async()=>{let server,browser;const errors=[],writes=[],receipts=new Map();let failedDetail=true,dropNext=true,adjusted=0,bonuses=0;
 const user=id=>({id:Number(id),name:id==='1'?'စမ်းသပ်သူ':'Other user',phone:'09123456789',balance:10000+adjusted,commissionBalance:1500,isAgent:false,isFrozen:false,createdAt:new Date().toISOString(),vipLevel:2,lifetimeDeposit:25000,withdrawHold:9000,turnover:{required:10000,done:7000,remaining:3000,met:false},withdrawalEligibility:{can_withdraw:false,reasons:['turnover_not_met'],messages:{turnover_not_met:{my:'လိုအပ်သော ကစားပမာဏ မပြည့်သေးပါ'}}},pendingRecharge:[],pendingWithdraw:[],rechargeHistory:[],withdrawHistory:[],bonusHistory:[],notificationHistory:[],betHistory:[]});
 try{
  if(local){const dist=root+'/admin/dist';server=http.createServer((req,res)=>{if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end()}const p=new URL(req.url,base).pathname.replace(/^\/owner-testing/,'');let f=path.resolve(dist,'.'+p);if(!f.startsWith(dist+'/')||!fs.existsSync(f)||!fs.statSync(f).isFile())f=dist+'/index.html';res.setHeader('content-type',({'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.woff2':'font/woff2'})[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(res)});await new Promise(r=>server.listen(Number(new URL(base).port),'127.0.0.1',r));}
  browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox'],...(!local&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
  const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',ignoreHTTPSErrors:!local,reducedMotion:'reduce'});
  await c.addInitScript(()=>localStorage.setItem('golone_admin_auth',JSON.stringify({token:'manual-fixture-only',admin:{id:7,admin_id:7,name:'Fixture Owner',role:'super_admin'}})));
  await c.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
  await c.route('**/*',async route=>{const req=route.request(),u=new URL(req.url()),p=u.pathname;if(u.origin!==base)return route.abort();if(!p.startsWith('/api/'))return route.continue();const json=(data,status=200)=>route.fulfill({json:data,status});
   if(req.method()!=='GET'){
    assert(req.method()==='POST'&&/^\/api\/admin\/users\/[12]\/(bonus|adjust-balance)$/.test(p),'only mock manual actions permitted');const body=req.postDataJSON();writes.push({path:p,body});assert.equal(typeof body.client_request_id,'string');assert.equal(typeof body.amount,'string');
    const key=body.client_request_id,old=receipts.get(key);if(old){assert.equal(old.path,p);assert.deepEqual(old.body,body);return json(old.response,old.status)}
    let response,status=200;if(p.endsWith('/bonus')){bonuses++;response={success:true,bonus_id:100+bonuses,client_request_id:key}}
    else if(10000+adjusted+Number(body.amount)<0){status=400;response={detail:'လက်ကျန်ငွေထက် ပိုနုတ်၍ မရပါ။',action_rejected:true,client_request_id:key}}
    else{adjusted+=Number(body.amount);response={success:true,new_balance:10000+adjusted,client_request_id:key}}
    receipts.set(key,{path:p,body,response,status});if(dropNext){dropNext=false;return route.abort('connectionreset')}return json(response,status);
   }
   if(p==='/api/admin/auth/me')return json({admin:{admin_id:7,name:'Fixture Owner',role:'super_admin'}});
   if(/^\/api\/admin\/users\/[12]$/.test(p)){if(failedDetail)return json({detail:'Server unavailable'},503);return json(user(p.split('/').at(-1)))}
   if(p==='/api/admin/payment')return json({revision:1,server_time:new Date().toISOString(),open:true,mode:'AUTO',services:{deposit:{open:true,mode:'AUTO'},withdraw:{open:true,mode:'AUTO'}}});
   return json({data:[],total:0,notifications:[],pending_recharge:{amount:0,count:0},pending_withdraw:{amount:0,count:0}});
  });
  const p=await c.newPage();p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));
  const goto=id=>p.goto(base+'/owner-testing/users/'+id,{waitUntil:'domcontentloaded'}),dialog=()=>p.locator('[data-owner-action]'),button=name=>p.getByRole('button',{name,exact:true});
  await goto(1);await p.locator('[data-admin-query-error]').waitFor();failedDetail=false;await button('ပြန်စမ်းမည်').click();await p.locator('[data-owner-wallet-summary]').waitFor();
  const summary=await p.locator('[data-owner-wallet-summary]').innerText();for(const text of ['VIP 2','9,000','3,000','7,000'])assert(summary.includes(text));
  await button('ဘောနပ်စ်ပေးပို့').click();await p.locator('#owner-action-bonus-amount').fill('5000');await p.locator('#owner-action-bonus-reason').fill('Fixture bonus');
  await dialog().getByRole('button',{name:'ပို့ပါ',exact:true}).evaluate(e=>{e.click();e.click()});await dialog().getByRole('button',{name:'မူလတောင်းဆိုချက် ပြန်စစ်မည်',exact:true}).waitFor();
  assert.equal(bonuses,1);assert.equal(writes.length,1);const first=writes[0].body.client_request_id;assert(await p.locator('#owner-action-bonus-amount').isDisabled());
  await dialog().getByRole('button',{name:'ပယ်ဖျက်',exact:true}).click();await p.reload();await p.locator('[data-owner-pending-manual]').waitFor();
  await p.locator('[data-owner-pending-manual]').getByRole('button').click();assert.equal(await p.locator('#owner-action-bonus-amount').inputValue(),'5000.00');await dialog().getByRole('button',{name:'မူလတောင်းဆိုချက် ပြန်စစ်မည်',exact:true}).click();await dialog().waitFor({state:'detached'});
  assert.equal(bonuses,1);assert.equal(writes.length,2);assert.equal(writes[1].body.client_request_id,first);await p.locator('[data-owner-pending-manual]').waitFor({state:'detached'});
  await button('လက်ကျန်ငွေချိန်ညှိ').click();await p.locator('#owner-action-adjust-amount').fill('-20000');await p.locator('#owner-action-adjust-reason').fill('Rejected fixture');await dialog().getByRole('button',{name:'ပို့ပါ',exact:true}).click();await dialog().getByRole('alert').waitFor();assert.equal(adjusted,0);assert(await p.locator('#owner-action-adjust-amount').isEnabled());
  const rejected=writes.at(-1).body.client_request_id;await p.locator('#owner-action-adjust-amount').fill('-1000');await dialog().getByRole('button',{name:'ပို့ပါ',exact:true}).click();await dialog().waitFor({state:'detached'});assert.equal(adjusted,-1000);assert.notEqual(writes.at(-1).body.client_request_id,rejected);
  // Durable intent must exist before dispatch; blocked storage never POSTs.
  await p.evaluate(()=>{const original=Storage.prototype.setItem;window.__restoreManualStorage=()=>Storage.prototype.setItem=original;Storage.prototype.setItem=function(k,v){if(k.startsWith('galone:admin-manual-action:'))throw Error('fixture storage blocked');return original.call(this,k,v)}});
  const before=writes.length;await button('ဘောနပ်စ်ပေးပို့').click();await p.locator('#owner-action-bonus-amount').fill('1000');await dialog().getByRole('button',{name:'ပို့ပါ',exact:true}).click();await dialog().getByRole('alert').waitFor();assert.equal(writes.length,before);await dialog().getByRole('button',{name:'ပယ်ဖျက်',exact:true}).click();await p.evaluate(()=>window.__restoreManualStorage());
  // Moving to another target releases the dialog and never reuses its payload.
  await button('ဘောနပ်စ်ပေးပို့').click();await p.locator('#owner-action-bonus-amount').fill('1234');await p.evaluate(()=>{history.pushState({},'','/owner-testing/users/2');dispatchEvent(new PopStateEvent('popstate'))});await dialog().waitFor({state:'detached'});await p.getByRole('heading',{name:'Other user',exact:true}).waitFor();assert.equal(writes.length,before);
  for(const width of [320,390,768,1440]){await p.setViewportSize({width,height:844});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))}
  await p.screenshot({path:out+'/manual-actions.png',fullPage:true});assert.deepEqual(errors,[]);
  fs.writeFileSync(out+'/results.json',JSON.stringify({mode:'All API/WS/account/money mutations mocked',checks:{detailErrorRetry:true,authoritativeSummary:true,doubleClickOnePost:true,lostResponseReloadSameIntent:true,oneBonus:true,rejectedIntentEditable:true,oneAdjustment:true,storageFailClosed:true,routeTargetIsolation:true,widths:[320,390,768,1440]},bonuses,adjusted,writes,errors},null,2));console.log('PASS owner manual UI: read-error retry/summary, one POST doubleclick, durable same-ID lost-response/reload retry, known rejection/edit, exact adjustment, storage failclosed, target-route isolation and four widths');
 }finally{await browser?.close();if(server)await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
