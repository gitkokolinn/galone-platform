const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const assertBetDockPinned=require('./assert-bet-dock.cjs');
const fs = require('node:fs');
const translations = {my:require('../user/src/locales/my.json'),ch:require('../user/src/locales/ch.json')};
const base = process.env.LIVE_TRANSITIONS_BASE || 'http://127.0.0.1:4201';
const origin = new URL(base).origin;
const local = ['127.0.0.1', 'localhost'].includes(new URL(base).hostname);
assert(local || (process.env.LIVE_TRANSITIONS_HOSTED === '1' && origin === 'https://galonegalone.com'), 'Hosted checks require explicit opt-in and fully mocked API/WS');

(async () => {
  const {getBettingState} = await import('../api/src/plugins/helpers.js');
  fs.mkdirSync('testing-results', { recursive: true });
  const browser = await chromium.launch({ ...(process.env.USE_BUNDLED_CHROMIUM==='1'?{}:{executablePath: '/usr/bin/chromium'}), args: ['--no-sandbox'], ...(!local && process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {}) });
  try {
    for (const language of ['my', 'ch'].filter(x => !process.env.LIVE_TRANSITIONS_LANGUAGE || x === process.env.LIVE_TRANSITIONS_LANGUAGE)) {
      for (const member of [true, false].filter(x => (!process.env.LIVE_TRANSITIONS_MODE || (x ? 'member' : 'guest') === process.env.LIVE_TRANSITIONS_MODE) && (process.env.LIVE_TRANSITIONS_SCENARIO!=='outcome'||x))) {
        const c = await browser.newContext({ ignoreHTTPSErrors: !local, serviceWorkers: 'block', viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
        try {
          const sockets = [], errors = [], writes = [];
          let releaseSettings;
          const settingsGate = new Promise(resolve => { releaseSettings = resolve; });
          let holdPlayback = true;
          let drawingId = process.env.LIVE_TRANSITIONS_SCENARIO==='status'?174:91000000;
          const fresh = () => ({ id: ++drawingId, status: 'active', operation: 'continue', resultOne: 'none', resultTwo: 'none', resultThree: 'none', game_paused: false, created_at: new Date().toISOString(), betting_deadline_at: new Date(Date.now() + 300000).toISOString(), betting_state: { type: 'betting_open', can_bet: true, results: [] } });
          let drawing = fresh();
          let personalFixture = null;
          const user = { user_id: '1', username: 'notice_fixture', phone: '09123456789', balance: 10000, commission_balance: 0, verified_recharge_amount: 5000, is_frozen: false, vip_level: 1, lifetime_deposit: 5000, language };
          const settings = { video: 'https://www.youtube.com/embed/UXPLAYER01A', video_status: 'resume', betting_status: 'open' };
          let liveDisplay = { mode: 'youtube', live_ended: false };
          const legacyStoppedText = {my:'📡 တိုက်ရိုက်ထုတ်လွှင့်မှုကို ယာယီရပ်ထားပါသည်။\nပြန်လည်ထုတ်လွှင့်သည်အထိ ခဏစောင့်ပါ...',ch:'📡 直播暂时中断。\n请稍候，直播恢复后将自动显示...'};
          const bets = { drawing_id: drawingId, bets: { one: [], two: [] }, total_bets: 0 };
          const empty = { history: [], rounds: [], notifications: [], bonuses: [], pending_withdrawals: [], pending_recharges: [], pending_commission_withdrawals: [], unread_count: 0, unclaimed_count: 0, count: 0, one_bets: [], two_bets: [], videos: [] };
          const api = p => {
            if (p === '/api/auth/me' || p === '/api/user/1') return user;
            if (p.startsWith('/api/init/')) return { user, drawing, settings, recent_bets: empty, drawing_history: [], current_bets: bets, pending_withdrawals: [], withdraw_history: [], pending_recharges: [], recharge_history: [], private_notifications: [], unread_notification_count: 0, public_notifications: [], bonuses: [], unclaimed_bonus_count: 0, system_notifications: [], system_notifications_unread_count: 0 };
            if (p === '/api/settings') return settings;
            if (p === '/api/drawing/current') return drawing;
            if (p === '/api/drawing/current-bets') return bets;
            if (p === '/api/live-display') return { ...liveDisplay, video_status: settings.video_status };
            if (p === '/api/payment/status') return { open: true, timezone: 'Asia/Yangon' };
            if (p === '/api/push/prompt') return { should_ask: false, subscribed: false };
            if (p === '/api/time') return { remaining_sec: 180 };
            if (p === '/api/draw-wait') return { drawing_id: drawing.id, elapsed_sec: 0 };
            if (p.startsWith('/api/withdraw/eligibility/')) return { canWithdraw: true, minRechargeHistoryMet: true, hasUnsettledBet: false, paymentOpen: true, turnover: { required: 5000, done: 5000, remaining: 0, met: true } };
            if (p.startsWith('/api/vip/')) return { level: 1, lifetime_deposit: 5000, benefits: { daily_first_deposit_bonus_pct: 3, loss_cashback_pct: 2 }, next_level: null, levels: [{ level: 1, min_deposit: 0, daily_first_deposit_bonus_pct: 3, loss_cashback_pct: 2 }] };
            if (p.startsWith('/api/drawing/results-with-status/')) return personalFixture || { drawing_id: drawing.id, user_id: '1', total_won: 0, has_won: false, bets: { one_number: [], two_number: [] } };
            return empty;
          };
          await c.addInitScript(({ origin, language, member }) => { if (location.origin !== origin) return; localStorage.setItem('language', language); localStorage.setItem('video_status',language==='my'?'resume':'pause'); if (member) localStorage.setItem('token', 'fixture-only-no-real-account'); }, { origin, language, member });
          await c.addInitScript(() => {
            if(window.top!==window)return;
            window.livePaintIssues=[];
            const sample=()=>{
              const cover=document.querySelector('[data-player-cover]');
              if(cover&&document.querySelector('[data-live-badges]'))window.livePaintIssues.push('stale LIVE badge above a loading cover');
              const text=cover?.textContent||'';
              if(['တိုက်ရိုက် ချိတ်ဆက်နေသည်…','တိုက်ရိုက် ပြန်ဖွင့်နေသည်…','တိုက်ရိုက်ထုတ်လွှင့်မှု ပြီးဆုံးသွားပါပြီ။','直播已结束。'].some(old=>text.includes(old)))window.livePaintIssues.push(text);
              requestAnimationFrame(sample);
            };
            requestAnimationFrame(sample);
          });
          await c.routeWebSocket('**/ws/**', ws => { sockets.push(ws); ws.onMessage(() => {}); });
          await c.route('**/*', async r => {
            const req = r.request(), u = new URL(req.url());
            if (['www.youtube.com','www.youtube-nocookie.com'].includes(u.hostname)) return r.fulfill({ contentType: 'text/html', body: `<body style="margin:0;background:#173326;color:white">Live transition fixture<script>
              let state=-1,notLive=false,allowPlay=${!holdPlayback},position=998,duration=1000;window.commands=[];
              const videoId=new URL(location.href).pathname.split('/embed/')[1];
              const emit=x=>parent.postMessage(JSON.stringify(x),'${origin}');
              const info=()=>emit({event:'infoDelivery',info:{playerState:state,currentTime:position,duration,videoData:{video_id:videoId,isLive:!notLive}}});
              addEventListener('message',e=>{let d;try{d=JSON.parse(e.data)}catch{return}
                if(d.event==='listening')emit({event:'onReady'});
                if(d.event==='command'&&d.func==='playVideo'&&allowPlay){state=1;info()}
                if(d.event==='command'){window.commands.push(d);if(d.func==='seekTo'){position=d.args[0];info()}}
              });
              setInterval(info,200);window.notLiveForTest=()=>{notLive=true;state=1;info()};
              window.controlForTest=data=>{if('allowPlay'in data)allowPlay=data.allowPlay;if('state'in data)state=data.state;if('position'in data)position=data.position;info()};
              window.staleForTest=state=>emit({event:'infoDelivery',info:{playerState:state??0,videoData:{video_id:'OLDVIDEO00A',isLive:false}}});
            </script></body>` });
            if (u.origin !== origin) return r.abort();
            if (/^\/api\/drawing\/replay-media\/[a-f0-9]{64}\.mp4$/.test(u.pathname)) return r.fulfill({contentType:'video/mp4',body:fs.readFileSync(require('node:path').join(__dirname,'../api/testing/fixtures/tilted-sample.mp4'))});
            if (u.pathname.startsWith('/api/')) {
              if (['/api/settings','/api/live-display'].includes(u.pathname)) await settingsGate;
              if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method())) writes.push(u.pathname);
              return r.fulfill({ json: !['GET', 'HEAD', 'OPTIONS'].includes(req.method()) ? { ok: true, success: true } : api(u.pathname) });
            }
            return r.continue();
          });
          const p = await c.newPage();
          p.setDefaultTimeout(15000);
          p.on('pageerror', e => errors.push(e.message));
          await p.goto(base + (member ? '/' : '/preview'), { waitUntil: 'domcontentloaded' });
          if(process.env.LIVE_TRANSITIONS_SCENARIO==='keyboard'){
            releaseSettings();const input=p.locator(member?'#bet-amount':'#guest-bet-amount');await input.fill('100');await p.evaluate(()=>document.fonts.ready);
            await p.evaluate(()=>{window.__nativeViewport=window.visualViewport;const v=Object.assign(new EventTarget(),{height:330,width:390,offsetTop:130,offsetLeft:0});Object.defineProperty(window,'visualViewport',{configurable:true,value:v});window.dispatchEvent(new Event('resize'))});
            for(const [height,offsetTop,value] of [[330,130,'100'],[330,130,'100001'],[280,190,'100'],[300,0,'100']]){
              await input.fill(value);await input.focus();await p.evaluate(({height,offsetTop})=>{Object.assign(window.visualViewport,{height,offsetTop});window.visualViewport.dispatchEvent(new Event('scroll'));window.dispatchEvent(new Event('resize'))},{height,offsetTop});await p.waitForTimeout(160);
              try{await p.waitForFunction(({id,height,offsetTop})=>{const e=document.getElementById(id),n=document.querySelector('[data-amount-error]');if(!e||!n)return false;const b=e.getBoundingClientRect(),r=n.getBoundingClientRect();return b.top>=offsetTop+4&&b.bottom<=offsetTop+height-4&&b.bottom<=r.top+1&&document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)===e},{id:member?'bet-amount':'guest-bet-amount',height,offsetTop},{timeout:3000})}catch{/* The assertion below reports complete geometry if the layout never settles. */}
              const layout=await input.evaluate(e=>{const b=e.getBoundingClientRect(),note=document.querySelector('[data-amount-error]').getBoundingClientRect();return {active:document.activeElement?.id,input:b.toJSON(),note:note.toJSON(),app:document.documentElement.style.getPropertyValue('--app-viewport-height'),hit:document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)?.id,parents:(()=>{const rows=[];for(let p=e.parentElement;p;p=p.parentElement)if(/(auto|scroll|hidden)/.test(getComputedStyle(p).overflowY))rows.push({tag:p.tagName,cls:p.className,box:p.getBoundingClientRect().toJSON(),scroll:p.scrollTop,max:p.scrollHeight-p.clientHeight});return rows})()}});
              assert(layout.input.y>=offsetTop+4&&layout.input.bottom<=offsetTop+height-4&&layout.hit===(member?'bet-amount':'guest-bet-amount')&&layout.input.bottom<=layout.note.y+1,JSON.stringify({height,offsetTop,value,layout}));assert.equal(await input.inputValue(),value);
            }
            await p.screenshot({path:`testing-results/keyboard-amount-${language}-${member?'member':'guest'}.png`});assert.deepEqual(errors,[]);console.log(`PASS ${language} ${member?'member':'guest'}: typed amount stays visible and reachable with overlay keyboard and viewport panning; inline warnings never overlap input`);continue;
          }
          const coverLayout = async state => {
            const cover = p.locator(`[data-player-cover][data-live-loading-state=${state}]`);
            await cover.waitFor();
            assert.equal(await p.locator('[data-player-cover]').count(),1,'only one loading cover');
            assert.equal(await cover.locator('p').innerText(),translations[language][state==='checking'?'player_live_checking':`player_${state}`]);
            assert.equal(await cover.locator('button,a').count(),0,'loading never requires a Start button or shows the legacy YouTube fallback');
            assert.equal(await p.locator('[data-live-notice], [data-live-badges]').count(),0,'no stale paused notice or LIVE badge during loading');
            for(const [width,height] of [[320,568],[360,740],[390,844],[430,932],[768,1024],[844,390],[390,420],[1440,900]]){
              await p.setViewportSize({width,height});
              await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
              await p.evaluate(()=>document.fonts.ready);
              await p.waitForFunction(state=>{
                const cover=document.querySelector(`[data-player-cover][data-live-loading-state=${state}]`),body=document.querySelector('[data-live-body]');
                if(!cover||!body)return false;
                const c=cover.getBoundingClientRect(),b=body.getBoundingClientRect();
                return Math.abs(c.width-b.width)<=2&&Math.abs(c.height-b.height)<=2;
              },state);
              const metrics=await cover.evaluate(e=>{const p=e.querySelector('p'),s=getComputedStyle(p);return {text:p.textContent,bg:getComputedStyle(e).backgroundColor,scrollHeight:e.scrollHeight,height:e.clientHeight,scrollWidth:p.scrollWidth,width:p.clientWidth,textHeight:p.getBoundingClientRect().height,lineHeight:parseFloat(s.lineHeight)}});
              assert(metrics.bg==='rgb(9, 9, 11)'&&metrics.scrollHeight<=metrics.height+1&&metrics.scrollWidth<=metrics.width+1&&metrics.textHeight<=metrics.lineHeight+1,`opaque complete ${state} line fits ${width}x${height}: ${JSON.stringify(metrics)}`);
              if(width===390&&height===844)await cover.screenshot({path:`testing-results/live-loading-${state}-${language}-${member?'member':'guest'}.png`});
              const {box,body}=await cover.evaluate(e=>{const c=e.getBoundingClientRect(),b=document.querySelector('[data-live-body]').getBoundingClientRect();return {box:{width:c.width,height:c.height},body:{width:b.width,height:b.height}}});
              assert(Math.abs(box.width-body.width)<=2&&Math.abs(box.height-body.height)<=2,`cover fills Live body (${state}, ${width}x${height}): ${JSON.stringify({box,body})}`);
            }
          };
          const childFor = async () => (await p.locator('[data-live-player]').elementHandle()).contentFrame();
          const control = async value => (await childFor()).evaluate(value=>window.controlForTest(value),value);
          if(process.env.LIVE_TRANSITIONS_SCENARIO==='outcome'){
            // Results are independent of YouTube playback. Keep this scenario
            // focused on settled bets instead of the retired loading-cover UI.
            holdPlayback=false;releaseSettings();await p.locator('[data-game-lobby]').waitFor();
            for(let i=0;i<100&&!sockets.length;i++)await p.waitForTimeout(20);
            assert(sockets.length,'the fixture has a player event connection');
          }else{
          await coverLayout('connecting');
          assert.equal(await p.locator('[data-live-player], [data-live-error]').count(),0,'pending settings cannot mount an old example video or show a false error');
          releaseSettings();
          await p.locator('[data-player-phase=connecting]').waitFor();
          await coverLayout('connecting');
          const stale = await childFor();
          await stale.evaluate(()=>{window.staleForTest(0);window.staleForTest(1)});
          await p.waitForTimeout(400);
          assert.equal(await p.locator('[data-player-phase=connecting]').count(),1,'mismatched video metadata cannot reveal an old video or replace loading with an old ended message');
          holdPlayback=false;
          await control({allowPlay:true,state:1});
          await p.locator('[data-player-phase=playing]').waitFor();
          await control({allowPlay:false,state:3});
          await coverLayout('buffering');
          await control({allowPlay:true,state:1});
          await p.locator('[data-player-phase=playing]').waitFor();
          if(member)await p.locator('[data-activity-toggle]').click();
          holdPlayback=true;
          await p.getByRole('button',{name:translations[language].refresh_video,exact:true}).click();
          await p.locator('[data-player-phase=connecting]').waitFor();
          await coverLayout('connecting');
          holdPlayback=false;
          await control({allowPlay:true,state:1});
          await p.locator('[data-player-phase=playing]').waitFor();
          holdPlayback=true;
          settings.video='https://www.youtube.com/embed/UXPLAYER02B';
          for(const ws of sockets)ws.send(JSON.stringify({type:'stream_changed',video:settings.video}));
          await p.locator('iframe[src*="UXPLAYER02B"]').waitFor();
          await coverLayout('connecting');
          holdPlayback=false;
          await control({allowPlay:true,state:1});
          await p.locator('[data-player-phase=playing]').waitFor();
          console.log(`PASS ${language} ${member ? 'member' : 'guest'}: slow settings, no cached/example stream, initial connection, buffering, refresh, new stream and stale video messages; one opaque full-width loading cover at eight sizes`);
          }
          const checkPaints=async()=>assert.deepEqual(await p.evaluate(()=>window.livePaintIssues),[],'no legacy loading/ended text or stale LIVE badge is painted');
          await checkPaints();
          if(!['status','actions'].includes(process.env.LIVE_TRANSITIONS_SCENARIO))await p.clock.install();
          const advance = async ms => { await p.clock.runFor(ms); await p.clock.resume(); await p.waitForTimeout(30); };
          const send = event => { for (const ws of sockets) ws.send(JSON.stringify(event)); };
          const update = () => send({ type: 'drawing_update', data: drawing });
          const cancel = (withResults = true) => {
            const results = withResults ? ['refund', 'refund', 'refund'] : [];
            Object.assign(drawing, { status: 'closed', cancel_reason: 'manual', ...(withResults ? { resultOne: 'refund', resultTwo: 'refund', resultThree: 'refund' } : {}), betting_state: { type: 'cancelled_refund', can_bet: false, results } });
            update();
          };
          const shown = '[data-result-tone=refund], [data-live-presentation=refund]';
          const hidden = async label => assert.equal(await p.locator(shown).count(), 0, label);
          const pausedAfterCancellation = async label => {
            await hidden(label);
            await p.locator('[data-game-paused]').waitFor();
            assert.equal(await p.getByRole('heading',{name:translations[language].pause_title,exact:true}).count(),1,label);
            const action=p.locator('[data-place-bet]');
            assert.equal(await action.getAttribute('data-bet-state'),'paused','the action describes current betting availability, not the cancelled round');
            assert.equal(await action.innerText(),translations[language].system_paused);
            assert.equal(await action.isDisabled(),true,'waiting for staff cannot enable a bet');
            const liveAvailable=settings.video_status==='resume'&&!!settings.video&&liveDisplay.mode==='youtube'&&!liveDisplay.live_ended;
            assert.equal(await p.locator('[data-live-player][data-live-covered="true"]').count(),liveAvailable?1:0,liveAvailable?'the connected Live stays covered while staff have not started another round':'an official video pause/stop removes the live iframe');
            assert(await p.locator('[data-live-background]').evaluate(e=>e.inert&&e.getAttribute('aria-hidden')==='true'),'waiting players cannot interact with the covered live area');
          };
          const next = async () => { drawing = fresh(); update(); await p.locator('[data-player-phase=playing]').waitFor(); assert.equal(await p.locator('[data-game-paused]').count(),0,'staff starting a new round clears the waiting screen'); };

          if(['sync','tiltedsync'].includes(process.env.LIVE_TRANSITIONS_SCENARIO)){
            await p.evaluate(()=>window.__sameLiveFrame=document.querySelector('[data-live-player]'));
            await control({position:970,state:1});
            const child=await childFor();await child.waitForFunction(()=>window.commands.some(c=>c.func==='seekTo'&&c.args[0]===999&&c.args[1]===true));
            assert.equal(await child.evaluate(()=>window.commands.filter(c=>c.func==='seekTo').length),1,'playing telemetry catches up once');
            Object.assign(drawing,{status:'closed',draw_started_at:new Date().toISOString(),result_publish_at:new Date(Date.now()+10000).toISOString(),betting_state:{type:'betting_closed',can_bet:false,results:[]}});
            update();await advance(9900);
            assert.equal(await p.locator('[data-round-results]').count(),0,'private queued result never covers the draw');
            assert.equal(await p.locator('[data-player-phase=playing]').count(),1,'Live continues during publication margin');
            if(process.env.LIVE_TRANSITIONS_SCENARIO==='tiltedsync'){
              assert.equal(await p.locator('[data-tilted-replay],[data-result-tone=refund]').count(),0,'no tilted notice or replay before the viewing margin');
              Object.assign(drawing,{result_publish_at:null,cancel_reason:'an_sao',resultOne:'refund',resultTwo:'refund',resultThree:'refund',betting_state:{type:'cancelled_refund',can_bet:false,results:['refund','refund','refund']},tilted_video:process.env.LIVE_TILTED_READY==='1'?{status:'showing',url:'/api/drawing/replay-media/'+'a'.repeat(64)+'.mp4',duration_ms:2000,published_at:new Date().toISOString(),show_until_at:new Date(Date.now()+5000).toISOString()}:{status:'waiting',url:null,duration_ms:null,published_at:null,show_until_at:null}});
              update();await p.locator('[data-tilted-replay]').waitFor();
              if(process.env.LIVE_TILTED_READY==='1'){
                const video=p.locator('[data-tilted-video]');await video.waitFor();
                await video.evaluate(v=>v.play());
                assert(await video.evaluate(v=>v.readyState>=2&&!v.paused&&v.autoplay&&v.muted),'an early upload plays immediately when the viewer margin publishes');
                assert.equal(await p.locator('[data-replay-waiting]').count(),0,'no additional waiting screen for a saved clip');
              }else assert.equal(await p.locator('[data-refund-title]').innerText(),translations[language].an_sao_cancel_title);
              assert.deepEqual(errors,[]);console.log(`PASS ${language} ${member?'member':'guest'}: Live remains visible for the ten-second tilted margin, then ${process.env.LIVE_TILTED_READY==='1'?'the saved evidence plays immediately':'refund/replay-waiting appears'}`);continue;
            }
            Object.assign(drawing,{result_publish_at:null,resultOne:'ကျား',resultTwo:'ဆင်',resultThree:'ငါး',betting_state:{type:'results_announced',can_bet:false,results:['ကျား','ဆင်','ငါး']}});
            update();await p.locator('[data-round-results]').waitFor();await p.clock.runFor(120);
            const resultBox=await p.locator('[data-round-results]').boundingBox();
            assert(resultBox.y>=-1&&resultBox.y+resultBox.height<=p.viewportSize().height+1,'the result fits the visible member/guest viewport');
            await advance(10100);
            assert.equal(await p.locator('[data-round-results]').count(),0);
            assert.equal(await p.evaluate(()=>window.__sameLiveFrame===document.querySelector('[data-live-player]')),true,'result overlay never reconnects/remounts the playing Live');
            await p.locator('[data-player-phase=playing]').waitFor();assert.deepEqual(errors,[]);
            console.log(`PASS ${language} ${member?'member':'guest'}: catch-up, uninterrupted Live through queued result, full result window, same iframe afterward`);continue;
          }

          const checkNoticeLayout = async scenario => {
            const indicator=p.locator('[data-live-interruption-notice] [data-live-waiting-indicator]');
            assert.equal(await indicator.locator('span').count(),3,'waiting uses three dots');
            assert.equal(await p.locator('[data-live-interruption-notice] svg').count(),0,'the pause icon is removed');
            assert.equal(await indicator.getAttribute('aria-hidden'),'true','decorative motion is not announced repeatedly');
            assert(await indicator.evaluate(e=>e.getAnimations({subtree:true}).length===0),'reduced motion keeps waiting dots still');
            await p.emulateMedia({reducedMotion:'no-preference'});
            await p.waitForFunction(()=>document.querySelector('[data-live-waiting-indicator]')?.getAnimations({subtree:true}).filter(a=>a.playState==='running').length===3);
            assert.equal(await p.locator('.live-waiting-heading').evaluate(e=>e.getAnimations().filter(a=>a.playState==='running').length),1,'heading gently pulses');
            const delays=await indicator.locator('span').evaluateAll(nodes=>nodes.map(e=>getComputedStyle(e).animationDelay));
            assert.equal(new Set(delays).size,3,'dots move in sequence');
            await p.emulateMedia({reducedMotion:'reduce'});
            for (const [width,height] of [[320,568],[360,740],[390,844],[430,932],[768,1024],[844,390],[390,420],[1440,900]]) {
              await p.setViewportSize({width,height});
              await p.evaluate(() => new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
              await p.evaluate(() => document.fonts.ready);
              // Mocked rAF can run before the browser has painted resized container units.
              await p.waitForTimeout(150);
              await p.waitForFunction(()=>{
                const cover=document.querySelector('[data-live-interruption-notice]');
                if(!cover)return false;
                return cover.scrollHeight<=cover.clientHeight+1&&[...cover.querySelectorAll('[data-live-message-line]')].every(e=>{
                  const s=getComputedStyle(e);
                  return e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().height<=parseFloat(s.lineHeight)+1;
                });
              });
              const lines = await p.locator('[data-live-interruption-notice] [data-live-message-line]').evaluateAll(nodes => nodes.map(e => {const r=e.getBoundingClientRect(),s=getComputedStyle(e);return{text:e.textContent,width:r.width,height:r.height,lineHeight:parseFloat(s.lineHeight),fontSize:parseFloat(s.fontSize),scrollWidth:e.scrollWidth,clientWidth:e.clientWidth,nowrap:s.whiteSpace==='nowrap'}}));
              assert(lines.every(line=>line.nowrap&&line.height<=line.lineHeight+1&&line.scrollWidth<=line.clientWidth+1&&line.fontSize>=11), `complete single lines at ${width}x${height}: `+JSON.stringify(lines));
              assert(await p.locator('[data-live-interruption-notice]').evaluate(e=>e.scrollHeight<=e.clientHeight+1), `notice fits the visible Live height at ${width}x${height}`);
              if(width===390&&height===844)await p.screenshot({path:`testing-results/live-notice-${scenario}-${language}-${member?'member':'guest'}.png`});
              if(width===320&&height===568)await p.screenshot({path:`testing-results/live-notice-small-${scenario}-${language}-${member?'member':'guest'}.png`});
            }
          };

          if(process.env.LIVE_TRANSITIONS_SCENARIO==='status'){
            const sizes=[[320,568],[360,740],[390,844],[430,932],[768,1024],[844,390],[390,420],[1440,900]];
            const toolbarLayout=async(label,minimum=11)=>{
              for(const [width,height]of sizes){
                await p.setViewportSize({width,height});await p.waitForTimeout(180);await p.evaluate(()=>document.fonts.ready);
                await p.waitForFunction(()=>{const line=document.querySelector('[data-live-toolbar-line]'),box=line?.parentElement;return line&&box&&line.scrollWidth<=box.clientWidth+1&&box.scrollWidth<=box.clientWidth+1});
                const metrics=await p.locator('[data-live-toolbar]').evaluate(e=>{
                  const line=e.querySelector('[data-live-toolbar-line]'),status=e.querySelector('[data-live-status]'),caption=e.querySelector('[data-live-caption]'),timer=e.querySelector('[data-live-countdown],[data-draw-wait-time]');
                  const s=getComputedStyle(status),r=line.getBoundingClientRect();
                  return {barHeight:e.getBoundingClientRect().height,font:parseFloat(s.fontSize),timerFont:timer?parseFloat(getComputedStyle(timer).fontSize):null,lineHeight:r.height,maxLine:parseFloat(s.lineHeight)+5,lineWidth:line.scrollWidth,available:line.parentElement.clientWidth,captionWidth:caption.clientWidth,captionScroll:caption.scrollWidth,nowrap:getComputedStyle(line).whiteSpace};
                });
                assert.equal(metrics.barHeight,40,'status bar reserves a stable readable height');
                assert(metrics.font>=minimum&&metrics.nowrap==='nowrap'&&metrics.lineHeight<=metrics.maxLine&&metrics.lineWidth<=metrics.available+1&&metrics.captionScroll<=metrics.captionWidth+1,`${label} one complete readable line at ${width}x${height}: ${JSON.stringify(metrics)}`);
                if(metrics.timerFont!==null)assert(metrics.timerFont>=minimum*1.1,'time is more prominent than status text');
                if(width===390&&height===844)await p.locator('[data-live-toolbar]').screenshot({path:`testing-results/round-status-${label}-${language}-${member?'member':'guest'}.png`});
              }
            };
            await toolbarLayout('betting');
            Object.assign(drawing,{status:'closed',betting_state:{type:'betting_closed_no_results',can_bet:false,results:[]}});update();
            for(const phase of ['waiting','drawing','delayed']){
              send({type:'draw_wait',drawing_id:drawing.id,phase,elapsed_sec:phase==='delayed'?6059:125});
              await p.locator('[data-draw-wait-time]').waitFor();
              await toolbarLayout(phase);
            }
            drawingId=12345677;drawing=fresh();update();
            await toolbarLayout('long-round',9);
            Object.assign(drawing,{status:'closed',betting_state:{type:'betting_closed_no_results',can_bet:false,results:[]}});update();
            send({type:'draw_wait',drawing_id:drawing.id,phase:'delayed',elapsed_sec:6059});
            await toolbarLayout('long-round-delayed',9);
            for(const reason of ['manual','an_sao','timeout']){
              await next();
              Object.assign(drawing,{status:'closed',cancel_reason:reason,resultOne:'refund',resultTwo:'refund',resultThree:'refund',betting_state:{type:'cancelled_refund',can_bet:false,results:['refund','refund','refund']}});update();
              const card=p.locator('[data-result-tone=refund] [data-refund-notice]');await card.waitFor();
              assert.equal(await card.locator('[data-refund-title]').innerText(),translations[language][reason==='timeout'?'auto_cancel_title':reason==='an_sao'?'an_sao_cancel_title':'manual_cancel_title']);
              assert.equal(await card.locator('[data-refund-body]').innerText(),translations[language].cancel_refund_body);
              assert(!(await card.innerText()).includes('⚠'),'no warning emoji duplicated with the cancellation mark');
              assert.equal(await card.locator('[data-refund-reason]').count(),reason==='timeout'?1:0);
              if(reason==='timeout')assert.equal(await card.locator('[data-refund-reason]').innerText(),translations[language].auto_cancel_reason);
              for(const [width,height]of sizes){
                await p.setViewportSize({width,height});await p.waitForTimeout(150);
                const geometry=await card.evaluate(e=>{const c=e.getBoundingClientRect(),area=e.closest('.round-result-content').getBoundingClientRect();return {height:c.height,area:area.height,width:e.clientWidth,scroll:e.scrollWidth,body:parseFloat(getComputedStyle(e.querySelector('[data-refund-body]')).fontSize)}});
                assert(geometry.scroll<=geometry.width+1&&geometry.height<=geometry.area+1&&geometry.body>=11,`${reason} complete cancellation card at ${width}x${height}: ${JSON.stringify(geometry)}`);
                if(width===390&&height===844)await p.locator('[data-round-results]').screenshot({path:`testing-results/refund-${reason}-${language}-${member?'member':'guest'}.png`});
              }
            }
            await next();
            Object.assign(drawing,{status:'closed',cancel_reason:'timeout',betting_state:{type:'cancelled_refund',can_bet:false,results:[]}});update();
            await p.locator('[data-live-presentation=refund] [data-refund-reason]').waitFor();
            assert.equal(await p.locator('[data-live-presentation=refund] [data-refund-body]').innerText(),translations[language].cancel_refund_body);
            console.log(`PASS ${language} ${member?'member':'guest'}: larger single-line status/time across eight sizes, long round IDs/100-minute wait, manual/tilted/timeout refund cards and separate timeout reason; all APIs/WS mocked`);
          }

          if (process.env.LIVE_TRANSITIONS_SCENARIO==='actions') {
            await p.setViewportSize({width:390,height:844});
            const action=p.locator('[data-place-bet]'),input=p.locator(member?'#bet-amount':'#guest-bet-amount');
            const state=async(name,disabled=true)=>{await p.locator(`[data-place-bet][data-bet-state="${name}"]`).waitFor({state:'attached'});assert.equal(await action.isDisabled(),disabled,name);assert.equal(await action.locator('svg').count(),1,'one decorative state icon');};
            await state('select');
            const animal=p.getByRole('button',{name:language==='my'?'ကျား':'虎',exact:true});
            await animal.click();await state('ready',false);
            await input.fill('');await state('amount');
            for(const amount of ['499','100001','1.5']){await input.fill(amount);await state('invalid');}
            if(member){await input.fill('20000');await state('balance');}
            await input.fill('1000');await state('editing',false);assert((await action.innerText()).includes('1,000'));await input.blur();await state('ready',false);
            for(const name of (language==='my'?['ဆင်','ငါး']:['象','鱼']))await p.getByRole('button',{name,exact:true}).click();
            assert((await action.innerText()).includes('3,000'),'three selections show the actual total');
            for(const [width,height] of [[320,568],[360,740],[390,844],[430,932],[768,1024],[844,390],[390,420],[1440,900]]){
              await p.setViewportSize({width,height});await p.waitForTimeout(100);await assertBetDockPinned(p,language+' '+(member?'member':'guest')+' ready '+width+'x'+height);
              const fit=await action.evaluate(e=>{const b=e.getBoundingClientRect();return {width:b.width,height:b.height,scroll:e.scrollWidth,client:e.clientWidth,parts:[...e.querySelectorAll('.bet-action-label,.bet-action-total')].map(n=>{const r=n.getBoundingClientRect();return {x:r.x-b.x,y:r.y-b.y,width:r.width,height:r.height,scroll:n.scrollWidth,client:n.clientWidth}})}});
              assert(fit.height<=58&&fit.scroll<=fit.client+1,JSON.stringify({width,height,fit}));for(const part of fit.parts)assert(part.x>=0&&part.y>=0&&part.x+part.width<=fit.width+1&&part.y+part.height<=fit.height+1&&part.scroll<=part.client+1,JSON.stringify({width,height,fit}));
            }
            await p.setViewportSize({width:390,height:844});await p.evaluate(()=>{document.getElementById('main-content')?.scrollTo(0,0);window.scrollTo(0,0)});
            const menu=p.locator(`button[aria-controls="${member?'account-navigation':'guest-navigation'}"]`);await menu.click();await p.locator('[data-navigation-menu][aria-hidden=false]').waitFor();assert.equal(await action.isVisible(),false,'menu hides the betting action');
            await p.locator('[data-navigation-menu]').getByRole('button',{name:translations[language].close,exact:true}).click();await p.locator('[data-navigation-menu]').waitFor({state:'detached'});await action.waitFor();
            for(const size of [{width:390,height:844},{width:844,height:390}]){
              await p.setViewportSize(size);await p.getByRole('button',{name:translations[language].fullscreen,exact:true}).click();await p.waitForFunction(()=>!!document.fullscreenElement);
              const exit=p.locator('[data-live-exit-fullscreen]');await exit.waitFor();
              try{await p.waitForFunction(()=>{const e=document.querySelector('[data-live-exit-fullscreen]'),root=document.fullscreenElement;if(!e||!root)return false;const b=e.getBoundingClientRect(),f=root.getBoundingClientRect();return b.width>=44&&b.height>=44&&b.x>=f.x+f.width/2&&b.right<=f.right&&b.y>=f.y&&b.bottom<=f.y+f.height/2&&!!document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)?.closest('[data-live-exit-fullscreen]')},{},{timeout:3000})}catch(error){await p.screenshot({path:'testing-results/fullscreen-exit-diagnostic.png'});console.log('Fullscreen exit geometry',await exit.evaluate(e=>{const b=e.getBoundingClientRect(),f=document.fullscreenElement.getBoundingClientRect();return {exit:b.toJSON(),root:f.toJSON(),hit:document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)?.outerHTML.slice(0,300)}}));throw error}
              assert.equal(await exit.innerText(),translations[language].exit_fullscreen_short);assert.equal(await action.isVisible(),false);
              if(size.width===390)await p.screenshot({path:`testing-results/fullscreen-exit-${language}-${member?'member':'guest'}.png`});
              await exit.click();await p.waitForFunction(()=>!document.fullscreenElement);await exit.waitFor({state:'detached'});await action.waitFor();
            }
            await p.setViewportSize({width:390,height:844});await p.screenshot({path:`testing-results/bet-action-ready-${language}-${member?'member':'guest'}.png`});
            Object.assign(drawing,{status:'closed',betting_state:{type:'betting_closed_no_results',can_bet:false,results:[]}});update();await state('closed');await assertBetDockPinned(p,'betting closed');
            settings.betting_status='close';send({type:'betting_status_changed',betting_status:'close'});await state('paused');await assertBetDockPinned(p,'system paused');
            await p.screenshot({path:`testing-results/bet-action-paused-${language}-${member?'member':'guest'}.png`});
            settings.betting_status='open';send({type:'betting_status_changed',betting_status:'open'});await next();
            console.log(`PASS ${language} ${member?'member':'guest'}: selection, amount editing, validation, balance, three-choice total and round/system closure states; menu hides/restores action, real fullscreen enter/exit in portrait/landscape, pinned controls without scrolling at eight sizes; APIs/WS mocked`);
          }

          if (process.env.LIVE_TRANSITIONS_SCENARIO==='outcome') {
            await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now()+1000)));
            Object.assign(drawing,{status:'closed',resultOne:'ကျား',resultTwo:'ဆင်',resultThree:'ငါး',betting_state:{type:'results_announced',can_bet:false,results:['ကျား','ဆင်','ငါး']}});update();
            const renewResult=async()=>{
              // Each viewport is a new fixture round. Advancing layout frames
              // must not accidentally run past the real ten-second result timer.
              drawing.id=++drawingId;personalFixture.drawing_id=drawing.id;update();
              send({type:'results_with_status',drawing_id:drawing.id,results:drawing.betting_state.results,user:personalFixture});
              await p.locator('.round-result-header>span:first-child').filter({hasText:'#'+drawing.id}).waitFor();
            };
            const settleResult=async()=>{
              // Clock-controlled media timers must not freeze the browser's
              // resize/font layout while checking the settled result screen.
              for(let attempt=0;attempt<8;attempt++){
                await p.clock.runFor(80);await p.waitForTimeout(30);
                const ready=await p.locator('[data-round-results]').evaluate(e=>{
                  const area=e.querySelector('.round-result-content').getBoundingClientRect(),stack=e.querySelector('.round-result-stack'),transform=getComputedStyle(stack).transform,scale=transform==='none'?1:new DOMMatrixReadOnly(transform).a;
                  const rows=[...e.querySelectorAll('[data-personal-outcome],[data-result-animals],[data-winning-bet],[data-losing-bet]')];
                  return rows.every(n=>{const r=n.getBoundingClientRect();return r.y>=area.y-1&&r.bottom<=area.bottom+1})&&[...e.querySelectorAll('.round-winning-money>span,.round-winning-money>strong')].every(n=>parseFloat(getComputedStyle(n).fontSize)*scale>=8);
                });
                if(ready)return;
              }
            };
            const bets=()=>({one_number:[{bet_id:901,animal:'ကျား',amount:500,won:true,win_amount:1000},{bet_id:902,animal:'ကြက်',amount:700,won:false,win_amount:0}],two_number:[{bet_id:903,animal1:'ဆင်',animal2:'ငါး',amount:600,won:true,win_amount:1800},{bet_id:904,animal1:'ကြက်',animal2:'ပုဇွန်',amount:400,won:false,win_amount:0}]});
            for(const [caseId,payout,expected] of [['won',2800,'+600'],['lost',1000,'-1,200'],['all-lost',0,'-2,200'],['even',2800,'0'],['not-played',0,null]]) {
              const outcome=caseId==='all-lost'?'lost':caseId;
              personalFixture={drawing_id:drawing.id,user_id:'1',username:'fixture',balance:10000,has_won:payout>0,total_won:payout,bets:outcome==='not-played'?{one_number:[],two_number:[]}:bets()};
              if(outcome==='lost'){personalFixture.bets.two_number[0].won=false;personalFixture.bets.two_number[0].win_amount=0;}
              if(caseId==='all-lost')for(const bet of [...personalFixture.bets.one_number,...personalFixture.bets.two_number]){bet.won=false;bet.win_amount=0;}
              if(outcome==='even')personalFixture.bets.one_number[1].amount=1300;
              send({type:'results_with_status',drawing_id:drawing.id,results:drawing.betting_state.results,user:personalFixture});
              await p.locator(`[data-personal-outcome="${outcome}"]`).waitFor();
              if(expected!==null){await p.waitForFunction(expected=>document.querySelector('[data-round-net]')?.textContent.startsWith(expected),expected);assert((await p.locator('[data-round-net]').innerText()).startsWith(expected));assert((await p.locator('[data-round-stake]').innerText()).includes(outcome==='even'?'2,800':'2,200'));assert((await p.locator('[data-round-payout]').innerText()).includes(payout.toLocaleString('en-US')));}
              else assert.equal(await p.locator('[data-round-net]').count(),0,'spectators have no loss amount');
              assert.equal(await p.locator('[data-losing-bet]').count(),outcome==='not-played'?0:caseId==='all-lost'?4:outcome==='lost'?3:2);
              if(outcome!=='not-played')assert((await p.locator('[data-losing-bet]').first().innerText()).includes(translations[language].round_bet_lost));
              for(const [width,height] of [[320,568],[360,740],[390,844],[430,932],[768,1024],[844,390],[390,420],[1440,900]]) {
                await renewResult();await p.setViewportSize({width,height});await p.clock.runFor(120);await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(80);await settleResult();
                const geometry=await p.locator('[data-round-results]').evaluate(e=>{const b=e.getBoundingClientRect(),f=e.querySelector('footer').getBoundingClientRect();return {width:b.width,height:f.y-b.y,panelHeight:b.height,footerBottom:f.bottom-b.y,items:[...e.querySelectorAll('[data-personal-outcome],[data-round-net],[data-round-stake],[data-round-payout],[data-result-animals],[data-winning-bet],[data-losing-bet]')].map(n=>{const r=n.getBoundingClientRect();return {x:r.x-b.x,y:r.y-b.y,width:r.width,height:r.height,text:n.textContent}})}});
                assert(geometry.footerBottom<=geometry.panelHeight+1,JSON.stringify({reason:'countdown remains inside result panel',width,height,geometry}));
                for(const item of geometry.items)assert(item.x>=-1&&item.y>=-1&&item.x+item.width<=geometry.width+1&&item.y+item.height<=geometry.height+1,JSON.stringify({outcome,width,height,geometry,item}));
                assert(!/[၀-၉]/.test(await p.locator('[data-round-results]').innerText()),'result numbers stay English');
                if(width===390&&height===844)await p.locator('[data-round-results]').screenshot({path:`testing-results/result-${caseId}-${language}.png`});
              }
            }
            const geometry=[];
            const compact=async(label)=>{
              for(const [width,height]of [[320,568],[360,640],[390,844],[430,932],[768,1024],[844,390],[390,420],[1440,900]]){
                await renewResult();await p.setViewportSize({width,height});await p.clock.runFor(120);await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(80);await p.clock.runFor(80);await settleResult();
                const layout=await p.locator('[data-round-results]').evaluate(e=>{
                  const panel=e.getBoundingClientRect(),area=e.querySelector('.round-result-content').getBoundingClientRect(),stack=e.querySelector('.round-result-stack'),scale=Number(stack.style.getPropertyValue('--result-fit')||1);
                  return {panel:panel.toJSON(),area:area.toJSON(),scale,transform:getComputedStyle(stack).transform,overflow:getComputedStyle(e.querySelector('.round-result-content')).overflowY,detailSizes:[...e.querySelectorAll('.round-winning-money>span,.round-winning-money>strong')].map(n=>parseFloat(getComputedStyle(n).fontSize)*scale),netSize:parseFloat(getComputedStyle(e.querySelector('[data-round-net]')).fontSize)*scale,rows:[...e.querySelectorAll('[data-personal-outcome],[data-round-net],[data-round-stake],[data-round-payout],[data-result-animals],[data-winning-bet],[data-losing-bet]')].map(n=>({isBet:n.hasAttribute('data-winning-bet')||n.hasAttribute('data-losing-bet'),box:n.getBoundingClientRect().toJSON(),font:parseFloat(getComputedStyle(n).fontSize)*scale}))};
                });
                assert(layout.panel.y>=-1&&layout.panel.bottom<=height+1,JSON.stringify({label,width,height,layout}));
                assert.equal(layout.overflow,'hidden');assert(layout.detailSizes.every(size=>size>=8),JSON.stringify({label,width,height,layout}));assert(layout.netSize>=12,JSON.stringify({label,width,height,layout}));
                for(const row of layout.rows)assert(row.box.y>=layout.area.y-1&&row.box.bottom<=layout.area.bottom+1&&row.box.x>=layout.panel.x-1&&row.box.right<=layout.panel.right+1,JSON.stringify({label,width,height,layout,row}));
                for(const row of layout.rows.filter(x=>x.isBet))assert(row.font>=8,JSON.stringify({label,width,height,layout,row}));
                geometry.push({label,width,height,...layout});
                if((width===320&&height===568)||(width===390&&height===844))await p.screenshot({path:`testing-results/result-compact-${label}-${width}-${language}.png`});
              }
            };
            personalFixture={drawing_id:drawing.id,user_id:'1',has_won:true,total_won:19800,bets:{one_number:['ကျား','ဆင်','ငါး'].map((animal,i)=>({bet_id:100+i,animal,amount:500+i*100,won:true,win_amount:(500+i*100)*2})),two_number:[['ကျား','ဆင်'],['ကျား','ငါး'],['ဆင်','ငါး']].map(([animal1,animal2],i)=>({bet_id:200+i,animal1,animal2,amount:800+i*100,won:true,win_amount:(800+i*100)*6}))}};
            send({type:'results_with_status',drawing_id:drawing.id,results:drawing.betting_state.results,user:personalFixture});await p.locator('[data-personal-outcome=won]').waitFor();assert.equal(await p.locator('[data-winning-bet]').count(),6);await compact('six-choices');
            const animals=['ကျား','ဆင်','ငါး','လိပ်','ကြက်','ပုဇွန်'];
            const one=animals.map((animal,i)=>({bet_id:300+i,animal,amount:500,won:i<3,win_amount:i<3?1000:0})),two=[];
            for(let i=0;i<animals.length;i++)for(let j=i+1;j<animals.length;j++){const won=i<3&&j<3;two.push({bet_id:400+two.length,animal1:animals[i],animal2:animals[j],amount:500,won,win_amount:won?3000:0});}
            personalFixture={drawing_id:drawing.id,user_id:'1',has_won:true,total_won:12000,bets:{one_number:one,two_number:two}};
            send({type:'results_with_status',drawing_id:drawing.id,results:drawing.betting_state.results,user:personalFixture});await p.locator('[data-result-density=compact]').waitFor();assert.equal(await p.locator('[data-winning-bet]').count(),6);assert.equal(await p.locator('[data-losing-bet]').count(),15);await compact('all-21-choices');

            personalFixture={drawing_id:drawing.id,user_id:'1',has_won:true,total_won:16*1999999999.5,bets:{one_number:Array.from({length:16},(_,i)=>({bet_id:300+i,animal:'ကျား',amount:999999999.75,won:true,win_amount:1999999999.5})),two_number:[]}};
            send({type:'results_with_status',drawing_id:drawing.id,results:drawing.betting_state.results,user:personalFixture});await p.locator('[data-winning-count="16"]').waitFor();assert.equal(await p.locator('[data-winning-bet]').count(),1);
            assert((await p.locator('[data-round-stake]').innerText()).includes('15,999,999,996'));assert((await p.locator('[data-winning-bet]').innerText()).includes('31,999,999,992'));await compact('repeated');
            fs.writeFileSync(`testing-results/result-compact-geometry-${language}.json`,JSON.stringify(geometry,null,2));
            console.log(`PASS ${language} member: won, partial loss, break-even and spectator outcomes, exact stake/payout/net, all three animals and winning rows visible at eight sizes; APIs/WS mocked`);
            console.log(`PASS ${language} member: six winning choices and repeated large bets fit the visible viewport without scrolling; full totals retained`);
          }

          if (process.env.LIVE_TRANSITIONS_SCENARIO==='replay') {
            Object.assign(drawing,{status:'closed',cancel_reason:'an_sao',game_paused:true,resultOne:'refund',resultTwo:'refund',resultThree:'refund',betting_state:{type:'cancelled_refund',can_bet:false,results:['refund','refund','refund']},tilted_video:{status:'waiting',url:null,duration_ms:null,published_at:null,show_until_at:null}});
            update();
            const replay=p.locator('[data-tilted-replay]');await replay.waitFor();
            assert.equal(await replay.locator('[data-refund-title]').innerText(),translations[language].an_sao_cancel_title);
            assert.equal(await replay.locator('[data-refund-body]').innerText(),translations[language].cancel_refund_body);
            assert.equal(await replay.locator('.tilted-dice-mark svg').count(),2);
            assert.equal(await p.locator('[data-live-player][data-live-covered="true"]').count(),1,'same YouTube player remains covered and connected during replay');
            assert.equal(await p.locator('[data-bet-dock]:visible').count(),0,'disabled betting dock cannot cover the replay');
            await p.emulateMedia({reducedMotion:'no-preference'});
            assert.equal(await replay.locator('[data-replay-waiting-dots]').evaluate(e=>e.getAnimations({subtree:true}).filter(a=>a.playState==='running').length),3);
            await p.emulateMedia({reducedMotion:'reduce'});
            assert.deepEqual(await replay.evaluate(e=>e.getAnimations({subtree:true}).filter(a=>a.playState==='running').map(a=>a.animationName)),[]);
            for(const [width,height] of [[320,568],[360,740],[390,844],[430,932],[768,1024],[844,390],[390,420],[1440,900]]) {
              await p.setViewportSize({width,height});await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(80);
              const layout=await replay.evaluate(e=>{const b=e.getBoundingClientRect(),box=e.querySelector('[data-replay-waiting]');return {width:b.width,height:b.height,scroll:box.scrollHeight,client:box.clientHeight,items:[...e.querySelectorAll('[data-refund-title],[data-refund-body],.tilted-replay-progress,.tilted-replay-note')].map(n=>{const r=n.getBoundingClientRect();return {text:n.textContent,x:r.x-b.x,y:r.y-b.y,width:r.width,height:r.height,scroll:n.scrollWidth,client:n.clientWidth}})}});
              assert(layout.scroll<=layout.client+1,JSON.stringify({reason:'complete waiting card without scrolling',width,height,layout}));
              for(const item of layout.items)assert(item.x>=-1&&item.y>=-1&&item.x+item.width<=layout.width+1&&item.y+item.height<=layout.height+1&&item.scroll<=item.client+1,JSON.stringify({width,height,item,layout}));
              if(width===390&&height===844)await replay.screenshot({path:`testing-results/tilted-waiting-${language}-${member?'member':'guest'}.png`});
            }
            await advance(11000);assert.equal(await replay.getAttribute('data-replay-phase'),'waiting','replay waiting persists beyond the cancellation notice');
            const mediaUrl='/api/drawing/replay-media/'+'a'.repeat(64)+'.mp4';
            drawing.tilted_video={status:'showing',url:mediaUrl,duration_ms:120000,published_at:new Date().toISOString(),show_until_at:new Date(Date.now()+120000).toISOString()};update();
            const video=replay.locator('[data-tilted-video]');await video.waitFor();
            await video.evaluate(v=>{if(v.readyState>=1)return;return new Promise((resolve,reject)=>{v.addEventListener('loadedmetadata',resolve,{once:true});v.addEventListener('error',()=>reject(Error('fixture clip failed')),{once:true})})});
            assert(await video.evaluate(v=>v.controls&&v.muted&&v.playsInline));
            assert((await video.getAttribute('src')).endsWith(mediaUrl));
            for(const size of [{width:320,height:568},{width:390,height:844},{width:844,height:390},{width:390,height:420},{width:1440,height:900}]){await p.setViewportSize(size);await p.waitForTimeout(80);assert(await video.evaluate(v=>{const b=v.getBoundingClientRect(),p=v.closest('[data-tilted-replay]').getBoundingClientRect();return b.height>=40&&b.y>=p.y&&b.bottom<=p.bottom&&b.width<=p.width}),'video fits the available replay pane');}
            await p.setViewportSize({width:390,height:844});await replay.screenshot({path:`testing-results/tilted-video-${language}-${member?'member':'guest'}.png`});
            await video.evaluate(v=>v.dispatchEvent(new Event('error')));
            const retry=replay.getByRole('button',{name:translations[language].retry,exact:true});await retry.waitFor();assert((await retry.boundingBox()).height>=44);await retry.click();await video.waitFor();
            await next();assert.equal(await replay.count(),0,'staff starting a new round removes the replay');
            console.log(`PASS ${language} ${member?'member':'guest'}: tilted refund confirmation, readable waiting card at eight sizes, motion preferences, actual clip playback controls, media retry and next-round transition; APIs/WS mocked`);
          }

          if (!['nonlive','status','replay','outcome','actions'].includes(process.env.LIVE_TRANSITIONS_SCENARIO)) {
            cancel();
            await p.locator('[data-result-tone=refund]').waitFor();
            assert.equal((await p.locator('.round-result-footer > span').innerText()).replace(/\d+/g,'{seconds}'),translations[language].round_refund_countdown,'refund countdown closes the notice rather than promising Live resumes');
            await advance(9000);
            assert.equal(await p.locator('[data-result-tone=refund]').count(), 1, 'notice remains during its ten-second window');
            await advance(1100);
            await pausedAfterCancellation('refund finishes at ten seconds, then the game waits for staff');
            update(); await advance(2000);
            await pausedAfterCancellation('duplicate cancellation payload keeps the waiting screen');
            await p.clock.fastForward(30000); await p.clock.resume(); await p.waitForTimeout(30);
            await pausedAfterCancellation('waiting persists while staff have not started the next round');

            await next(); cancel(false);
            await p.locator('[data-live-presentation=refund]').waitFor();
            await advance(3000); cancel();
            await p.locator('[data-result-tone=refund]').waitFor();
            assert((await p.locator('.round-result-footer').innerText()).match(/[67]/), 'late refund payload uses the remaining time, not a fresh ten seconds');
            await advance(7100);
            await pausedAfterCancellation('status and delayed result share ten seconds before waiting');

            await next(); cancel(false);
            await p.locator('[data-live-presentation=refund]').waitFor();
            await advance(10100); await pausedAfterCancellation('status-only cancellation expires into the waiting screen');
            cancel(); await advance(500);
            await pausedAfterCancellation('late results cannot replay or remove the waiting screen');
            drawing = fresh(); cancel(false);
            await p.locator('[data-live-presentation=refund]').waitFor();
            await advance(10100); await pausedAfterCancellation('another cancelled round gets its own notice, then waits');
            await next();
            // Use the real server projection: timeout both refunds and pauses
            // Live before broadcasting the current drawing.
            Object.assign(drawing,{status:'closed',operation:'long_refund',cancel_reason:'timeout',game_paused:true,resultOne:'refund',resultTwo:'refund',resultThree:'refund'});
            drawing.betting_state=getBettingState(drawing.status,drawing.resultOne,drawing.resultTwo,drawing.resultThree,drawing.operation);
            settings.video_status='pause';settings.betting_status='close';
            send({type:'video_status',status:'pause'});
            update();send({type:'drawing_cancelled',drawing_id:drawing.id,reason:'timeout',game_paused:true,results:['refund','refund','refund']});
            await p.locator('[data-result-tone=refund]').waitFor();
            assert.equal(await p.locator('[data-refund-title]').innerText(),translations[language].auto_cancel_title);
            assert.equal(await p.locator('[data-refund-reason]').innerText(),translations[language].auto_cancel_reason);
            assert.equal(await p.locator('[data-game-paused]').count(),0,'timeout shows cancellation before the paused waiting screen');
            await advance(9000);
            assert.equal(await p.locator('[data-result-tone=refund]').count(),1,'timeout cancellation remains visible for its full window');
            await advance(1100);
            await pausedAfterCancellation('timeout refund finishes at ten seconds, then waits for staff');
            update();await advance(2000);
            await pausedAfterCancellation('repeated timeout payload cannot replay the notice');
            settings.video_status='resume';settings.betting_status='open';send({type:'video_status',status:'resume'});

            await next(); drawing.game_paused=true; cancel(false);
            await p.locator('[data-live-presentation=refund]').waitFor();
            assert.equal(await p.locator('[data-game-paused]').count(),0,'an explicit pause cannot hide the cancellation notice early');
            await advance(10100);
            await pausedAfterCancellation('explicit pause follows the full cancellation window');
            drawing.game_paused=false;
            drawing.betting_state={type:'game_paused',can_bet:false,results:[]};
            update(); await advance(500);
            await pausedAfterCancellation('the explicit paused status works even without the optional flag');

            await next(); cancel();
            await p.locator('[data-result-tone=refund]').waitFor();
            await advance(2000); await next();
            await hidden('starting the next round early clears the old cancellation');
            await advance(11000);
            assert.equal(await p.locator('[data-game-paused]').count(),0,'old cancellation timers cannot pause a new active round');

            await next();
            Object.assign(drawing,{status:'closed',resultOne:'ကျား',resultTwo:'ဆင်',resultThree:'ငါး',betting_state:{type:'results_announced',can_bet:false,results:['ကျား','ဆင်','ငါး']}});
            update(); await p.locator('[data-round-results]').waitFor();
            await advance(10100);
            assert.equal(await p.locator('[data-game-paused]').count(),0,'ordinary results retain their existing behavior');
            await p.locator('[data-player-phase=playing]').waitFor();
            assert.equal(await p.locator('[data-player-phase=playing]').count(),1,'ordinary results can reconnect Live after their existing display window');
            console.log(`PASS ${language} ${member ? 'member' : 'guest'}: ten-second cancellation → waiting until staff start; real server timeout projection with paused Live, delayed/duplicate/late results, explicit pause, early staff restart, next-round isolation and ordinary results`);

          }

          if (!['cancel','status','replay','outcome','actions'].includes(process.env.LIVE_TRANSITIONS_SCENARIO)) {
            await next();
            const child = await (await p.locator('[data-live-player]').elementHandle()).contentFrame();
            await child.evaluate(() => window.notLiveForTest());
            const checking = p.locator('[data-player-cover]');
            await checking.waitFor();
            assert.equal(await checking.locator('p').count(), 1, 'checking shows one meaningful loading message');
            assert.equal(await checking.locator('[data-live-loading-message]').innerText(), translations[language].player_live_checking);
            assert.equal(await checking.locator('[data-live-loading-message]').evaluate(e => getComputedStyle(e).whiteSpace), 'nowrap');
            assert.equal(await p.locator('[data-live-badges]').count(), 0, 'old LIVE label is removed before the checking frame is painted');
            assert.equal(await checking.evaluate(e => getComputedStyle(e).backgroundColor), 'rgb(9, 9, 11)');
            await p.screenshot({path:`testing-results/live-checking-${language}-${member?'member':'guest'}.png`});
            await advance(3200);
            await p.locator('[data-live-auto-stopped=not_live]').waitFor();
            assert.equal(await p.locator('[data-live-auto-stopped]').count(), 1);
            assert.equal(await p.locator('[data-player-cover]').count(), 0);
            assert.equal(await p.locator('[data-live-player]').count(), 0);
            assert.deepEqual(await p.locator('[data-live-auto-stopped] [data-live-message-line]').allTextContents(), [translations[language].player_not_live_stopped,...translations[language].player_live_restore_help.split('\n')]);
            await checkNoticeLayout('player');
            console.log(`PASS ${language} ${member ? 'member' : 'guest'}: one meaningful loading message, three complete notice lines at eight sizes, no stale LIVE badge`);
            for (const scenario of ['server-pause', 'server-ended']) {
              settings.video_status = scenario === 'server-pause' ? 'pause' : 'resume';
              liveDisplay = {mode:'youtube',live_ended:scenario === 'server-ended',live_ended_text:legacyStoppedText};
              await checkPaints();
              await p.reload({waitUntil:'domcontentloaded'});
              const notice = p.locator('[data-live-notice][data-live-interruption-notice]');
              await notice.waitFor();
              assert.deepEqual(await notice.locator('[data-live-message-line]').allTextContents(), [translations[language].player_not_live_stopped,...translations[language].player_live_restore_help.split('\n')]);
              assert(!(await notice.innerText()).includes('📡'), 'legacy server text is not rendered');
              assert.equal(await p.locator('[data-live-player], [data-player-cover]').count(), 0, 'server pause has no underlying iframe or competing loading cover');
              await checkNoticeLayout(scenario);
              console.log(`PASS ${language} ${member ? 'member' : 'guest'}: ${scenario} uses approved three-line notice at eight sizes, legacy text absent`);
            }
            liveDisplay = {mode:'youtube',live_ended:false};
            send({type:'live_display_changed',data:liveDisplay});
            await p.locator('[data-player-phase=playing]').waitFor();
            assert.equal(await p.locator('[data-live-notice]').count(), 0, 'resume removes the interruption notice without a button');
            liveDisplay = {...liveDisplay,live_ended:true,live_ended_text:legacyStoppedText};
            send({type:'live_display_changed',data:liveDisplay});
            await p.locator('[data-live-notice][data-live-interruption-notice]').waitFor();
            assert.equal(await p.locator('[data-live-player]').count(), 0, 'live server stop immediately replaces the player');
            console.log(`PASS ${language} ${member ? 'member' : 'guest'}: server resume autoplays and a subsequent server stop shows the shared notice`);
            const announcement = {title:{my:'ဝန်ဆောင်မှု ကြေညာချက်',ch:'服务公告'},message:{my:'စမ်းသပ်ကြေညာချက်\nမကြာမီ ပြန်လာပါမည်။',ch:'测试公告\n稍后恢复。'},reopening_at_mmt:'12:00'};
            liveDisplay = {mode:'custom',live_ended:true,live_ended_text:legacyStoppedText,announcement};
            await checkPaints();
            await p.reload({waitUntil:'domcontentloaded'});
            const custom = p.locator('[data-live-notice]');
            await custom.waitFor();
            assert((await custom.innerText()).includes(announcement.title[language]));
            assert((await custom.innerText()).includes(announcement.message[language]));
            assert((await custom.innerText()).includes('12:00'));
            assert.equal(await p.locator('[data-live-interruption-notice]').count(), 0, 'custom announcement retains its admin-authored content');
            console.log(`PASS ${language} ${member ? 'member' : 'guest'}: custom announcement retains title, message and reopening time`);

          }
          assert.deepEqual(errors, []);
          await checkPaints();
          assert(writes.every(x => x === '/api/user/change-language'), 'all requests are fulfilled locally; no financial/chat action is issued');
        } finally { await c.unrouteAll({ behavior: 'ignoreErrors' }); await c.close(); }
      }
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(String(e.stack||e.message).split('\n').slice(0, 8).join('\n')); process.exitCode = 1; });
