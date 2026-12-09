// YouTube initialDelivery is sent once; later listening probes receive
// alreadyInitialized and playback updates contain only changed fields.
// All auth, API, WS and media are isolated; HTML/JS/CSS are actual app assets.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const base=process.env.EDGE_BASE||'http://127.0.0.1:4367';
const hosted=base==='https://galonegalone.com';
assert(hosted||base==='http://127.0.0.1:4367');
const root=path.resolve(__dirname,'..');
const out=process.env.EDGE_OUT||'/workspace/audits/player-live-delta-20261124/compiled';
fs.mkdirSync(out,{recursive:true});

(async()=>{
  let server,browser;
  const report=[];
  try{
    if(!hosted){
      server=http.createServer((req,res)=>{
        if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end()}
        const pathname=new URL(req.url,base).pathname;
        const staff=pathname.startsWith('/live-staff');
        const directory=path.join(root,staff?'admin/dist-live-staff':'user/dist');
        let file=path.resolve(directory,'.'+(staff?pathname.replace(/^\/live-staff/,''):pathname));
        if(!file.startsWith(directory+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())file=path.join(directory,'index.html');
        res.setHeader('content-type',({'.html':'text/html','.js':'application/javascript','.css':'text/css','.woff2':'font/woff2','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream');
        fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res);
      });
      await new Promise(resolve=>server.listen(4367,'127.0.0.1',resolve));
    }
    browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox'],...(hosted&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
    for(const role of ['guest','member','staff'])for(const profile of ['live-head','non-dvr','playable-window']){
      const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',ignoreHTTPSErrors:hosted});
      const errors=[],writes=[],loads=[];
      const iso=()=>new Date().toISOString();
      const user={user_id:'1',username:'Fixture',phone:'09123456789',balance:10000,commission_balance:0,verified_recharge_amount:10000,is_frozen:false,vip_level:1,lifetime_deposit:10000,language:'my',role:'user'};
      const settings={video:'https://www.youtube.com/embed/EDGEVIDEO1A',video_status:'resume',betting_status:'open',revision:1};
      const drawing=()=>({id:900001,status:'active',operation:'continue',resultOne:'none',resultTwo:'none',resultThree:'none',game_paused:false,created_at:iso(),betting_deadline_at:new Date(Date.now()+3600000).toISOString(),betting_state:{type:'betting_open',can_bet:true,results:[]}});
      const empty={history:[],rounds:[],notifications:[],bonuses:[],pending_withdrawals:[],pending_recharges:[],pending_commission_withdrawals:[],unread_count:0,unclaimed_count:0,count:0,one_bets:[],two_bets:[],videos:[]};
      await context.addInitScript(role=>{if(window!==window.top)return;localStorage.setItem('language','my');if(role==='member')localStorage.setItem('token','fixture-not-a-real-account')},role);
      await context.routeWebSocket('**/*',socket=>socket.onMessage(()=>{}));
      await context.route('**/*',async route=>{
        const request=route.request(),url=new URL(request.url()),p=url.pathname;
        if(['www.youtube.com','www.youtube-nocookie.com'].includes(url.hostname)){
          loads.push(url.hostname);
          return route.fulfill({contentType:'text/html',body:`<script>
            const profile=${JSON.stringify(profile)},origin=${JSON.stringify(base)};
            let started=false,state=3,position=profile==='non-dvr'?12:profile==='live-head'?970:920,head=profile==='live-head',readySent=false;
            window.commands=[];
            function emit(changed={}){
              const info={currentTime:started?position:0,duration:started&&profile!=='non-dvr'?(profile==='live-head'?position+30:1000):0,...changed};
              if(started&&profile!=='non-dvr')info.progressState={isAtLiveHead:head,current:position,seekableStart:500,seekableEnd:head?position+2:970,allowSeeking:true};
              parent.postMessage(JSON.stringify({event:'infoDelivery',info}),origin);
            }
            addEventListener('message',event=>{
              let value;try{value=JSON.parse(event.data)}catch{return}
              if(value.event==='listening'){
                if(!readySent){readySent=true;parent.postMessage(JSON.stringify({event:'onReady'}),origin);emit({playerState:3,muted:true,videoData:{video_id:'EDGEVIDEO1A',isLive:false,allowLiveDvr:profile!=='non-dvr'}})}
                else parent.postMessage(JSON.stringify({event:'alreadyInitialized'}),origin);
              }
              if(value.event==='command'){
                window.commands.push(value);
                if(value.func==='seekTo'){
                  if(profile==='playable-window'&&value.args[0]>=500&&value.args[0]<=970){position=value.args[0];head=true;state=1}
                  else state=3;
                  emit({playerState:state});
                }
              }
            });
            setTimeout(()=>emit({videoData:{video_id:'EDGEVIDEO1A',isLive:true,allowLiveDvr:profile!=='non-dvr'}}),1000);
            setTimeout(()=>{started=true;state=1;emit({playerState:1})},20000);
            setInterval(()=>{if(started&&state===1)position+=0.25;emit()},250);
          </script>`});
        }
        if(url.origin!==base)return route.abort();
        if(!p.startsWith('/api/'))return route.continue();
        const json=data=>route.fulfill({json:data});
        if(request.method()!=='GET'){writes.push(p);return (p==='/api/user/change-language'||p==='/api/live-staff/live-health')?json({ok:true}):route.fulfill({status:403,json:{detail:'Fixture blocks operations'}})}
        if(p==='/api/live-staff/session')return json({staff:{id:7,name:'Fixture'},csrf:'fixture'});
        if(p==='/api/live-staff/state')return json({drawing:drawing(),live:settings,events:[],cursor:0,server_time:iso()});
        if(p==='/api/auth/me'||p==='/api/user/1')return json(user);
        if(p.startsWith('/api/init/'))return json({user,drawing:drawing(),settings,recent_bets:empty,drawing_history:[],current_bets:{drawing_id:900001,bets:{one:[],two:[]},total_bets:0},pending_withdrawals:[],withdraw_history:[],pending_recharges:[],recharge_history:[],private_notifications:[],public_notifications:[],bonuses:[],unclaimed_bonus_count:0,system_notifications:[],system_notifications_unread_count:0});
        if(p==='/api/settings')return json(settings);
        if(p==='/api/drawing/current')return json(drawing());
        if(p==='/api/live-display')return json({...settings,mode:'youtube',live_ended:false});
        if(p==='/api/payment/status')return json({open:true,mode:'AUTO',revision:1,server_time:iso(),services:{deposit:{open:true,mode:'AUTO'},withdraw:{open:true,mode:'AUTO'}}});
        if(p==='/api/time')return json({remaining_sec:3600});
        if(p==='/api/push/prompt')return json({should_ask:false,subscribed:false});
        if(p.startsWith('/api/vip/'))return json({level:1,lifetime_deposit:10000,benefits:{},levels:[]});
        if(p.startsWith('/api/withdraw/eligibility/'))return json({canWithdraw:true,paymentOpen:true});
        return json(empty);
      });
      const page=await context.newPage();page.setDefaultTimeout(12000);
      page.on('pageerror',error=>errors.push(error.message));
      const name=role+'-'+profile;
      try{
        await page.clock.install();
        await page.goto(base+(role==='staff'?'/live-staff/':role==='guest'?'/preview':'/'),{waitUntil:'domcontentloaded'});
        const iframe=page.locator('iframe[src*="/embed/"]');await iframe.waitFor();
        const original=await iframe.elementHandle();
        const cover=page.locator(role==='staff'?'[data-live-staff-freshness]':'[data-player-cover]');
        await page.clock.runFor(1500);await page.clock.fastForward(16000);await page.clock.runFor(100);
        if(role!=='staff')assert.equal(await page.locator('[data-live-error]').count(),1,'the late first frame exercises Retry');
        await page.clock.fastForward(4000);await page.clock.runFor(1000);
        await cover.waitFor({state:'detached'});
        if(role!=='staff')assert.equal(await page.locator('[data-player-phase]').getAttribute('data-player-phase'),'playing');
        // Keep media advancing with wall time: fastForward skips interval ticks
        // and would deliberately simulate the accumulated stall tested elsewhere.
        await page.clock.runFor(22000);await page.clock.runFor(800);
        assert.equal(await cover.count(),0,'healthy playback must not become Retry after the old deadline');
        assert(await original.evaluate(element=>element.isConnected),'retain the same document');
        const frame=await original.contentFrame();
        const commands=await frame.evaluate(()=>window.commands);
        const seeks=commands.filter(command=>command.func==='seekTo');
        assert.equal(seeks.length,profile==='playable-window'?1:0,'no repeated or impossible-edge seeks');
        if(seeks.length)assert.equal(seeks[0].args[0],969,'seek inside the available window');
        assert.equal(new URL(await iframe.getAttribute('src')).searchParams.get('mute'),'1');
        assert(commands.every(command=>command.func!=='unMute'));assert.equal(loads.length,1);assert.deepEqual(errors,[]);
        assert(writes.every(p=>p==='/api/user/change-language'||p==='/api/live-staff/live-health'));
        report.push({role,profile,ready:true,sameIframe:true,documentLoads:loads.length,seekTargets:seeks.map(command=>command.args[0]),muted:true,errors,writes});
        await page.screenshot({path:path.join(out,name+'.png')});console.log('PASS '+name);
      }catch(error){await page.screenshot({path:path.join(out,name+'-failure.png')});fs.writeFileSync(path.join(out,name+'-failure.txt'),await page.locator('body').innerText());throw error}
      finally{await context.close()}
    }
    fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({base,mode:'Real compiled assets; isolated API/auth/WS/media',report},null,2));
  }finally{await browser?.close();if(server)await new Promise(resolve=>server.close(resolve))}
})().catch(error=>{console.error(error.stack);process.exitCode=1});
