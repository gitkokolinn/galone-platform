const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const {mkdtemp,writeFile,rm} = require('node:fs/promises');
const {resolve} = require('node:path');
const {pathToFileURL} = require('node:url');
const root=resolve(__dirname,'..');

(async()=>{
 const {createServer}=await import(pathToFileURL(resolve(root,'user/node_modules/vite/dist/node/index.js')));
 const directory=await mkdtemp(resolve(root,'user/.session-verification-'));let server,browser;
 try{
  await writeFile(resolve(directory,'index.html'),`<div id="root"></div><script type="module">
   import React from 'react';import{createRoot}from'react-dom/client';import axios from 'axios';
   import{GameProvider,useGame}from'/@fs${root}/user/src/hooks/useGame.ts';
   function Harness(){window.userGame=useGame();window.userAxios=axios;return React.createElement('div',null,'Session verification');}
   createRoot(document.getElementById('root')).render(React.createElement(GameProvider,null,React.createElement(Harness)));
  </script>`);
  server=await createServer({configFile:false,root:directory,define:{'import.meta.env.VITE_PUBLIC_PREVIEW':'"true"'},server:{host:'127.0.0.1',port:0,fs:{allow:[resolve(root,'user')]}}});await server.listen();
  const base='http://127.0.0.1:'+server.httpServer.address().port;
  browser=await chromium.launch({...(process.env.USE_BUNDLED_CHROMIUM==='1'?{}:{executablePath:'/usr/bin/chromium'}),args:['--no-sandbox']});
  async function pageWithSession(){
   const context=await browser.newContext(),state={authStatus:200,authChecks:0,renewed:null,slowRequests:0,userId:'7',holdPrivate:false,holdPublic:false,releases:[],heldPrivate:0},errors=[];
   await context.addInitScript(()=>{if(!sessionStorage.getItem('session-fixture-initialized')){localStorage.setItem('token','saved-login');localStorage.setItem('language','my');sessionStorage.setItem('session-fixture-initialized','true')}});
   await context.routeWebSocket('**/ws/**',socket=>socket.close());
   await context.route(url=>url.pathname.startsWith('/api/'),async route=>{
    const path=new URL(route.request().url()).pathname;let status=200,body={},headers={};
    if(path==='/api/auth/me'){state.authChecks++;await new Promise(r=>setTimeout(r,120));status=state.authStatus;body=status===200?{user_id:state.userId,username:'fixture',language:'my',auth_version:0}:{code:'AUTH_SESSION_REVOKED',detail:'Session ended'};if(state.renewed)headers['x-session-token']=state.renewed;}
    else if(path==='/api/operation'||path==='/api/slow'){if(path.endsWith('/slow')){state.slowRequests++;await new Promise(r=>setTimeout(r,350))}status=401;body={code:'operation_not_authorized'};}
    else if(path.startsWith('/api/init/'))body={user:{user_id:path.split('/').at(-1),username:'fixture',balance:2000,language:'my',role:'vip'},drawing:null,recent_bets:{one_bets:[],two_bets:[]},drawing_history:[],current_bets:{drawing_id:1,bets:{one:[],two:[]},total_bets:0},pending_withdrawals:[],withdraw_history:[],pending_recharges:[],recharge_history:[],private_notifications:[],public_notifications:[],unread_notification_count:0,bonuses:[],unclaimed_bonus_count:0,system_notifications:[]};
    else if(path==='/api/slow-success'){body={user_id:state.userId};if(state.holdPrivate){state.heldPrivate++;await new Promise(r=>state.releases.push(r))}}
    else if(path==='/api/settings'){body={video_status:'pause',betting_status:'open'};if(state.holdPublic)await new Promise(r=>state.releases.push(r))}
    else if(path==='/api/ticker')body={active:false};
    else if(path==='/api/payment/status')body={open:false,mode:'AUTO'};
    else if(path==='/api/drawing/current-bets')body={drawing_id:1,bets:{one:[],two:[]},total_bets:0};
    else if(path==='/api/user/change-language')body={success:true};
    try{await route.fulfill({status,json:body,headers})}catch{}
   });
   const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(base);await page.waitForFunction(()=>!!window.userGame);return{context,page,state,errors};
  }
  const first=await pageWithSession();
  await first.page.evaluate(async()=>{await Promise.all(Array.from({length:8},()=>window.userAxios.get('/api/operation').catch(()=>{})))});
  assert.equal(first.state.authChecks,1,'simultaneous failures must share one canonical session check');assert.equal(await first.page.evaluate(()=>localStorage.getItem('token')),'saved-login');assert(!first.page.url().includes('/login'));
  first.state.authStatus=503;await first.page.evaluate(()=>window.userAxios.get('/api/operation').catch(()=>{}));assert.equal(await first.page.evaluate(()=>localStorage.getItem('token')),'saved-login');
  first.state.authStatus=200;first.state.renewed='permanent-login';await first.page.evaluate(()=>window.userAxios.get('/api/operation').catch(()=>{}));assert.equal(await first.page.evaluate(()=>localStorage.getItem('token')),'permanent-login');
  await first.page.evaluate(()=>{window.pendingOldRequest=window.userAxios.get('/api/slow').catch(()=>{});});await first.page.waitForFunction(()=>window.pendingOldRequest!==undefined);await first.page.evaluate(()=>localStorage.setItem('token','new-login'));await first.page.evaluate(()=>window.pendingOldRequest);assert.equal(await first.page.evaluate(()=>localStorage.getItem('token')),'new-login');
  assert.deepEqual(first.errors,[]);await first.context.close();

  const boot=await pageWithSession();boot.state.authStatus=503;
  await boot.page.evaluate(()=>{const a=window.userGame.checkAuth(),b=window.userGame.checkAuth();window.sharedRestore=a===b;window.restoreResult=null;void a.then(result=>window.restoreResult=result)});
  await boot.page.waitForTimeout(1300);assert.equal(await boot.page.evaluate(()=>window.restoreResult),null);assert.equal(await boot.page.evaluate(()=>localStorage.getItem('token')),'saved-login');assert.equal(await boot.page.evaluate(()=>window.sharedRestore),true);
  boot.state.authStatus=200;boot.state.renewed='permanent-login';await boot.page.waitForFunction(()=>window.restoreResult===true);await boot.page.waitForFunction(()=>window.userGame.isAuthenticated);assert.equal(await boot.page.evaluate(()=>localStorage.getItem('token')),'permanent-login');
  await boot.page.clock.setFixedTime(new Date(Date.now()+400*86400000));await boot.page.evaluate(()=>{window.dispatchEvent(new Event('pageshow'));window.dispatchEvent(new Event('online'))});assert.equal(await boot.page.evaluate(()=>window.userGame.isAuthenticated),true);assert.equal(await boot.page.evaluate(()=>localStorage.getItem('token')),'permanent-login');assert.deepEqual(boot.errors,[]);await boot.context.close();

  const revoked=await pageWithSession();revoked.state.authStatus=401;
  await revoked.page.evaluate(()=>{void window.userAxios.get('/api/operation').catch(()=>{})});await revoked.page.waitForURL('**/login?reason=session-ended');assert.equal(await revoked.page.evaluate(()=>localStorage.getItem('token')),null);assert.deepEqual(revoked.errors,[]);await revoked.context.close();
  for(const viaStorage of [false,true]){
   const swapped=await pageWithSession(),p=swapped.page;await p.evaluate(()=>window.userGame.checkAuth());await p.waitForFunction(()=>window.userGame.user?.user_id==='7');
   let second;if(viaStorage){second=await swapped.context.newPage();await second.goto(base);await second.waitForFunction(()=>window.userGame);}
   swapped.state.holdPrivate=true;swapped.state.holdPublic=true;await p.evaluate(()=>{window.previousPrivate=window.userAxios.get('/api/slow-success').then(()=>window.privateOutcome='stale accepted',()=>window.privateOutcome='cancelled');window.keptPublic=window.userAxios.get('/api/settings').then(()=>window.publicOutcome='ok')});
   for(let i=0;i<100&&!swapped.state.heldPrivate;i++)await p.waitForTimeout(20);assert(swapped.state.heldPrivate);
   swapped.state.userId='8';await (second||p).evaluate(viaStorage=>{localStorage.setItem('token','new-account-fixture');if(!viaStorage)window.dispatchEvent(new Event('galone:player-session-changed'))},viaStorage);
   await p.waitForFunction(()=>window.userGame.user?.user_id==='8');swapped.state.holdPrivate=false;swapped.state.holdPublic=false;swapped.state.releases.splice(0).forEach(r=>r());await p.evaluate(()=>Promise.all([window.previousPrivate,window.keptPublic]));
   assert.equal(await p.evaluate(()=>window.privateOutcome),'cancelled');assert.equal(await p.evaluate(()=>window.publicOutcome),'ok');assert.deepEqual(swapped.errors,[]);await swapped.context.close();
  }
  console.log('PASS player session recovery: unrelated 401 and outages preserve login; canonical checks deduplicate; renewal and stale requests are safe; offline startup retries; a 400-day client clock jump retains login; confirmed revocation still signs out; same-tab and other-tab account changes cancel private reads while public live/settings reads continue.');
 }finally{if(browser)await browser.close();if(server)await server.close();await rm(directory,{recursive:true,force:true})}
})().catch(error=>{console.error(error);process.exitCode=1});
