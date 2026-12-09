const {ownerFinancialFixture}=require('./fixtures/owner-financial.cjs');
// Actual built pages, isolated API/WS fixtures. Never touches the production ledger.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const base=process.env.OWNER_FINANCE_BASE||'http://127.0.0.1:4364',local=['localhost','127.0.0.1'].includes(new URL(base).hostname),out=process.env.OWNER_FINANCE_OUT||'/workspace/audits/finance-dashboard-20261124/owner-final';
assert(local||(process.env.OWNER_FINANCE_HOSTED==='1'&&base==='https://galonegalone.com'));fs.mkdirSync(out,{recursive:true});
const stamp=()=>new Date().toISOString(),row=(id,name,amount=10000,status='pending')=>({id,userId:42,userName:name,phone:'09123456789',amount,method:'kpay',accName:'Fixture Bank',accNumber:'09123456789',transactionNumber:'000000071',status,createdAt:stamp(),updatedAt:stamp()});
(async()=>{const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox'],...(!local&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})}),c=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block',ignoreHTTPSErrors:!local,reducedMotion:'reduce'}),writes=[],reads=[],errors=[],checks=[];
 let pending=[row(71,'Deposit Fixture')],commissionStatus='pending',commissionFail=false,mismatch=false;
 const user={id:42,name:'Finance Player',phone:'09123456789',isAgent:true,isFrozen:false,balance:100000,commissionBalance:5000,createdAt:stamp(),pendingRecharge:[{id:71,amount:10000,method:'kpay',transaction_number:'000000071',created_at:stamp()}],pendingWithdraw:[],rechargeHistory:[],withdrawHistory:[],bonusHistory:[],notificationHistory:[],betHistory:[]};
 await c.addInitScript(()=>localStorage.setItem('golone_admin_auth',JSON.stringify({token:'fixture-only',admin:{id:7,admin_id:7,name:'Fixture Owner',role:'super_admin'}})));
 await c.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
 await c.route('**/*',async route=>{const req=route.request(),u=new URL(req.url()),p=u.pathname;if(u.origin!==base)return route.abort();if(!p.startsWith('/api/'))return route.continue();const json=(data,status=200)=>route.fulfill({json:data,status});reads.push(p+u.search);
  if(req.method()!=='GET'){writes.push({path:p});assert.equal(p,'/api/admin/recharge/71/approve');pending=[];return json({success:true})}
  if(p.startsWith('/api/admin/finance-report/'))return json(ownerFinancialFixture(p,u.searchParams));
   if(p==='/api/admin/auth/me')return json({admin:{admin_id:7,name:'Fixture Owner',role:'super_admin'}});
  if(p==='/api/admin/dashboard')return json({pending_recharge:{amount:10000,count:1},pending_withdraw:{amount:5000,count:1}});
  if(p==='/api/admin/payment')return json({revision:1,server_time:stamp(),open:true,mode:'AUTO',services:{deposit:{open:true,mode:'AUTO'},withdraw:{open:true,mode:'AUTO'}}});
  if(p==='/api/admin/recharge')return json({data:pending,total:pending.length,total_pages:1,page:1});
  if(p==='/api/admin/withdraw')return json({data:[],total:0,total_pages:1,page:1});
  if(p==='/api/admin/withdraw/commission')return json({data:u.searchParams.get('status')==='completed'?[row(79,'Commission History',3000,'completed')]:[row(75,'Commission Pending',5000)],total:1,total_pages:1,page:1});
  if(p==='/api/admin/withdraw/commission/75')return commissionFail?json({detail:'ဖတ်မရသေးပါ'},503):json({...row(75,'Finance Player',5000,commissionStatus),userId:mismatch?99:42});
  if(p==='/api/admin/successRecharges')return json([row(80,'Deposit History',20000,'completed')]);
  if(p==='/api/admin/successWithdraws')return json([{...row(81,'Regular History',15000,'completed'),createdAt:'2020-01-01T00:00:00Z',updatedAt:undefined,completedAt:'2026-11-23T05:30:00Z'}]);
  if(p==='/api/admin/users/42')return json(user);
  if(p==='/api/admin/deposit-receivers')return json({accounts:[],schedules:[],current:{}});
  if(p==='/api/testing/staff-events')return json({events:[],control:{mode:'running'}});
  return json({data:[],total:0,total_pages:1,page:1});
 });
 const p=await c.newPage();p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));
 try{
  await p.goto(base+'/owner-testing/recharge');await p.getByText('Deposit Fixture',{exact:true}).waitFor();const approve=p.locator('tbody tr').filter({hasText:'Deposit Fixture'}).getByRole('button',{name:'အတည်ပြု',exact:true});
  await approve.focus();await p.keyboard.press('Enter');let modal=p.getByRole('dialog');await modal.waitFor();assert(p.url().endsWith('/recharge'),'Enter on approval must not open the review row');assert.equal(writes.length,0);await modal.getByRole('button',{name:'မလုပ်တော့ပါ',exact:true}).click();assert.equal(writes.length,0);
  await approve.click();modal=p.getByRole('dialog');await modal.getByRole('button',{name:'အတည်ပြု',exact:true}).evaluate(b=>{b.click();b.click()});await modal.waitFor({state:'detached'});assert.equal(writes.length,1);checks.push('queue requires confirmation, cancel does not write, Enter stays on queue, duplicate click writes once');
  await p.goto(base+'/owner-testing/withdraw');await p.getByText('Regular History',{exact:true}).waitFor();await p.locator('tbody tr').filter({hasText:'Regular History'}).getByText('2026/11/23 12:00',{exact:true}).waitFor();checks.push('completed history uses the actual completion timestamp, not request creation');await p.getByRole('button',{name:'မိတ်ဆက်ခ',exact:true}).click();await p.getByText('Commission History',{exact:true}).waitFor();assert.equal(await p.getByText('Regular History',{exact:true}).count(),0);checks.push('commission history matches selected queue');
  await p.goto(base+'/owner-testing/review/commission/42/75');await p.getByRole('button',{name:'အတည်ပြု',exact:true}).waitFor();await p.getByRole('button',{name:'အတည်ပြု',exact:true}).click();modal=p.getByRole('dialog');await modal.getByRole('button',{name:'မလုပ်တော့ပါ',exact:true}).click();assert.equal(writes.length,1);checks.push('direct commission review reads canonical data and requires confirmation');
  commissionStatus='completed';await p.reload();await p.getByText('Finance Player',{exact:true}).first().waitFor();assert.equal(await p.getByRole('button',{name:'အတည်ပြု',exact:true}).count(),0);checks.push('completed commission cannot be approved from stale navigation');
  commissionFail=true;await p.reload();await p.locator('[data-admin-query-error]').waitFor();commissionFail=false;await p.getByRole('button',{name:'ပြန်စမ်းမည်',exact:true}).click();await p.locator('[data-admin-query-error]').waitFor({state:'detached'});checks.push('canonical commission read failure retries explicitly');
  mismatch=true;await p.reload();await p.getByText('တောင်းဆိုချက်နှင့် ကစားသူအကောင့် မကိုက်ညီပါ။ စာရင်းမှ ပြန်ရွေးပေးပါ။',{exact:true}).waitFor();assert.equal(await p.getByRole('button',{name:'အတည်ပြု',exact:true}).count(),0);mismatch=false;checks.push('mismatched player link cannot authorize another account');
  for(const route of ['recharge','withdraw']){await p.goto(base+'/owner-testing/'+route);await p.locator('.owner-finance-screen').waitFor();for(const width of[1440,768,390,320]){await p.setViewportSize({width,height:844});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),route+' fits '+width);await p.screenshot({path:out+'/'+route+'-'+width+'.png',fullPage:true})}}checks.push('deposit and withdraw responsive at 1440 / 768 / 390 / 320');
  assert.deepEqual(errors,[]);fs.writeFileSync(out+'/results.json',JSON.stringify({checks,writes,reads,errors,mode:'Every API, money operation and socket mocked; real built assets only'},null,2));console.log('PASS owner finance',JSON.stringify(checks));
 }catch(e){await p.screenshot({path:out+'/failure.png',fullPage:true});fs.writeFileSync(out+'/failure.txt',await p.locator('body').innerText());throw e}finally{await browser.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
