// Audit only: serve checked assets and replace every API/WS call with fixtures.
const repo=require('node:path').resolve(__dirname,'..'),out=process.env.SUPPORT_FIX_OUT||'/tmp/support-final-fixes';
const {chromium}=require(repo+'/node_modules/playwright'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
fs.mkdirSync(out,{recursive:true});
const base='http://127.0.0.1:4398',root=repo+'/admin/dist-support-staff',iso='2026-12-08T08:00:00.000Z',results=[];
const copy=x=>JSON.parse(JSON.stringify(x));
(async()=>{
 const {starterReplies}=await import(repo+'/shared/supportSaved.js');let browser;
 const server=http.createServer((req,res)=>{let file=path.resolve(root,'.'+new URL(req.url,base).pathname.replace(/^\/support-staff/,''));if(!file.startsWith(root+'/')||!fs.existsSync(file)||!fs.statSync(file).isFile())file=root+'/index.html';res.setHeader('Content-Type',({'.html':'text/html','.js':'application/javascript','.css':'text/css','.woff2':'font/woff2','.png':'image/png','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res)});await new Promise(r=>server.listen(4398,'127.0.0.1',r));
 async function setup(options={}){
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'}),errors=[],held=[],requests=[];
  const state={rows:[101,102].slice(0,options.single?1:2).map((id,i)=>({id,user_id:id+1000,username:i?'Audit Bob':'Audit Alice',language:options.chinese?'ch':'my',status:'open',assigned_to:7,assigned_name:'Audit Staff',user_read_id:0,staff_read_id:0,unread:1,created_at:iso,updated_at:iso,last_message:'Original audit question'})),messages:new Map([[101,[{id:10,version:1,author_role:'user',body:'Original audit question',created_at:iso}]],[102,[{id:11,version:1,author_role:'user',body:'Second question',created_at:iso}]]]),saved:starterReplies.map((r,i)=>({...r,id:1000+i,version:1,favorite:false})),savedReads:0,saveFail:false,holdSaved:false,holdForward:false,readFail:false,readCalls:0,...options};
  await context.addInitScript(()=>{localStorage.setItem('language','my');window.AudioContext=undefined;window.webkitAudioContext=undefined;window.Audio=class{play(){return Promise.resolve()}pause(){}load(){}addEventListener(){}}});
  if(options.noNotifications)await context.addInitScript(()=>Object.defineProperty(window,'Notification',{configurable:true,value:undefined}));
  await context.routeWebSocket('**/*',socket=>socket.onMessage(raw=>{try{if(JSON.parse(raw).type==='ping')socket.send(JSON.stringify({type:'pong'}))}catch{}}));
  await context.route('**/*',async route=>{const req=route.request(),u=new URL(req.url()),p=u.pathname;if(u.origin!==base)return route.abort();if(!p.startsWith('/api/')){if(state.entryFail&&/\/assets\/.*\.js$/.test(p))return route.abort('failed');return route.continue()}requests.push({path:p,q:u.search,method:req.method(),body:req.postData(),at:Date.now()});const json=(data,status=200)=>route.fulfill({json:data,status}).catch(()=>{});
   if(p==='/api/support-staff/session')return json({staff:{id:7,name:'Audit Staff',username:'audit',role:'support_staff'},csrf:'audit'});
   if(p==='/api/support-staff/notifications')return json({configured:false,public_key:null});
   if(p==='/api/support-staff/conversations'){
    if(state.inboxHang){await new Promise(r=>held.push(r));return json({data:[{...state.rows[0],username:'Stale old inbox'}],total:1,page:1,total_pages:1,counts:{unread_count:99}})}
    const q=u.searchParams.get('q')||'';if(q&&state.forwardFail){state.forwardFail=false;return json({detail:'စကားဝိုင်းများကို မဖတ်ရသေးပါ။'},503)}if(q&&state.holdForward){const snapshot=state.rows.filter(r=>r.username.toLowerCase().includes(q.toLowerCase()));await new Promise(r=>{state.releaseForward=r;held.push(r)});return json({data:snapshot,total:snapshot.length,page:1,total_pages:1,counts:{unread_count:1}})}
    const rows=state.rows.filter(r=>r.username.toLowerCase().includes(q.toLowerCase()));return json({data:rows,total:rows.length,page:1,total_pages:1,counts:{all_count:rows.length,open_count:rows.length,mine_count:rows.length,unread_count:state.rows.reduce((s,r)=>s+r.unread,0),unread_conversations:state.rows.filter(r=>r.unread).length,latest_user_message_id:11}});
   }
   if(p==='/api/support-staff/saved-messages'&&req.method()==='GET'){
    state.savedReads++;if(state.savedFail){state.savedFail=false;return json({detail:'သိမ်းထားသောစာများကို မဖတ်ရသေးပါ။'},503)}
    const needle=(u.searchParams.get('q')||'').trim().replace(/^\//,'').toLowerCase(),category=u.searchParams.get('category'),favorite=u.searchParams.get('favorite'),prefix=u.searchParams.get('shortcut_prefix');
    const filtered=state.saved.filter(row=>(!needle||[row.title,row.shortcut,row.body_my,row.body_ch].some(text=>text.toLowerCase().includes(needle)))&&(!category||category==='all'||row.category===category)&&(favorite!=='1'||row.favorite)&&(prefix===null||row.shortcut&&row.shortcut.startsWith(prefix)));
    const page=Number(u.searchParams.get('page')||1),size=Number(u.searchParams.get('page_size')||100),snapshot=copy(filtered.slice((page-1)*size,page*size)),metadata={total:filtered.length,page,total_pages:Math.max(1,Math.ceil(filtered.length/size)),has_more:page*size<filtered.length};if(needle&&state.savedSearchDelay)await new Promise(r=>setTimeout(r,state.savedSearchDelay));if(state.holdSaved){state.holdSaved=false;await new Promise(r=>{state.releaseSaved=r;held.push(r)})}return json({messages:snapshot,...metadata});
   }
   if(p==='/api/support-staff/saved-messages'&&req.method()==='POST'){
    const body=req.postDataJSON(),prior=state.saved.find(row=>row.operation_id===body.operation_id);if(prior)return json({ok:true,id:prior.id,version:prior.version});
    const row={...body,id:30000+state.saved.length,version:1};state.saved.push(row);if(state.dropSaved){state.dropSaved=false;return route.abort('connectionreset')}return json({ok:true,id:row.id,version:row.version});
   }
   const saved=p.match(/^\/api\/support-staff\/saved-messages\/(\d+)$/);if(saved&&req.method()==='POST'){
    if(state.saveFail){state.saveFail=false;return json({detail:'ယာယီချိတ်ဆက်မှု ပြတ်တောက်နေပါသည်။'},503)}
    const body=req.postDataJSON(),row=state.saved.find(r=>r.id===Number(saved[1]));if(row.version!==body.expected_version)return json({detail:'ဤစာကို အခြားဖုန်းမှ ပြင်ထားပါပြီ။ နောက်ဆုံးစာကို ပြန်ဖတ်ပေးပါ။'},409);Object.assign(row,body,{version:row.version+1});return json({ok:true,id:row.id,version:row.version});
   }
   if(/\/saved-messages\/\d+\/use$/.test(p))return json({ok:true});
   const receipt=p.match(/^\/api\/support-staff\/conversations\/(\d+)\/receipts\//);if(receipt){const client=p.split('/').at(-1),m=(state.messages.get(Number(receipt[1]))||[]).find(m=>m.client_id===client);return json(state.receiptRecovery&&m?{found:true,message:m,conversation_id:Number(receipt[1])}:{found:false})}
   const messages=p.match(/^\/api\/support-staff\/conversations\/(\d+)\/messages$/);if(messages){const id=Number(messages[1]),c=state.rows.find(r=>r.id===id);if(req.method()==='POST'){if(state.failForwardTarget===id)return json({detail:'ယာယီပို့မရသေးပါ။'},503);const body=req.postDataJSON(),m={id:100+requests.length,version:1,author_role:'staff',body:body.text,client_id:body.client_id,created_at:iso};state.messages.get(id).push(m);if(state.dropText){state.dropText=false;return route.abort('connectionreset')}return json({conversation_id:id,message:m})}return json({conversation:c,messages:copy(state.messages.get(id)),changes:[],change_cursor:0,has_older:false,has_newer:false,typing:[],user_online:false,user_last_active_at:iso,translation_enabled:false,server_time:new Date().toISOString()})}
   const read=p.match(/^\/api\/support-staff\/conversations\/(\d+)\/read$/);if(read){state.readCalls++;if(state.readFail){state.readFail=false;await new Promise(r=>setTimeout(r,400));return json({detail:'ယာယီဖတ်ပြီးကြောင်း သိမ်းမရပါ။'},503)}const c=state.rows.find(r=>r.id===Number(read[1]));c.staff_read_id=req.postDataJSON().last_id;c.unread=0;return json({ok:true})}
   if(p.endsWith('/typing'))return json({ok:true});
   return json({ok:true});
  });
  const page=await context.newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));await page.goto(base+'/support-staff/');if(!options.skipReady)await page.getByRole('button',{name:/Audit Alice/}).waitFor();
  return{page,state,errors,requests,async close(){held.forEach(r=>r());await context.unrouteAll({behavior:'ignoreErrors'});await context.close()}};
 }
 try{
  browser=await chromium.launch({...(process.env.USE_BUNDLED_CHROMIUM==='1'?{}:{executablePath:'/usr/bin/chromium'}),args:['--no-sandbox']});
  async function check(name,fn){if(process.env.SUPPORT_FIX_CASE&&process.env.SUPPORT_FIX_CASE!==name)return;await fn();results.push({case:name,pass:true});console.log('PASS '+name)}
  await check('startup',async()=>{
   const x=await setup({entryFail:true,skipReady:true});try{
    await x.page.goto(base+'/support-staff/?conversation=101');
    const retry=x.page.getByRole('link',{name:'ပြန်ဖွင့်မည်',exact:true});await retry.waitFor();
    await x.page.locator('#support-startup [role=alert]').waitFor();
    assert.equal(await retry.getAttribute('href'),base+'/support-staff/?conversation=101');
    await x.page.screenshot({path:out+'/startup-retry.png'});
    x.state.entryFail=false;await retry.click();await x.page.locator('[data-support-message="10"]').waitFor();
    assert.equal(await x.page.locator('#support-startup').count(),0);assert.deepEqual(x.errors,[]);
   }finally{await x.close()}
  });
  await check('forward-layout',async()=>{
   const x=await setup();try{
    await x.page.getByRole('button',{name:/Audit Alice/}).click();
    await x.page.getByRole('button',{name:'စာလုပ်ဆောင်ချက်များ 10',exact:true}).click();await x.page.getByRole('button',{name:'ရွေးပို့မည်',exact:true}).click();await x.page.locator('.cs-recipient').first().waitFor();
    for(const size of [{width:320,height:568},{width:390,height:844},{width:1280,height:800}]){
     await x.page.setViewportSize(size);
     const m=await x.page.locator('.cs-recipient').first().evaluate(row=>{const input=row.querySelector('input').getBoundingClientRect(),name=row.querySelector('strong').getBoundingClientRect(),span=row.querySelector('span').getBoundingClientRect(),clip=row.closest('.cs-workspace-body').getBoundingClientRect();return{checkbox:input.width,name:name.width,span:span.width,inside:name.x>=clip.left&&name.right<=clip.right,text:row.querySelector('strong').textContent}});
     assert(m.checkbox<=24&&m.name>100&&m.span>100&&m.inside,JSON.stringify(m));assert.equal(m.text,'Audit Alice');
    }
    await x.page.setViewportSize({width:390,height:844});await x.page.screenshot({path:out+'/forward-recipients.png'});assert.deepEqual(x.errors,[]);
   }finally{await x.close()}
  });
  async function forward(x){await x.page.getByRole('button',{name:/Audit Alice/}).click();await x.page.getByRole('button',{name:'စာလုပ်ဆောင်ချက်များ 10',exact:true}).click();await x.page.getByRole('button',{name:'ရွေးပို့မည်',exact:true}).click();await x.page.locator('.cs-recipient').first().waitFor()}
  await check('forward-search',async()=>{
   const x=await setup();try{
    await forward(x);await x.page.locator('.cs-recipient').filter({hasText:'Audit Alice'}).locator('input').check();
    x.state.holdForward=true;await x.page.getByLabel('လက်ခံမည့် စကားဝိုင်းရှာရန်').fill('Bob');
    for(let n=0;n<50&&!x.state.releaseForward;n++)await x.page.waitForTimeout(50);assert(x.state.releaseForward);
    assert.equal(await x.page.locator('.cs-recipient').count(),0);assert(await x.page.locator('.cs-forward-footer button').isDisabled());
    await x.page.getByLabel('ရွေးထားသော လက်ခံသူများ').getByRole('button',{name:/Audit Alice/}).waitFor();
    x.state.holdForward=false;x.state.releaseForward();await x.page.locator('.cs-recipient').filter({hasText:'Audit Bob'}).waitFor();
    assert.deepEqual(await x.page.locator('.cs-recipient strong').allTextContents(),['Audit Bob']);
    await x.page.getByLabel('ရွေးထားသော လက်ခံသူများ').getByRole('button',{name:/Audit Alice/}).click();
    await x.page.locator('.cs-recipient input').check();await x.page.locator('.cs-forward-footer button').click();await x.page.locator('[data-forward-result=complete]').waitFor();
    assert.deepEqual(x.requests.filter(r=>r.method==='POST'&&/\/messages$/.test(r.path)).map(r=>r.path),['/api/support-staff/conversations/102/messages']);assert.deepEqual(x.errors,[]);
   }finally{await x.close()}
  });
  for(const resume of [false,true])await check(resume?'forward-resume':'forward-partial-stop',async()=>{
   const x=await setup({failForwardTarget:102});try{
    await forward(x);await x.page.locator('.cs-recipient input').nth(0).check();await x.page.locator('.cs-recipient input').nth(1).check();await x.page.locator('.cs-forward-footer button').click();
    const stop=x.page.getByRole('button',{name:'ကျန်စာများ မပို့တော့ပါ',exact:true});await stop.waitFor();
    assert((await x.page.locator('dialog[open] .cs-workspace-body').innerText()).includes('ပို့ပြီး 1 / 2'));
    if(resume){x.state.failForwardTarget=null;await x.page.getByRole('button',{name:'ကျန်စာများ ဆက်ပို့မည်',exact:true}).click();await x.page.locator('[data-forward-result=complete]').waitFor()}
    else{await stop.click();const result=x.page.locator('[data-forward-result=stopped]');await result.waitFor();assert((await result.innerText()).includes('စာ 1 စောင် ပို့ပြီး၊ ကျန် 1 စောင် ဆက်မပို့တော့ပါ။'));assert.equal(await x.page.locator('[data-forward-result=complete]').count(),0);await x.page.screenshot({path:out+'/forward-partial-stopped.png'})}
    assert.equal(x.state.messages.get(101).filter(m=>m.author_role==='staff').length,1);assert.equal(x.state.messages.get(102).filter(m=>m.author_role==='staff').length,resume?1:0);assert.deepEqual(x.errors,[]);
   }finally{await x.close()}
  });
  await check('saved-late-response',async()=>{
   const x=await setup({savedSearchDelay:1500});try{
    await x.page.getByLabel('ဝန်ထမ်းအကောင့်',{exact:true}).click();await x.page.getByRole('button',{name:'သိမ်းထားသောစာများ',exact:true}).click();await x.page.locator('.cs-saved-card').first().waitFor();await x.page.getByLabel('သိမ်းထားသောစာ ရှာရန်').fill('/welcome');
    const card=x.page.locator('.cs-saved-card');
    // Finish the query before holding a background refresh. Otherwise the
    // hold can capture the initial search (or an already-aborted request), so
    // there is no filtered card to click and no meaningful late-refresh test.
    await card.locator('small').filter({hasText:/^\/welcome$/}).waitFor();assert.equal(await card.count(),1);
    x.state.holdSaved=true;await x.page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    for(let n=0;n<50&&!x.state.releaseSaved;n++)await x.page.waitForTimeout(50);assert(x.state.releaseSaved);
    await card.getByLabel('အကြိုက်ဆုံး ထည့်ရန်',{exact:true}).click();await card.getByLabel('အကြိုက်ဆုံးမှ ဖယ်ရန်',{exact:true}).waitFor();x.state.releaseSaved();await x.page.waitForTimeout(150);
    assert.equal(await card.locator('button[aria-pressed]').getAttribute('aria-pressed'),'true');assert.equal(x.state.saved.find(row=>row.shortcut==='welcome').version,2);
    await card.getByLabel('အကြိုက်ဆုံးမှ ဖယ်ရန်',{exact:true}).click();await card.getByLabel('အကြိုက်ဆုံး ထည့်ရန်',{exact:true}).waitFor();assert.equal(x.state.saved.find(row=>row.shortcut==='welcome').version,3);assert.equal(await x.page.getByRole('alert').count(),0);assert.deepEqual(x.errors,[]);
   }finally{await x.close()}
  });
  await check('staff-language',async()=>{
   const x=await setup({chinese:true});try{
    await x.page.getByRole('button',{name:/Audit Alice/}).click();await x.page.locator('.cs-composer input[type=file]').setInputFiles({name:'blocked.exe',mimeType:'application/octet-stream',buffer:Buffer.from('fixture')});await x.page.locator('.cs-composer .cs-error').waitFor();
    const error=await x.page.locator('.cs-composer .cs-error').innerText();assert(/[\u1000-\u109f]/.test(error));assert(!/[\u4e00-\u9fff]/.test(error));assert.deepEqual(x.errors,[]);
    await x.page.screenshot({path:out+'/staff-myanmar-error.png'});
   }finally{await x.close()}
  });
  await check('saved-pagination',async()=>{
   const x=await setup();try{
    x.state.saved=[...Array.from({length:500},(_,i)=>({id:2000+i,version:1,title:'Old saved '+i,category:'general',shortcut:'old-'+i,body_my:'Old body '+i,body_ch:'旧文本 '+i,favorite:false})),...x.state.saved];
    await x.page.getByLabel('ဝန်ထမ်းအကောင့်',{exact:true}).click();await x.page.getByRole('button',{name:'သိမ်းထားသောစာများ',exact:true}).click();await x.page.locator('.cs-saved-card').first().waitFor();
    assert.equal(await x.page.locator('.cs-saved-card').count(),100);await x.page.getByRole('button',{name:'နောက်စာမျက်နှာ',exact:true}).click();await x.page.locator('.cs-saved-card strong').filter({hasText:'Old saved 100'}).waitFor();
    await x.page.getByLabel('သိမ်းထားသောစာ ရှာရန်').fill('/welcome');await x.page.locator('.cs-saved-card small').filter({hasText:'/welcome'}).waitFor();assert.equal(await x.page.locator('.cs-saved-card').count(),1);
    await x.page.getByLabel('သိမ်းထားသောစာများ ပိတ်ရန်',{exact:true}).click();await x.page.getByRole('button',{name:/Audit Alice/}).click();await x.page.locator('#cs-message-input').fill('/welcome');await x.page.getByRole('region',{name:'အတိုကောက် ပြန်စာများ',exact:true}).getByRole('button').filter({hasText:'/welcome'}).waitFor();assert.deepEqual(x.errors,[]);
   }finally{await x.close()}
  });
  await check('saved-draft',async()=>{
   const x=await setup();try{
    const open=async()=>{await x.page.getByLabel('ဝန်ထမ်းအကောင့်',{exact:true}).click();await x.page.getByRole('button',{name:'သိမ်းထားသောစာများ',exact:true}).click();await x.page.locator('.cs-saved-card').first().waitFor()};
    await open();await x.page.getByLabel('စာအသစ် သိမ်းရန်',{exact:true}).click();await x.page.getByLabel('ခေါင်းစဉ်',{exact:true}).fill('Draft stays');await x.page.getByLabel('မြန်မာစာ',{exact:true}).fill('ရေးလက်စစာ မပျောက်ရပါ။');await x.page.getByLabel('သိမ်းထားသောစာများ ပိတ်ရန်',{exact:true}).click();
    await open();await x.page.getByLabel('စာအသစ် သိမ်းရန်',{exact:true}).click();assert.equal(await x.page.getByLabel('ခေါင်းစဉ်',{exact:true}).inputValue(),'Draft stays');assert.equal(await x.page.getByLabel('မြန်မာစာ',{exact:true}).inputValue(),'ရေးလက်စစာ မပျောက်ရပါ။');
    await x.page.reload();await x.page.getByRole('button',{name:/Audit Alice/}).waitFor();await open();await x.page.locator('.cs-saved-drafts summary').click();await x.page.getByRole('button',{name:'ဆက်ရေးမည် · Draft stays',exact:true}).click();
    assert.equal(await x.page.getByLabel('မြန်မာစာ',{exact:true}).inputValue(),'ရေးလက်စစာ မပျောက်ရပါ။');await x.page.getByRole('button',{name:'သိမ်းမည်',exact:true}).click();await x.page.locator('.cs-saved-card strong').filter({hasText:'Draft stays'}).waitFor();assert.equal(await x.page.locator('.cs-saved-drafts').count(),0);
    assert.equal(x.state.saved.filter(row=>row.title==='Draft stays').length,1);assert.deepEqual(x.errors,[]);
   }finally{await x.close()}
  });
  await check('push-guidance',async()=>{
   const x=await setup({noNotifications:true});try{await x.page.getByLabel('ဝန်ထမ်းအကောင့်',{exact:true}).click();assert(await x.page.locator('[data-support-push]').isDisabled());const hint=await x.page.locator('.cs-push-settings small').innerText();assert(!hint.includes('iPhone'));assert(hint.includes('Browser'));assert.deepEqual(x.errors,[])}finally{await x.close()}
  });
  await check('search-retry-states',async()=>{
   const x=await setup({savedFail:true,forwardFail:true});try{
    await x.page.getByLabel('ဝန်ထမ်းအကောင့်',{exact:true}).click();await x.page.getByRole('button',{name:'သိမ်းထားသောစာများ',exact:true}).click();await x.page.getByRole('alert').waitFor();assert.equal(await x.page.locator('.cs-saved-card').count(),0);assert.equal(await x.page.getByText('ကိုက်ညီသောစာ မတွေ့ပါ။',{exact:true}).count(),0);
    await x.page.getByRole('button',{name:'ပြန်ဖတ်မည်',exact:true}).click();await x.page.locator('.cs-saved-card').first().waitFor();await x.page.getByLabel('သိမ်းထားသောစာများ ပိတ်ရန်',{exact:true}).click();
    await forward(x);await x.page.getByLabel('လက်ခံမည့် စကားဝိုင်းရှာရန်').fill('Bob');await x.page.getByRole('alert').waitFor();assert(await x.page.locator('.cs-forward-footer button').isDisabled());await x.page.getByRole('button',{name:'ပြန်ရှာမည်',exact:true}).click();await x.page.locator('.cs-recipient strong').filter({hasText:'Audit Bob'}).waitFor();assert.equal(await x.page.getByRole('alert').count(),0);assert.deepEqual(x.errors,[]);
   }finally{await x.close()}
  });
  await check('saved-uncertain-reload',async()=>{
   const x=await setup({dropSaved:true});try{
    const open=async()=>{await x.page.getByLabel('ဝန်ထမ်းအကောင့်',{exact:true}).click();await x.page.getByRole('button',{name:'သိမ်းထားသောစာများ',exact:true}).click();await x.page.locator('.cs-saved-card').first().waitFor();await x.page.getByLabel('စာအသစ် သိမ်းရန်',{exact:true}).click()};
    await open();await x.page.getByLabel('ခေါင်းစဉ်',{exact:true}).fill('One saved operation');await x.page.getByLabel('မြန်မာစာ',{exact:true}).fill('အဖြေမသေချာချိန် မူလစာကိုသာ ပြန်သိမ်းရမည်။');await x.page.getByRole('button',{name:'သိမ်းမည်',exact:true}).click();await x.page.getByRole('alert').waitFor();
    await x.page.reload();await x.page.getByRole('button',{name:/Audit Alice/}).waitFor();await open();assert.equal(await x.page.getByLabel('ခေါင်းစဉ်',{exact:true}).inputValue(),'One saved operation');await x.page.getByRole('button',{name:'သိမ်းမည်',exact:true}).click();await x.page.locator('.cs-saved-card strong').filter({hasText:'One saved operation'}).waitFor();
    const posts=x.requests.filter(r=>r.method==='POST'&&r.path==='/api/support-staff/saved-messages').map(r=>JSON.parse(r.body));assert.equal(posts.length,2);assert.equal(posts[0].operation_id,posts[1].operation_id);assert.equal(x.state.saved.filter(row=>row.title==='One saved operation').length,1);assert.deepEqual(x.errors,[]);
   }finally{await x.close()}
  });
 }finally{await browser?.close();await new Promise(r=>server.close(r));fs.writeFileSync(out+'/results.json',JSON.stringify(results,null,2))}
})().catch(e=>{console.error(e);process.exitCode=1});
