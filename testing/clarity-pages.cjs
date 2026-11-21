const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const base=process.env.CLARITY_BASE||'http://127.0.0.1:4201',local=['127.0.0.1','localhost'].includes(new URL(base).hostname),pause=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let user;
 if(process.env.CLARITY_SESSION)user=JSON.parse(fs.readFileSync(process.env.CLARITY_SESSION,'utf8'));
 else{assert(local,'Hosted checks require an existing session');assert.equal((await(await fetch(base+'/health')).json()).real_money,false);const suffix=String(Date.now()).slice(-9),r=await fetch(base+'/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'clarity'+suffix,phone:'097'+suffix,password:'ClarityUI#2026',language:'my'})});assert.equal(r.status,200);user=await r.json()}
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox'],...(!local&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
 try{for(const language of ['my','ch']){
  const labels=require('../user/src/locales/'+language+'.json'),c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',ignoreHTTPSErrors:!local});
  const errors=[],writes=[],requests=[],messages=[{id:1,author_role:'staff',body:language==='my'?'မင်္ဂလာပါ။ ဘာကူညီပေးရမလဲ။':'您好，需要什么帮助？',created_at:new Date().toISOString()}];let phase='center',code='',progress,failSend=false;
  await c.addInitScript(({token,language,origin})=>{if(location.origin!==origin)return;localStorage.setItem('token',token);localStorage.setItem('language',language);Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{window.__copied=value}}})},{token:user.token,language,origin:new URL(base).origin});
  await c.routeWebSocket(/\/ws\//,ws=>ws.onMessage(()=>{}));
  await c.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());if(url.origin!==new URL(base).origin)return route.abort();
   if(!url.pathname.startsWith('/api/'))return route.continue();requests.push({phase,path:url.pathname,method:req.method()});
   if(url.pathname==='/api/push/prompt')return route.fulfill({json:{should_ask:false,subscribed:false}});
   if(url.pathname==='/api/support/chat/unread')return route.fulfill({json:{unread_count:0}});
   if(url.pathname==='/api/support/chat'&&req.method()==='GET'){const after=Number(url.searchParams.get('after')||0);return route.fulfill({json:{conversation:{id:1,status:'open',user_read_id:1,staff_read_id:1},messages:messages.filter(m=>m.id>after),has_older:false,has_newer:false,next_before:null,staff_online:true}})}
   if(url.pathname==='/api/support/chat/read')return route.fulfill({json:{success:true}});
   if(url.pathname==='/api/support/chat/messages'&&req.method()==='POST'){
    if(failSend){failSend=false;return route.fulfill({status:503,json:{detail:'local fixture outage'}})}
    const data=req.postDataJSON();let message=messages.find(m=>m.client_id===data.client_id);if(!message){message={id:messages.length+1,author_role:'user',body:data.text,client_id:data.client_id,created_at:new Date().toISOString()};messages.push(message)}
    return route.fulfill({json:{message,conversation_id:1}});
   }
   if(req.method()==='POST'&&url.pathname===`/api/agent/milestones/${user.user_id}`){const r=await c.request.get(base+`/api/agent/progress/${user.user_id}`,{headers:{Authorization:'Bearer '+user.token}});assert.equal(r.status(),200);progress=await r.json();return route.fulfill({response:r});}
   if(req.method()==='POST'&&url.pathname==='/api/user/change-language')return route.fulfill({json:{success:true}});
   if(!['GET','HEAD','OPTIONS'].includes(req.method())){writes.push(url.pathname);return route.abort()}
   if(url.pathname===`/api/agent/code/${user.user_id}`){const response=await route.fetch();const data=await response.json();code=data.code;return route.fulfill({response,json:data})}
   return route.continue();
  });
  const p=await c.newPage();p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base+'/agent-center');await p.locator('[data-agent-progress]').waitFor();await p.locator('#agent-invite-link').waitFor();await p.waitForFunction(()=>document.querySelector('#agent-invite-link')?.value.includes('/register?ref=AG'));
  assert(code&&progress);assert.equal(await p.locator('[data-agent-benefits], [data-agent-earnings], [data-agent-invite-steps]').count(),0,'Center contains live tools, not the guide');
  assert.equal(await p.locator('[data-agent-progress]').count(),1);assert((await p.locator('[data-agent-goal]').innerText()).includes(String(progress.next.players)));
  await p.getByRole('button',{name:labels.copy_agent_code,exact:true}).click();assert.equal(await p.evaluate(()=>window.__copied),code);
  await p.getByRole('button',{name:labels.copy_invite_link,exact:true}).click();assert.equal(await p.evaluate(()=>window.__copied),await p.locator('#agent-invite-link').inputValue());
  await p.locator('[data-agent-roster] summary').click();assert.equal(await p.locator('[data-agent-roster][open]').count(),1);
  for(const width of [320,390,768,1440]){await p.setViewportSize({width,height:844});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))}
  await p.setViewportSize({width:390,height:844});await p.screenshot({path:`/tmp/galone-agent-center-clear-${language}.png`});
  phase='guide';await p.locator('[data-agent-info-link]').click();await p.locator('[data-agent-benefits]').waitFor();
  assert.equal(await p.locator('[data-agent-progress], [data-agent-targets], [data-agent-guide-link], #agent-invite-link').count(),0,'Guide does not duplicate personal progress or tools');
  assert.equal(requests.filter(r=>r.phase==='guide'&&r.method==='POST'&&r.path.includes('/agent/milestones/')).length,0,'Reading the guide does not issue rewards');
  assert.equal(await p.locator('[data-agent-earnings]').count(),1);assert.equal(await p.locator('[data-agent-invite-steps]').count(),1);
  for(const width of [320,390,768,1440]){await p.setViewportSize({width,height:844});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))}
  phase='chat';await p.goto(base+'/customer-service');await p.locator('[data-chat-message="1"]').waitFor();
  assert.equal(await p.locator('.support-private-note, .support-keyboard-help, .support-file-help').count(),0,'persistent help no longer crowds the chat');
  assert.equal(await p.locator('.support-composer-meta').count(),0,'idle composer has no filler text');
  await p.locator('.support-chat-info summary').click();assert.equal(await p.locator('.support-chat-info[open]').count(),1);assert((await p.locator('.support-chat-info[open]').innerText()).includes(labels.support_private_note));await p.locator('.support-chat-info summary').click();
  const textarea=p.locator('#support-message-input');failSend=true;await textarea.fill('Local browser fixture only');await p.getByRole('button',{name:labels.support_send,exact:true}).click();await p.locator('[role=alert]').getByText(labels.support_send_failed,{exact:true}).waitFor();assert.equal(await textarea.inputValue(),'Local browser fixture only');
  await p.getByRole('button',{name:labels.support_send,exact:true}).click();await p.locator('[data-chat-message]').filter({hasText:'Local browser fixture only'}).waitFor();await p.waitForFunction(()=>document.querySelector('#support-message-input').value==='');assert.equal(messages.length,2);assert.equal(await textarea.inputValue(),'');
  await p.locator('input[type=file]').setInputFiles({name:'fixture.txt',mimeType:'text/plain',buffer:Buffer.from('local fixture only')});await p.locator('.support-selected-file').waitFor();await p.getByRole('button',{name:labels.support_remove_file,exact:true}).click();assert.equal(await p.locator('.support-selected-file').count(),0);
  for(const size of [{width:320,height:568},{width:390,height:844},{width:768,height:1024},{width:1440,height:900},{width:390,height:420}]){
   await p.setViewportSize(size);await textarea.fill('Draft stays while resizing');await pause(120);const box=await textarea.boundingBox(),send=await p.getByRole('button',{name:labels.support_send,exact:true}).boundingBox();assert(box.y>=0&&box.y+box.height<=size.height+1&&send.y+send.height<=size.height+1,'composer remains inside the visible viewport');assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }
  await textarea.blur();await p.setViewportSize({width:390,height:844});await pause(100);await p.screenshot({path:`/tmp/galone-support-clear-${language}.png`});
  assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);console.log(`PASS ${language}: distinct live Agent Center and public guide, existing code/link clipboard and target data, no guide reward writes, compact support, private details on demand, failed-send draft retry, file selection, visible keyboard composer and responsive layouts; no actual support or financial writes`);
  await c.unrouteAll({behavior:'wait'});await c.close();
 }}finally{await browser.close()}
})().catch(e=>{console.error(String(e.stack).split('\n').slice(0,7).join('\n'));process.exitCode=1});
