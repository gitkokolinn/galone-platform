const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),my=require('../user/src/locales/my.json');
require(root+'/api/node_modules/dotenv').config({path:root+'/api/.env',quiet:true});
const base=process.env.NOTIFICATION_UX_BASE||'http://127.0.0.1:4192';
assert(['127.0.0.1','localhost'].includes(new URL(base).hostname),'Dummy tests are localhost only');
assert.equal(process.env.DB_HOST,'127.0.0.1');assert.equal(process.env.DB_NAME,'galone_test');
(async()=>{
 const db=await require(root+'/api/node_modules/mysql2/promise').createConnection({host:process.env.DB_HOST,port:Number(process.env.DB_PORT),user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:process.env.DB_NAME});
 let browser;try{
  const api=async(p,body,token)=>{const r=await fetch('http://127.0.0.1:4000/api'+p,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});assert.equal(r.status,200,p);return r.json()};
  const suffix=String(Date.now()).slice(-9),u=await api('/auth/register',{username:'navigation'+suffix,phone:'096'+suffix,password:'NoticeUX#2026',language:'my'});
  await db.query('DELETE FROM notifications WHERE user_id=?',[u.user_id]);
  const[n]=await db.query("INSERT INTO notifications(user_id,type,notification,myanmar_notification,is_seen,mode) VALUES(?,'recharge','Local payment update','ငွေသွင်းအခြေအနေ စမ်းသပ်စာ',0,'info')",[u.user_id]);
  const[sys]=await db.query("INSERT INTO system_notifications(user_id,title,message,notification_type,is_seen) VALUES(?,'ကြေညာချက် စမ်းသပ်မှု','စမ်းသပ်ချက်အကြောင်းအရာ','info',0)",[u.user_id]);
  const[bonus]=await db.query("INSERT INTO bonuses(user_id,amount,description,status,bonus_type) VALUES(?,777,'Local navigation test only','pending','system')",[u.user_id]);
  browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
  const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),errors=[],writes=[];
  await c.addInitScript(({token})=>{if(['127.0.0.1','localhost'].includes(location.hostname)){localStorage.setItem('token',token);localStorage.setItem('language','my')}},{token:u.token});
  let outage=false,failRead=false;
  await c.route('**/api/**',async r=>{
   const req=r.request(),url=new URL(req.url());if(!['GET','HEAD','OPTIONS'].includes(req.method()))writes.push(url.pathname);
   if(url.pathname.startsWith('/api/recharge/history/'))return r.fulfill({json:{history:[{id:98761,amount:5000,status:'completed',created_at:new Date().toISOString()}],count:1}});
   if(url.pathname==='/api/push/prompt')return r.fulfill({json:{should_ask:false,subscribed:false}});
   if(req.method()==='PUT'&&url.pathname.endsWith('/mark-seen/'+n.insertId)&&failRead)return r.fulfill({status:503,json:{detail:'local test failure'}});
   if(url.pathname.includes('/notifications/private/')&&outage)return r.fulfill({status:503,json:{detail:'local test outage'}});
   if(req.method()==='POST'&&url.pathname.includes('change-language'))return r.fulfill({json:{success:true}});
   // Navigation may mount the agent guide. Model its sync from a read-only
   // snapshot: milestone issuance is covered by the real agent-program tests.
   if(req.method()==='POST'&&url.pathname===`/api/agent/milestones/${u.user_id}`){
    const snapshot=await c.request.get(base+'/api/agent/progress/'+u.user_id,{headers:{Authorization:'Bearer '+u.token}});
    assert.equal(snapshot.status(),200);return r.fulfill({response:snapshot});
   }
   if(req.method()==='POST'&&!url.pathname.includes('/bonus/claim/')){errors.push('Unexpected mutation '+url.pathname);return r.abort('blockedbyclient');}
   if(req.method()==='GET'&&(url.pathname.includes('/init/')||url.pathname==='/api/drawing/current'||url.pathname==='/api/settings')){
    const response=await r.fetch(),data=await response.json();
    if(url.pathname==='/api/settings'){data.video_status='playing';data.video='https://www.youtube.com/embed/s33Iad7t86Y';data.betting_status='open';}
    else {if(data.user){data.recharge_history=[{id:98761,amount:5000,status:'completed',created_at:new Date().toISOString()}]}if(data.settings){data.settings.video_status='playing';data.settings.video='https://www.youtube.com/embed/s33Iad7t86Y';data.settings.betting_status='open'}const drawing=url.pathname.includes('/init/')?data.drawing:data;if(drawing){drawing.id=10000001;drawing.status='open';drawing.operation='normal';drawing.resultOne=null;drawing.resultTwo=null;drawing.resultThree=null;drawing.ended_at=null;drawing.closed_at=null;drawing.game_paused=false;drawing.betting_deadline_at=new Date(Date.now()+300000).toISOString();drawing.betting_state={type:'betting_open',can_bet:true,message:'Local test only',icon:'✓'};if(data.user){data.user.is_frozen=false;data.user.balance=2000;data.user.verified_recharge_amount=5000}}}
    return r.fulfill({response,json:data});
   }
   return r.continue();
  });
  await c.route('https://www.youtube.com/**',r=>r.fulfill({contentType:'text/html',body:'LOCAL VIDEO'}));
  // No real round is changed. Keep UI state deterministic while testing navigation.
  let socket;await c.routeWebSocket(/\/ws\//,ws=>{if(new URL(ws.url()).pathname==='/ws/'+u.user_id)socket=ws;ws.onMessage(()=>{})});
  const p=await c.newPage();p.setDefaultTimeout(16000);p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base+'/');await p.locator('[data-notification-bell]').waitFor();assert.equal(await p.locator('[role=dialog]').count(),0,'promotions must not block login');
  const input=p.locator('input[type=number]').first();await input.waitFor();await input.fill('2500');await p.getByRole('button',{name:'ကျား',exact:true}).click();
  const main=p.locator('#main-content');await main.evaluate(e=>{e.scrollTop=180;e.dataset.preservation='original'});
  const scroll=await main.evaluate(e=>e.scrollTop);const iframe=await p.locator('iframe').first().elementHandle();assert(iframe,'live iframe exists');await iframe.evaluate(e=>e.dataset.preservation='original');
  await p.locator('[data-notice-summary=bonus]').click();const drawer=p.locator('[data-notification-drawer]');await drawer.waitFor();
  await drawer.locator(`[data-bonus-id="${bonus.insertId}"]`).waitFor();assert.equal(await p.locator('.legacy-shell').getAttribute('inert'),'');assert(!writes.some(x=>x.includes('/bonus/claim/')),'viewing bonuses must not claim');assert.equal(await p.locator('[data-selection-notice]').isVisible(),false,'selection feedback must not cover the drawer');await p.screenshot({path:'/tmp/galone-notification-drawer.png'});
  assert.equal(await input.inputValue(),'2500');assert.equal(await iframe.evaluate(e=>e.isConnected),true);assert.equal(await main.getAttribute('data-preservation'),'original');
  await p.goBack();await drawer.waitFor({state:'detached'});assert.equal(await main.evaluate(e=>e.scrollTop),scroll);assert.equal(await input.inputValue(),'2500');assert.equal(await p.getByRole('button',{name:'ကျား',exact:true}).getAttribute('aria-pressed'),'true');
  console.log('PASS drawer bonus destination; browser back preserves live iframe, draft and scroll');
  await p.locator('[data-notice-summary=private]').click();await drawer.waitFor();const card=drawer.locator(`[data-notification-kind=private][data-notification-id="${n.insertId}"]`);await card.waitFor();assert.equal(writes.filter(x=>x.includes('mark-seen')).length,0,'entry does not mark read');
  failRead=true;await card.getByRole('button',{name:new RegExp('ငွေသွင်းအခြေအနေ စမ်းသပ်စာ')}).click();await drawer.getByText(my.notification_save_failed,{exact:true}).waitFor();assert.equal((await api('/notifications/private/'+u.user_id,null,u.token)).unread_count,1);
  failRead=false;await card.getByRole('button',{name:my.mark_read,exact:true}).click();await card.getByText(my.notification_read,{exact:true}).waitFor();assert.equal((await api('/notifications/private/'+u.user_id,null,u.token)).unread_count,0);assert(await card.isVisible(),'opened unread item remains readable after marking');await card.locator('[data-notice-payments]').waitFor();
  outage=true;await drawer.getByRole('button',{name:my.refresh,exact:true}).click();await drawer.getByText(my.notification_refresh_failed,{exact:true}).waitFor();assert(await card.isVisible());outage=false;
  await p.keyboard.press('Escape');await drawer.waitFor({state:'detached'});assert.equal(await p.locator('[data-notification-bell]').evaluate(e=>!!e.closest('[inert]')),false);
  console.log('PASS explicit detail read persists; save failure retains unread; refresh failure retains content');
  await p.locator('[data-notification-bell]').click();await drawer.waitFor();await drawer.locator('[data-notification-tabs]').getByRole('button',{name:new RegExp(my.announcements_tab)}).click();const sc=drawer.locator(`[data-notification-kind=system][data-notification-id="${sys.insertId}"]`);await sc.waitFor();assert.equal(await sc.locator('.inbox-details-label').count(),0,'short announcement has no fake detail affordance');await sc.getByRole('button',{name:my.mark_read,exact:true}).click();await sc.getByText(my.notification_read,{exact:true}).waitFor();
  await drawer.locator('[data-notification-tabs]').getByRole('button',{name:new RegExp(my.bonuses_tab)}).click();const bc=drawer.locator(`[data-bonus-id="${bonus.insertId}"]`);const before=Number((await api('/user/'+u.user_id,null,u.token)).balance);await bc.getByRole('button',{name:my.ui_claim_bonus,exact:true}).evaluate(e=>{e.click();e.click()});await bc.getByText(my.claimed,{exact:true}).waitFor();assert.equal(writes.filter(x=>x.endsWith('/bonus/claim/'+bonus.insertId)).length,1);assert.equal(Number((await api('/user/'+u.user_id,null,u.token)).balance),before+777);
  await p.keyboard.press('Escape');await drawer.waitFor({state:'detached'});
  console.log('PASS per-user announcement read; exactly one local dummy bonus claim');
  // Duplicate socket events must not inflate badges or show duplicate notices.
  await p.waitForLoadState('networkidle');
  const count=Number((await p.locator('[data-notification-bell]').getAttribute('aria-label')).split(': ').pop());
  const event={type:'private_notification',id:987654321,user_id:u.user_id,message:'A new local message',myanmar_message:'အသစ် စမ်းသပ်စာ',notification_type:'system',timestamp:new Date().toISOString()};
  assert(socket);socket.send(JSON.stringify(event));await p.locator('[data-incoming-notice]').waitFor();await p.waitForLoadState('networkidle');socket.send(JSON.stringify(event));await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));assert.equal(await p.locator('[data-incoming-notice]').count(),1);assert.equal(Number((await p.locator('[data-notification-bell]').getAttribute('aria-label')).split(': ').pop()),count+1);
  await p.locator('[data-incoming-notice]').getByRole('button',{name:my.close,exact:true}).click();assert.equal(await p.locator('[data-incoming-notice]').count(),0);
  const token=await p.evaluate(()=>localStorage.getItem('token'));assert(token);
  for(const route of ['/profile','/vip','/recharge','/withdraw','/agent-info','/agent-center','/change-password','/refundVideos','/customer-service','/how-to-play','/notifications']){
   await p.goto(base+route);const home=p.locator('[data-home-navigation] a');await home.waitFor();assert.equal(await p.getByRole('link',{name:my.ui_back_home,exact:true}).count(),1,'one home link on '+route);assert.equal(await home.getAttribute('href'),'/');assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),route);await home.click();await p.waitForURL(base+'/');
  }
  for(const key of ['my_bets_tab','drawing_history_tab','wallet_tab']){const tab=p.locator('[data-lobby-tabs]').getByRole('button',{name:my[key],exact:true});await tab.click();assert.equal(await tab.getAttribute('aria-pressed'),'true');assert.equal(await p.locator('[data-tab-home],[data-home-navigation]').count(),0,'lobby tabs already provide navigation');await p.locator('[data-lobby-tabs]').getByRole('button',{name:my.bet_tab,exact:true}).click();await p.locator('[data-notice-summary=bonus]').waitFor()}
  for(const width of [320,390,768,1440]){await p.setViewportSize({width,height:900});await p.locator('[data-notification-bell]').click();await drawer.waitFor();assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+width);await drawer.getByRole('button',{name:my.close,exact:true}).click();}
  await p.evaluate(()=>{localStorage.setItem('language','ch');window.dispatchEvent(new Event('galone:language'))});await p.locator('[data-notification-bell]').click();await drawer.getByText(require('../user/src/locales/ch.json').message_center,{exact:true}).waitFor();await p.keyboard.press('Escape');
  // Exercise the service-worker router message without sending any real push.
  await p.evaluate(id=>navigator.serviceWorker.dispatchEvent(new MessageEvent('message',{data:{type:'galone:open-notification',url:location.origin+'/notifications?tab=private&notification='+id}})),n.insertId);await drawer.waitFor();await drawer.locator(`[data-notification-kind=private][data-notification-id="${n.insertId}"] button[aria-expanded=true]`).waitFor();await p.keyboard.press('Escape');
  const guest=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});const gp=await guest.newPage();
  for(const route of ['/preview/customer-service-preview','/preview/agent-info-preview','/preview/how-to-play-preview','/preview/refund-videos-preview','/login','/register']){await gp.goto(base+route);const home=gp.locator('[data-home-navigation] a');await home.waitFor();assert.equal(await gp.getByRole('link',{name:my.ui_back_home,exact:true}).count(),1,'one guest home link on '+route);assert.equal(await home.getAttribute('href'),'/preview');assert(await gp.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),route)}
  await guest.close();
  const html=await (await c.request.get(base+'/')).text();assert(html.includes('<title>ဂလုံးဂလုံး</title>'));assert(html.includes('ငွေသွင်းငွေထုတ်စိတ်ချရပြီး တိုက်ရိုက်Liveကြည့်ကစားရမယ့် ဂလုံးဂလုံး (ခြောက်ကောင်ဂိမ်း)'));assert(html.includes('application/ld+json'));assert((await c.request.get(base+'/robots.txt')).ok());assert((await c.request.get(base+'/sitemap.xml')).headers()['content-type'].includes('xml'));
  assert.deepEqual(errors,[]);fs.mkdirSync(root+'/testing-results',{recursive:true});await p.screenshot({path:root+'/testing-results/notification-navigation.png'});
  await c.close();console.log('PASS socket dedupe, all subpage home links, mobile/tablet/desktop, Chinese, public navigation, title/description/schema/sitemap');
 }finally{if(browser)await browser.close();await db.end()}
})().catch(error=>{console.error(error.stack);process.exitCode=1});
