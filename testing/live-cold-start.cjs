// Cold DVR0/unknown/archived startup verification. All API/WS/YT/media mocked.
// COLD_BASE=http://127.0.0.1:4201 node testing/live-cold-start.cjs
// Optional COLD_LANGUAGE=my|ch COLD_MODE=guest|member COLD_CASE=nested|covered|top-sparse|unknown|archived
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const base=process.env.COLD_BASE||'http://127.0.0.1:4201',origin=new URL(base).origin,local=['localhost','127.0.0.1'].includes(new URL(base).hostname);
assert(local||(process.env.COLD_HOSTED==='1'&&origin==='https://galonegalone.com'),'Hosted checks require explicit opt-in; every API/WS/media action stays mocked');
assert(!process.env.COLD_LANGUAGE||['my','ch'].includes(process.env.COLD_LANGUAGE));assert(!process.env.COLD_MODE||['guest','member'].includes(process.env.COLD_MODE));assert(!process.env.COLD_CASE||['nested','covered','top-sparse','unknown','archived'].includes(process.env.COLD_CASE));
const out=process.env.COLD_OUT||'/tmp/galone-live-cold-start',labels={my:require('../user/src/locales/my.json'),ch:require('../user/src/locales/ch.json')},iso=()=>new Date().toISOString(),media='/api/drawing/replay-media/'+'a'.repeat(64)+'.mp4';fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox'],...(!local&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});const report={mode:'All API/WS/YouTube/native/SFX mocked; no real account or game actions',cases:[]};
 const cases=[];for(const language of ['my','ch'].filter(x=>!process.env.COLD_LANGUAGE||x===process.env.COLD_LANGUAGE))for(const member of [false,true].filter(x=>!process.env.COLD_MODE||(x?'member':'guest')===process.env.COLD_MODE))for(const mode of ['nested','covered','top-sparse','unknown','archived'].filter(x=>!process.env.COLD_CASE||x===process.env.COLD_CASE))cases.push({language,member,mode});
 try{for(const {language,member,mode}of cases){
    const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',ignoreHTTPSErrors:!local,reducedMotion:'reduce'});
    const errors=[],requests=[],ytLoads=[],sockets=[];let round=840000;
    const fresh=()=>({id:++round,status:'active',operation:'continue',resultOne:'none',resultTwo:'none',resultThree:'none',game_paused:false,created_at:iso(),ended_at:null,result_publish_at:null,tilted_video:null,betting_deadline_at:new Date(Date.now()+3600000).toISOString(),betting_state:{type:'betting_open',can_bet:true,results:[]}});
    let drawing=fresh();if(mode==='covered')Object.assign(drawing,{game_paused:true,betting_state:{type:'game_paused',can_bet:false,results:[]}});let liveDisplay={mode:'youtube',video_status:'resume',live_ended:false};
    const settings={video:mode==='top-sparse'?'https://www.youtube.com/embed/COLDLIVE01A?start=0&t=30&list=old&loop=1':mode==='archived'?'https://www.youtube.com/watch?v=COLDLIVE01A&t=30&list=old&index=3':'https://www.youtube.com/embed/COLDLIVE01A',video_status:'resume',betting_status:'open'};
    const user={user_id:'1',username:'cold_fixture',phone:'09123456789',balance:10000,commission_balance:0,verified_recharge_amount:10000,is_frozen:false,vip_level:1,lifetime_deposit:10000,language,role:'user'};
    const empty={history:[],rounds:[],notifications:[],bonuses:[],pending_withdrawals:[],pending_recharges:[],pending_commission_withdrawals:[],unread_count:0,unclaimed_count:0,count:0,one_bets:[],two_bets:[],videos:[]};
    const payment=()=>({open:true,mode:'AUTO',revision:1,server_time:iso(),services:{deposit:{open:true,mode:'AUTO'},withdraw:{open:true,mode:'AUTO'}}});
    const snapshot=()=>({...drawing,server_time:iso()});
    await context.addInitScript(({language,member})=>{
     if(window!==window.top)return;
     localStorage.setItem('language',language);localStorage.setItem('animal_draw_muted','false');
     if(member)localStorage.setItem('token','cold-fixture-no-real-account');
     class FakeAudio extends EventTarget{constructor(src=''){super();this.src=src;this.currentTime=0;this.volume=1;this.preload='none'}play(){return Promise.resolve()}pause(){}load(){}}
     window.Audio=FakeAudio;
     window.__ytStates={};window.__ytCommands=[];window.__ytProbes=[];window.__ytControls=[];window.__loadingFlashes=[];window.__watchReturn=false;
     addEventListener('message',event=>{let message;try{message=typeof event.data==='string'?JSON.parse(event.data):event.data}catch{return}if(!message||message.fixture!=='cold-live-fixture')return;window.__ytStates[message.doc]=message;if(message.kind==='command')window.__ytCommands.push(message);if(message.kind==='listen')window.__ytProbes.push(message);if(message.kind==='control')window.__ytControls.push(message)});
     const visible=element=>{if(!element)return false;const rect=element.getBoundingClientRect(),style=getComputedStyle(element);return rect.width>0&&rect.height>0&&style.display!=='none'&&style.visibility!=='hidden'};
     const sample=()=>{if(!window.__watchReturn||[...document.querySelectorAll('[data-tilted-replay],[data-game-paused],[data-game-ended],[data-round-results]')].some(visible))return;const loading=document.querySelector('[data-live-loading-state]');if(visible(loading))window.__loadingFlashes.push({at:Date.now(),state:loading.dataset.liveLoadingState,text:loading.textContent})};
     new MutationObserver(sample).observe(document,{childList:true,subtree:true,attributes:true});
    },{language,member});
    await context.routeWebSocket('**/*',socket=>{sockets.push(socket);socket.onMessage(()=>{})});
    await context.route('**/*',async route=>{
     const request=route.request(),url=new URL(request.url()),pathname=url.pathname;
     if(['www.youtube.com','www.youtube-nocookie.com'].includes(url.hostname)){
      const id=pathname.split('/embed/')[1]?.split('/')[0]||'';
      ytLoads.push({id,at:Date.now()});
      return route.fulfill({contentType:'text/html',body:`<!doctype html><body style="margin:0;background:#163724"><script>
       const id=${JSON.stringify(id)},doc=id+':'+Math.random(),profile=${JSON.stringify(mode==='covered'?'nested':mode==='unknown'&&ytLoads.length>1?'nested':mode)},F={state:1,position:0,duration:1000,muted:true,holdSeek:true,allowPlay:true};let readySent=false;
       const status=(kind,command,args)=>parent.postMessage(JSON.stringify({fixture:'cold-live-fixture',info:{},kind,command,args,id,doc,profile,...F,at:Date.now()}),${JSON.stringify(origin)});
       const emit=(full=false)=>{const info={muted:F.muted,currentTime:F.position,duration:F.duration,videoData:{video_id:id,isLiveContent:true}};if(profile!=='top-sparse'||full)info.playerState=F.state;if(profile==='nested')info.videoData.isLive=true;else if(profile==='top-sparse'&&full)info.isLive=true;else if(profile==='archived')info.isLive=false;status('telemetry');parent.postMessage(JSON.stringify({event:full?'initialDelivery':'infoDelivery',info}),${JSON.stringify(origin)})};
       addEventListener('message',event=>{let message;try{message=typeof event.data==='string'?JSON.parse(event.data):event.data}catch{return}if(message?.fixtureControl){Object.assign(F,message.values);status('control');emit(message.full===true);return}if(message.event==='listening'){status('listen');if(!readySent){readySent=true;parent.postMessage(JSON.stringify({event:'onReady'}),${JSON.stringify(origin)})}emit(true)}if(message.event==='command'){if(message.func==='mute')F.muted=true;if(message.func==='unMute')F.muted=false;if(message.func==='playVideo'&&F.allowPlay)F.state=1;if(message.func==='pauseVideo')F.state=2;if(message.func==='seekTo'&&!F.holdSeek)F.position=message.args[0];status('command',message.func,message.args);emit()}});setInterval(()=>emit(),150);emit(true);
      </script></body>`});
     }
     if(url.origin!==origin)return route.abort();
     if(pathname===media)return route.fulfill({contentType:'video/mp4',body:fs.readFileSync(path.join(__dirname,'../api/testing/fixtures/tilted-sample.mp4'))});
     if(pathname.endsWith('.mp3'))return route.fulfill({contentType:'audio/mpeg',body:Buffer.alloc(0)});
     if(pathname==='/health')return route.fulfill({json:{status:'ok',database:true,real_money:false}});
     if(!pathname.startsWith('/api/'))return route.continue();
     requests.push({path:pathname,method:request.method(),at:Date.now()});
     const json=data=>route.fulfill({json:data});
     if(pathname==='/api/auth/me'||pathname==='/api/user/1')return json(user);
     if(pathname.startsWith('/api/init/'))return json({user,drawing:snapshot(),settings,payment_status:payment(),payment_open:true,recent_bets:empty,drawing_history:[],current_bets:{drawing_id:drawing.id,bets:{one:[],two:[]},total_bets:0},pending_withdrawals:[],withdraw_history:[],pending_recharges:[],recharge_history:[],private_notifications:[],unread_notification_count:0,public_notifications:[],bonuses:[],unclaimed_bonus_count:0,system_notifications:[],system_notifications_unread_count:0});
     if(pathname==='/api/settings')return json({...settings,payment_status:payment(),payment_open:true});
     if(pathname==='/api/drawing/current')return json(snapshot());
     if(pathname==='/api/drawing/current-bets')return json({drawing_id:drawing.id,bets:{one:[],two:[]},total_bets:0});
     if(pathname==='/api/live-display')return json(liveDisplay);
     if(pathname==='/api/payment/status')return json(payment());
     if(pathname==='/api/time')return json({remaining_sec:180});
     if(pathname==='/api/draw-wait')return json({drawing_id:drawing.id,elapsed_sec:0});
     if(pathname==='/api/push/prompt')return json({should_ask:false,subscribed:false});
     if(pathname.startsWith('/api/drawing/results-with-status/'))return json({drawing_id:drawing.id,user_id:'1',total_won:0,has_won:false,bets:{one_number:[],two_number:[]}});
     if(pathname.startsWith('/api/withdraw/eligibility/'))return json({canWithdraw:true,paymentOpen:true});
     if(pathname.startsWith('/api/vip/'))return json({level:1,lifetime_deposit:10000,benefits:{},levels:[]});
     if(request.method()!=='GET')return json({ok:true,success:true});
     return json(empty);
    });
    const page=await context.newPage();await page.clock.install();page.setDefaultTimeout(12000);page.on('pageerror',error=>errors.push(error.message));
    const send=message=>{for(const socket of sockets)try{socket.send(JSON.stringify(message))}catch{}};
    const update=()=>send({type:'drawing_update',data:snapshot()});
    const stable=()=>page.waitForTimeout(180);
    const currentId=()=> 'COLDLIVE01A';
    const ytState=()=>page.evaluate(id=>Object.values(window.__ytStates).filter(value=>value.id===id).sort((a,b)=>b.at-a.at)[0],currentId());
    const waitMuted=muted=>page.waitForFunction(({id,muted})=>Object.values(window.__ytStates).some(state=>state.id===id&&state.muted===muted),{id:currentId(),muted});
    const commands=()=>page.evaluate(()=>window.__ytCommands),name=language+'-'+(member?'member':'guest')+'-'+mode;
    const seeks=async()=>(await commands()).filter(row=>row.command==='seekTo');
    const control=async(values,full=false)=>{await page.locator('iframe[data-live-player]').evaluate((element,data)=>element.contentWindow.postMessage({fixtureControl:true,...data},new URL(element.src).origin),{values,full});await stable();};
    const waitSeeks=n=>page.waitForFunction(n=>window.__ytCommands.filter(row=>row.command==='seekTo').length>=n,n);
    const opaque=async label=>{assert.equal(await page.locator('[data-player-cover]:visible').count(),1,label+': opaque app cover');assert.equal(await page.locator('[data-live-indicator]').count(),0,label+': no false Live badge');};
    const canonical=async()=>{const url=new URL(await page.locator('iframe[data-live-player]').getAttribute('src'));assert.equal(url.pathname,'/embed/COLDLIVE01A');for(const hint of ['start','t','end','list','index','playlist','loop'])assert.equal(url.searchParams.has(hint),false,'iframe strips'+hint);assert.equal(url.searchParams.get('mute'),'1');};
    const held=async()=>{await waitSeeks(1);await page.waitForTimeout(450);await opaque('unacknowledged DVR0');assert.equal((await ytState()).position,0);assert.equal((await seeks()).at(-1).args[0],999);};
    const release=async()=>{await control({position:999,holdSeek:false});await page.locator('[data-player-cover]').waitFor({state:'detached'});await page.locator('[data-player-phase="playing"]').waitFor();await waitMuted(true);};
    try{
     await page.goto(origin+(member?'/':'/preview'),{waitUntil:'domcontentloaded'});await page.locator('iframe[data-live-player]').waitFor();const original=await page.locator('iframe[data-live-player]').elementHandle();await canonical();
     if(mode==='nested'||mode==='covered'||mode==='top-sparse'){
      if(mode==='covered'){await page.locator('[data-game-paused]').waitFor();await page.waitForTimeout(450);assert.equal((await seeks()).length,0,'initial game cover suppresses seek');Object.assign(drawing,{game_paused:false,betting_state:{type:'betting_open',can_bet:true,results:[]}});update();await page.locator('[data-game-paused]').waitFor({state:'detached'});}
      await held();assert.equal(ytLoads.length,1);assert(await original.evaluate(element=>element.isConnected));await release();
      if(mode==='top-sparse'){const before=(await seeks()).length;await page.clock.fastForward(4000);await control({position:996});await waitSeeks(before+1);assert.equal((await seeks()).at(-1).args[0],999,'sparse timeline can catch up with initial state older than2.5s');await control({position:999});await page.clock.fastForward(1500);assert.equal(await page.locator('[data-player-cover]').count(),0,'five-second heartbeat keeps sparse state usable');}
      else if(mode==='nested'){
       // The connecting watchdog creates a genuinely new iframe generation.
       const old=await page.locator('iframe[data-live-player]').elementHandle(),before=(await seeks()).length;await control({state:2,allowPlay:false});await page.clock.fastForward(16000);await page.waitForFunction(element=>!element.isConnected,old);await waitSeeks(before+1);await page.waitForTimeout(450);await opaque('internal reconnect cold generation');assert.equal(ytLoads.length,2);assert.equal((await ytState()).position,0);await release();
      }
     }else if(mode==='unknown'){
      await page.waitForTimeout(450);await opaque('unknown cold DVR0');assert.equal((await seeks()).length,0);assert.equal(await page.locator('[data-live-auto-stopped="not_live"]').count(),0,'isLiveContent-only metadata is not falsely classified VOD');await page.clock.fastForward(12000);assert.equal(await page.locator('[data-live-error]').count(),0);await page.clock.fastForward(4500);await page.locator('[data-live-error]').waitFor();assert.equal((await seeks()).length,0,'unknown Live cannot be sought speculatively');assert.equal(ytLoads.length,1);assert(await original.evaluate(element=>element.isConnected));
      const retry=page.locator('[data-live-error]').getByRole('button',{name:labels[language].retry,exact:true});assert((await retry.boundingBox()).height>=44);await page.screenshot({path:path.join(out,name+'-retry.png')});await retry.click();await waitSeeks(1);await page.waitForTimeout(450);await opaque('manual Retry cold generation');assert.equal(ytLoads.length,2);assert.equal(await original.evaluate(element=>element.isConnected),false);assert.equal((await ytState()).position,0);await release();
     }else{
      await page.waitForTimeout(450);await opaque('archived VOD cold startup');assert.equal((await seeks()).length,0);await page.locator('[data-live-auto-stopped="not_live"]').waitFor();assert.equal(await page.locator('iframe[data-live-player]').count(),0,'explicit non-Live stays blocked despite isLiveContent=true');assert.equal((await seeks()).length,0);
     }
     const history=await commands();assert(history.every(row=>row.command!=='unMute'),'Live always muted');assert.deepEqual(errors,[]);assert(requests.filter(row=>row.method!=='GET').every(row=>row.path==='/api/user/change-language'),'no business actions');fs.writeFileSync(path.join(out,name+'.json'),JSON.stringify({language,member,mode,ytLoads,commands:history,requests,errors},null,2));await page.screenshot({path:path.join(out,name+'.png')});report.cases.push({language,member,mode,documentLoads:ytLoads.length,seeks:(await seeks()).length,errors:0});console.log('PASS '+name+': cold opacity/ACK, current-Live classification, canonical URL, generation reset and always-muted guards');
    }catch(error){fs.writeFileSync(path.join(out,name+'-failure.json'),JSON.stringify({error:error.stack,ytLoads,requests,errors,state:await ytState().catch(()=>null),commands:await commands().catch(()=>[])},null,2));await page.screenshot({path:path.join(out,name+'-failure.png')}).catch(()=>{});throw error}
    finally{await context.unrouteAll({behavior:'ignoreErrors'});await context.close()}
 }}finally{await browser.close();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2))}
})().catch(error=>{console.error(error.stack);process.exitCode=1});
