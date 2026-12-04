const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const root = path.resolve(__dirname, '..');
const out = process.env.APP_RECOVERY_OUT || '/tmp/galone-app-network-recovery';
const configuredBase = process.env.APP_RECOVERY_BASE;
const hosted = configuredBase && !['localhost', '127.0.0.1'].includes(new URL(configuredBase).hostname);
assert(!hosted || (process.env.APP_RECOVERY_HOSTED === '1' && new URL(configuredBase).origin === 'https://galonegalone.com'), 'Hosted recovery checks require explicit opt-in; every API/WS is mocked.');
const report = {mode: 'mocked API/WS/media only; no production actions', component: [], compiled: []};
fs.mkdirSync(out, {recursive: true});

async function componentChecks(browser) {
  const {createServer} = await import(pathToFileURL(path.join(root, 'user/node_modules/vite/dist/node/index.js')));
  const directory = await fsp.mkdtemp(path.join(root, 'user/.page-recovery-fixture-'));
  let server;
  try {
    await fsp.writeFile(path.join(directory, 'index.html'), `<div id="root"></div><script type="module">
      import React from 'react';import{createRoot}from'react-dom/client';
      import{BrowserRouter}from'react-router-dom';
      import{AppBoundary,PageBoundary,PageLoading}from'/@fs${root}/user/src/components/pageRecovery.tsx';
      import'/@fs${root}/user/src/ux.css';
      window.__fail=true;
      function Content(){if(window.__fail)throw new Error('fixture render failure');return React.createElement('p',{'data-recovered':true},'Recovered');}
      const mode=new URLSearchParams(location.search).get('mode');
      const app=mode==='root'?React.createElement(AppBoundary,null,React.createElement(Content)):
        React.createElement(BrowserRouter,null,React.createElement('input',{id:'retained-draft',defaultValue:'Draft remains'}),
          mode==='loading'?React.createElement(PageLoading,{homePath:'/safe'}):React.createElement(PageBoundary,null,React.createElement(Content)));
      createRoot(document.getElementById('root')).render(app);
    </script>`);
    server = await createServer({configFile: false, root: directory, esbuild: {jsx: 'automatic'}, server: {host: '127.0.0.1', port: 0, hmr: false, fs: {allow: [path.join(root, 'user')]}}});
    await server.listen();
    const base = `http://127.0.0.1:${server.httpServer.address().port}`;
    for (const language of ['my', 'ch']) {
      const context = await browser.newContext({viewport: {width: 320, height: 640}, serviceWorkers: 'block'});
      await context.addInitScript(({language}) => {localStorage.setItem('language', language);localStorage.setItem('token', 'saved-fixture-session');}, {language});
      await context.routeWebSocket('**/*', socket => socket.close());
      await context.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
      const page = await context.newPage();
      let documents = 0;
      page.on('request', request => {if (request.isNavigationRequest() && request.frame() === page.mainFrame()) documents++;});
      await page.goto(base);
      await page.locator('[data-page-recovery="error"]').waitFor();
      assert.equal(await page.locator('[data-page-home]').getAttribute('href'), '/preview', 'failed main page must have a destination outside its current boundary');
      await page.locator('#retained-draft').fill('Keep edited draft');
      await context.setOffline(true);
      // Network emulation resolves before the browser event and React render.
      await page.locator('[data-page-retry]:disabled').waitFor();
      assert(await page.locator('[data-page-retry]').isDisabled());
      assert(await page.locator('[data-page-home]').isVisible());
      await context.setOffline(false);
      await page.evaluate(() => {window.__fail = false;});
      await page.locator('[data-page-retry]').click();
      await page.locator('[data-recovered]').waitFor();
      assert.equal(await page.locator('#retained-draft').inputValue(), 'Keep edited draft');
      assert.equal(await page.evaluate(() => localStorage.getItem('token')), 'saved-fixture-session');
      assert.equal(documents, 1, 'ordinary render recovery must not reload the document or discard sibling state');
      await page.goto(base + '/?mode=root');
      await page.locator('[data-page-recovery="error"]').waitFor();
      await context.setOffline(true);
      await page.locator('[data-page-home]').dispatchEvent('click');
      assert.equal(documents, 2, 'root recovery Home must not replace the fallback with an offline document');
      await context.setOffline(false);
      await page.evaluate(() => {window.__fail = false;});
      await page.locator('[data-page-retry]').click();
      await page.locator('[data-recovered]').waitFor();
      await page.goto(base + '/?mode=loading');
      await page.clock.install();
      await page.clock.fastForward(12010);
      await page.locator('[data-page-retry]').waitFor();
      assert.equal(await page.locator('[data-page-home]').getAttribute('href'), '/safe');
      await context.close();
      report.component.push({language, localRenderRetry: true, retainedDraft: true, rootBoundary: true, offlineNoReload: true, slowLoadingActions: true});
    }
  } finally {
    if (server) await server.close();
    await fsp.rm(directory, {recursive: true, force: true});
  }
}

async function compiledChecks(browser, base) {
  const origin = new URL(base).origin;
  const now = () => new Date().toISOString();
  const user = {user_id: '1', username: 'Recovery fixture', phone: '09123456789', balance: 120000, commission_balance: 25000, verified_recharge_amount: 10000, total_wagered: 10000, last_recharge_amount: 10000, role: 'user', is_frozen: false, vip_level: 1, lifetime_deposit: 10000};
  const drawing = {id: 999990, status: 'closed', operation: 'break', resultOne: 'none', resultTwo: 'none', resultThree: 'none', game_paused: false, created_at: now(), ended_at: now(), betting_state: {type: 'closed_for_today', can_bet: false, results: []}};
  const settings = {betting_status: 'open', video_status: 'pause', video: ''};
  const bets = {drawing_id: drawing.id, bets: {one: [], two: []}, total_bets: 0, one_bets: [], two_bets: []};
  const empty = {history: [], notifications: [], bonuses: [], pending_withdrawals: [], pending_recharges: [], pending_commission_withdrawals: [], unread_count: 0, unclaimed_count: 0, count: 0, one_bets: [], two_bets: [], videos: []};
  async function setup(language, options = {}) {
    const context = await browser.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block', ignoreHTTPSErrors: true});
    const state = {authStatus: options.authStatus || 200, malformed: !!options.malformed, chunkFailures: !!options.chunk, entrySeen: false, releaseEntry: null, documents: 0, logoutCalls: 0, api: [], errors: []};
    await context.addInitScript(({language}) => {localStorage.setItem('token', 'saved-fixture-session');localStorage.setItem('language', language);}, {language});
    await context.routeWebSocket('**/*', socket => socket.onMessage(() => {}));
    await context.route('**/*', async route => {
      const request = route.request(), url = new URL(request.url()), p = url.pathname;
      if (url.origin !== origin) return route.abort();
      if (!state.entrySeen && /\/assets\/index-[^/]+\.js$/.test(p)) {
        state.entrySeen = true;
        if (options.failEntry) return route.abort('failed');
        if (options.holdEntry) await new Promise(resolve => {state.releaseEntry = resolve;});
      }
      if (state.chunkFailures && new RegExp('/assets/' + options.chunk + '-[^/]+\\.' + (options.chunkCSS ? 'css' : 'js') + '$').test(p)) {
        return route.abort('failed');
      }
      if (!p.startsWith('/api/')) return route.continue();
      state.api.push({path: p, method: request.method()});
      const json = (data, status = 200) => route.fulfill({status, json: data});
      if (p === '/api/auth/logout') {state.logoutCalls++;return json({success: true});}
      if (p === '/api/auth/me') return json({...user, language}, state.authStatus);
      if (p === '/api/user/1') return json({...user, language});
      if (p.startsWith('/api/init/')) return json(state.malformed ? {user: {...user, language}} : {user: {...user, language}, drawing, settings, recent_bets: bets, drawing_history: [], current_bets: bets, pending_withdrawals: [], withdraw_history: [], pending_recharges: [], recharge_history: [], private_notifications: [], unread_notification_count: 0, public_notifications: [], bonuses: [], unclaimed_bonus_count: 0, system_notifications: [], system_notifications_unread_count: 0});
      if (p.startsWith('/api/user/profile/')) return json({...user, language, is_agent: true, all_time_commission: 0, created_at: now(), direct_invites: 0, second_level_invites: 0});
      if (p === '/api/settings') return json(settings);
      if (p === '/api/drawing/current') return json(drawing);
      if (p === '/api/drawing/current-bets') return json(bets);
      if (p === '/api/live-display') return json({mode: 'youtube', live_ended: true, video_status: 'pause'});
      if (p === '/api/payment/status') return json({open: true, mode: 'AUTO', timezone: 'Asia/Yangon', server_time: now()});
      if (p === '/api/ticker') return json({active: false});
      if (p === '/api/push/prompt') return json({should_ask: false, subscribed: false});
      if (p === '/api/support/chat/unread') return json({unread_count: 0});
      if (p.startsWith('/api/agent/code/')) return json({code: 'AG001'});
      if (p.startsWith('/api/vip/')) return json({level: 1, lifetime_deposit: 10000, benefits: {}, levels: [], daily_bonus: {}, upgrade_history: []});
      if (p === '/api/time') return json({remaining_sec: 0});
      if (request.method() !== 'GET') return json({success: true, ok: true});
      return json(empty);
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror', error => state.errors.push(error.message));
    page.on('request', request => {if (request.isNavigationRequest() && request.frame() === page.mainFrame()) state.documents++;});
    const close = async () => {
      state.releaseEntry?.();
      assert.equal(state.logoutCalls, 0, 'outage/recovery must not sign the player out');
      assert.equal(await page.evaluate(() => localStorage.getItem('token')), 'saved-fixture-session');
      const forbidden = state.api.filter(request => request.method !== 'GET' && request.path !== '/api/user/change-language');
      assert.deepEqual(forbidden, [], 'recovery must not create any financial/game/admin writes');
      await context.close();
    };
    return {context, page, state, close};
  }
  async function captureRecovery(page, language) {
    for (const width of [320, 390, 768, 1440]) {
      const height = width < 768 ? 844 : 900;
      await page.setViewportSize({width, height});
      const section = page.locator('[data-page-recovery="error"] section');
      const box = await section.boundingBox();
      assert(box && box.x >= -1 && box.x + box.width <= width + 1 && box.y >= -1 && box.y + box.height <= height + 1, `recovery content/buttons must fit ${width}px without clipping`);
      assert(await page.locator('[data-page-retry]').isVisible());
      assert(await page.locator('[data-page-home]').isVisible());
      await page.screenshot({path: path.join(out, `chunk-error-${language}-${width}.png`)});
    }
    await page.setViewportSize({width: 390, height: 844});
  }
  for (const language of ['my', 'ch'].filter(language => !process.env.APP_RECOVERY_LANGUAGE || process.env.APP_RECOVERY_LANGUAGE === language)) {
    const t = require(path.join(root, 'user/src/locales/' + language + '.json'));
    const entry = await setup(language, {failEntry: true});
    await entry.page.goto(base + '/profile?keep=1', {waitUntil: 'domcontentloaded'});
    await entry.page.locator('[data-bootstrap-state="error"]').waitFor();
    await entry.page.screenshot({path: path.join(out, 'entry-error-' + language + '.png')});
    assert.equal(entry.state.documents, 1);
    await entry.context.setOffline(true);
    await entry.page.locator('[data-bootstrap-retry]:disabled').waitFor();
    assert(await entry.page.locator('[data-bootstrap-retry]').isDisabled());
    await entry.context.setOffline(false);
    await entry.page.locator('[data-bootstrap-retry]').click();
    // Fail only the first load. The explicit retry must restore this exact URL.
    await entry.page.locator('[data-account-page]').waitFor();
    assert.equal(new URL(entry.page.url()).pathname + new URL(entry.page.url()).search, '/profile?keep=1');
    assert.equal(entry.state.documents, 2);
    assert.equal(await entry.page.locator('[data-bootstrap-recovery]').count(), 0);
    await entry.close();

    const slowEntry = await setup(language, {holdEntry: true});
    await slowEntry.page.clock.install();
    await slowEntry.page.goto(base + '/profile', {waitUntil: 'commit'});
    await slowEntry.page.locator('[data-bootstrap-recovery]').waitFor({state: 'attached'});
    await slowEntry.page.locator('[data-bootstrap-state="loading"]').waitFor();
    assert.equal(await slowEntry.page.locator('#bootstrap-title').innerText(), t.page_loading_title, 'a cold start has a localized loading state before the module arrives');
    assert.equal(await slowEntry.page.locator('#bootstrap-actions').isVisible(), false, 'ordinary startup must not show failure or reload actions');
    await slowEntry.page.clock.fastForward(12010);
    await slowEntry.page.locator('[data-bootstrap-state="slow"] #bootstrap-actions').waitFor();
    assert(slowEntry.state.releaseEntry, 'fixture must hold the entry module rather than a request after startup');
    slowEntry.state.releaseEntry();
    await slowEntry.page.locator('[data-account-page]').waitFor();
    assert.equal(await slowEntry.page.locator('[data-bootstrap-recovery]').count(), 0);
    assert.equal(slowEntry.state.documents, 1, 'a delayed entry should remove fallback automatically without reload');
    await slowEntry.close();

    const application = await setup(language, {chunk: 'application'});
    await application.page.goto(base + '/profile?keep=application', {waitUntil: 'domcontentloaded'});
    await application.page.locator('[data-page-recovery="error"]').waitFor();
    assert.equal(application.state.api.length, 0, 'a failed application download must not start authentication or payment work');
    assert.equal(await application.page.locator('[data-language-welcome]').count(), 0, 'a saved choice survives an application download failure');
    application.state.chunkFailures = false;
    await application.page.locator('[data-page-retry]').click();
    await application.page.locator('[data-account-page]').waitFor();
    assert.equal(application.state.documents, 2, 'an explicit application-chunk retry reloads once');
    assert.equal(new URL(application.page.url()).pathname + new URL(application.page.url()).search, '/profile?keep=application');
    assert.equal(await application.page.evaluate(() => localStorage.getItem('language')), language);
    await application.close();

    const offline = await setup(language, {authStatus: 503});
    // The outer application chunk also has a loading screen. Wait for the
    // intended canonical-auth failure before cutting the connection; otherwise
    // the fixture can interrupt the application download instead of auth.
    const authFailure = offline.page.waitForResponse(response => new URL(response.url()).pathname === '/api/auth/me' && response.status() === 503);
    await offline.page.goto(base + '/profile', {waitUntil: 'domcontentloaded'});
    await authFailure;
    // Auth may already have moved from pending to its retryable error view.
    await offline.page.locator('[data-page-recovery]').waitFor();
    await offline.context.setOffline(true);
    await offline.page.getByRole('heading', {name: t.app_recovery_offline_title, exact: true}).waitFor();
    await offline.page.screenshot({path: path.join(out, 'offline-startup-' + language + '.png')});
    await offline.page.locator('[data-page-retry]:disabled').waitFor();
    assert(await offline.page.locator('[data-page-retry]').isDisabled());
    assert(await offline.page.locator('[data-page-home]').isVisible());
    assert.equal(offline.state.documents, 1);
    offline.state.authStatus = 200;
    await offline.context.setOffline(false);
    await offline.page.locator('[data-account-page]').waitFor();
    assert.equal(offline.state.documents, 1, 'a saved session should resume without document reload');
    assert.deepEqual(offline.state.errors, []);
    await offline.close();

    const malformed = await setup(language, {malformed: true});
    await malformed.page.goto(base + '/profile', {waitUntil: 'domcontentloaded'});
    await malformed.page.locator('[data-page-recovery="error"]').waitFor();
    malformed.state.malformed = false;
    await malformed.page.locator('[data-page-retry]').click();
    await malformed.page.locator('[data-account-page]').waitFor();
    assert.equal(malformed.state.documents, 1, 'initialization retry must preserve the document/session');
    assert.deepEqual(malformed.state.errors, []);
    await malformed.close();

    const chunk = await setup(language, {chunk: 'profile'});
    await chunk.page.goto(base + '/profile', {waitUntil: 'domcontentloaded'});
    await chunk.page.locator('[data-page-recovery="error"]').waitFor();
    assert(await chunk.page.locator('header').first().isVisible(), 'failed page chunk must retain the mounted app header');
    await captureRecovery(chunk.page, language);
    await chunk.context.setOffline(true);
    await chunk.page.locator('[data-page-retry]:disabled').waitFor();
    assert(await chunk.page.locator('[data-page-retry]').isDisabled());
    assert.equal(chunk.state.documents, 1);
    await chunk.context.setOffline(false);
    chunk.state.chunkFailures = false;
    await chunk.page.locator('[data-page-retry]').click();
    await chunk.page.locator('[data-account-page]').waitFor();
    assert.equal(chunk.state.documents, 2, 'explicit online chunk retry should reload exactly once');
    await chunk.page.screenshot({path: path.join(out, 'restored-profile-' + language + '.png')});
    await chunk.close();

    const css = await setup(language, {chunk: 'profile', chunkCSS: true});
    await css.page.goto(base + '/profile', {waitUntil: 'domcontentloaded'});
    await css.page.locator('[data-page-recovery="error"]').waitFor();
    css.state.chunkFailures = false;
    await css.page.locator('[data-page-retry]').click();
    await css.page.locator('[data-account-page]').waitFor();
    assert.equal(css.state.documents, 2, 'a cached Vite CSS preload error needs one explicit online document reload');
    await css.close();

    const drawer = await setup(language, {chunk: 'notifications'});
    await drawer.page.goto(base + '/?notice=1', {waitUntil: 'domcontentloaded'});
    await drawer.page.locator('[data-notification-drawer] [data-page-recovery="error"]').waitFor();
    await drawer.page.locator('[data-notification-drawer]').getByRole('button', {name: t.close, exact: true}).click();
    await drawer.page.locator('[data-notification-drawer]').waitFor({state: 'detached'});
    assert(await drawer.page.locator('header').first().isVisible());
    assert.equal(drawer.state.documents, 1, 'closing a failed drawer must not reload or discard the mounted game');
    await drawer.close();
    report.compiled.push({language, entryFailureRetry: true, applicationChunkRetry: true, slowEntryRemoval: true, offlineStartup: true, preservedSession: true, automaticReconnect: true, malformedInitRetry: true, pageChunkRetry: true, cssChunkRetry: true, drawerChunkClose: true});
  }
}

(async () => {
  let browser, server;
  try {
    browser = await chromium.launch({...(process.env.USE_BUNDLED_CHROMIUM==='1'?{}:{executablePath:'/usr/bin/chromium'}), args: ['--no-sandbox'], ...(hosted && process.env.HTTPS_PROXY ? {proxy: {server: process.env.HTTPS_PROXY}} : {})});
    if (process.env.APP_RECOVERY_SKIP_COMPONENT !== '1') await componentChecks(browser);
    if (process.env.APP_RECOVERY_COMPONENT_ONLY !== '1') {
      let base = configuredBase;
      if (!base) {
        server = http.createServer((request, response) => {
          if (!['GET', 'HEAD'].includes(request.method)) {response.writeHead(405);return response.end();}
          const dist = path.join(root, 'user/dist'), p = new URL(request.url, 'http://local').pathname;
          let file = path.resolve(dist, '.' + p);
          if (!file.startsWith(dist + '/') || !fs.existsSync(file) || !fs.statSync(file).isFile()) file = path.join(dist, 'index.html');
          response.setHeader('Content-Type', ({'.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webp': 'image/webp'})[path.extname(file)] || 'application/octet-stream');
          fs.createReadStream(file).pipe(response);
        });
        await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
        base = `http://127.0.0.1:${server.address().port}`;
      }
      await compiledChecks(browser, base.replace(/\/$/, ''));
    }
    console.log(process.env.APP_RECOVERY_COMPONENT_ONLY === '1' ? 'PASS component recovery: root/local render retry, preserved sibling drafts/session, offline guard and slow loading actions (MY/CH).' : 'PASS actionable app recovery: offline startup, render/init failures, failed entry/chunks and preserved session/drafts (MY/CH).');
  } catch (error) {
    let index = 0;
    for (const context of browser?.contexts() || []) for (const page of context.pages()) {
      try {
        console.error('Recovery debug:', page.url(), (await page.locator('body').innerText()).slice(0, 4000));
        await page.screenshot({path: path.join(out, 'failure-' + (++index) + '.png')});
      } catch {}
    }
    throw error;
  } finally {
    if (browser) await browser.close();
    if (server) await new Promise(resolve => server.close(resolve));
    fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(report, null, 2));
  }
})().catch(error => {console.error(error.stack);process.exitCode = 1;});
