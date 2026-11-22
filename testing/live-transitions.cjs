const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const translations = {my:require('../user/src/locales/my.json'),ch:require('../user/src/locales/ch.json')};
const base = process.env.LIVE_TRANSITIONS_BASE || 'http://127.0.0.1:4201';
const origin = new URL(base).origin;
const local = ['127.0.0.1', 'localhost'].includes(new URL(base).hostname);
assert(local || (process.env.LIVE_TRANSITIONS_HOSTED === '1' && origin === 'https://galonegalone.com'), 'Hosted checks require explicit opt-in and fully mocked API/WS');

(async () => {
  fs.mkdirSync('testing-results', { recursive: true });
  const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'], ...(!local && process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {}) });
  try {
    for (const language of ['my', 'ch'].filter(x => !process.env.LIVE_TRANSITIONS_LANGUAGE || x === process.env.LIVE_TRANSITIONS_LANGUAGE)) {
      for (const member of [true, false].filter(x => !process.env.LIVE_TRANSITIONS_MODE || (x ? 'member' : 'guest') === process.env.LIVE_TRANSITIONS_MODE)) {
        const c = await browser.newContext({ ignoreHTTPSErrors: !local, serviceWorkers: 'block', viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
        try {
          const sockets = [], errors = [], writes = [];
          let drawingId = 91000000;
          const fresh = () => ({ id: ++drawingId, status: 'active', operation: 'continue', resultOne: 'none', resultTwo: 'none', resultThree: 'none', game_paused: false, created_at: new Date().toISOString(), betting_deadline_at: new Date(Date.now() + 300000).toISOString(), betting_state: { type: 'betting_open', can_bet: true, results: [] } });
          let drawing = fresh();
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
            if (p.startsWith('/api/drawing/results-with-status/')) return { drawing_id: drawing.id, user_id: '1', total_won: 0, has_won: false, bets: { one_number: [], two_number: [] } };
            return empty;
          };
          await c.addInitScript(({ origin, language, member }) => { if (location.origin !== origin) return; localStorage.setItem('language', language); if (member) localStorage.setItem('token', 'fixture-only-no-real-account'); }, { origin, language, member });
          await c.routeWebSocket('**/ws/**', ws => { sockets.push(ws); ws.onMessage(() => {}); });
          await c.route('**/*', async r => {
            const req = r.request(), u = new URL(req.url());
            if (u.hostname === 'www.youtube.com') return r.fulfill({ contentType: 'text/html', body: `<body style="margin:0;background:#173326;color:white">Live transition fixture<script>
              let playing=false,notLive=false;
              const emit=x=>parent.postMessage(JSON.stringify(x),'${origin}');
              const info=()=>emit({event:'infoDelivery',info:{playerState:playing?1:-1,videoData:{isLive:!notLive}}});
              addEventListener('message',e=>{let d;try{d=JSON.parse(e.data)}catch{return}
                if(d.event==='listening')emit({event:'onReady'});
                if(d.event==='command'&&d.func==='playVideo'){playing=true;info()}
              });
              setInterval(info,200);window.notLiveForTest=()=>{notLive=true;playing=true;info()};
            </script></body>` });
            if (u.origin !== origin) return r.abort();
            if (u.pathname.startsWith('/api/')) {
              if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method())) writes.push(u.pathname);
              return r.fulfill({ json: !['GET', 'HEAD', 'OPTIONS'].includes(req.method()) ? { ok: true, success: true } : api(u.pathname) });
            }
            return r.continue();
          });
          const p = await c.newPage();
          p.setDefaultTimeout(15000);
          p.on('pageerror', e => errors.push(e.message));
          await p.goto(base + (member ? '/' : '/preview'), { waitUntil: 'domcontentloaded' });
          await p.locator('[data-player-phase=playing]').waitFor();
          await p.clock.install();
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
          const next = async () => { drawing = fresh(); update(); await p.locator('[data-player-phase=playing]').waitFor(); };

          const checkNoticeLayout = async scenario => {
            for (const [width,height] of [[320,568],[360,740],[390,844],[430,932],[768,1024],[844,390],[390,420],[1440,900]]) {
              await p.setViewportSize({width,height});
              await p.evaluate(() => new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
              await p.evaluate(() => document.fonts.ready);
              const lines = await p.locator('[data-live-interruption-notice] [data-live-message-line]').evaluateAll(nodes => nodes.map(e => {const r=e.getBoundingClientRect(),s=getComputedStyle(e);return{text:e.textContent,width:r.width,height:r.height,lineHeight:parseFloat(s.lineHeight),fontSize:parseFloat(s.fontSize),scrollWidth:e.scrollWidth,clientWidth:e.clientWidth,nowrap:s.whiteSpace==='nowrap'}}));
              assert(lines.every(line=>line.nowrap&&line.height<=line.lineHeight+1&&line.scrollWidth<=line.clientWidth+1&&line.fontSize>=11), `complete single lines at ${width}x${height}: `+JSON.stringify(lines));
              assert(await p.locator('[data-live-interruption-notice]').evaluate(e=>e.scrollHeight<=e.clientHeight+1), `notice fits the visible Live height at ${width}x${height}`);
              if(width===390&&height===844)await p.screenshot({path:`testing-results/live-notice-${scenario}-${language}-${member?'member':'guest'}.png`});
              if(width===320&&height===568)await p.screenshot({path:`testing-results/live-notice-small-${scenario}-${language}-${member?'member':'guest'}.png`});
            }
          };

          if (process.env.LIVE_TRANSITIONS_SCENARIO !== 'nonlive') {
            cancel();
            await p.locator('[data-result-tone=refund]').waitFor();
            await advance(9000);
            assert.equal(await p.locator('[data-result-tone=refund]').count(), 1, 'notice remains during its ten-second window');
            await advance(1100);
            await hidden('refund must disappear after ten seconds without another cancellation overlay');
            update(); await advance(2000);
            await hidden('duplicate cancellation payload does not reopen the notice');

            await next(); cancel(false);
            await p.locator('[data-live-presentation=refund]').waitFor();
            await advance(3000); cancel();
            await p.locator('[data-result-tone=refund]').waitFor();
            assert((await p.locator('.round-result-footer').innerText()).match(/[67]/), 'late refund payload uses the remaining time, not a fresh ten seconds');
            await advance(7100);
            await hidden('status and delayed result have one total ten-second window');

            await next(); cancel(false);
            await p.locator('[data-live-presentation=refund]').waitFor();
            await advance(10100); await hidden('status-only cancellation expires');
            cancel(); await advance(500);
            await hidden('result arriving after expiration cannot replay the cancelled round');
            drawing = fresh(); cancel(false);
            await p.locator('[data-live-presentation=refund]').waitFor();
            await advance(10100); await hidden('another round still gets its own ten-second notice');
            console.log(`PASS ${language} ${member ? 'member' : 'guest'}: ten-second cancellation, delayed/duplicate payloads, no replay, next round`);

          }

          if (process.env.LIVE_TRANSITIONS_SCENARIO !== 'cancel') {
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
          assert(writes.every(x => x === '/api/user/change-language'), 'all requests are fulfilled locally; no financial/chat action is issued');
        } finally { await c.unrouteAll({ behavior: 'ignoreErrors' }); await c.close(); }
      }
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(String(e.message).split('\n').slice(0, 5).join('\n')); process.exitCode = 1; });
