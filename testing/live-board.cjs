const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{createServer}=require('node:net');
const {resolve}=require('node:path'),{mkdir}=require('node:fs/promises');
const root=resolve(__dirname,'..');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
(async()=>{
 const port=await new Promise(resolve=>{const s=createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p))})});
 const base='http://127.0.0.1:'+port;
 const gateway=spawn(process.execPath,['preview/server.mjs'],{cwd:root,env:{...process.env,PREVIEW_PORT:String(port),PREVIEW_BIND:'127.0.0.1'},stdio:'ignore'});let browser;
 try{
  for(let i=0;i<60;i++){if(gateway.exitCode!==null)throw Error('Display gateway stopped');try{const r=await fetch(base+'/live-board/');if(r.ok)break}catch{}await wait(100)}
  browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
  const context=await browser.newContext({viewport:{width:1024,height:768},timezoneId:'America/Los_Angeles'});
  await context.addInitScript(()=>{
   window.wakeRequests=0;
   Object.defineProperty(navigator,'wakeLock',{configurable:true,value:{request:async()=>{window.wakeRequests++;const sentinel=new EventTarget();sentinel.released=false;sentinel.release=async()=>{sentinel.released=true;sentinel.dispatchEvent(new Event('release'))};window.wakeSentinel=sentinel;return sentinel}}});
  });
  let round={id:156,phase:'betting'},failed=false,socket,requests=0;const mutations=[],errors=[];
  await context.routeWebSocket('**/ws/guest',s=>{socket=s});
  await context.route('**/api/**',r=>{requests++;if(r.request().method()!=='GET')mutations.push(r.request().method());return failed?r.fulfill({status:503,json:{detail:'Offline fixture'}}):r.fulfill({json:{server_time:'2026-11-17T05:34:56.000Z',round}})});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.clock.setFixedTime(new Date('2040-03-11T01:00:00Z'));
  await page.goto(base+'/live-board/');await page.waitForFunction(()=>document.getElementById('round-number').textContent==='156');
  assert.match(await page.locator('#clock').innerText(),/^12:04:5\d$/);assert.equal(await page.locator('#date').getAttribute('datetime'),'2026-11-17');assert.equal(await page.locator('body').getAttribute('data-phase'),'betting');assert.equal(await page.locator('form,input').count(),0);
  assert.equal(await page.locator('#date').innerText(),'17/11/2026');assert.equal(await page.locator('.round-prefix').innerText(),'No.');assert.equal(await page.locator('header,#round-phase,#weekday,.time-label').count(),0);assert(await page.locator('main').innerText().then(text=>/^[No.0-9:/\s]+$/.test(text)));assert(await page.locator('#clock').evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=180));for(const selector of ['#round-number','#clock','#date','.round-prefix'])assert.equal(await page.locator(selector).evaluate(el=>getComputedStyle(el).color),'rgb(255, 48, 48)');
  await page.waitForTimeout(200);assert.equal(await page.evaluate(()=>window.wakeRequests),1);
  await mkdir(resolve(root,'testing-results'),{recursive:true});
  for(const [width,height]of [[1024,768],[1280,800],[1194,834],[768,1024],[800,1280],[390,844],[320,568],[844,390]]){
   await page.setViewportSize({width,height});await page.waitForTimeout(100);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&document.documentElement.scrollHeight<=innerHeight+1),'Overflow '+width+'x'+height);
   for(const selector of ['#round-number','#clock','#date']){const box=await page.locator(selector).boundingBox();assert(box&&box.x>=-1&&box.y>=-1&&box.x+box.width<=width+1&&box.y+box.height<=height+1,selector+' outside '+width+'x'+height)}
   if((width===1024&&height===768)||(width===768&&height===1024)){await page.evaluate(()=>document.body.classList.remove('controls-visible'));await page.screenshot({path:resolve(root,'testing-results','live-board-'+width+'x'+height+'.png')});}
  }
  await page.setViewportSize({width:1024,height:768});round={id:157,phase:'drawing'};socket.send(JSON.stringify({type:'drawing_update'}));await page.waitForFunction(()=>document.getElementById('round-number').textContent==='157');assert.equal(await page.locator('body').getAttribute('data-phase'),'drawing');
  round={id:123456789012345,phase:'result'};socket.send(JSON.stringify({type:'results_announced'}));await page.waitForFunction(()=>document.getElementById('round-number').textContent==='123456789012345');assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  round={id:158,phase:'betting'};socket.send(JSON.stringify({type:'betting_opened'}));await page.waitForFunction(()=>document.getElementById('round-number').textContent==='158');
  await page.evaluate(()=>window.wakeSentinel.release());await page.locator('main').click();await page.waitForFunction(()=>window.wakeRequests===2);
  await page.getByRole('button',{name:'မျက်နှာပြင်အပြည့်',exact:true}).click();await page.waitForFunction(()=>!!document.fullscreenElement);await page.getByRole('button',{name:'အပြည့်မှ ပြန်ထွက်မည်',exact:true}).click();await page.waitForFunction(()=>!document.fullscreenElement);
  failed=true;await page.waitForTimeout(3200);assert.equal(await page.locator('#round-number').innerText(),'158');await page.waitForTimeout(8000);assert.equal(await page.locator('#round-number').innerText(),'—');assert.equal(await page.locator('body').getAttribute('data-connection'),'stale');
  failed=false;round={id:159,phase:'closed'};await page.waitForFunction(()=>document.getElementById('round-number').textContent==='159');
  await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})));round={id:160,phase:'betting'};await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));await page.waitForFunction(()=>document.getElementById('round-number').textContent==='160');
  round=null;socket.send(JSON.stringify({type:'drawing_update'}));await page.waitForFunction(()=>document.getElementById('round-number').textContent==='—');assert.equal(await page.locator('#round-number').innerText(),'—');assert.deepEqual(mutations,[]);assert.deepEqual(errors,[]);assert(requests>2);
  console.log('PASS tablet live board: correct server-synchronized Myanmar time despite a 2040 tablet clock and foreign timezone; eight responsive sizes; large red clock and round number with numeric date and no extra labels; realtime round changes; long IDs fit; wake-lock reacquisition and fullscreen; stale IDs hidden and recovered; back-forward restoration; no round controls or mutations.');
  await context.close();
 }finally{if(browser)await browser.close();gateway.kill('SIGTERM')}
})().catch(error=>{console.error(error);process.exitCode=1});
