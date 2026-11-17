const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const {mkdtemp, writeFile, readFile, rm} = require('node:fs/promises');
const {resolve} = require('node:path');
const {pathToFileURL} = require('node:url');

const root = resolve(__dirname, '..');
(async () => {
  const {createServer} = await import(pathToFileURL(resolve(root, 'admin/node_modules/vite/dist/node/index.js')));
  const react = (await import(pathToFileURL(resolve(root, 'admin/node_modules/@vitejs/plugin-react/dist/index.js')))).default;
  const directory = await mkdtemp(resolve(root, 'admin/.alert-verification-'));
  let server, browser;
  try {
    await writeFile(resolve(directory, 'index.html'), `<div id="root"></div><script type="module">
      import React from 'react';
      import {createRoot} from 'react-dom/client';
      import {useAlerts} from '/@fs${root}/admin/shared/useAlerts.js';
      import AlertToggle from '/@fs${root}/admin/shared/AlertToggle.jsx';
      function Harness() {
        const alerts = useAlerts(); window.alertHarness = alerts;
        return React.createElement('div', null,
          React.createElement('button', {id:'unlock'}, 'Unlock audio'),
          React.createElement(AlertToggle, {alerts}));
      }
      createRoot(document.getElementById('root')).render(React.createElement(Harness));
    </script>`);
    server = await createServer({configFile:false, root:directory, plugins:[react()], server:{host:'127.0.0.1',port:0,fs:{allow:[resolve(root,'admin')]}}});
    await server.listen();
    const port = server.httpServer.address().port;
    browser = await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      window.soundProbe = {oscillators:0,stops:0};
      const NativeAudio = window.AudioContext;
      window.AudioContext = class extends NativeAudio {
        createOscillator() {
          const node = super.createOscillator(), stop = node.stop.bind(node);
          window.soundProbe.oscillators++;
          node.stop = (...args) => { window.soundProbe.stops++; return stop(...args); };
          return node;
        }
      };
    });
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.waitForFunction(() => window.alertHarness?.enabled === true);
    assert.equal(await page.evaluate(() => window.alertHarness.ready), false);
    await page.locator('#unlock').click();
    await page.waitForFunction(() => window.alertHarness.ready);
    await page.evaluate(() => { for (let i=0; i<4; i++) window.alertHarness.play(); });
    assert.equal(await page.evaluate(() => window.soundProbe.oscillators), 12, 'a burst must play one chime without overlap');
    const toggle = () => page.getByRole('button', {name:'အသိပေးအသံ ပိတ်ရန်',exact:true});
    await toggle().click();
    assert.equal(await page.evaluate(() => window.alertHarness.enabled), true, 'opening confirmation must not mute');
    await page.getByRole('button', {name:'ဆက်ဖွင့်ထားမည်',exact:true}).click();
    assert.equal(await page.evaluate(() => window.alertHarness.enabled), true);
    await toggle().click();
    await page.getByRole('button', {name:'အတည်ပြုပြီး အသံပိတ်မည်',exact:true}).click();
    await page.waitForFunction(() => !window.alertHarness.enabled);
    assert(await page.evaluate(() => window.soundProbe.stops >= 24), 'confirmed mute must stop the current chime');
    await page.waitForTimeout(1850);
    await page.evaluate(() => window.alertHarness.play());
    assert.equal(await page.evaluate(() => window.soundProbe.oscillators), 12, 'muted alerts stay silent after the cooldown');
    await page.getByRole('button', {name:'အသိပေးအသံ ပြန်ဖွင့်ရန်',exact:true}).click();
    await page.waitForFunction(() => window.alertHarness.enabled && window.alertHarness.ready);
    await page.evaluate(() => window.alertHarness.play());
    assert.equal(await page.evaluate(() => window.soundProbe.oscillators), 24);

    const moduleUrl = 'data:text/javascript;base64,' + Buffer.from(await readFile(resolve(root,'admin/shared/alertSound.js'),'utf8')).toString('base64');
    const metrics = await page.evaluate(async moduleUrl => {
      const {playAlertSound} = await import(moduleUrl);
      const sampleRate = 48000, length = sampleRate * 1.6;
      async function render(volume, old = false, cancel = false) {
        const context = new OfflineAudioContext(1, length, sampleRate);
        if (old) {
          for (const [frequency,at] of [[740,0],[988,.17]]) {
            const oscillator = context.createOscillator(), gain = context.createGain();
            oscillator.type='sine'; oscillator.frequency.value=frequency;
            gain.gain.setValueAtTime(0,at);
            gain.gain.linearRampToValueAtTime(.7*.17,at+.015);
            gain.gain.exponentialRampToValueAtTime(.001,at+.17);
            oscillator.connect(gain);gain.connect(context.destination);oscillator.start(at);oscillator.stop(at+.18);
          }
        } else {
          const stop = playAlertSound(context, volume);
          if (cancel) stop();
        }
        const samples = (await context.startRendering()).getChannelData(0);
        let peak=0, energy=0, last=0;
        for (let i=0;i<samples.length;i++) {peak=Math.max(peak,Math.abs(samples[i]));energy+=samples[i]**2;if(Math.abs(samples[i])>.001)last=i/sampleRate;}
        return {peak,rms:Math.sqrt(energy/samples.length),duration:last};
      }
      return {previous:await render(.7,true),current:await render(1),quarter:await render(.25),silent:await render(0),cancelled:await render(1,false,true)};
    }, moduleUrl);
    assert(metrics.current.peak > metrics.previous.peak*3);
    assert(metrics.current.rms > metrics.previous.rms*3);
    assert(metrics.current.peak < .95, 'full volume must not clip');
    assert(metrics.current.duration > 1.2 && metrics.current.duration < 1.4);
    assert(Math.abs(metrics.quarter.rms/metrics.current.rms-.25)<.001);
    assert.equal(metrics.silent.rms,0);
    assert.equal(metrics.cancelled.rms,0);
    assert.deepEqual(errors,[]);
    console.log('PASS shared admin alerts: louder unclipped chime, volume scaling, default on, first-interaction unlock, burst throttling, confirm/cancel mute, immediate stop and unmute.');
    console.log(JSON.stringify(metrics));
  } finally {
    if (browser) await browser.close();
    if (server) await server.close();
    await rm(directory,{recursive:true,force:true});
  }
})().catch(error => { console.error(error); process.exitCode=1; });
