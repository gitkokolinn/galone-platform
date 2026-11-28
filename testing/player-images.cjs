// Cold compiled guest/member screens. All API/socket traffic stays in this fixture.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const out = process.env.PLAYER_IMAGES_OUT || '/tmp/galone-player-images';

(async () => {
  fs.mkdirSync(out, {recursive: true});
  const dist = path.join(root, 'user/dist');
  const server = http.createServer((req, res) => {
    if (!['GET', 'HEAD'].includes(req.method)) {res.writeHead(405); return res.end();}
    let file = path.resolve(dist, '.' + new URL(req.url, 'http://fixture').pathname);
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) file = path.join(dist, 'index.html');
    res.setHeader('Content-Type', ({'.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp'})[path.extname(file)] || 'application/octet-stream');
    fs.createReadStream(file).pipe(res);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  let browser;
  const checks = [];
  try {
    browser = await chromium.launch({...(process.env.USE_BUNDLED_CHROMIUM === '1' ? {} : {executablePath: '/usr/bin/chromium'}), args: ['--no-sandbox']});
    for (const language of ['my', 'ch']) for (const member of [false, true]) {
      const context = await browser.newContext({viewport: {width: 390, height: 844}, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block'});
      await context.addInitScript(({language, member}) => {localStorage.setItem('language', language); if (member) localStorage.setItem('token', 'image-fixture-only');}, {language, member});
      await context.routeWebSocket('**/*', socket => socket.onMessage(() => {}));
      const errors = [], writes = [], assetRequests = [], attempts = {tiger: 0, shrimp: 0, logo: 0};
      const user = {user_id: '1', username: 'Image Fixture', balance: 120000, commission_balance: 0, role: 'user', language, is_frozen: false};
      const drawing = {id: 999990, status: 'active', operation: 'none', game_paused: false, created_at: new Date().toISOString(), betting_state: {type: 'betting_open', can_bet: true, results: [], seconds_until_close: 120}};
      const settings = {betting_status: 'open', video_status: 'pause', video: ''};
      const empty = {history: [],notifications: [],bonuses: [],unread_count: 0,unclaimed_count: 0,one_bets: [],two_bets: []};
      await context.route('**/*', async route => {
        const req = route.request(), url = new URL(req.url()), pathname = url.pathname;
        if (url.origin !== base) return route.abort();
        if (/^\/tiger(?:-128)?\.webp$/.test(pathname)) {attempts.tiger++; if (attempts.tiger === 1) return route.abort('failed');}
        if (/^\/shrimp(?:-128)?\.webp$/.test(pathname)) {attempts.shrimp++; return route.fulfill({status: 404, body: ''});}
        if (/\/brand-(myanmar|chinese)-\d+\.webp$/.test(pathname)) {attempts.logo++; if (attempts.logo === 1) return route.abort('failed');}
        if (!pathname.startsWith('/api/')) return route.continue();
        if (req.method() !== 'GET') writes.push(pathname);
        let json = empty;
        if (pathname === '/api/auth/me' || pathname === '/api/user/1') json = user;
        else if (pathname === '/api/init/1') json = {user, drawing, settings, recent_bets: empty, drawing_history: [], current_bets: {drawing_id: drawing.id, bets: {one: [],two: []}, total_bets: 0}, pending_withdrawals: [],withdraw_history: [],pending_recharges: [],recharge_history: [],private_notifications: [],public_notifications: [],bonuses: [],system_notifications: [],unclaimed_bonus_count: 0};
        else if (pathname === '/api/drawing/current') json = drawing;
        else if (pathname === '/api/settings') json = settings;
        else if (pathname === '/api/ticker') json = {active: false};
        else if (pathname === '/api/payment/status') json = {open: true};
        else if (pathname === '/api/drawing/current-bets') json = {drawing_id: drawing.id, bets: {one: [],two: []}, total_bets: 0};
        else if (pathname === '/api/live-display') json = {mode: 'youtube', video_status: 'pause', live_ended: false};
        return route.fulfill({json});
      });
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      page.on('pageerror', error => errors.push(error.message));
      page.on('request', request => {if (new URL(request.url()).pathname.startsWith('/assets/')) assetRequests.push(new URL(request.url()).pathname);});
      await page.goto(base + (member ? '/' : '/preview'), {waitUntil: 'domcontentloaded'});
      const tiger = page.locator('[data-betting-form] .app-image').first();
      await tiger.waitFor();
      assert.equal(await page.locator('link[data-public-home-preload]').count() > 0, !member, 'only a public home visit gets the critical route preload hints');
      assert(!assetRequests.some(pathname => /\/authForm-/.test(pathname)), 'account forms must not download on a cold guest/member home visit');
      await tiger.locator('[data-image-attempt="0"]').waitFor();
      await page.waitForFunction(() => document.querySelector('[data-betting-form] .app-image')?.dataset.imageState === 'error');
      const before = await tiger.boundingBox();
      assert(before.width > 30 && before.height > 30, 'the missing image keeps its reserved animal tile');
      assert(await tiger.locator('.app-image-placeholder').isVisible());
      await context.setOffline(true);
      await page.waitForTimeout(900);
      assert.equal(attempts.tiger, 1, 'offline must not burn through automatic retries');
      const permanentBeforeReconnect = attempts.shrimp;
      await context.setOffline(false);
      await page.waitForFunction(() => document.querySelector('[data-betting-form] .app-image')?.dataset.imageState === 'loaded');
      assert.equal(attempts.tiger, 2, 'reconnection repairs the missing artwork without a page reload');
      const after = await tiger.boundingBox();
      assert.equal(before.width, after.width); assert.equal(before.height, after.height);
      await page.waitForFunction(() => document.querySelector('[data-brand-logo]')?.naturalWidth > 0);
      assert(attempts.logo >= 2, 'a transient responsive-logo failure also recovers');
      assert.equal(await tiger.locator('.app-image-placeholder').count(), 0);
      await page.waitForTimeout(3400);
      assert.equal(attempts.shrimp, permanentBeforeReconnect + 3, 'a new connection allows one attempt plus two automatic retries');
      await page.waitForTimeout(1000);
      assert.equal(attempts.shrimp, permanentBeforeReconnect + 3, 'a permanently missing picture stops retrying');
      assert.equal(await page.locator('[data-betting-form] .app-image').last().getAttribute('data-image-state'), 'error');
      const button = tiger.locator('..');
      await button.click();
      await page.waitForFunction(() => document.querySelector('[data-betting-form] .app-image img')?.currentSrc.includes('premiumTiger') && document.querySelector('[data-betting-form] .app-image')?.dataset.imageState === 'loaded');
      assert.equal(new URL(await tiger.locator('img').getAttribute('src'), base).pathname, '/premiumTiger.webp');
      await button.click();
      await page.waitForFunction(() => document.querySelector('[data-betting-form] .app-image')?.dataset.imageState === 'loaded' && /^\/tiger(?:-128)?\.webp$/.test(new URL(document.querySelector('[data-betting-form] .app-image img').currentSrc).pathname));
      assert.equal(await button.getAttribute('aria-pressed'), 'false');
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      assert.deepEqual(errors, []);
      assert.deepEqual(writes.filter(pathname => pathname !== '/api/user/change-language'), [], 'image recovery must not submit financial or authentication writes');
      await page.screenshot({path: path.join(out, `${language}-${member ? 'member' : 'guest'}.png`)});
      checks.push({language, member, attempts, passed: true});
      await context.close();
      console.log(`PASS ${language} ${member ? 'member' : 'guest'}: offline recovery, responsive logo, bounded failures, selection artwork and stable mobile layout`);
    }
    const artwork = await browser.newContext();
    const artworkPage = await artwork.newPage();
    await artworkPage.goto(base + '/favicon.png');
    const assets = await artworkPage.evaluate(async () => Promise.all(['Tiger', 'Elephant', 'Fish', 'Tortoise', 'Chicken', 'Shrimp'].map(async animal => {
      const src = '/premium' + animal + '.webp', response = await fetch(src), bytes = (await response.arrayBuffer()).byteLength;
      const image = new Image(); image.src = src; await image.decode();
      return {src, status: response.status, bytes, width: image.naturalWidth, height: image.naturalHeight};
    })));
    for (const image of assets) {assert.equal(image.status, 200); assert(image.bytes < 30000); assert(image.width <= 256 && image.height <= 256 && image.width > 0 && image.height > 0);}
    checks.push({compactArtwork: assets, passed: true});
    await artwork.close();
    console.log('PASS all six selected-animal WebP files decode at <=256px and <30kB each');
    fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(checks, null, 2));
  } finally {await browser?.close(); await new Promise(resolve => server.close(resolve));}
})().catch(error => {console.error(error); process.exitCode = 1;});
