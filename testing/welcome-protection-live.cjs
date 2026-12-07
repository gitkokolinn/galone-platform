// Compiled UI + real isolated API/MySQL. Only the unreadable random CAPTCHA
// answer/image is replaced with a known, matching local fixture. Verification,
// cookies, proofs, eligibility, rewards, balances and audit reads are real.
const {chromium,firefox}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),out=process.env.WELCOME_UI_OUT||'/tmp/welcome-protection-browser';
(async()=>{
 const {assertTestingConfig}=await import('../api/testing/guard.js');assertTestingConfig();
 const {getPool}=await import('../api/src/lib/db.js'),{challengeAnswerHash}=await import('../api/src/services/welcomeProtection.js');const db=getPool();
 const health=await(await fetch('http://127.0.0.1:4000/health')).json();assert.equal(health.real_money,false);
 const sharp=require('../api/node_modules/sharp'),png=await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="210" height="70"><rect width="210" height="70" fill="#f1ede0"/><text x="18" y="49" font-family="DejaVu Sans" font-size="38" fill="#263a2c">5 8 2 7 3</text></svg>')).png().toBuffer(),image='data:image/png;base64,'+png.toString('base64');
 const server=http.createServer((req,res)=>{if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end()}const u=new URL(req.url,'http://fixture'),owner=u.pathname.startsWith('/owner-testing'),dir=root+(owner?'/admin/dist':'/user/dist');let f=path.resolve(dir,'.'+u.pathname.replace(owner?/^\/owner-testing/:/^$/,''));if(!f.startsWith(dir+'/')||!fs.existsSync(f)||!fs.statSync(f).isFile())f=dir+'/index.html';res.setHeader('Content-Type',({'.html':'text/html','.js':'application/javascript','.css':'text/css','.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp'})[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(res)});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port,ip='2001:db8:'+crypto.randomBytes(2).toString('hex')+'::1',report=[],browsers=[];
 fs.mkdirSync(out,{recursive:true});let sequence=0,savedBrowser=null;
 try{
  const chrome=await chromium.launch({...(process.env.USE_BUNDLED_CHROMIUM==='1'?{}:{executablePath:'/usr/bin/chromium'}),args:['--no-sandbox']});browsers.push(chrome);
  const ff=await firefox.launch({headless:true,timeout:30000,firefoxUserPrefs:{'security.sandbox.content.level':0,'security.sandbox.gpu.level':0,'security.sandbox.rdd.level':0,'security.sandbox.socket.process.level':0,'dom.ipc.forkserver.enable':false},env:{...process.env,XDG_CACHE_HOME:'/tmp/galone-welcome-cache',MOZ_DISABLE_CONTENT_SANDBOX:'1',MOZ_DISABLE_RDD_SANDBOX:'1',MOZ_DISABLE_GMP_SANDBOX:'1',MOZ_DISABLE_SOCKET_PROCESS_SANDBOX:'1',MOZ_DISABLE_GPU_SANDBOX:'1'}});browsers.push(ff);
  async function flow(engine,label,language,width,expectedCaptcha,{failOnce=false,deny=false,support=false}={}){
   let c=await engine.newContext({viewport:{width,height:740},screen:{width:393,height:873},hasTouch:true,locale:language==='ch'?'zh-CN':'my',timezoneId:'Asia/Yangon',userAgent:engine===ff?'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0':'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',serviceWorkers:'block'});
   assert.equal((await c.cookies()).length,0,'fresh private browser starts without a prior device cookie');
   const t=require('../user/src/locales/'+language+'.json'),state={registrations:0,checks:0,solves:0,claimChecks:0,proofs:[],fail:failOnce},errors=[];
   await c.addInitScript(language=>{if(window!==window.top)return;localStorage.setItem('language',language);Object.defineProperty(navigator,'maxTouchPoints',{get:()=>5})},language);
   await c.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
   await c.route('**/*',async route=>{
    try{
    const req=route.request(),u=new URL(req.url()),p=u.pathname;
    if(!p.startsWith('/api/'))return u.origin===base?await route.continue():await route.abort();
    if(p.startsWith('/api/push/'))return await route.fulfill({json:{should_ask:false,claimed:false,subscribed:false}});
    if(state.fail&&p==='/api/auth/welcome-check'){state.fail=false;return await route.fulfill({status:503,json:{detail:t.guard_connection}})}
    if(p==='/api/auth/register')state.registrations++;
    if(p==='/api/auth/welcome-check')state.checks++;
    if(p.startsWith('/api/bonus/protection/'))state.claimChecks++;
    if(p==='/api/auth/welcome-challenge')state.solves++;
    const response=await route.fetch({url:'http://127.0.0.1:4000'+p+u.search,headers:{...await req.allHeaders(),'x-forwarded-for':ip}});
    if(p==='/api/auth/welcome-check'||p.startsWith('/api/bonus/protection/')){
     const data=await response.json();state.lastCheck={path:p,input:req.postDataJSON(),status:response.status(),required:data.required,detail:data.detail};if(data.challenge){await db.query('UPDATE welcome_guard_challenges SET answer_hash=? WHERE id=?',[challengeAnswerHash(data.challenge.id,'58273'),data.challenge.id]);data.challenge.image=image}
     return await route.fulfill({response,json:data});
    }
    return await route.fulfill({response});
    }catch(error){if(!state.closing&&!/disposed|Target closed|has been closed|aborted|NS_BINDING_ABORTED/.test(error.message))errors.push(error.message);await route.abort().catch(()=>{})}
   });
   let p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));
   await p.goto(base+'/register');await p.locator('input[name=username]').waitFor();
   const suffix=crypto.randomBytes(4).toString('hex'),phone='09'+Date.now().toString().slice(-8)+String(sequence++);
   await p.locator('input[name=username]').fill('wg'+suffix);await p.locator('input[name=phone]').fill(phone);await p.locator('input[name=password]').fill('WelcomePhone2026#Local');await p.locator('input[name=confirmPassword]').fill('WelcomePhone2026#Local');
   await p.locator('.auth-form .auth-submit').click();
   if(failOnce){await p.getByRole('alert').filter({hasText:t.guard_connection}).waitFor();assert.equal(await p.locator('input[name=phone]').inputValue(),phone);await p.locator('.auth-form .auth-submit').click()}
   if(expectedCaptcha){try{await p.locator('[data-welcome-answer]').waitFor({timeout:12000})}catch(e){await p.screenshot({path:out+'/'+label+'-failure.png',fullPage:true});throw Error(label+': '+JSON.stringify(state)+' '+e.message)}assert.equal(state.registrations,0);
    if(label==='new-private-browser'){await p.locator('[data-welcome-answer]').fill('00000');await p.locator('.auth-form .auth-submit').click();await p.locator('.welcome-protection-error').waitFor();assert(await p.locator('[data-welcome-answer]').isVisible());assert.equal(await p.locator('[data-welcome-answer]').inputValue(),'');assert.equal(state.registrations,0)}
    await p.locator('[data-welcome-answer]').fill(language==='my'?'၅၈၂၇၃':'５８２７３');await p.screenshot({path:out+'/'+label+'-registration.png',fullPage:true});await p.locator('.auth-form .auth-submit').click()}
   await p.waitForFunction(()=>!!localStorage.getItem('token'));assert.equal(state.registrations,1);
   if(deny){
    // Keep the original rewarded browser identity throughout. Switch accounts
    // through the real login form; copying cookies while reads are in flight
    // would let a late Set-Cookie race the fixture's artificial replacement.
    state.closing=true;await c.close();c=savedBrowser.c;p=savedBrowser.p;
    await p.evaluate(()=>{localStorage.removeItem('token');localStorage.removeItem('user')});await p.goto(base+'/login');
    await p.locator('input[name=identifier]').fill(phone);await p.locator('input[name=password]').fill('WelcomePhone2026#Local');await p.locator('.auth-form .auth-submit').click();await p.waitForFunction(()=>!!localStorage.getItem('token'));
   }
   await p.locator('[data-registration-reward]').waitFor();await p.locator('[data-registration-reward] .auth-submit').click();
   if(deny){
    await p.getByRole('button',{name:t.guard_continue}).waitFor();const user=await p.evaluate(()=>JSON.parse(localStorage.getItem('user'))),[[row]]=await db.query('SELECT balance,access_ban FROM users WHERE user_id=?',[user.user_id]);assert.equal(Number(row.balance),0);assert.equal(row.access_ban,null);await p.screenshot({path:out+'/'+label+'.png'});await p.getByRole('button',{name:t.guard_continue}).click();await p.locator('[data-registration-reward]').waitFor({state:'detached'});assert(await p.evaluate(()=>!!localStorage.getItem('token')));report.push({label,language,engine:'Chromium',balance:0,deniedWithoutBan:true,passed:true});state.closing=true;savedBrowser.state.closing=true;await c.close();console.log('PASS '+label);return;
   }
   if(expectedCaptcha){await p.locator('[data-registration-reward] [data-welcome-answer]').waitFor();
    if(support){await p.locator('[data-registration-reward] a[href="/customer-service"]').click();await p.waitForURL('**/customer-service');await p.locator('[data-registration-reward]').waitFor({state:'detached'});await p.goto(base+'/');await p.locator('[data-registration-reward]').waitFor();await p.locator('[data-registration-reward] .auth-submit').click();await p.locator('[data-welcome-answer]').waitFor()}
    await p.locator('[data-welcome-answer]').fill('58273');
    for(const h of[740,640]){await p.setViewportSize({width,height:h});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));const size=await p.locator('[data-registration-reward]').evaluate(el=>({scroll:el.scrollHeight,client:el.clientHeight}));assert(size.scroll<=size.client+2,JSON.stringify({label,width,h,size}));await p.screenshot({path:out+'/'+label+'-claim-'+h+'.png'})}
    await p.locator('[data-registration-reward] .auth-submit').click();
   }
   await p.locator('[data-registration-reward]').waitFor({state:'detached'});
   const user=await p.evaluate(()=>JSON.parse(localStorage.getItem('user'))),[[row]]=await db.query('SELECT balance,access_ban FROM users WHERE user_id=?',[user.user_id]);assert.equal(Number(row.balance),2000);assert.equal(row.access_ban,null);assert.deepEqual(errors,[]);
   report.push({label,language,width,engine:engine===ff?'Firefox':'Chromium',freshPrivateContext:true,expectedCaptcha,...state,user_id:user.user_id,balance:Number(row.balance),passed:true});if(label==='first-user'){savedBrowser={c,p,state,errors};console.log('PASS '+label);return}state.closing=true;await c.close();console.log('PASS '+label);
  }
  await flow(chrome,'first-user','my',390,false);
  await flow(chrome,'new-private-browser','my',320,true);
  await flow(ff,'different-browser','ch',390,true);
  await flow(chrome,'shared-wifi-identical-phone','ch',320,true,{support:true});
  await flow(chrome,'connection-retry','my',390,true,{failOnce:true});
  await flow(chrome,'known-repeat-denial','my',390,true,{deny:true});
  const jwt=require('../api/node_modules/jsonwebtoken'),[[owner]]=await db.query("SELECT id,session_version FROM admin_users WHERE role='super_admin' AND is_active=1 LIMIT 1"),token=jwt.sign({admin_id:owner.id,version:Number(owner.session_version)},process.env.ADMIN_JWT_SECRET);
  const admin=await chrome.newContext({viewport:{width:1366,height:900},serviceWorkers:'block'});let failAudit=true,auditReads=0;
  await admin.addInitScript(({token,id})=>{if(window!==window.top)return;localStorage.setItem('golone_admin_auth',JSON.stringify({token,admin:{id,admin_id:id,name:'Local owner fixture',role:'super_admin'}}))},{token,id:owner.id});
  await admin.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
  await admin.route('**/*',async route=>{try{const u=new URL(route.request().url());if(!u.pathname.startsWith('/api/'))return u.origin===base?await route.continue():await route.abort();if(u.pathname==='/api/admin/welcome-protection'){auditReads++;if(failAudit){failAudit=false;return await route.fulfill({status:503,json:{detail:'LOCAL audit connection retry fixture'}})}}const response=await route.fetch({url:'http://127.0.0.1:4000'+u.pathname+u.search});return await route.fulfill({response})}catch{await route.abort().catch(()=>{})}});
  const ap=await admin.newPage();await ap.goto(base+'/owner-testing/registration-reviews');await ap.locator('[data-welcome-protection-log] summary').waitFor();assert.equal(auditReads,0,'collapsed log does not fetch');await ap.locator('[data-welcome-protection-log] summary').click();await ap.locator('[data-welcome-protection-log] [data-admin-query-error]').waitFor();await ap.locator('[data-welcome-protection-log] [data-admin-query-error] button').click();await ap.locator('[data-welcome-protection-log] tbody tr').first().waitFor();await ap.locator('[data-welcome-protection-log] select').selectOption('deny');await ap.locator('[data-welcome-protection-log] tbody tr').first().waitFor();assert(await ap.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await ap.screenshot({path:out+'/owner-decision-log.png',fullPage:true});await admin.close();report.push({label:'owner-decision-log',collapsedFetch:true,errorRetry:true,filter:'deny',passed:true});
  fs.writeFileSync(out+'/results.json',JSON.stringify({mode:'real isolated API and MySQL; deterministic CAPTCHA fixtures; no production operations',checks:report},null,2));console.log('PASS real Chromium/Firefox private contexts, same-phone browser changes, identical phones on shared Wi-Fi, MY/CH captcha and connection recovery');
 }finally{for(const b of browsers)await b.close();await new Promise(r=>server.close(r));await db.end()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
