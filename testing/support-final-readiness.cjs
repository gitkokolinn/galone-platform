// Support-staff UX with isolated session/inbox/thread/XHR fixtures. No real chat,
// upload, login, account or media action reaches an application backend.
// SUPPORT_OUT=/tmp/support-ux node testing/support-staff-ux.cjs
// Local runs self-serve existing admin/dist-support-staff on4263; no build.
// SUPPORT_SERVE=0 can target another static fixture via SUPPORT_BASE.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const base=process.env.SUPPORT_BASE||'http://127.0.0.1:4397',origin=new URL(base).origin;
const local=['127.0.0.1','localhost'].includes(new URL(base).hostname);
assert(local||(process.env.SUPPORT_HOSTED==='1'&&origin==='https://galonegalone.com'),'Hosted support checks require explicit opt-in and mock every API/WS/upload');
const out=process.env.SUPPORT_OUT||'/tmp/galone-support-completeness';fs.mkdirSync(out,{recursive:true});
const language=process.env.SUPPORT_LANGUAGE||'my';assert(['my','ch'].includes(language),'SUPPORT_LANGUAGE must be my or ch');
const accept='.jpg,.jpeg,.png,.gif,.webp,.pdf,.txt,.csv,.docx,.xlsx,.zip';
const iso=()=>new Date().toISOString(),staff={id:7,name:'Fixture Support',username:'support_fixture',role:'support_staff'};

(async()=>{
 let server,browser,context,page;const errors=[],requests=[],held=[],checkpoints=[];
 let olderGate=null,loadOlder=false,latestUserId=10,pushConfigured=false;let inboxMode='ready',inboxUnread=7,messageMode='success',queuePages=0,sessionValid=true,logoutMode='error';const messageHeld=[],sent=[],readEvents=[],logoutHeld=[];let nextMessageId=1000,translationEnabled=false,translationMode='ready';
 const row=(id,username)=>({id,user_id:id+1000,is_guest:false,guest_id:null,username,language,status:'open',assigned_to:7,assigned_name:staff.name,user_read_id:0,staff_read_id:0,unread:1,last_message:'Fixture inbox request',created_at:iso(),updated_at:iso()});
 const conversations=[row(101,'Fixture Alice'),row(102,'Fixture Bob')];
 const histories=new Map([[101,[{id:11,author_role:'user',client_id:'fixture-user-11',body:'Fixture incoming request',created_at:iso()}]],[102,[{id:12,author_role:'user',client_id:'fixture-user-12',body:'Second fixture request',created_at:iso()}]]]);
 const list=q=>{let data=inboxMode==='empty'?[]:conversations;const filter=q?.get('filter')||'open';if(filter==='open')data=data.filter(c=>c.status==='open');if(filter==='unread')data=data.filter(c=>c.unread>0);if(filter==='unanswered')data=data.filter(c=>c.status==='open'&&c.awaiting_reply_since).sort((a,b)=>b.waiting_seconds-a.waiting_seconds);if(filter==='unassigned')data=data.filter(c=>!c.assigned_to&&c.status==='open');if(filter==='mine')data=data.filter(c=>c.assigned_to===7&&c.status==='open');if(filter==='resolved')data=data.filter(c=>c.status==='resolved');return{data,total:data.length,page:1,total_pages:1,counts:{unanswered_count:conversations.filter(c=>c.status==='open'&&c.awaiting_reply_since).length,latest_user_message_id:latestUserId,open_count:conversations.filter(c=>c.status==='open').length,unassigned_count:conversations.filter(c=>!c.assigned_to&&c.status==='open').length,unread_count:inboxUnread,unread_conversations:conversations.filter(c=>c.unread>0).length,mine_count:conversations.filter(c=>c.assigned_to===7&&c.status==='open').length,resolved_count:conversations.filter(c=>c.status==='resolved').length,all_count:conversations.length}}};
 try{
  if(local&&process.env.SUPPORT_SERVE!=='0'){
   const root=path.resolve(__dirname,'../admin/dist-support-staff');assert(fs.existsSync(path.join(root,'index.html')),'Build support assets through the coordinating task before this fixture');
   server=http.createServer((request,response)=>{
    if(!['GET','HEAD'].includes(request.method)){response.writeHead(405);return response.end()}
    const pathname=decodeURIComponent(new URL(request.url,origin).pathname).replace(/^\/support-staff/,'');let file=path.resolve(root,'.'+pathname);
    if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())file=path.join(root,'index.html');
    response.setHeader('content-type',({'.html':'text/html','.js':'application/javascript','.css':'text/css','.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp'})[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).on('error',()=>response.destroy()).pipe(response);
   });await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(Number(new URL(base).port)||80,new URL(base).hostname,resolve)});
  }
  browser=await chromium.launch({...(process.env.USE_BUNDLED_CHROMIUM==='1'?{}:{executablePath:'/usr/bin/chromium'}),args:['--no-sandbox'],...(!local&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
  context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block',ignoreHTTPSErrors:!local,reducedMotion:'reduce'});
  await context.addInitScript(language=>{
   if(window!==window.top)return;
   if(!localStorage.getItem('language'))localStorage.setItem('language',language);
   Object.defineProperty(window,'AudioContext',{configurable:true,value:undefined});Object.defineProperty(window,'webkitAudioContext',{configurable:true,value:undefined});
   class SilentAudio extends EventTarget{play(){return Promise.resolve()}pause(){}load(){}}window.Audio=SilentAudio;
   window.__supportFetch=[];const nativeFetch=window.fetch.bind(window);
   window.fetch=(input,options={})=>{const url=new URL(typeof input==='string'?input:input.url,location.origin),entry={path:url.pathname,query:url.search,method:options.method||'GET',started:Date.now(),aborted:false};window.__supportFetch.push(entry);const signal=options.signal,onAbort=()=>{entry.aborted=true;entry.abortAt=Date.now();entry.reason=signal.reason?.name};signal?.addEventListener('abort',onAbort,{once:true});const result=nativeFetch(input,options);void result.finally(()=>{entry.settled=true;signal?.removeEventListener('abort',onAbort)}).catch(()=>{});return result};
   class Target extends EventTarget{fire(type,event=new Event(type)){super.dispatchEvent(event);this['on'+type]?.call(this,event)}}
   const uploads=[],instances=new Map();let serial=0;
   class FixtureXHR extends Target{
    constructor(){super();this.upload=new Target();this.headers={};this.readyState=0;this.status=0;this.responseText='';this.response=null;this.responseType='';this.timeout=0;this.withCredentials=false;this.done=false;this.aborted=false;}
    open(method,url){this.method=method;this.url=new URL(url,location.origin).href;this.responseURL=this.url;this.readyState=1;}
    setRequestHeader(name,value){this.headers[name.toLowerCase()]=String(value)}
    getResponseHeader(name){return name.toLowerCase()==='content-type'?'application/json':null}
    getAllResponseHeaders(){return 'content-type: application/json\r\n'}
    send(body){this.id=++serial;const file=body instanceof FormData?body.get('file'):null;this.record={id:this.id,url:this.url,method:this.method,headers:{...this.headers},withCredentials:this.withCredentials,timeout:this.timeout,text:body instanceof FormData?String(body.get('text')||''):'',clientId:body instanceof FormData?String(body.get('client_id')||''):'',file:file?{name:file.name,type:file.type,size:file.size}:null,aborted:false,done:false};uploads.push(this.record);instances.set(this.id,this);this.readyState=2;}
    abort(){if(this.done||this.aborted)return;this.aborted=true;if(this.record)this.record.aborted=true;this.readyState=0;this.fire('abort');this.fire('loadend');}
    complete(status,data){if(this.done||this.aborted)return false;this.done=true;this.record.done=true;this.status=status;this.responseText=JSON.stringify(data);this.response=this.responseType==='json'?data:this.responseText;this.readyState=4;this.fire('readystatechange');this.fire('load');this.fire('loadend');return true}
   }
   FixtureXHR.UNSENT=0;FixtureXHR.OPENED=1;FixtureXHR.HEADERS_RECEIVED=2;FixtureXHR.LOADING=3;FixtureXHR.DONE=4;
   window.XMLHttpRequest=FixtureXHR;window.__supportUploads={records:uploads,progress:(id,percent)=>instances.get(id)?.upload.fire('progress',new ProgressEvent('progress',{lengthComputable:true,loaded:percent,total:100})),complete:(id,status,data)=>instances.get(id)?.complete(status,data),active:()=>[...instances.values()].filter(xhr=>!xhr.done&&!xhr.aborted).length};
  },language);
  await context.addInitScript(()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(window.__blockDrafts&&String(key).startsWith('support:draft:'))throw new DOMException('Fixture quota exceeded','QuotaExceededError');return original.call(this,key,value)}});
  await context.routeWebSocket('**/*',socket=>socket.onMessage(raw=>{try{if(JSON.parse(raw).type==='ping')socket.send(JSON.stringify({type:'pong'}))}catch{}}));
  await context.route('**/*',async route=>{
   const request=route.request(),url=new URL(request.url()),pathname=url.pathname;if(url.origin!==origin)return route.abort();
   if(!pathname.startsWith('/api/'))return route.continue();requests.push({path:pathname,query:url.search,method:request.method(),csrf:request.headers()['x-support-csrf'],at:Date.now()});
   const json=(body,status=200)=>route.fulfill({status,json:body}).catch(()=>{});
   if(pathname==='/api/support-staff/notifications')return json({configured:pushConfigured,public_key:pushConfigured?'AQID':null});
   if(pathname==='/api/support-staff/notifications/subscribe'||pathname==='/api/support-staff/notifications/unsubscribe')return json({ok:true});
   if(pathname==='/api/support-staff/session')return sessionValid?json({staff,csrf:'support-ux-fixture'}):json({detail:'ပြန်ဝင်ပေးပါ'},401);
   if(pathname==='/api/support-staff/logout'){if(logoutMode==='success'){sessionValid=false;return json({ok:true})}await new Promise(resolve=>logoutHeld.push(resolve));return json({detail:'ချိတ်ဆက်မှု မရသေးပါ'},503)}
   if(pathname==='/api/support-staff/conversations'){
    if(inboxMode==='hang'){await new Promise(resolve=>held.push(resolve));return json({data:[row(999,'Stale fixture response')],total:1,total_pages:1,counts:{unread_count:99}})}
    if(inboxMode==='error')return json({detail:'Fixture inbox unavailable'},503);if(queuePages){const current=Number(url.searchParams.get('page')||1);return json({data:current>queuePages?[]:current===2?[conversations[1]]:[conversations[0]],total:queuePages===2?31:30,page:current,total_pages:queuePages,counts:{unread_count:7,open_count:30,unassigned_count:5,unread_conversations:7}})}return json(list(url.searchParams));
   }
   if(/\/messages\/\d+\/translation$/.test(pathname)){assert.equal(request.method(),'POST');assert.equal(request.headers()['x-support-csrf'],'support-ux-fixture');const target=request.postDataJSON().language;return translationMode==='error'?json({detail:'Provider unavailable'},503):json({status:'ready',target,text:target==='my'?'ငွေ 10,000 ကျပ်ကို စစ်ဆေးပေးပါ။':'请核对 10,000 缅币。'})}
   const receipt=pathname.match(/^\/api\/support-staff\/conversations\/(\d+)\/receipts\/([^/]+)$/);if(receipt){const message=(histories.get(Number(receipt[1]))||[]).find(m=>m.author_role==='staff'&&m.client_id===decodeURIComponent(receipt[2]));return json(message?{found:true,message,conversation_id:Number(receipt[1])}:{found:false})}
   const searchThread=pathname.match(/^\/api\/support-staff\/conversations\/(\d+)\/search$/);if(searchThread){const q=url.searchParams.get('q')||'',before=Number(url.searchParams.get('before')||0),all=(histories.get(Number(searchThread[1]))||[]).filter(m=>(m.body.includes(q)||m.attachment?.name.includes(q))),rows=all.filter(m=>!before||m.id<before).sort((a,b)=>b.id-a.id);return json({messages:rows.slice(0,20),total:all.length,has_more:rows.length>20,next_before:rows.slice(0,20).at(-1)?.id||null})}
   const thread=pathname.match(/^\/api\/support-staff\/conversations\/(\d+)\/messages$/);
   if(thread&&request.method()==='POST'){const body=request.postDataJSON(),id=Number(thread[1]);sent.push(body);if(messageMode==='network-error')return route.abort('connectionreset');let message=histories.get(id).find(m=>m.client_id===body.client_id&&m.author_role==='staff');if(!message){message={id:nextMessageId++,author_role:'staff',client_id:body.client_id,body:body.text,created_at:iso()};histories.get(id).push(message)}if(messageMode==='commit-hold')await new Promise(resolve=>messageHeld.push(resolve));return json({message,conversation_id:id})}
   if(thread&&request.method()==='GET'){const id=Number(thread[1]),after=Number(url.searchParams.get('after')||0),before=Number(url.searchParams.get('before')||0);const all=(histories.get(id)||[]).filter(message=>(!after||message.id>after)&&(!before||message.id<before)),snapshot={translation_enabled:translationEnabled,conversation:JSON.parse(JSON.stringify(conversations.find(item=>item.id===id))),messages:loadOlder&&!after&&!before?all.slice(-1):all,has_older:loadOlder&&!before,has_newer:false,staff_online:1,server_time:iso()};if(before&&olderGate){olderGate.started=true;await olderGate.promise}return json(snapshot)}
   if(/^\/api\/support-staff\/conversations\/\d+\/read$/.test(pathname)){readEvents.push(request.postDataJSON());return json({ok:true})}
   if(pathname==='/api/support-staff/attachments/801')return route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZQmcAAAAASUVORK5CYII=','base64')});
   if(pathname.startsWith('/api/support-staff/attachments/'))return route.fulfill({contentType:'application/pdf',body:Buffer.from('%PDF-1.4\nfixture\n%%EOF')});
   // Unexpected writes stay mocked and are rejected by the final allowlist.
   return json({detail:'Unplanned fixture endpoint'},404);
  });
  page=await context.newPage();page.setDefaultTimeout(16000);page.on('pageerror',error=>errors.push(error.message));
  const stable=()=>page.waitForTimeout(120),uploads=()=>page.evaluate(()=>window.__supportUploads.records),state=()=>page.locator('[data-support-inbox-state]').getAttribute('data-support-inbox-state');
  const unread=()=>page.locator('[data-support-unread-count]').innerText(),refresh=()=>page.getByRole('button',{name:'စာရင်းပြန်ဖတ်ရန်',exact:true}).click();
  const draft=page.locator('#cs-message-input'),send=page.locator('.cs-send'),file=page.locator('input[type=file]');
  const wanted=(process.env.SUPPORT_STEP||'all').split(','),report={checks:[],errors};
  const check=async(key,label,fn)=>{if(!wanted.includes('all')&&!wanted.includes(key))return;await fn();report.checks.push(label);console.log('PASS '+label)};
  const wait=fn=>new Promise((resolve,reject)=>{const end=Date.now()+8000;const tick=()=>{if(fn())resolve();else if(Date.now()>end)reject(Error('Fixture condition deadline'));else setTimeout(tick,20)};tick()});
  const reset=async()=>{for(const release of messageHeld.splice(0))release();await page.evaluate(()=>{sessionStorage.clear();history.replaceState(null,'')});await page.reload();await page.locator('.cs-conversation').first().waitFor()};
  await page.goto(origin+'/support-staff/',{waitUntil:'domcontentloaded'});await page.locator('.cs-conversation').first().waitFor();

  await check('unanswered','Unanswered queue is compact, oldest first and keeps the current reply draft',async()=>{
   conversations[0].awaiting_reply_since=iso();conversations[0].waiting_seconds=120;
   conversations[1].awaiting_reply_since=iso();conversations[1].waiting_seconds=1200;
   await refresh();await page.locator('[data-support-filter=open]').waitFor();
   await page.getByRole('button',{name:/Fixture Alice/}).click();await draft.fill('Preserve this reply');
   for(const width of [390,320]){
    await page.setViewportSize({width,height:844});await page.locator('.cs-thread-header button').first().click();
    await page.locator('.cs-filter-menu summary').click();await page.locator('[data-support-filter=unanswered]').click();
    await page.waitForFunction(()=>document.querySelector('.cs-conversation strong')?.textContent==='Fixture Bob');
    assert((await page.locator('[data-support-wait]').first().innerText()).includes('20 မိနစ်'));
    assert(await page.locator('.cs-wait-order').isVisible());assert(!(await page.locator('.cs-filter-menu').evaluate(e=>e.open)));
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.getByRole('button',{name:/Fixture Alice/}).click();assert.equal(await draft.inputValue(),'Preserve this reply');
   }
   await page.screenshot({path:out+'/unanswered-320.png'});
   delete conversations[0].awaiting_reply_since;delete conversations[1].awaiting_reply_since;
   await page.setViewportSize({width:1440,height:900});await page.locator('[data-support-filter=open]').click();await draft.fill('');
  });
  await check('history','Late older history preserves the newer staff assignment and read metadata',async()=>{
   histories.set(101,[{id:500,author_role:'user',body:'Older message',created_at:iso()},{id:600,author_role:'user',body:'Current message',created_at:iso()}]);loadOlder=true;
   await reset();await page.getByRole('button',{name:/Fixture Alice/}).click();await draft.waitFor();let releaseOlder;olderGate={promise:new Promise(r=>releaseOlder=r),started:false};await page.locator('.cs-load-older').click();await wait(()=>olderGate.started);
   conversations[0].assigned_to=8;conversations[0].assigned_name='Other staff';conversations[0].user_read_id=600;await page.evaluate(()=>dispatchEvent(new Event('focus')));await page.waitForFunction(()=>document.querySelector('#cs-message-input')?.disabled===true);
   releaseOlder();await page.locator('[data-support-message="500"]').waitFor();assert(await draft.isDisabled());assert((await page.locator('.cs-thread-status').innerText()).includes('Other staff'));olderGate=null;loadOlder=false;
  });
  await check('language','The public Chinese language preference cannot suppress Burmese staff translation',async()=>{
   translationEnabled=true;conversations[0].assigned_to=7;conversations[0].language='ch';histories.set(101,[{id:901,author_role:'user',body:'你吃过了吗？',created_at:iso()}]);
   await page.evaluate(()=>{localStorage.setItem('language','ch');localStorage.removeItem('support:language')});await reset();await page.getByRole('button',{name:/Fixture Alice/}).click();await page.waitForFunction(()=>document.querySelector('[data-support-message="901"] .cs-translated-copy>p')?.textContent?.includes('ငွေ'));assert.match(await page.locator('[data-support-message="901"] .cs-translated-copy>p').innerText(),/ငွေ/);assert(requests.some(r=>r.path.endsWith('/translation')));translationEnabled=false;
  });
  await check('sound','New incoming message plays once even when total unread decreases',async()=>{
   await reset();await page.evaluate(()=>{window.__audioStarts=0;class FakeAudioContext{constructor(){this.state='running';this.currentTime=0;this.destination={}}resume(){return Promise.resolve()}close(){return Promise.resolve()}createOscillator(){return{frequency:{value:0},connect(){},disconnect(){},start(){window.__audioStarts++},stop(){}}}createGain(){return{gain:{setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){}}}}Object.defineProperty(window,'AudioContext',{configurable:true,value:FakeAudioContext})});await page.locator('.cs-inbox-header h1').click();
   inboxUnread=8;latestUserId=11;await refresh();await page.waitForFunction(()=>window.__audioStarts===12);await page.waitForTimeout(1900);
   inboxUnread=2;latestUserId=12;await refresh();await page.waitForFunction(()=>window.__audioStarts===24);await page.waitForTimeout(1900);inboxUnread=3;await refresh();await stable();assert.equal(await page.evaluate(()=>window.__audioStarts),24);
  });
  await check('mute','Sound preference survives reload and can be enabled again',async()=>{
   await reset();const sound=page.locator('.cs-inbox-header>.staff-alert-toggle');await sound.click();await page.getByRole('button',{name:'အတည်ပြုပြီး အသံပိတ်မည်',exact:true}).click();assert.equal(await sound.getAttribute('aria-pressed'),'false');await page.reload();await page.locator('.cs-conversation').first().waitFor();assert.equal(await sound.getAttribute('aria-pressed'),'false');await sound.click();assert.equal(await sound.getAttribute('aria-pressed'),'true');await page.reload();await page.locator('.cs-conversation').first().waitFor();assert.equal(await sound.getAttribute('aria-pressed'),'true');
  });
  await check('push','Staff opts in to background notifications explicitly and opens the correct deep-linked chat',async()=>{
   pushConfigured=true;await page.addInitScript(()=>{
    let subscription=null;window.__permissionAsks=0;const notify=function(){};Object.assign(notify,{permission:'default',requestPermission:async()=>{window.__permissionAsks++;notify.permission='granted';return'granted'}});Object.defineProperty(window,'Notification',{configurable:true,value:notify});Object.defineProperty(window,'PushManager',{configurable:true,value:function(){}});
    const registration={active:{state:'activated'},pushManager:{getSubscription:async()=>subscription,subscribe:async()=>subscription={endpoint:'https://fcm.googleapis.com/fcm/send/fixture',toJSON:()=>({keys:{p256dh:'fixture',auth:'fixture'}}),unsubscribe:async()=>{subscription=null;return true}}}};
    const worker=new EventTarget();Object.assign(worker,{getRegistration:async()=>registration,register:async()=>registration,ready:Promise.resolve(registration)});Object.defineProperty(navigator,'serviceWorker',{configurable:true,value:worker});
   });await page.goto(origin+'/support-staff/?conversation=102');await page.locator('.cs-thread-header').getByText('Fixture Bob',{exact:true}).waitFor();assert((await page.locator('.cs-thread-header').innerText()).includes('Fixture Bob'));assert.equal(await page.evaluate(()=>window.__permissionAsks),0);
   await page.getByLabel('ဝန်ထမ်းအကောင့်',{exact:true}).click();const toggle=page.locator('[data-support-push]');await toggle.click();await page.waitForFunction(()=>document.querySelector('[data-support-push]')?.getAttribute('aria-pressed')==='true');assert.equal(await page.evaluate(()=>window.__permissionAsks),1);assert(requests.some(r=>r.path.endsWith('/notifications/subscribe')&&r.csrf==='support-ux-fixture'));
   await toggle.click();await page.waitForFunction(()=>document.querySelector('[data-support-push]')?.getAttribute('aria-pressed')==='false');assert(requests.some(r=>r.path.endsWith('/notifications/unsubscribe')));
  });
  await check('search','Conversation search preserves drafts and finds original text and filenames without reading hidden messages',async()=>{
   histories.set(101,[{id:1001,author_role:'user',body:'မြန်မာစာ 搜索',created_at:'2026-10-01T01:00:00Z'},{id:1002,author_role:'user',body:'',created_at:iso(),attachment:{id:804,name:'receipt-note.txt',mime:'text/plain',bytes:4}}]);conversations[0].assigned_to=7;conversations[0].assigned_name=staff.name;
   await reset();await page.getByRole('button',{name:/Fixture Alice/}).click();await draft.waitFor();await draft.fill('မပို့ရသေးသောစာ');await page.locator('.cs-action-menu>summary').click();await page.getByRole('button',{name:'စကားဝိုင်းအတွင်း ရှာမည်',exact:true}).click();const input=page.locator('#cs-search-message');await input.waitFor();await input.fill('搜索');await page.getByLabel('စာရှာမည်',{exact:true}).click();await page.locator('[data-support-search-result="1001"]').waitFor();
   const readBefore=readEvents.length;histories.get(101).push({id:1003,author_role:'user',body:'New behind search',created_at:iso()});await page.evaluate(()=>dispatchEvent(new Event('focus')));await stable();assert.equal(readEvents.length,readBefore);await input.fill('receipt');await page.getByLabel('စာရှာမည်',{exact:true}).click();await page.locator('[data-support-search-result="1002"]').waitFor();assert.equal(await page.locator('[data-support-search-result="1001"]').count(),0);if(process.env.SUPPORT_SCREENSHOTS==='1'){await page.screenshot({path:path.join(out,'final-search-desktop.png')});await page.setViewportSize({width:390,height:844});await page.screenshot({path:path.join(out,'final-search-phone.png')});await page.setViewportSize({width:1440,height:900})}await page.getByLabel('စာရှာခြင်း ပိတ်ရန်',{exact:true}).click();assert.equal(await draft.inputValue(),'မပို့ရသေးသောစာ');assert(await draft.isVisible());
  });
  await check('sync-cursor','A send acknowledgement cannot skip an incoming message received before that acknowledgement',async()=>{
   translationEnabled=false;conversations[0].assigned_to=7;conversations[0].language='my';histories.set(101,[{id:100,author_role:'user',body:'Already fetched',created_at:iso()}]);nextMessageId=102;await reset();await page.getByRole('button',{name:/Fixture Alice/}).click();await page.locator('[data-support-message="100"]').waitFor();histories.get(101).push({id:101,author_role:'user',body:'Incoming before reply acknowledgement',created_at:iso()});await draft.fill('Acknowledged staff reply');await send.click();await page.locator('[data-support-message="102"]').waitFor();await page.locator('[data-support-message="101"]').waitFor();assert.match(await page.locator('[data-support-message="101"]').innerText(),/Incoming before reply acknowledgement/);
  });
  assert(report.checks.length,'No selected readiness check ran');assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2));

 }catch(error){fs.writeFileSync(path.join(out,'failure.json'),JSON.stringify({error:error.stack,errors,requests},null,2));if(page)await page.screenshot({path:path.join(out,'failure.png')}).catch(()=>{});throw error}
 finally{for(const release of held.splice(0))release();for(const release of messageHeld.splice(0))release();if(context){await context.unrouteAll({behavior:'ignoreErrors'});await context.close()}if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve))}
})().catch(error=>{console.error(error.stack);process.exitCode=1});
