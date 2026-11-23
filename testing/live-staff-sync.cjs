// Production assets with completely isolated API/media fixtures; no real staff actions.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const base=process.env.LIVE_SYNC_BASE||'http://127.0.0.1:4262';
const origin=new URL(base).origin,local=new URL(base).hostname==='127.0.0.1';
assert(local||(process.env.LIVE_SYNC_HOSTED==='1'&&origin==='https://galonegalone.com'));
(async()=>{
  let server,browser;
  try{
    if(local){
      const root=path.resolve(__dirname,'../admin/dist-live-staff');
      server=http.createServer((req,res)=>{
        if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end();}
        const pathname=new URL(req.url,base).pathname;
        let file=path.resolve(root,'.'+pathname.replace(/^\/live-staff/,''));
        if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())file=path.join(root,'index.html');
        res.setHeader('content-type',({'.html':'text/html','.js':'application/javascript','.css':'text/css','.woff2':'font/woff2','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream');
        fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res);
      });await new Promise(resolve=>server.listen(4262,'127.0.0.1',resolve));
    }
    browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'],...(!local&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
    const c=await browser.newContext({viewport:{width:1024,height:900},serviceWorkers:'block',ignoreHTTPSErrors:!local});
    const errors=[],writes=[];
    const drawing={id:910900,status:'closed',operation:'continue',resultOne:'none',resultTwo:'none',resultThree:'none',draw_started_at:new Date().toISOString(),closed_at:new Date().toISOString(),betting_state:{type:'betting_closed',can_bet:false},game_paused:false};
    const state=()=>({drawing,live:{video:'https://www.youtube.com/embed/UXPLAYER01A',video_status:'resume',revision:1},events:[],cursor:1,server_time:new Date().toISOString()});
    await c.routeWebSocket('**/ws/**',ws=>ws.close());
    await c.route('**/*',async r=>{
      const u=new URL(r.request().url());
      if(u.hostname==='www.youtube.com')return r.fulfill({contentType:'text/html',body:`<script>
        let state=-1,listens=0,position=970;window.commands=[];
        const emit=()=>parent.postMessage(JSON.stringify({event:'initialDelivery',info:{playerState:state,currentTime:position,duration:1000,videoData:{video_id:'UXPLAYER01A',isLive:true}}}),'${origin}');
        addEventListener('message',e=>{let d;try{d=JSON.parse(e.data)}catch{return}
          if(d.event==='listening'&&++listens>=3)emit();
          if(d.event==='command'){window.commands.push(d);if(d.func==='playVideo'&&listens>=3){state=1;emit()}if(d.func==='seekTo'){position=d.args[0];emit()}}
        });
        window.probe=data=>{if('position'in data)position=data.position;if('state'in data)state=data.state;emit()};
        </script>`});
      if(u.origin!==origin)return r.abort();
      if(u.pathname.startsWith('/api/')){
        if(r.request().method()!=='GET')writes.push(u.pathname);
        if(u.pathname==='/api/live-staff/session')return r.fulfill({json:{staff:{id:1,name:'Fixture Staff',username:'fixture_staff'},csrf:'fixture-only'}});
        if(u.pathname==='/api/live-staff/state')return r.fulfill({json:state()});
        if(u.pathname==='/api/live-staff/round/cancel'){
          assert.equal(r.request().postDataJSON().reason,'an_sao');
          Object.assign(drawing,{result_pending_reason:'an_sao',result_publish_at:new Date(Date.now()+10000).toISOString(),tilted_video:{status:'waiting',url:null}});
          return r.fulfill({json:{pending:true,reason:'an_sao'}});
        }
        if(/^\/api\/live-staff\/replay(?:-recording)?\//.test(u.pathname)){
          drawing.tilted_video={status:drawing.result_publish_at?'queued':'showing',url:'/api/drawing/replay-media/'+ 'a'.repeat(64)+'.mp4',duration_ms:2000,published_at:drawing.result_publish_at?null:new Date().toISOString(),show_until_at:drawing.result_publish_at?null:new Date(Date.now()+5000).toISOString()};
          return r.fulfill({json:{ok:true,evidence:drawing.tilted_video}});
        }
        if(u.pathname.startsWith('/api/drawing/replay-media/'))return r.fulfill({contentType:'video/mp4',body:fs.readFileSync(path.resolve(__dirname,'../api/testing/fixtures/tilted-sample.mp4'))});

        return r.fulfill({json:{ok:true}});
      }
      return r.continue();
    });
    const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));
    await p.goto(base+'/live-staff/',{waitUntil:'domcontentloaded'});
    const frame=await(await p.locator('iframe[src*="youtube.com/embed"]').elementHandle()).contentFrame();
    try{await frame.waitForFunction(()=>window.commands?.some(c=>c.func==='seekTo'&&c.args[0]===999&&c.args[1]===true),null,{timeout:12000});}
    catch(error){console.error({errors,commands:await frame.evaluate(()=>window.commands),body:(await p.locator('body').innerText()).slice(0,800)});throw error;}
    assert.equal(await frame.evaluate(()=>window.commands.filter(c=>c.func==='seekTo').length),1);
    await p.evaluate(()=>window.__frame=document.querySelector('iframe'));
    // A late load cannot turn confirmed playback back into a false loading warning.
    await p.locator('iframe').dispatchEvent('load');await p.waitForTimeout(200);
    assert.equal(await p.locator('[data-live-staff-stopped]').count(),0);
    drawing.result_publish_at=new Date(Date.now()+10000).toISOString();
    await p.locator('[data-result-pending]').waitFor();
    assert.equal(await p.getByRole('button',{name:'ရလဒ်ထည့်မည်',exact:true}).count(),0,'do not allow a second result while awaiting publication');
    assert.equal(await p.getByRole('button',{name:/အံစောင်း/}).count(),0,'a saved result cannot be cancelled from stale controls');
    for(const [width,height]of[[390,844],[768,1024],[1024,900]]){
      await p.setViewportSize({width,height});await p.evaluate(()=>document.fonts.ready);
      assert(await p.locator('[data-result-pending]').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    }
    fs.mkdirSync(path.join(__dirname,'../testing-results'),{recursive:true});
    await p.screenshot({path:path.join(__dirname,'../testing-results/live-staff-result-pending.png')});
    drawing.result_publish_at=null;await p.locator('[data-result-pending]').waitFor({state:'detached'});
    await p.getByRole('button',{name:'အံစောင်းဖြစ်သည်',exact:true}).click();
    await p.getByRole('button',{name:'အတည်ပြုမည်',exact:true}).click();
    await p.locator('.aux-dialog[open] .camera-open').waitFor();
    assert(Date.parse(drawing.result_publish_at)>Date.now(),'the recorder opens during the viewer margin');
    await p.locator('.camera-open').click();await p.locator('.camera-start').click();await p.locator('.recording-status').waitFor();
    assert(Date.parse(drawing.result_publish_at)>Date.now(),'staff starts recording before the ten-second deadline');
    await p.evaluate(()=>window.__camera=document.querySelector('.camera-preview'));
    Object.assign(drawing,{result_pending_reason:null,result_publish_at:null,cancel_reason:'an_sao',resultOne:'refund',resultTwo:'refund',resultThree:'refund',ended_at:new Date().toISOString()});
    await p.locator('[data-result-pending]').waitFor({state:'detached'});
    assert(await p.locator('.recording-status').isVisible());
    assert(await p.evaluate(()=>window.__camera===document.querySelector('.camera-preview')&&window.__camera.srcObject?.active),'publication must not interrupt a recording');
    await p.locator('.camera-stop').click();await p.getByRole('button',{name:'ရိုက်ထားသော ဗီဒီယိုကို ပို့မည်',exact:true}).click();
    await p.locator('.panel.evidence > video').waitFor();assert.equal(await p.locator('[data-operation-notice="error"]').count(),0);
    // A short upload finishing during the Live margin is acknowledged as saved,
    // with no premature video request; publication then reveals its preview.
    Object.assign(drawing,{id:drawing.id+1,resultOne:'none',resultTwo:'none',resultThree:'none',cancel_reason:null,result_publish_at:new Date(Date.now()+10000).toISOString(),result_pending_reason:'an_sao',tilted_video:{status:'waiting',url:null}});
    await p.locator('.camera-open').waitFor();await p.locator('.camera-fallback summary').click();
    await p.locator('.camera-fallback input[type=file]').setInputFiles(path.resolve(__dirname,'../api/testing/fixtures/tilted-sample.mp4'));
    await p.locator('.aux-footer button').click();await p.getByRole('button',{name:'အတည်ပြုမည်',exact:true}).click();
    await p.locator('[data-video-queued]').waitFor();assert(Date.parse(drawing.result_publish_at)>Date.now());
    assert.equal(await p.locator('.panel.evidence > video').count(),0);assert.equal(await p.locator('[data-operation-notice="error"]').count(),0);
    Object.assign(drawing,{result_publish_at:null,result_pending_reason:null,cancel_reason:'an_sao',resultOne:'refund',resultTwo:'refund',resultThree:'refund',tilted_video:{...drawing.tilted_video,status:'showing',published_at:new Date().toISOString(),show_until_at:new Date(Date.now()+5000).toISOString()}});
    await p.locator('[data-video-queued]').waitFor({state:'detached'});await p.locator('.panel.evidence > video').waitFor();
    await p.locator('.aux-heading button').click();
    assert.equal(await p.evaluate(()=>window.__frame===document.querySelector('iframe')),true);
    await frame.evaluate(()=>window.probe({state:0}));await p.waitForTimeout(100);
    const plays=await frame.evaluate(()=>window.commands.filter(c=>c.func==='playVideo').length);
    await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await p.waitForTimeout(100);
    assert.equal(await frame.evaluate(()=>window.commands.filter(c=>c.func==='playVideo').length),plays,'foreground recovery cannot restart an ended broadcast');
    assert.deepEqual(errors,[]);
    assert(writes.every(path=>path==='/api/live-staff/live-auto-pause'||path==='/api/live-staff/round/cancel'||/^\/api\/live-staff\/replay(?:-recording)?\//.test(path)),'all staff actions must stay inside the isolated round/video fixtures');
    console.log('PASS staff: missed onReady handshake, automatic muted start, live-edge catch-up, late-load safety, responsive publication countdown, immediate camera start, uninterrupted recording at publication, queued upload and private preview, same playing iframe');
  }finally{await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1});
