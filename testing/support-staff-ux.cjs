// Support-staff UX with isolated session/inbox/thread/XHR fixtures. No real chat,
// upload, login, account or media action reaches an application backend.
// SUPPORT_OUT=/tmp/support-ux node testing/support-staff-ux.cjs
// Local runs self-serve existing admin/dist-support-staff on4263; no build.
// SUPPORT_SERVE=0 can target another static fixture via SUPPORT_BASE.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const base=process.env.SUPPORT_BASE||'http://127.0.0.1:4263',origin=new URL(base).origin;
const local=['127.0.0.1','localhost'].includes(new URL(base).hostname);
assert(local||(process.env.SUPPORT_HOSTED==='1'&&origin==='https://galonegalone.com'),'Hosted support checks require explicit opt-in and mock every API/WS/upload');
const out=process.env.SUPPORT_OUT||'/tmp/galone-support-staff-ux';fs.mkdirSync(out,{recursive:true});
const language=process.env.SUPPORT_LANGUAGE||'my';assert(['my','ch'].includes(language),'SUPPORT_LANGUAGE must be my or ch');
const accept='.jpg,.jpeg,.png,.gif,.webp,.pdf,.txt,.csv,.docx,.xlsx,.zip';
const iso=()=>new Date().toISOString(),staff={id:7,name:'Fixture Support',username:'support_fixture',role:'support_staff'};

(async()=>{
 let server,browser,context,page;const errors=[],requests=[],held=[],checkpoints=[];
 let inboxMode='hang',inboxUnread=7;
 const row=(id,username)=>({id,user_id:id+1000,is_guest:false,guest_id:null,username,language,status:'open',assigned_to:7,assigned_name:staff.name,user_read_id:0,staff_read_id:0,unread:1,last_message:'Fixture inbox request',created_at:iso(),updated_at:iso()});
 const conversations=[row(101,'Fixture Alice'),row(102,'Fixture Bob')];
 const histories=new Map([[101,[{id:11,author_role:'user',client_id:'fixture-user-11',body:'Fixture incoming request',created_at:iso()}]],[102,[{id:12,author_role:'user',client_id:'fixture-user-12',body:'Second fixture request',created_at:iso()}]]]);
 const list=()=>({data:inboxMode==='empty'?[]:conversations,total:inboxMode==='empty'?0:2,page:1,total_pages:1,counts:{open_count:inboxMode==='empty'?0:2,unassigned_count:0,unread_count:inboxMode==='empty'?0:inboxUnread}});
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
  browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox'],...(!local&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
  context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block',ignoreHTTPSErrors:!local,reducedMotion:'reduce'});
  await context.addInitScript(language=>{
   if(window!==window.top)return;
   localStorage.setItem('language',language);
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
  await context.routeWebSocket('**/*',socket=>socket.onMessage(raw=>{try{if(JSON.parse(raw).type==='ping')socket.send(JSON.stringify({type:'pong'}))}catch{}}));
  await context.route('**/*',async route=>{
   const request=route.request(),url=new URL(request.url()),pathname=url.pathname;if(url.origin!==origin)return route.abort();
   if(!pathname.startsWith('/api/'))return route.continue();requests.push({path:pathname,query:url.search,method:request.method(),at:Date.now()});
   const json=(body,status=200)=>route.fulfill({status,json:body}).catch(()=>{});
   if(pathname==='/api/support-staff/session')return json({staff,csrf:'support-ux-fixture'});
   if(pathname==='/api/support-staff/conversations'){
    if(inboxMode==='hang'){await new Promise(resolve=>held.push(resolve));return json({data:[row(999,'Stale fixture response')],total:1,total_pages:1,counts:{unread_count:99}})}
    if(inboxMode==='error')return json({detail:'Fixture inbox unavailable'},503);return json(list());
   }
   const thread=pathname.match(/^\/api\/support-staff\/conversations\/(\d+)\/messages$/);
   if(thread&&request.method()==='GET'){const id=Number(thread[1]),after=Number(url.searchParams.get('after')||0),before=Number(url.searchParams.get('before')||0);return json({conversation:conversations.find(item=>item.id===id),messages:(histories.get(id)||[]).filter(message=>(!after||message.id>after)&&(!before||message.id<before)),has_older:false,has_newer:false,staff_online:1,server_time:iso()})}
   if(/^\/api\/support-staff\/conversations\/\d+\/read$/.test(pathname))return json({ok:true});
   if(pathname.startsWith('/api/support-staff/attachments/'))return route.fulfill({contentType:'application/pdf',body:Buffer.from('%PDF-1.4\nfixture\n%%EOF')});
   // Unexpected writes stay mocked and are rejected by the final allowlist.
   return json({detail:'Unplanned fixture endpoint'},404);
  });
  page=await context.newPage();page.setDefaultTimeout(16000);page.on('pageerror',error=>errors.push(error.message));
  const stable=()=>page.waitForTimeout(120),uploads=()=>page.evaluate(()=>window.__supportUploads.records),state=()=>page.locator('[data-support-inbox-state]').getAttribute('data-support-inbox-state');
  const unread=()=>page.locator('[data-support-unread-count]').innerText(),refresh=()=>page.getByRole('button',{name:'စာရင်းပြန်ဖတ်ရန်',exact:true}).click();
  const draft=page.locator('#cs-message-input'),send=page.locator('.cs-send'),file=page.locator('input[type=file]');
  await page.goto(origin+'/support-staff/',{waitUntil:'domcontentloaded'});await page.locator('[data-support-inbox-state="loading"]').waitFor();assert.equal((await unread()).trim(),'—','unknown unread count is not zero');assert.equal(await page.locator('.cs-empty-list').count(),0,'loading is not a confirmed empty inbox');
  await page.locator('[data-support-inbox-state="error"]').waitFor({timeout:18000});assert.equal((await unread()).trim(),'—');assert.equal(await page.locator('.cs-empty-list').count(),0);await page.locator('[data-support-inbox-retry]').waitFor();
  const timedOut=await page.evaluate(()=>window.__supportFetch.filter(row=>row.path==='/api/support-staff/conversations'&&row.aborted&&row.abortAt-row.started>=11000));assert(timedOut.some(row=>row.abortAt-row.started<=15000),'inbox caller signal still receives the bounded deadline');checkpoints.push('initial loading/unknown count → timed-out abort/error/Retry');
  inboxMode='empty';await page.locator('[data-support-inbox-retry]').click();await page.locator('[data-support-inbox-state="empty"]').waitFor();assert.equal((await unread()).trim(),'0');await page.locator('.cs-empty-list').waitFor();for(const release of held.splice(0))release();await stable();assert.equal((await unread()).trim(),'0','late aborted snapshot cannot overwrite retry');assert.equal(await page.getByText('Stale fixture response',{exact:true}).count(),0);
  inboxMode='ready';await refresh();await page.getByRole('button',{name:/Fixture Alice/}).waitFor();assert.equal((await unread()).trim(),'7');
  inboxMode='error';await refresh();await page.locator('[data-support-inbox-retry]').waitFor();await page.getByRole('button',{name:/Fixture Alice/}).waitFor();assert.equal((await unread()).trim(),'7','failed refresh preserves last confirmed count');assert(['ready','error'].includes(await state()));
  inboxMode='ready';inboxUnread=4;conversations[0].last_message='Fresh fixture inbox';await page.locator('[data-support-inbox-retry]').click();await page.getByText('Fresh fixture inbox',{exact:true}).waitFor();await page.locator('[data-support-inbox-retry]').waitFor({state:'detached'});assert.equal((await unread()).trim(),'4');checkpoints.push('confirmed empty/0, late snapshot rejected, last-good rows/counts kept, retry refreshed');
  await page.getByRole('button',{name:/Fixture Alice/}).click();await draft.waitFor();await page.locator('[data-support-message="11"]').waitFor();const releaseButton=page.getByRole('button',{name:'ကိုင်တွယ်နေမှု ရပ်ရန်',exact:true});assert((await releaseButton.innerText()).includes('ကိုင်တွယ်မှု လွှတ်မည်'));for(const width of [1440,390,320]){await page.setViewportSize({width,height:900});assert(await releaseButton.locator('span').isVisible());const bounds=await releaseButton.boundingBox();assert(bounds.x>=0&&bounds.x+bounds.width<=width+1);await page.screenshot({path:path.join(out,'assignment-actions-'+width+'.png')})}await page.setViewportSize({width:1440,height:900});checkpoints.push('conversation assignment release has a visible label distinct from account access, on desktop and phone');assert.equal(await file.getAttribute('accept'),accept);
  await file.setInputFiles({name:'allowed.txt',mimeType:'text/plain',buffer:Buffer.from('fixture')});await page.locator('.cs-selected-file').waitFor();await file.setInputFiles({name:'unsupported.exe',mimeType:'application/octet-stream',buffer:Buffer.from('MZ fixture executable')});await page.locator('.cs-composer [role="alert"]').waitFor();assert.equal(await page.locator('.cs-selected-file').count(),0);assert(await send.isDisabled());assert.equal((await uploads()).length,0);checkpoints.push('unsupported executable rejected at selection before upload');
  const text='မြန်မာ fixture reply',pdf=Buffer.from('%PDF-1.4\ncontrolled fixture\n%%EOF');await draft.fill(text);await file.setInputFiles({name:'Receipt.PDF',mimeType:'application/pdf',buffer:pdf});await page.locator('.cs-composer').evaluate(form=>{form.requestSubmit();form.requestSubmit()});await page.waitForFunction(()=>window.__supportUploads.records.length===1);await page.locator('[data-support-upload]').waitFor();
  let first=(await uploads())[0];assert.equal(new URL(first.url).pathname,'/api/support-staff/conversations/101/attachments');assert.equal(first.method,'POST');assert.equal(first.text,text);assert.equal(first.file.name,'Receipt.PDF');assert(first.clientId.length>0);assert.equal(first.headers['x-support-csrf'],'support-ux-fixture');assert.equal(first.withCredentials,true);
  await page.evaluate(id=>window.__supportUploads.progress(id,37),first.id);await page.waitForFunction(()=>document.querySelector('[data-support-upload-progress]')?.value===37);assert.equal((await uploads()).length,1,'same-turn double submit creates one upload');
  for(const size of [{width:320,height:568},{width:390,height:844},{width:768,height:1024},{width:1440,height:900}]){await page.setViewportSize(size);await stable();assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'upload UI fits'+size.width);const button=page.locator('[data-support-upload-cancel]');assert((await button.boundingBox()).height>=44);await page.screenshot({path:path.join(out,'upload-'+size.width+'.png')})}
  await page.locator('[data-support-upload-cancel]').click();await page.locator('[data-support-upload]').waitFor({state:'detached'});assert((await uploads())[0].aborted);assert.equal(await draft.inputValue(),text);await page.locator('.cs-selected-file').getByText(/Receipt\.PDF/).waitFor();assert.equal(await page.evaluate(()=>window.__supportUploads.active()),0);assert.equal(await page.locator('[data-support-message]').count(),1);assert(await send.isEnabled());
  // Model a server commit whose acknowledgement was lost during cancellation.
  const accepted={id:21,author_role:'staff',client_id:first.clientId,body:text,created_at:iso(),attachment:{id:501,name:'Receipt.PDF',mime:'application/pdf',bytes:pdf.length}};histories.get(101).push(accepted);
  await send.click();await page.waitForFunction(()=>window.__supportUploads.records.length===2);const retry=(await uploads())[1];assert.equal(retry.clientId,first.clientId,'cancelled identical retry reuses backend idempotency key');await page.evaluate(id=>window.__supportUploads.progress(id,100),retry.id);assert(await send.isDisabled(),'100% transport remains busy until receipt');await page.evaluate(({id,message})=>window.__supportUploads.complete(id,200,{message,conversation_id:101,duplicate:true}),{id:retry.id,message:accepted});await page.locator('[data-support-message="21"]').waitFor();assert.equal(await page.locator('[data-support-message="21"]').count(),1);await page.locator('[data-support-upload]').waitFor({state:'detached'});assert.equal(await draft.inputValue(),'');assert.equal(await page.locator('.cs-selected-file').count(),0);assert.equal(await page.evaluate(()=>window.__supportUploads.active()),0);checkpoints.push('progress/cancel aborts and preserves draft/file; identical retry deduplicates an uncertain commit');
  // A conversation change disposes its in-flight upload and restores its text.
  await page.setViewportSize({width:1440,height:900});await draft.fill('Saved thread-one draft');await file.setInputFiles({name:'pending.txt',mimeType:'text/plain',buffer:Buffer.from('pending fixture')});await send.click();await page.waitForFunction(()=>window.__supportUploads.records.length===3);const switched=(await uploads())[2];await page.getByRole('button',{name:/Fixture Bob/}).click();await page.locator('[data-support-message="12"]').waitFor();assert((await uploads())[2].aborted,'thread cleanup aborts upload');assert.equal(await draft.inputValue(),'');assert.equal(await page.locator('[data-support-upload]').count(),0);await page.evaluate(({id,message})=>window.__supportUploads.complete(id,200,{message,conversation_id:101}),{id:switched.id,message:{...accepted,id:22,body:'late cancelled response'}});assert.equal(await page.locator('[data-support-message="22"]').count(),0);await page.getByRole('button',{name:/Fixture Alice/}).click();await page.locator('[data-support-message="21"]').waitFor();assert.equal(await draft.inputValue(),'Saved thread-one draft');assert.equal(await page.locator('.cs-selected-file').count(),0);assert.equal(await page.evaluate(()=>window.__supportUploads.active()),0);checkpoints.push('thread switch aborts/cleans upload; no stale mutation; per-thread draft restored');
  const finalUploads=await uploads();assert.equal(finalUploads.length,3);assert(finalUploads.every(upload=>upload.method==='POST'&&new URL(upload.url).pathname==='/api/support-staff/conversations/101/attachments'&&upload.withCredentials&&upload.headers['x-support-csrf']==='support-ux-fixture'));assert.deepEqual(errors,[]);assert(requests.filter(row=>row.method!=='GET').every(row=>/^\/api\/support-staff\/conversations\/\d+\/read$/.test(row.path)),'only read-receipt APIs were mocked; no real business actions');fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({checkpoints,errors,requests,uploads:finalUploads,timedOut},null,2));await page.screenshot({path:path.join(out,'final.png')});console.log('PASS support-staff UX: '+checkpoints.join('; '));
 }catch(error){fs.writeFileSync(path.join(out,'failure.json'),JSON.stringify({error:error.stack,errors,requests,uploads:page?await page.evaluate(()=>window.__supportUploads?.records||[]).catch(()=>[]):[]},null,2));if(page)await page.screenshot({path:path.join(out,'failure.png')}).catch(()=>{});throw error}
 finally{for(const release of held.splice(0))release();if(context){await context.unrouteAll({behavior:'ignoreErrors'});await context.close()}if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve))}
})().catch(error=>{console.error(error.stack);process.exitCode=1});
