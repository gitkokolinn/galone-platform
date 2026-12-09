// Compiled Finance app. Every API, session, wallet and notification is mocked.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),out=process.env.FINANCE_BALANCE_OUT||'/tmp/galone-finance-balance';
(async()=>{
 fs.mkdirSync(out,{recursive:true});const dist=root+'/admin/dist-finance-staff';
 const server=http.createServer((req,res)=>{if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end()}let file=path.resolve(dist,'.'+new URL(req.url,'http://fixture').pathname.replace(/^\/finance-staff/,''));if(!file.startsWith(dist+'/')||!fs.existsSync(file)||!fs.statSync(file).isFile())file=dist+'/index.html';res.setHeader('Content-Type',({'.html':'text/html','.js':'application/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res)});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({...(process.env.USE_BUNDLED_CHROMIUM==='1'?{}:{executablePath:'/usr/bin/chromium'}),args:['--no-sandbox']}),results=[];
 async function setup(){
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'}),state={balance:10000,posts:[],receipts:new Map(),drop:false,hideReceipt:false,permit:true,hold:false},errors=[];
  await context.addInitScript(()=>{window.AudioContext=undefined;window.webkitAudioContext=undefined});
  await context.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
  const user=()=>({user_id:42,username:'စမ်းသပ်သူ',phone:'09123456789',balance:state.balance,withdraw_hold:500,withdrawable_amount:state.balance,withdrawal_restricted_amount:0,turnover_remaining:0,commisionBalance:3000,vip_level:1,is_frozen:false,created_at:new Date().toISOString(),open_alerts:0});
  const payment={revision:1,open:true,mode:'AUTO',server_time:new Date().toISOString(),services:{deposit:{open:true,mode:'AUTO'},withdraw:{open:true,mode:'AUTO'}}};
  await context.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url()),p=u.pathname;if(u.origin!==base)return route.abort();if(!p.startsWith('/api/'))return route.continue();const json=(data,status=200)=>route.fulfill({json:data,status}).catch(()=>{});
   if(p.endsWith('/session'))return json({staff:{id:7,actor:'finance#7',name:'Finance Fixture',role:'finance_staff'},csrf:'fixture'});
   if(p.endsWith('/config'))return json({environment:'production',real_money:true,permissions:{adjust_balance:state.permit},notifications:{},rejections:[]});
   if(p.endsWith('/summary'))return json({environment:'production',real_money:true,deposit:{pending_count:0,pending_amount:0,today_count:0,today_amount:0},withdraw:{pending_count:0,pending_amount:0,today_count:0,today_amount:0},commission:{pending_count:0,pending_amount:0,today_count:0,today_amount:0},open_alerts:0,payment});
   if(p.endsWith('/payment'))return json(payment);
   if(p==='/api/finance-staff/users')return json({data:[user()],total:1,total_pages:1,page:1});
   if(p==='/api/finance-staff/users/42')return json({user:user(),notes:[],notifications:[],risks:[],bets:[],deposits:[],withdrawals:[],deposits_total:0,withdrawals_total:0});
   if(p.startsWith('/api/finance-staff/operations/')){const id=p.split('/').at(-1),r=state.hideReceipt?null:state.receipts.get(id);return json(r?{found:true,action:'adjust_balance',user_id:42,target_id:42,result:r}:{found:false})}
   if(p==='/api/finance-staff/users/42/adjust-balance'){
    assert.equal(req.method(),'POST');assert.equal(req.headers()['x-finance-csrf'],'fixture');const b=req.postDataJSON();state.posts.push(b);
    let r=state.receipts.get(b.operation_id);
    if(!r){r={operation_id:b.operation_id,result:'adjust_balance',user_id:42,amount:Number(b.amount),expected_balance:Number(b.expected_balance),reason:b.reason};if(state.balance!==Number(b.expected_balance))r={...r,ok:false,action_rejected:true,status_code:409,detail:'လက်ကျန်ငွေ ပြောင်းသွားပါပြီ။ နောက်ဆုံးလက်ကျန်ကို ပြန်စစ်ပေးပါ။'};else{const before=state.balance;state.balance+=Number(b.amount);r={...r,ok:true,status_code:200,old_balance:before,new_balance:state.balance};}state.receipts.set(b.operation_id,r);}
    if(state.hold)await new Promise(resolve=>state.release=resolve);
    if(state.drop){state.drop=false;return route.abort('connectionreset')}
    return json(r,r.status_code);
   }
   assert.equal(req.method(),'GET','only adjustment POSTs are permitted');return json({data:[],total:0,total_pages:1,page:1,configured:false});
  });
  const page=await context.newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));
  async function profile(){await page.goto(base+'/finance-staff/?section=users');await page.locator('.finance-users-table button').first().click();await page.getByRole('button',{name:'လက်ကျန်ငွေချိန်ညှိမည်',exact:true}).waitFor();}
  async function open(){await page.getByRole('button',{name:'လက်ကျန်ငွေချိန်ညှိမည်',exact:true}).click();await page.locator('[data-finance-balance-adjustment]').waitFor();}
  const dialog=()=>page.getByRole('dialog',{name:'လက်ကျန်ငွေချိန်ညှိ',exact:true});
  async function fill(value='5000',mode='add'){if(mode==='deduct')await dialog().getByRole('button',{name:'နုတ်မည်',exact:true}).click();await dialog().getByLabel('တိုး / နုတ်မည့် ပမာဏ (ကျပ်)',{exact:true}).fill(value);await dialog().getByLabel('အကြောင်းရင်း',{exact:true}).selectOption({index:1});}
  return{context,page,state,errors,profile,open,dialog,fill,close:async()=>{state.release?.();await context.unrouteAll({behavior:'ignoreErrors'});await context.close()}};
 }
 async function check(name,fn){const s=await setup();try{await fn(s);assert.deepEqual(s.errors,[]);results.push({name,passed:true});console.log('PASS '+name)}catch(e){await s.page.screenshot({path:out+'/'+name+'-failure.png'}).catch(()=>{});fs.writeFileSync(out+'/'+name+'-failure.json',JSON.stringify({error:e.stack,posts:s.state.posts,errors:s.errors},null,2));throw e}finally{await s.close()}}
 try{
  await check('add-deduct-phone-desktop',async s=>{
   await s.profile();await s.open();await s.fill('၅၀၀၀');assert((await s.dialog().locator('.balance-adjustment-preview').innerText()).includes('15,000'));
   for(const size of [{width:320,height:568},{width:390,height:844},{width:1440,height:900},{width:390,height:430}]){await s.page.setViewportSize(size);assert(await s.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));const rect=await s.dialog().boundingBox();assert(rect.width<=size.width);const preview=await s.dialog().locator('.balance-adjustment-preview').boundingBox();assert(preview.y>=0&&preview.y+preview.height<=size.height,'balance preview stays visible without scrolling');assert((await s.dialog().getByRole('button',{name:'တိုးမည်',exact:true}).boundingBox()).height>=44);if(size.height===430){const input=s.dialog().getByLabel('တိုး / နုတ်မည့် ပမာဏ (ကျပ်)',{exact:true});await input.focus();await s.page.waitForFunction(()=>{const input=document.activeElement,body=input?.closest('.modal-body');if(!body)return false;const a=input.getBoundingClientRect(),b=body.getBoundingClientRect();return a.top>=b.top&&a.bottom<=b.bottom;});const b=await input.boundingBox();assert(b.y>=0&&b.y+b.height<=preview.y,'focused amount remains visible in a keyboard-height viewport');}await s.page.screenshot({path:out+'/'+size.width+'-'+size.height+'-adjust.png'})}
   await s.dialog().getByRole('button',{name:'ချိန်ညှိမည်',exact:true}).evaluate(b=>{b.click();b.click()});await s.dialog().waitFor({state:'detached'});assert.equal(s.state.posts.length,1);assert.equal(s.state.balance,15000);
   await s.open();await s.fill('3000','deduct');await s.dialog().getByRole('button',{name:'ချိန်ညှိမည်',exact:true}).click();await s.dialog().waitFor({state:'detached'});assert.equal(s.state.balance,12000);assert.equal(s.state.posts[1].amount,'-3000');
  });
  await check('visual-keyboard-viewport',async s=>{
   await s.profile();await s.open();await s.fill();const input=s.dialog().getByLabel('တိုး / နုတ်မည့် ပမာဏ (ကျပ်)',{exact:true});await input.focus();
   await s.page.evaluate(()=>{Object.defineProperties(window.visualViewport,{height:{configurable:true,get:()=>430},offsetTop:{configurable:true,get:()=>0}});window.visualViewport.dispatchEvent(new Event('resize'));});
   await s.page.waitForFunction(()=>{const dialog=document.querySelector('[data-finance-balance-adjustment]')?.closest('dialog'),input=document.activeElement;if(!dialog||!dialog.contains(input))return false;const d=dialog.getBoundingClientRect(),a=input.getBoundingClientRect(),p=dialog.querySelector('.balance-adjustment-preview').getBoundingClientRect();return d.bottom<=430&&a.top>=d.top&&a.bottom<=p.top;});
   assert.equal(await s.page.evaluate(()=>innerHeight),844,'layout viewport remains unchanged as in Android keyboard overlays');await s.page.screenshot({path:out+'/visual-keyboard-adjust.png'});assert.equal(s.state.posts.length,0);
  });
  await check('lost-response-reload-receipt',async s=>{
   await s.profile();await s.open();await s.fill();s.state.drop=true;await s.dialog().getByRole('button',{name:'ချိန်ညှိမည်',exact:true}).click();await s.dialog().getByRole('alert').waitFor();assert.equal(s.state.balance,15000);assert(await s.dialog().getByLabel('တိုး / နုတ်မည့် ပမာဏ (ကျပ်)',{exact:true}).isDisabled());await s.dialog().getByRole('button',{name:'မလုပ်တော့ပါ',exact:true}).click();await s.profile();await s.open();await s.dialog().getByRole('button',{name:'မူလလုပ်ဆောင်ချက် ပြန်စစ်မည်',exact:true}).click();await s.dialog().waitFor({state:'detached'});assert.equal(s.state.posts.length,1);assert.equal(s.state.balance,15000);
  });
  await check('stale-balance-explicit-refresh',async s=>{
   await s.profile();await s.open();await s.fill();s.state.balance=8000;await s.dialog().getByRole('button',{name:'ချိန်ညှိမည်',exact:true}).click();await s.dialog().getByRole('button',{name:'နောက်ဆုံးလက်ကျန် ပြန်ဖတ်မည်',exact:true}).waitFor();assert.equal(s.state.balance,8000);assert(await s.dialog().getByRole('button',{name:'ချိန်ညှိမည်',exact:true}).isDisabled());await s.dialog().getByRole('button',{name:'နောက်ဆုံးလက်ကျန် ပြန်ဖတ်မည်',exact:true}).click();await s.dialog().getByRole('button',{name:'ချိန်ညှိမည်',exact:true}).click();await s.dialog().waitFor({state:'detached'});assert.equal(s.state.balance,13000);assert.notEqual(s.state.posts[0].operation_id,s.state.posts[1].operation_id);assert.equal(s.state.posts[1].expected_balance,'8000');
  });
  await check('invalid-input-storage-fail-closed',async s=>{
   await s.profile();await s.open();await s.fill('1.25');assert(await s.dialog().getByRole('button',{name:'ချိန်ညှိမည်',exact:true}).isDisabled());await s.fill('10001','deduct');await s.dialog().getByText('လက်ကျန်ငွေထက် ပိုနုတ်၍ မရပါ။',{exact:true}).waitFor();assert.equal(s.state.posts.length,0);await s.dialog().getByRole('button',{name:'တိုးမည်',exact:true}).click();await s.fill('1000');await s.page.evaluate(()=>{const old=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k.startsWith('galone:finance-adjustment:'))throw Error('fixture blocked');return old.call(this,k,v)}});await s.dialog().getByRole('button',{name:'ချိန်ညှိမည်',exact:true}).click();await s.dialog().getByRole('alert').waitFor();assert.equal(s.state.posts.length,0);
  });
  await check('permission-gated-entry',async s=>{s.state.permit=false;await s.page.goto(base+'/finance-staff/?section=users');await s.page.locator('.finance-users-table button').first().click();await s.page.locator('.finance-profile-wallet').waitFor();assert.equal(await s.page.getByRole('button',{name:'လက်ကျန်ငွေချိန်ညှိမည်',exact:true}).count(),0);});
 }finally{await browser.close();await new Promise(r=>server.close(r));fs.writeFileSync(out+'/results.json',JSON.stringify({mode:'All API, session and wallet mutations mocked',cases:results},null,2))}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
