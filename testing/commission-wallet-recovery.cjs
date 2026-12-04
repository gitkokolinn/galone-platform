// Exercise the real GameProvider; receipts are historical, wallet reads are current.
// No real accounts, transfers, push deliveries or WebSocket connections are used.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..');
(async()=>{
 const directory=await fs.mkdtemp(path.join(root,'user/.commission-wallet-'));let server,browser;
 try{
  await fs.writeFile(path.join(directory,'index.html'),`<div id="root"></div><script type="module">
   import React from 'react';import{createRoot}from'react-dom/client';import{GameProvider,useGame}from'/@fs${root}/user/src/hooks/useGame.ts';
   function Probe(){const game=useGame();window.game=game;React.useEffect(()=>{(window.walletValues??=[]).push(game.user?.commission_balance)},[game.user?.commission_balance]);return React.createElement('p',null,game.user?.commission_balance)}
   createRoot(document.getElementById('root')).render(React.createElement(GameProvider,null,React.createElement(Probe)));
  </script>`);
  const{createServer}=await import(pathToFileURL(root+'/user/node_modules/vite/dist/node/index.js'));
  server=await createServer({configFile:false,root:directory,define:{'import.meta.env.VITE_PUBLIC_PREVIEW':'"true"'},server:{host:'127.0.0.1',port:0,hmr:false,fs:{allow:[root+'/user']}}});await server.listen();
  const base='http://127.0.0.1:'+server.httpServer.address().port;
  browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
  for(const language of ['my','ch']){
   const context=await browser.newContext(),errors=[],sockets=[],state={reads:0,posts:0,fail:false,hold:false,releases:[],commission:18000};
   const user=()=>({user_id:'7',username:'fixture',phone:'09123456789',balance:10000,commission_balance:state.commission,language,role:'user',vip_level:1,is_frozen:false});
   await context.addInitScript(language=>{localStorage.setItem('token','commission-fixture-only');localStorage.setItem('language',language)},language);
   await context.routeWebSocket('**/*',ws=>{sockets.push(ws);ws.onMessage(()=>{})});
   await context.route(url=>url.pathname.startsWith('/api/'),async route=>{
    const p=new URL(route.request().url()).pathname;let body={},status=200;
    if(p==='/api/auth/me')body=user();
    else if(p==='/api/user/7'){state.reads++;body=user();if(state.hold)await new Promise(r=>state.releases.push(r));if(state.fail){status=503;body={detail:'Fixture unavailable'}}}
    else if(p==='/api/init/7')body={user:user(),drawing:null,settings:{video_status:'pause',video:''},recent_bets:{one_bets:[],two_bets:[]},drawing_history:[],current_bets:{drawing_id:1,bets:{one:[],two:[]},total_bets:0},pending_withdrawals:[],withdraw_history:[],pending_recharges:[],recharge_history:[],pending_commission_withdrawals:[],commission_withdraw_history:[],private_notifications:[],public_notifications:[],unread_notification_count:0,bonuses:[],unclaimed_bonus_count:0,system_notifications:[]};
    else if(p==='/api/withdraw/commission'){state.posts++;body={status:'success',withdraw_id:42,new_commission_balance:25000,reserved_commission:7000,available_commission:18000}}
    else if(p.includes('/withdraw/commission/pending/'))body={pending_commission_withdrawals:[],count:0};
    else if(p==='/api/settings')body={video_status:'pause',video:'',betting_status:'open'};
    else if(p==='/api/ticker')body={active:false};else if(p==='/api/payment/status')body={open:true,mode:'AUTO'};else if(p==='/api/drawing/current-bets')body={drawing_id:1,bets:{one:[],two:[]},total_bets:0};else if(p==='/api/user/change-language')body={success:true};else body={history:[],notifications:[],drawing:null};
    try{await route.fulfill({status,json:body})}catch{}
   });
   try{
    const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(base);await page.waitForFunction(()=>!!window.game);await page.evaluate(()=>window.game.checkAuth());await page.waitForFunction(()=>window.game.user?.commission_balance===18000);await page.waitForTimeout(200);
    const submit=()=>page.evaluate(()=>window.game.createCommissionWithdrawRequest({amount:7000,method:'kpay',acc_name:'LOCAL ONLY',acc_number:'09000000000',client_request_id:'immutable-fixture-request-42'}));
    let reads=state.reads;const receipt=await submit();assert.equal(receipt.withdraw_id,42);assert.equal(receipt.new_commission_balance,25000,'the original receipt remains immutable');assert(state.reads>reads);assert.equal(await page.evaluate(()=>window.game.user.commission_balance),18000);assert(!(await page.evaluate(()=>window.walletValues)).includes(25000),'historical wallet must never flash');
    state.commission=15000;await submit();await page.waitForFunction(()=>window.game.user.commission_balance===15000);
    state.fail=true;await submit();assert.equal(await page.evaluate(()=>window.game.user.commission_balance),15000,'a failed canonical read preserves the known wallet and still acknowledges the committed request');state.fail=false;
    state.hold=true;reads=state.reads;await page.evaluate(()=>{window.commissionPending=window.game.createCommissionWithdrawRequest({amount:7000,method:'kpay',acc_name:'LOCAL ONLY',acc_number:'09000000000'})});for(let i=0;i<100&&state.reads===reads;i++)await page.waitForTimeout(20);assert(state.reads>reads);
    sockets.at(-1).send(JSON.stringify({type:'balance_update',data:{commission_balance:12000}}));await page.waitForFunction(()=>window.game.user.commission_balance===12000);state.hold=false;state.releases.splice(0).forEach(r=>r());await page.evaluate(()=>window.commissionPending);assert.equal(await page.evaluate(()=>window.game.user.commission_balance),12000,'a late canonical response cannot replace a newer socket balance');
    assert.equal(state.posts,4,'each explicit submission sends once, balance-read failure never resubmits');assert.deepEqual(errors,[]);
    console.log('PASS '+language+': immutable receipt never overwrites wallet; current read, failed read, newer socket race and single submission');
   }finally{state.releases.splice(0).forEach(r=>r());await context.close()}
  }
 }finally{await browser?.close();await server?.close();await fs.rm(directory,{recursive:true,force:true})}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
