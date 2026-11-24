// Actual member/guest hook regression, with every API and WebSocket isolated.
// No app build or real account, wallet, game, YouTube, or staff actions.
// node testing/live-source-parity.cjs
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const root = path.resolve(__dirname, '..');
const out = process.env.SOURCE_PARITY_OUT || '/tmp/galone-live-source-parity';
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const copy = value => JSON.parse(JSON.stringify(value));
const video = letter => 'https://www.youtube.com/embed/SOURCETEST' + letter;
const source = (letter, status = 'resume', mode = 'youtube') => ({video:video(letter), video_status:status, mode, live_ended:status === 'pause', announcement:mode === 'custom' ? {title:{my:'Fixture',zh:'Fixture'},message:{my:'Fixture',zh:'Fixture'}} : null});
const deadline = async (fn, label, timeout = 10000) => {
  const until = Date.now() + timeout;
  while (Date.now() < until) {if (await fn()) return; await pause(15);}
  throw new Error('Timed out: ' + label);
};

(async () => {
  await fs.mkdir(out, {recursive:true});
  const directory = await fs.mkdtemp(path.join(root, 'user/.live-source-verification-'));
  let server, browser;
  const report = {mode:'Actual hooks; all API/WS mocked; no production actions',cases:[]};
  try {
    await fs.writeFile(path.join(directory, 'index.html'), `<!doctype html><div id="root"></div><script type="module">
      import React from 'react';import{createRoot}from'react-dom/client';
      import{GameProvider,useGame}from'/@fs${root}/user/src/hooks/useGame.ts';
      import{PreviewGameProvider,usePreviewGame}from'/@fs${root}/user/src/hooks/previewUseGame.ts';
      window.WebSocket=window.__FakeWebSocket;
      const role=new URLSearchParams(location.search).get('role');
      window.__history=[];
      function record(game){window.__game=game;window.__history.push({settings:{...game.settings},display:game.liveDisplay?structuredClone(game.liveDisplay):null,connected:game.isConnected,at:Date.now()});}
      function Member(){const game=useGame();record(game);return React.createElement('p',null,'member probe');}
      function Guest(){const game=usePreviewGame();record(game);return React.createElement('p',null,'guest probe');}
      const app=createRoot(document.getElementById('root'));window.__unmount=()=>{app.unmount();window.__game=null;};
      app.render(role==='member'?React.createElement(GameProvider,null,React.createElement(Member)):React.createElement(PreviewGameProvider,null,React.createElement(Guest)));
    </script>`);
    const {createServer} = await import(pathToFileURL(path.join(root, 'user/node_modules/vite/dist/node/index.js')));
    server = await createServer({configFile:false,root:directory,define:{'import.meta.env.VITE_PUBLIC_PREVIEW':'"true"'},server:{host:'127.0.0.1',port:0,hmr:false,fs:{allow:[path.join(root,'user')]}}});
    await server.listen();
    const base = 'http://127.0.0.1:' + server.httpServer.address().port;
    browser = await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});

    async function setup(role, language) {
      const context = await browser.newContext({serviceWorkers:'block'});
      const state = {source:source('A'),reads:{settings:0,display:0},requests:[],queue:{settings:[],display:[]},held:[],activity:[],drawing:null,writes:[],unexpected:[],errors:[]};
      const settings = snapshot => ({...snapshot,betting_status:'open',recharge_kpay_phone_1:'',recharge_wave_phone_1:''});
      const user = {user_id:'7',username:'source_fixture',balance:10000,commission_balance:0,language,role:'user',verified_betting_amount:10000,verified_recharge_amount:10000};
      const init = {user,drawing:null,recent_bets:{one_bets:[],two_bets:[]},drawing_history:[],current_bets:{drawing_id:null,bets:{one:[],two:[]},total_bets:0},pending_withdrawals:[],withdraw_history:[],pending_recharges:[],recharge_history:[],private_notifications:[],public_notifications:[],unread_notification_count:0,bonuses:[],unclaimed_bonus_count:0,system_notifications:[],system_notifications_unread_count:0};
      await context.addInitScript(({role,language}) => {
        localStorage.setItem('language',language);
        if(role==='member')localStorage.setItem('token','source-fixture-no-real-account');
        window.__sockets=[];
        class FakeWebSocket {
          static CONNECTING=0;static OPEN=1;static CLOSING=2;static CLOSED=3;
          CONNECTING=0;OPEN=1;CLOSING=2;CLOSED=3;
          constructor(url){this.url=String(url);this.readyState=0;this.sent=[];this.clientCloses=0;this.saved={};this.createdAt=Date.now();if(new URL(this.url,location.href).pathname.startsWith('/ws/'))window.__sockets.push(this);}
          open(){this.readyState=1;this.saved={open:this.onopen,message:this.onmessage,close:this.onclose,error:this.onerror};this.onopen?.({type:'open'});}
          message(value){this.onmessage?.({data:JSON.stringify(value)});}
          send(value){if(this.readyState!==1)throw new Error('Fixture socket is not open');this.sent.push(value);}
          close(){this.clientCloses++;this.readyState=3;this.onclose?.({code:1000});}
          serverClose(){this.saved={open:this.onopen,message:this.onmessage,close:this.onclose,error:this.onerror};this.readyState=3;this.onclose?.({code:1006});}
          late(value){this.saved.message?.({data:JSON.stringify(value)});}
        }
        window.__FakeWebSocket=FakeWebSocket;window.WebSocket=FakeWebSocket;
      }, {role,language});
      // Any accidentally created native socket is intercepted, never connected.
      await context.routeWebSocket('**/ws/**', socket => {state.unexpected.push('native application websocket');socket.close();});
      await context.route('**/*', async route => {
        const request=route.request(), url=new URL(request.url()), pathname=url.pathname;
        if(url.origin!==base){state.unexpected.push(url.origin);return route.abort();}
        if(!pathname.startsWith('/api/'))return route.continue();
        state.requests.push({path:pathname,method:request.method()});
        const json=data=>route.fulfill({json:data});
        if(request.method()!=='GET') {
          state.writes.push({path:pathname,method:request.method()});
          if(pathname==='/api/user/change-language'&&request.method()==='POST')return json({success:true});
          state.unexpected.push('unexpected write '+pathname);return route.fulfill({status:400,json:{detail:'Blocked test write'}});
        }
        if(pathname==='/api/activity')return json({notifications:state.activity});
        if(pathname==='/api/drawing/current'&&state.drawing)return json(state.drawing);
        if(pathname==='/api/settings'||pathname==='/api/live-display') {
          const endpoint=pathname==='/api/settings'?'settings':'display';state.reads[endpoint]++;
          const policy=state.queue[endpoint].shift(), snapshot=copy(policy?.snapshot||state.source);
          if(policy?.hold) await new Promise(resolve=>state.held.push({endpoint,resolve,snapshot}));
          return json(endpoint==='settings'?settings(snapshot):snapshot);
        }
        if(pathname==='/api/auth/me'||pathname==='/api/user/7')return json(user);
        if(pathname==='/api/init/7')return json(init);
        if(pathname==='/api/settings')return json(settings(state.source));
        if(pathname==='/api/ticker')return json({active:false});
        if(pathname==='/api/payment/status')return json({open:true,mode:'AUTO'});
        if(pathname==='/api/drawing/current')return json(state.drawing);
        if(pathname==='/api/drawing/current-bets')return json({drawing_id:null,bets:{one:[],two:[]},total_bets:0});
        if(pathname==='/api/draw-wait')return json({});
        if(pathname.startsWith('/api/withdraw/eligibility/'))return json({canWithdraw:true,paymentOpen:true,turnover:{required:0,done:0,remaining:0,met:true}});
        return json({history:[],notifications:[],bonuses:[],unread_count:0,unclaimed_count:0});
      });
      const page = await context.newPage();
      page.on('pageerror', error => state.errors.push(error.message));
      await page.clock.install({time:new Date('2026-11-23T12:00:00Z')});
      await page.clock.pauseAt(new Date('2026-11-23T12:00:01Z'));
      await page.goto(base+'/?role='+role,{waitUntil:'domcontentloaded'});
      await deadline(()=>page.evaluate(()=>!!window.__game),role+' hook mounted');
      // React schedules initial passive effects via a timer in this isolated fixture.
      await page.clock.runFor(10);
      const sockets=async()=>{await page.clock.runFor(0);return page.evaluate(()=>window.__sockets.map(socket=>({url:socket.url,state:socket.readyState,closed:socket.clientCloses,sent:socket.sent.length,detached:socket.onopen==null&&socket.onmessage==null&&socket.onclose==null&&socket.onerror==null})));};
      const snapshot=async()=>{await page.clock.runFor(0);return page.evaluate(()=>({settings:{...window.__game?.settings},display:window.__game?.liveDisplay,connected:window.__game?.isConnected}));};
      const open=async(index=-1)=>page.evaluate(index=>{const s=index<0?window.__sockets.at(-1):window.__sockets[index];s.open();},index);
      const send=async message=>page.evaluate(message=>window.__sockets.at(-1).message(message),message);
      const both=async()=>page.evaluate(role=>{if(role==='guest')dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));else{void window.__game.refreshSettings();void window.__game.refreshLiveDisplay();}},role);
      const expectSource=async(letter,status='resume',mode)=>deadline(async()=>{const value=await snapshot();return value.settings.video===video(letter)&&value.settings.video_status===status&&(!mode||(value.display?.video===video(letter)&&value.display?.mode===mode));},role+' source '+letter+'/'+status+'/'+mode);
      const release=()=>{for(const held of state.held.splice(0))held.resolve();};
      const holdBoth=()=>{state.queue.settings.push({hold:true,snapshot:copy(state.source)});state.queue.display.push({hold:true,snapshot:copy(state.source)});};
      const awaitBothHeld=()=>deadline(()=>state.held.some(x=>x.endpoint==='settings')&&state.held.some(x=>x.endpoint==='display'),role+' both snapshots held');
      const detach=async()=>{await page.evaluate(()=>{window.__unmount();for(const socket of window.__sockets){socket.saved.open?.({type:'open'});socket.saved.message?.({data:JSON.stringify({type:'stream_changed',video:'https://www.youtube.com/embed/STALEVIDEO1'})});socket.saved.close?.({code:1006});}});release();await page.clock.runFor(180000);await pause(40);};
      return {context,page,state,sockets,snapshot,open,send,both,expectSource,release,holdBoth,awaitBothHeld,detach,close:async()=>{release();await context.unrouteAll({behavior:'ignoreErrors'});await context.close();}};
    }

    for(const language of ['my','ch'])for(const role of ['guest','member']) {
      const h=await setup(role,language),{page,state}=h;
      try {
        if(role==='member') {
          await h.expectSource('A');
          assert.equal((await h.sockets()).length,0,'member source can load before authentication/socket subscription');
          state.source=source('B');
          await page.evaluate(()=>{void window.__game.checkAuth();});
          await deadline(async()=>(await h.sockets()).length===1,'member first socket');
          await h.open();await h.expectSource('B','resume','youtube');
        } else {
          await deadline(async()=>(await h.sockets()).length===1,'guest first socket');
          assert.equal(new URL((await h.sockets())[0].url).searchParams.get('lang'),language,'guest public activity uses the selected language');
          assert.deepEqual(state.reads,{settings:0,display:0},'guest waits for the first socket before normal source reads');
          await h.open();await h.expectSource('A','resume','youtube');
          await page.clock.runFor(600);await pause(40);
          assert.deepEqual(state.reads,{settings:1,display:1},'normal guest startup cancels its500ms duplicate fallback');
        }
        await h.send({type:'video_status',status:'pause'});
        await h.send({type:'stream_changed',video:video('C')});
        await h.expectSource('C','pause');
        await h.send({type:'video_status',status:'resume'});await h.expectSource('C');

        state.source=source('A');h.holdBoth();await h.both();await h.awaitBothHeld();
        const beforeReconcile={...state.reads};
        state.source=source('D','pause','custom');
        await h.send({type:'stream_changed',video:video('D')});
        await h.send({type:'video_status',status:'pause'});
        await h.send({type:'live_display_changed',...state.source});
        await h.expectSource('D','pause','custom');
        h.release();await pause(90);
        await h.expectSource('D','pause','custom');
        assert.deepEqual(state.reads,beforeReconcile,'WS updates do not create an unnecessary immediate snapshot read');
        await page.clock.runFor(60);
        await deadline(()=>state.reads.settings>beforeReconcile.settings&&state.reads.display>beforeReconcile.display,'coalesced authoritative refresh');
        assert.deepEqual(state.reads,{settings:beforeReconcile.settings+1,display:beforeReconcile.display+1},'two discarded old snapshots coalesce into one fresh pair');
        await h.expectSource('D','pause','custom');

        state.source=source('E');h.holdBoth();await h.both();await h.awaitBothHeld();
        state.source=source('F');await h.both();await h.expectSource('F','resume','youtube');
        h.release();await pause(90);await h.expectSource('F','resume','youtube');

        const oldIndex=(await h.sockets()).length-1;
        state.source=source('G');await page.evaluate(()=>window.__sockets.at(-1).serverClose());
        await page.clock.runFor(1100);
        await deadline(async()=>(await h.sockets()).length===oldIndex+2,'reconnected socket');
        const beforeLate=await h.snapshot();
        await page.evaluate(index=>window.__sockets[index].late({type:'stream_changed',video:'https://www.youtube.com/embed/STALEVIDEO1'}),oldIndex);
        assert.equal((await h.snapshot()).settings.video,beforeLate.settings.video,'late old socket message must be ignored');
        await h.open();await h.expectSource('G','resume','youtube');

        // Keep the next socket CONNECTING: public REST must still update source, round and missed activity.
        await page.evaluate(()=>window.__sockets.at(-1).serverClose());
        state.source=source('I');state.activity=[{message:'Missed activity fixture',timestamp:new Date().toISOString()}];
        state.drawing={id:900001,status:'active',operation:'continue',created_at:new Date().toISOString(),resultOne:'none',resultTwo:'none',resultThree:'none',betting_state:{type:'betting_open',can_bet:true}};
        await page.clock.runFor(5100);await h.expectSource('I','resume','youtube');
        await deadline(()=>page.evaluate(()=>window.__game.currentDrawing?.id===900001&&window.__game.notifications.some(n=>n.message==='Missed activity fixture')),'REST recovers round and missed activity while socket is unavailable');
        await h.open();await h.expectSource('I','resume','youtube');

        const beforeWatchdog=(await h.sockets()).length;
        state.source=source('H');await page.clock.runFor(100100);
        await deadline(async()=>(await h.sockets()).length>beforeWatchdog,'silent OPEN heartbeat reconnect');
        await h.open();await h.expectSource('H','resume','youtube');
        await pause(40);
        const beforeUnmount=(await h.sockets()).length;
        const requestsBeforeUnmount=state.requests.length;
        await h.detach();
        assert.equal((await h.sockets()).length,beforeUnmount,'unmount creates no orphan reconnect socket');
        assert.equal(state.requests.length,requestsBeforeUnmount,'late callbacks and timers create no API requests after unmount');
        const closedSockets=await h.sockets();
        assert(closedSockets.every(socket=>socket.state===3),'all historical sockets are closed after unmount');
        assert(closedSockets.at(-1).detached,'unmount detaches the currently owned socket');
        if(role==='guest')assert(closedSockets.every(socket=>socket.detached),'guest detaches all retired sockets');
        assert.deepEqual(state.errors,[]);assert.deepEqual(state.unexpected,[]);
        assert(state.writes.every(write=>write.path==='/api/user/change-language'),'only mocked language synchronization may write');
        report.cases.push({role,language,normalStartup:true,memberSubscriptionGap:role==='member',pauseRetention:true,restAfterWSGuard:true,singleCoalescedRead:true,outOfOrderRESTGuard:true,reconnectSource:true,lateSocketIgnored:true,silentOpenWatchdog:true,unmountClean:true,noPostUnmountAPI:true,reads:state.reads,mockedWrites:state.writes.length});
        console.log('PASS '+language+' '+role+': source/status parity, stale REST/WS guards, reconnect/watchdog and unmount');
      } catch(error) {
        console.error('Fixture diagnostics',JSON.stringify({role,language,reads:state.reads,errors:state.errors,unexpected:state.unexpected,browser:await page.evaluate(()=>({ready:document.readyState,visible:document.visibilityState,online:navigator.onLine,sockets:window.__sockets?.map(s=>({url:s.url,state:s.readyState})),constructor:window.WebSocket?.name,body:document.body.innerText,game:!!window.__game})).catch(()=>null)}));
        throw error;
      } finally {await h.close();}
    }

    for(const language of ['my','ch']) {
      const h=await setup('guest',language),{page,state}=h;
      try {
        assert.deepEqual(state.reads,{settings:0,display:0});
        const age=()=>page.evaluate(()=>Date.now()-window.__sockets[0].createdAt);
        await page.clock.runFor(Math.max(0,499-await age()));assert.deepEqual(state.reads,{settings:0,display:0},'no premature fallback');
        await page.clock.runFor(1);await h.expectSource('A','resume','youtube');
        assert.deepEqual(state.reads,{settings:1,display:1},'500ms fallback supplies source and display');
        const staleReads={...state.reads};state.source=source('C');await page.clock.runFor(5100);await h.expectSource('C','resume','youtube');assert(state.reads.settings>staleReads.settings,'blocked socket polls current state');
        await page.clock.runFor(Math.max(0,10000-await age()));
        assert.equal((await h.sockets())[0].state,3,'10s CONNECTING deadline closes stuck socket');
        await page.clock.runFor(1000);
        assert.equal((await h.sockets()).length,2,'guest retries after connection deadline/backoff');
        state.source=source('B','pause');await h.open();await h.expectSource('B','pause','youtube');
        const requestsBeforeUnmount=state.requests.length;
        await h.detach();assert.equal((await h.sockets()).length,2,'stuck-startup unmount has no orphan socket');
        assert.equal(state.requests.length,requestsBeforeUnmount,'stuck-startup unmount creates no new API requests');
        assert((await h.sockets()).every(socket=>socket.state===3&&socket.detached));
        assert.deepEqual(state.errors,[]);assert.deepEqual(state.unexpected,[]);
        report.cases.push({role:'guest',language,stuckConnectingFallback500ms:true,connectionDeadline10s:true,retryBackoff:true,reconnectSource:true,unmountClean:true});
        console.log('PASS '+language+' guest: 500ms source/display fallback,10s deadline, retry and cleanup');
      } finally {await h.close();}
    }
    report.pass=true;
    console.log('PASS actual guest/member live-source parity: all API/WS isolated, MY/CH.');
  } finally {
    await fs.writeFile(path.join(out,'results.json'),JSON.stringify(report,null,2));
    if(browser)await browser.close();if(server)await server.close();
    await fs.rm(directory,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error.stack);process.exitCode=1;});
