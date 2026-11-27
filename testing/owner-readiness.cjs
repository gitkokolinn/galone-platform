// Built owner UI, isolated HTTP/WS fixtures. Mutations never reach a real server.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'..'),base='http://127.0.0.1:4297',out=process.env.OWNER_READINESS_OUT||'/workspace/audits/owner-readiness-20261128';
const empty={data:[],total:0,total_pages:1,page:1},range={start:'2026-11-20',end:'2026-11-20',as_of:'2026-11-20T17:30:00Z'};
const person={user_id:100,username:'စမ်းသပ်သူ',phone:'09123456789',balance:10000,vip_level:1,net:-1000,stake:1000,payout:0,settled_bets:1,settled_rounds:1,created_at:'2026-11-01T00:00:00Z'};
(async()=>{let browser,server;const checks=[],errors=[];fs.mkdirSync(out,{recursive:true});try{
 server=http.createServer((req,res)=>{const dir=root+'/admin/dist';let file=path.resolve(dir,'.'+new URL(req.url,base).pathname.replace(/^\/owner-testing/,''));if(!file.startsWith(dir+'/')||!fs.existsSync(file)||!fs.statSync(file).isFile())file=dir+'/index.html';res.setHeader('content-type',({'.html':'text/html','.js':'application/javascript','.css':'text/css','.woff2':'font/woff2','.png':'image/png','.webp':'image/webp'})[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res)});await new Promise(r=>server.listen(4297,'127.0.0.1',r));
 browser=await chromium.launch({...(process.env.USE_BUNDLED_CHROMIUM==='1'?{}:{executablePath:'/usr/bin/chromium'}),args:['--no-sandbox']});
 async function fixture(width=1440){const c=await browser.newContext({viewport:{width,height:1000},serviceWorkers:'block',reducedMotion:'reduce'}),reads=[],writes=[],state={round:{id:35,status:'closed',resultOne:'none'},settings:{video:'https://www.youtube.com/embed/abcdefghijk',video_status:'pause'},lostRound:false};
  await c.addInitScript(()=>localStorage.setItem('golone_admin_auth',JSON.stringify({token:'fixture',admin:{id:7,admin_id:7,name:'Fixture Owner',role:'super_admin'}})));
  await c.routeWebSocket('**/*',ws=>{state.socket=ws;ws.onMessage(()=>{})});
  await c.route('**/*',async route=>{const req=route.request(),u=new URL(req.url()),p=u.pathname,json=(value,status=200)=>route.fulfill({json:value,status});if(u.origin!==base)return route.abort();if(!p.startsWith('/api/'))return route.continue();
   if(req.method()!=='GET'){const body=req.postData()?req.postDataJSON():{};writes.push({path:p,body});if(p.startsWith('/api/testing/')){if(state.lostRound)return route.abort('failed');state.round={...state.round,resultOne:'ကျား'};return json({success:true})}if(p==='/api/admin/settings'){Object.assign(state.settings,body);return json({success:true})}if(p==='/api/admin/auth/login')return json({token:'second-fixture',admin:{id:7,admin_id:7,name:'Fixture Owner',role:'super_admin'}});return json({detail:'Unexpected fixture mutation'},403)}
   reads.push(p+u.search);
   if(p==='/api/admin/auth/me')return json({admin:{id:7,admin_id:7,name:'Fixture Owner',role:'super_admin'}});
   if(p==='/api/admin/settings')return json(state.settings);
   if(p==='/api/admin/dashboard')return json({drawing:state.round});
   if(p==='/api/testing/staff-events')return json({events:[],control:{mode:'running'}});
   if(p==='/api/admin/insights/users')return json({data:[person],total:1,total_pages:1,range,summary:{deposited:0,withdrawn:0,net:-1000}});
   if(p==='/api/admin/insights/rewards')return json({...empty,range,summary:{amount:0,claimed:0,pending:0}});
   return json(empty);
  });const p=await c.newPage();p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));return{c,p,state,reads,writes};
 }
 async function test(name,run){const s=await fixture();try{await run(s);checks.push(name);console.log('PASS',name)}catch(error){await s.p.screenshot({path:out+'/failure.png',fullPage:true}).catch(()=>{});fs.writeFileSync(out+'/failure.txt',await s.p.locator('body').innerText().catch(()=>''));throw error}finally{await s.c.close()}}
 await test('round actions require review, freeze the chosen results and reconcile an uncertain response',async({p,state,writes})=>{
  await p.goto(base+'/owner-testing/drawings#round-controls');await p.getByRole('combobox',{name:'ရလဒ် 1',exact:true}).selectOption('ဆင်');
  await p.getByRole('button',{name:'ရလဒ်ထုတ် / ဆုငွေပေး',exact:true}).click();const dialog=p.getByRole('dialog');await dialog.waitFor();assert.equal(writes.length,0);assert.match(await dialog.innerText(),/ပွဲစဉ် #35/);assert.match(await dialog.innerText(),/ဆင်၊ ဆင်၊ ငါး/);
  await dialog.getByRole('button',{name:'မလုပ်တော့ပါ',exact:true}).click();assert.equal(writes.length,0);
  await p.getByRole('button',{name:'ရလဒ်ထုတ် / ဆုငွေပေး',exact:true}).click();await dialog.getByRole('button',{name:'အတည်ပြုမည်',exact:true}).click();await dialog.waitFor({state:'detached'});assert.equal(writes.length,1);assert.deepEqual(writes[0].body.results,['ဆင်','ဆင်','ငါး']);
  state.round={id:36,status:'closed',resultOne:'none'};state.lostRound=true;await p.reload();await p.getByRole('combobox',{name:'ပယ်ဖျက်ရသည့် အကြောင်းအရင်း',exact:true}).selectOption('an_sao');await p.getByRole('button',{name:'ပွဲဖျက် / ငွေပြန်ပေး',exact:true}).click();assert.match(await dialog.innerText(),/အံစောင်း/);await dialog.getByRole('button',{name:'အတည်ပြုမည်',exact:true}).click();await dialog.waitFor({state:'detached'});assert.equal(writes.length,2);assert(await p.getByRole('button',{name:'ပွဲဖျက် / ငွေပြန်ပေး',exact:true}).isDisabled());await p.getByRole('button',{name:'ပွဲအခြေအနေ ပြန်စစ်မည်',exact:true}).click();await p.waitForFunction(()=>!document.querySelector('.owner-round-danger')?.disabled);assert.equal(writes.length,2);await p.screenshot({path:out+'/round-confirmation.png',fullPage:true});
 });
 await test('live updates preserve a typed link, synchronize untouched fields and warn about conflicting edits',async({p,state})=>{
  await p.goto(base+'/owner-testing/drawings#live-settings');const input=p.getByRole('textbox',{name:'YouTube တိုက်ရိုက်လင့်ခ်',exact:true});await input.fill('https://www.youtube.com/live/KQhNZQ_Uag8');state.settings={...state.settings,video_status:'resume'};state.socket.send(JSON.stringify({type:'settings_updated',data:{}}));await p.waitForFunction(()=>document.querySelector('[data-owner-live-settings] select')?.value==='resume');assert.equal(await input.inputValue(),'https://www.youtube.com/live/KQhNZQ_Uag8');
  state.settings={...state.settings,video:'https://www.youtube.com/embed/otherlive12'};state.socket.send(JSON.stringify({type:'settings_updated',data:{}}));await p.getByRole('status').filter({hasText:'အခြားနေရာမှ သတ်မှတ်ချက်'}).waitFor();assert.equal(await input.inputValue(),'https://www.youtube.com/live/KQhNZQ_Uag8');await p.getByRole('button',{name:'မူလအတိုင်း ပြန်ထားမည်',exact:true}).click();assert.equal(await input.inputValue(),state.settings.video);
 });
 await test('returning to the tab and reconnecting refetch active lists',async({p,reads})=>{
  await p.goto(base+'/owner-testing/users?from=2026-11-20&to=2026-11-20');await p.locator('[data-admin-users-state=ready]').waitFor();const count=()=>reads.filter(x=>x.startsWith('/api/admin/insights/users?')).length;
  const first=count();await p.evaluate(()=>{dispatchEvent(new Event('blur'));dispatchEvent(new Event('focus'))});await p.waitForTimeout(500);assert(count()>first);const second=count();await p.evaluate(()=>{dispatchEvent(new Event('offline'));dispatchEvent(new Event('online'))});await p.waitForTimeout(500);assert(count()>second);
 });
 await test('relogin preserves dates, amounts and the original location; cashback uses the canonical ledger',async({p,c})=>{
  const search='?from=2026-11-20&to=2026-11-20&win_state=lost&net_min=-15000&net_max=-5000';await c.route('**/api/admin/insights/users?*',r=>r.fulfill({status:401,json:{detail:'ပြန်ဝင်ပေးပါ။'}}),{times:1});await p.goto(base+'/owner-testing/users'+search);await p.waitForURL(/\/login$/);await p.getByPlaceholder('အီးမေးလ်လိပ်စာ').fill('fixture@example.test');await p.locator('input[type=password]').fill('FixtureOnlyPassword');await p.getByRole('button',{name:'အကောင့်ဝင်မည်',exact:true}).click();await p.waitForURL(u=>u.pathname.endsWith('/users'));assert.equal(new URL(p.url()).search,search);
  await p.goto(base+'/owner-testing/cashback');await p.waitForURL(/\/rewards\?kind=cashback$/);await p.locator('[data-owner-rewards]').waitFor();
 });
 assert.deepEqual(errors,[]);fs.writeFileSync(out+'/results.json',JSON.stringify({checks,errors},null,2));
 }finally{await browser?.close();if(server)await new Promise(r=>server.close(r))}
})().catch(error=>{console.error(error.stack);process.exitCode=1});
