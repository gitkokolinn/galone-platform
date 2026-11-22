const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const base = 'http://127.0.0.1:5173';

(async () => {
  fs.mkdirSync('testing-results', { recursive: true });
  const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] });
  const context = await browser.newContext({ serviceWorkers: 'block', bypassCSP: true, viewport: { width: 390, height: 844 } });
  let readyEvent = 'onReady', playOnLoad = false;
  try {
    await context.routeWebSocket('**/ws/**', ws => ws.close());
    // The player document and every API call are local fixtures: no production
    // account, YouTube connection, wallet write or chat action is involved.
    await context.route('**/api/**', r => r.fulfill({ json: {} }));
    await context.route('https://www.youtube.com/embed/**', r => r.fulfill({
      contentType: 'text/html',
      body: `<body style="margin:0;background:#234"><script>
        let allowPlay = ${playOnLoad}, muted = false;
        const emit = data => parent.postMessage(JSON.stringify(data), '${base}');
        addEventListener('message', e => {
          let d; try { d=JSON.parse(e.data); } catch { return; }
          if (d.probe) {
            if ('allowPlay' in d.probe) allowPlay=d.probe.allowPlay;
            if (d.probe.event) emit(d.probe);
          }
          if (d.event==='listening') emit(${readyEvent === 'onReady' ? "{event:'onReady'}" : "{event:'initialDelivery',info:{playerState:-1}}"});
          if (d.event==='command') {
            parent.postMessage({commandProbe:d.func}, '${base}');
            if(d.func==='mute') muted=true;
            if(d.func==='playVideo' && allowPlay && muted) emit({event:'onStateChange',info:1});
          }
        });
      </script></body>`
    }));
    const p = await context.newPage();
    p.setDefaultTimeout(12000);
    await p.goto(base + '/preview');
    await p.evaluate(async () => {
      const { default: React } = await import('/node_modules/.vite/deps/react.js');
      const client = await import('/node_modules/.vite/deps/react-dom_client.js');
      const { default: Player } = await import('/src/components/livePlayer.tsx');
      document.getElementById('root').remove();
      const container = document.createElement('div');
      container.id = 'player-test';
      container.style = 'height:400px;width:100%;max-width:960px;position:relative';
      document.body.style.margin = '0';
      document.body.append(container);
      localStorage.setItem('language', 'my');
      window.__commands = [];
      addEventListener('message', e => {
        if (e.origin === 'https://www.youtube.com' && e.data?.commandProbe) window.__commands.push(e.data.commandProbe);
      });
      function App({ generation }) {
        const ref = React.useRef(null);
        return React.createElement(Player, {
          iframeRef: ref, reloadToken: generation,
          src: 'https://www.youtube.com/embed/probe-video', title: 'Fixture video',
          onFrameLoad: () => { window.__loaded = (window.__loaded || 0) + 1; window.__loadedFrame = ref.current; }
        });
      }
      window.__playerRoot = (client.createRoot ?? client.default.createRoot)(container);
      window.__mount = generation => window.__playerRoot.render(React.createElement(App, { generation }));
      window.__mount(0);
    });
    const shell = p.locator('[data-live-player-shell]');
    const frame = p.locator('[data-live-player]');
    const cover = p.locator('[data-player-cover]');
    const emit = async probe => frame.evaluate((el, probe) => el.contentWindow.postMessage(JSON.stringify({ probe }), 'https://www.youtube.com'), probe);
    const noStartButton = async () => assert.equal(await p.getByRole('button', { name: /ဗီဒီယိုဖွင့်ရန်|播放视频/ }).count(), 0);
    await p.waitForFunction(() => window.__loaded > 0);
    const url = new URL(await frame.getAttribute('src'));
    for (const [key, value] of Object.entries({ controls: '0', disablekb: '1', fs: '0', playsinline: '1', autoplay: '1', mute: '1', enablejsapi: '1', origin: base })) assert.equal(url.searchParams.get(key), value);
    assert.equal(await frame.getAttribute('tabindex'), '-1');
    assert.equal(await frame.evaluate(e => getComputedStyle(e).pointerEvents), 'none');
    assert.equal(await frame.evaluate(e => getComputedStyle(e).visibility), 'visible', 'embed remains visible to browser autoplay policy');
    assert.equal(await shell.getAttribute('data-player-phase'), 'connecting');
    await p.waitForFunction(() => window.__commands.includes('mute') && window.__commands.includes('playVideo'));
    for (const width of [320, 390, 1440]) {
      await p.setViewportSize({ width, height: 844 });
      const box = await cover.boundingBox(), area = await p.locator('[data-live-player-container]').boundingBox();
      assert.ok(Math.abs(box.width - area.width) < 1 && box.width <= width);
      assert.equal(await cover.evaluate(e => getComputedStyle(e).backgroundColor), 'rgb(9, 9, 11)', 'opaque cover hides the initial YouTube thumbnail');
    }
    await p.evaluate(() => dispatchEvent(new MessageEvent('message', { origin: 'https://www.youtube.com', source: window, data: JSON.stringify({ event: 'onStateChange', info: 1 }) })));
    assert.equal(await shell.getAttribute('data-player-phase'), 'connecting', 'spoofed source cannot reveal the iframe');
    await emit({ event: 'onStateChange', info: 1 });
    await p.locator('[data-player-phase=playing]').waitFor();
    assert.equal(await cover.count(), 0);
    await frame.dispatchEvent('load');
    assert.equal(await shell.getAttribute('data-player-phase'), 'playing', 'a late iframe load event does not hide confirmed playback');
    assert.equal(await cover.count(), 0);

    // Playback blocked or paused by the browser recovers without any click.
    await emit({ allowPlay: true, event: 'onAutoplayBlocked' });
    await noStartButton();
    await p.locator('[data-player-phase=playing]').waitFor();
    await emit({ event: 'onStateChange', info: 2 });
    await noStartButton();
    await p.locator('[data-player-phase=playing]').waitFor();
    console.log('PASS automatic muted startup, autoplay-blocked recovery and paused recovery without clicks');

    // Buffering preserves the frame rather than immediately refreshing it.
    const persistent = await frame.elementHandle();
    await emit({ allowPlay: false, event: 'onStateChange', info: 3 });
    await p.locator('[data-player-phase=buffering]').waitFor();
    assert.equal(await persistent.evaluate(e => e.isConnected), true);
    assert.equal(await cover.count(), 1);
    await emit({ event: 'onStateChange', info: 1 });
    await p.locator('[data-player-phase=playing]').waitFor();

    // Initial delivery is enough even if the one-shot onReady event was missed.
    readyEvent = 'initialDelivery';
    playOnLoad = true;
    const beforeMissedReady = await p.evaluate(() => window.__loaded);
    await p.evaluate(() => window.__mount(1));
    await p.waitForFunction(n => window.__loaded > n && window.__loadedFrame === document.querySelector('[data-live-player]'), beforeMissedReady);
    await p.locator('[data-player-phase=playing]').waitFor();
    await noStartButton();
    console.log('PASS missed-onReady/initialDelivery handshake');

    // A stalled connection refreshes itself. Fake time also verifies backoff and
    // offline handling without waiting a minute or using the actual network.
    playOnLoad = false;
    await p.clock.install();
    await p.evaluate(() => window.__mount(2));
    await p.waitForFunction(() => document.querySelector('[data-player-phase=connecting]') && window.__loadedFrame === document.querySelector('[data-live-player]'));
    const old = await frame.elementHandle(), before = await p.evaluate(() => window.__loaded);
    await p.clock.runFor(16000);
    await p.waitForFunction(n => window.__loaded > n && window.__loadedFrame === document.querySelector('[data-live-player]'), before);
    assert.equal(await old.evaluate(e => e.isConnected), false);
    await noStartButton();
    const afterReconnect = await p.evaluate(() => window.__loaded);
    await p.clock.runFor(20000);
    assert.equal(await p.evaluate(() => window.__loaded), afterReconnect, 'repeated connection failure waits longer before remounting');
    await p.evaluate(() => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false }));
    await p.clock.runFor(15000);
    assert.equal(await p.evaluate(() => window.__loaded), afterReconnect, 'offline recovery does not repeatedly reload the iframe');
    await p.evaluate(() => { Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true }); dispatchEvent(new Event('online')); });
    await emit({ allowPlay: true, event: 'onAutoplayBlocked' });
    await p.clock.runFor(2000);
    await p.clock.resume();
    await p.locator('[data-player-phase=playing]').waitFor();
    await p.screenshot({ path: 'testing-results/live-autoplay-recovered.png' });
    console.log('PASS automatic stalled-connection reload, backoff and offline-to-online recovery');

    // Genuine embed errors retain retry, and the existing language/layout stays.
    await emit({ event: 'onError', info: 150 });
    await p.locator('[data-player-phase=error]').waitFor();
    assert.ok(await p.getByRole('link', { name: 'YouTube မှာ ကြည့်ရန်', exact: true }).getAttribute('href'));
    await p.evaluate(() => { localStorage.setItem('language', 'ch'); dispatchEvent(new Event('galone:language')); });
    await p.getByText('暂时无法播放视频，请重试。', { exact: true }).waitFor();
    const beforeRetry = await p.evaluate(() => window.__loaded);
    await p.getByRole('button', { name: '重试', exact: true }).click();
    await p.waitForFunction(n => window.__loaded > n, beforeRetry);
    await emit({ event: 'onStateChange', info: 0 });
    await p.locator('[data-player-phase=ended]').waitFor();
    assert.equal(await p.locator('[data-live-loading-state=checking] [role=status]').innerText(),'正在检查直播状态…','ended confirmation uses the same loading UI without the legacy ended paragraph or YouTube fallback');
    assert.equal(await cover.locator('a,button').count(),0);
    await p.clock.runFor(3100);
    await p.locator('[data-live-auto-stopped=ended]').waitFor();
    assert.equal(await frame.count(), 0, 'a genuinely ended stream is never automatically restarted');
    const stoppedLoads = await p.evaluate(() => window.__loaded);
    await p.clock.runFor(70000);
    assert.equal(await p.evaluate(() => window.__loaded), stoppedLoads);
    await p.evaluate(() => window.__playerRoot.unmount());
    console.log('PASS genuine errors/retry, Chinese, ended-stream safety and timer cleanup; no external video or financial writes');
  } finally {
    await context.unrouteAll({ behavior: 'ignoreErrors' });
    await browser.close();
  }
})().catch(e => { console.error(String(e.message).split('\n').slice(0, 5).join('\n')); process.exitCode = 1; });
