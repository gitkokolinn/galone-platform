// Reproduce the two-phone report: six seconds of stalled playback remain behind
// a freshly opened player, even though YouTube still reports Live head.
// Actual compiled app assets; all API/auth/WS/media operations are isolated.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const base=process.env.EDGE_BASE||'http://127.0.0.1:4367';
const hosted=base==='https://galonegalone.com';
assert(hosted||base==='http://127.0.0.1:4367');
const root=path.resolve(__dirname,'..');
const out=process.env.EDGE_OUT||'/workspace/audits/player-live-lag-20261124/compiled';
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
    for(const role of ['guest','member','staff'].filter(x=>!process.env.LAG_ROLE||x===process.env.LAG_ROLE))for(const profile of ['non-dvr','dvr','closed-non-dvr'].filter(x=>!process.env.LAG_PROFILE||x===process.env.LAG_PROFILE)){
      const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',ignoreHTTPSErrors:hosted});
      const errors=[],writes=[],loads=[],sockets=[];let open=profile!=='closed-non-dvr';
      const iso=()=>new Date().toISOString();
      const user={user_id:'1',username:'Fixture',phone:'09123456789',balance:10000,commission_balance:0,verified_recharge_amount:10000,is_frozen:false,vip_level:1,lifetime_deposit:10000,language:'my',role:'user'};
      const settings={video:'https://www.youtube.com/embed/EDGEVIDEO1A',video_status:'resume',betting_status:'open',revision:1};
      const drawing=()=>({id:900001,status:open?'active':'closed',operation:'continue',resultOne:'none',resultTwo:'none',resultThree:'none',game_paused:false,created_at:iso(),draw_started_at:open?null:iso(),betting_deadline_at:new Date(Date.now()+3600000).toISOString(),betting_state:{type:open?'betting_open':'betting_closed',can_bet:open,results:[]}});
      const broadcastEpoch=Date.now()-1000000;
      const empty={history:[],rounds:[],notifications:[],bonuses:[],pending_withdrawals:[],pending_recharges:[],pending_commission_withdrawals:[],unread_count:0,unclaimed_count:0,count:0,one_bets:[],two_bets:[],videos:[]};
      await context.addInitScript(role=>{if(window!==window.top)return;localStorage.setItem('language','my');if(role==='member')localStorage.setItem('token','fixture-not-a-real-account')},role);
      await context.routeWebSocket('**/*',socket=>{sockets.push(socket);socket.onMessage(()=>{})});
      await context.route('**/*',async route=>{
        const request=route.request(),url=new URL(request.url()),p=url.pathname;
        if(['www.youtube.com','www.youtube-nocookie.com'].includes(url.hostname)){
          loads.push(url.hostname);
          return route.fulfill({contentType:'text/html',body:`<script>
            const profile=${JSON.stringify(profile)},origin=${JSON.stringify(base)},epoch=${broadcastEpoch};
            const seekable=profile==='dvr',world=()=>(Date.now()-epoch)/1000;
            let state=1,lag=0,position=world()-2,readySent=false,stalledAt=0;
            window.commands=[];
            function emit(changed={}){
              if(state===1)position=world()-2-lag;
              const info={currentTime:position,duration:seekable?world():0,...changed};
              info.progressState={isAtLiveHead:true,current:position,seekableStart:seekable?500:0,seekableEnd:seekable?world()-1:0,allowSeeking:seekable};
              parent.postMessage(JSON.stringify({event:'infoDelivery',info}),origin);
            }
            addEventListener('message',event=>{
              let value;try{value=JSON.parse(event.data)}catch{return}
              if(value.event==='listening'){
                if(!readySent){readySent=true;parent.postMessage(JSON.stringify({event:'onReady'}),origin);emit({playerState:1,muted:true,videoData:{video_id:'EDGEVIDEO1A',isLive:true,allowLiveDvr:seekable}})}
                else parent.postMessage(JSON.stringify({event:'alreadyInitialized'}),origin);
              }
              if(value.event==='command'){
                window.commands.push(value);
                if(value.func==='seekTo'){
                  if(seekable&&value.args[0]>=500&&value.args[0]<=world()-1){lag=Math.max(0,world()-2-value.args[0]);state=1}
                  else state=3;
                  emit({playerState:state});
                }
              }
            });
            window.stall=()=>{emit();state=3;stalledAt=world();emit({playerState:3})};
            window.resume=()=>{lag+=world()-stalledAt;state=1;emit({playerState:1})};
            window.snapshot=()=>({world:world(),position,latency:world()-position,lag,state});
            setInterval(()=>emit(),250);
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
      const page=await context.newPage();page.setDefaultTimeout(12000);let mainNavigations=0;
      page.on('request',request=>{if(request.isNavigationRequest()&&request.frame()===page.mainFrame())mainNavigations++});
      page.on('pageerror',error=>errors.push(error.message));
      const name=role+'-'+profile;
      try{
        await page.clock.install();
        await page.goto(base+(role==='staff'?'/live-staff/':role==='guest'?'/preview':'/'),{waitUntil:'domcontentloaded'});
        const iframe=page.locator('iframe[src*="/embed/"]');await iframe.waitFor();
        const original=await iframe.elementHandle();
        const cover=page.locator(role==='staff'?'[data-live-staff-freshness]':'[data-player-cover]');
        await page.clock.runFor(1000);
        await cover.waitFor({state:'detached'});
        const amount=role==='guest'?'#guest-bet-amount':'#bet-amount';
        if(open&&role!=='staff')await page.locator(amount).fill('1500');
        await page.clock.runFor(6000);assert.equal(loads.length,1,'healthy Live never periodically reloads');
        const originalFrame=await original.contentFrame();
        await originalFrame.evaluate(()=>window.stall());await page.clock.runFor(6000);await originalFrame.evaluate(()=>window.resume());
        const before=await originalFrame.evaluate(()=>window.snapshot());assert(before.latency>=7.9,'reproduce six seconds of extra latency');
        await page.clock.runFor(1000);
        if(!open){
          await page.clock.runFor(6000);assert.equal(loads.length,1,'never restart during the draw');
          open=true;for(const socket of sockets)socket.send(JSON.stringify({type:'drawing_update',data:drawing()}));
        }
        for(let i=0;i<9;i++){
          await page.clock.runFor(1000);await new Promise(resolve=>setTimeout(resolve,20));
          if(profile==='dvr'?(await originalFrame.evaluate(()=>window.snapshot())).lag<1.5:loads.length===2)break;
        }
        if(profile!=='dvr')assert.equal(loads.length,2,'only the video reconnects to a fresh head after sustained measured loss');
        await page.clock.runFor(1200);await cover.waitFor({state:'detached'});
        const current=await iframe.elementHandle();const frame=await current.contentFrame();
        const after=await frame.evaluate(()=>window.snapshot());
        // The fake clock can advance while a cross-process seek message is in
        // flight. Bound residual lag separately from the fixed 2 s source delay.
        assert(after.lag<1.5&&after.latency<4,'remove the accumulated six seconds and approach a freshly opened phone');
        if(profile==='non-dvr'){
          await frame.evaluate(()=>window.stall());await page.clock.runFor(6000);await frame.evaluate(()=>window.resume());await page.clock.runFor(8000);
          assert.equal(loads.length,2,'a second stall cannot start a reconnect loop during cooldown');
          await cover.waitFor({state:'detached'});
        }
        const commands=await frame.evaluate(()=>window.commands);
        const seeks=commands.filter(command=>command.func==='seekTo');
        if(profile==='dvr'){assert.equal(loads.length,1);assert.equal(seeks.length,1,'a valid seek avoids an iframe reload')}
        else assert.equal(seeks.length,0,'never issue an unsupported seek');
        assert.equal(new URL(await iframe.getAttribute('src')).searchParams.get('mute'),'1');
        assert(commands.every(command=>command.func!=='unMute'));assert.equal(mainNavigations,1,'never refresh the whole page');assert.deepEqual(errors,[]);
        if(profile!=='closed-non-dvr'&&role!=='staff')assert.equal(await page.locator(amount).inputValue(),'1500','retain the bet draft');
        assert(writes.every(p=>p==='/api/user/change-language'||p==='/api/live-staff/live-health'));
        report.push({role,profile,beforeLatency:before.latency,afterLatency:after.latency,documentLoads:loads.length,mainNavigations,seekTargets:seeks.map(command=>command.args[0]),drawGuard:profile==='closed-non-dvr',cooldownGuard:profile==='non-dvr',muted:true,errors,writes});
        await page.screenshot({path:path.join(out,name+'.png')});console.log('PASS '+name);
      }catch(error){
        await page.screenshot({path:path.join(out,name+'-failure.png')});fs.writeFileSync(path.join(out,name+'-failure.txt'),await page.locator('body').innerText());
        const child=await(await page.locator('iframe[src*="/embed/"]').elementHandle())?.contentFrame();
        fs.writeFileSync(path.join(out,name+'-failure.json'),JSON.stringify({error:error.stack,loads,open,errors,state:child?await child.evaluate(()=>({...window.snapshot(),commands:window.commands})):null},null,2));throw error;
      }
      finally{await context.close()}
    }
    fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({base,mode:'Real compiled assets; isolated API/auth/WS/media',report},null,2));
  }finally{await browser?.close();if(server)await new Promise(resolve=>server.close(resolve))}
})().catch(error=>{console.error(error.stack);process.exitCode=1});
