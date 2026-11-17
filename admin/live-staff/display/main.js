import './style.css';
import {PHASE_LABELS,createServerClock,myanmarCalendar,readBoardSnapshot} from './boardData.js';

const $ = id => document.getElementById(id);
const clock = createServerClock();
let snapshot = null, freshAt = null, inFlight = false, queued = false, generation = 0;
let socket = null, reconnectTimer = null, controlsTimer = null, wakeLock = null, stopped = false;
let wakePending = false, renderTimer = null, pollTimer = null;
const roundElement = $('round-number');
const watchedEvents = new Set(['drawing_update','drawing_status','betting_opened','betting_closed','draw_started','results_announced','drawing_cancelled','closed_for_today']);

function setText(element, text) { if (element.textContent !== text) element.textContent = text; }

function fitRoundNumber() {
  roundElement.style.fontSize = '';
  const box = roundElement.parentElement;
  const available = box.clientWidth-box.querySelector('.round-hash').getBoundingClientRect().width-16;
  const width = roundElement.getBoundingClientRect().width;
  if (available > 0 && width > available) roundElement.style.fontSize = `${parseFloat(getComputedStyle(roundElement).fontSize)*available/width*.97}px`;
}

function render() {
  if (document.hidden || stopped) return;
  const now = performance.now(), epoch = clock.now(now);
  const connected = freshAt !== null && now-freshAt < 10000;
  const round = connected ? snapshot?.round : null;
  const number = round ? String(round.id) : '—';
  if (roundElement.textContent !== number) { setText(roundElement,number); fitRoundNumber(); }
  document.body.dataset.phase = round?.phase || 'waiting';
  document.body.dataset.connection = connected ? 'connected' : freshAt === null && epoch === null ? 'checking' : 'stale';
  setText($('connection-label'),connected?'ချိတ်ဆက်ထားသည်':epoch===null?'အချိန်နှင့် ပွဲစဉ် ချိတ်ဆက်နေသည်':'ချိတ်ဆက်မှု ပြတ်နေသည်');
  setText($('round-phase'),connected?PHASE_LABELS[round?.phase || 'waiting']:'ပွဲစဉ် အပ်ဒိတ်ကို စောင့်နေသည်');
  if (epoch !== null) {
    const parts = myanmarCalendar(epoch);
    setText($('clock'),parts.time); $('clock').dateTime = new Date(epoch).toISOString();
    setText($('date'),parts.date); $('date').dateTime = parts.isoDate;
    setText($('weekday'),parts.weekday);
  } else {
    setText($('clock'),'--:--:--'); setText($('date'),'—'); setText($('weekday'),'—');
    $('clock').removeAttribute('datetime'); $('date').removeAttribute('datetime');
  }
}

async function refresh() {
  if (stopped || document.hidden || navigator.onLine === false) return;
  if (inFlight) { queued = true; return; }
  inFlight = true;
  const version = generation, started = performance.now(), abort = new AbortController();
  const timeout = setTimeout(()=>abort.abort(),7000);
  try {
    const response = await fetch('/api/live-board',{cache:'no-store',credentials:'omit',signal:abort.signal});
    if (!response.ok) throw Error('Display unavailable');
    const data = readBoardSnapshot(await response.json());
    if (stopped || document.hidden || version !== generation) return;
    const received = performance.now();
    clock.sync(data.server_time,started,received);
    snapshot = data; freshAt = received;
  } catch {
    // A brief missed request keeps the current display; an old round is hidden
    // after ten seconds so the camera cannot present it as a live round.
  } finally {
    clearTimeout(timeout); inFlight = false; render();
    if (queued && !stopped) { queued = false; setTimeout(refresh,150); }
  }
}

function connect() {
  if (stopped || document.hidden || navigator.onLine === false || socket) return;
  const ws = new WebSocket(`${location.protocol==='https:'?'wss:':'ws:'}//${location.host}/ws/guest`);
  socket = ws;
  ws.onopen = () => { if (socket===ws) void refresh(); };
  ws.onmessage = event => {
    try { if (watchedEvents.has(JSON.parse(event.data).type)) void refresh(); } catch {}
  };
  ws.onerror = () => ws.close();
  ws.onclose = () => {
    if (socket!==ws) return;
    socket = null;
    if (!stopped) reconnectTimer = setTimeout(connect,3000);
  };
}

async function keepAwake() {
  if (stopped || document.hidden || wakePending || (wakeLock && !wakeLock.released)) return;
  if (!navigator.wakeLock?.request) {
    setText($('screen-help'),'မျက်နှာပြင် မပိတ်စေရန် Tablet ဆက်တင်တွင် သတ်မှတ်ပေးပါ။');
    return;
  }
  wakePending = true;
  try {
    const acquired = await navigator.wakeLock.request('screen');
    if (stopped || document.hidden) { await acquired.release(); return; }
    wakeLock = acquired;
    setText($('screen-help'),'မျက်နှာပြင် ဆက်ဖွင့်ထားသည်');
    acquired.addEventListener('release',()=>{if(wakeLock!==acquired)return;wakeLock=null;setText($('screen-help'),'မျက်နှာပြင် ဆက်ဖွင့်ထားရန် တစ်ချက်နှိပ်ပေးပါ။')},{once:true});
  } catch {
    setText($('screen-help'),'မျက်နှာပြင် ဆက်ဖွင့်ထားရန် တစ်ချက်နှိပ်ပေးပါ။');
  } finally { wakePending = false; }
}

function showControls() {
  document.body.classList.add('controls-visible');
  clearTimeout(controlsTimer);
  controlsTimer = setTimeout(()=>document.body.classList.remove('controls-visible'),6000);
}

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      await (document.exitFullscreen?.() || document.webkitExitFullscreen?.());
    } else if (document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen({navigationUI:'hide'});
    } else if (document.documentElement.webkitRequestFullscreen) {
      document.documentElement.webkitRequestFullscreen();
    } else setText($('screen-help'),'ဘရောက်ဇာ Menu မှ မျက်နှာပြင်အပြည့် ဖွင့်ပေးပါ။');
  } catch { setText($('screen-help'),'ဘရောက်ဇာ Menu မှ မျက်နှာပြင်အပြည့် ဖွင့်ပေးပါ။'); }
  void keepAwake(); showControls();
}

function fullscreenChanged() {
  const full = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  $('fullscreen').setAttribute('aria-pressed',String(full));
  setText($('fullscreen-label'),full?'အပြည့်မှ ပြန်ထွက်မည်':'မျက်နှာပြင်အပြည့်');
  fitRoundNumber(); showControls();
}

function resume() {
  if (document.hidden || stopped) return;
  generation++; freshAt = null; clock.reset(); render();
  void refresh(); connect(); void keepAwake();
}

document.addEventListener('visibilitychange',resume);
window.addEventListener('pageshow',event=>{if(event.persisted){stopped=false;startTimers();resume();showControls()}});
window.addEventListener('online',resume);
window.addEventListener('offline',()=>{generation++;freshAt=null;render()});
window.addEventListener('resize',fitRoundNumber);
document.addEventListener('pointerdown',()=>{showControls();void keepAwake()},{passive:true});
document.addEventListener('keydown',showControls);
document.addEventListener('focusin',showControls);
document.addEventListener('fullscreenchange',fullscreenChanged);
document.addEventListener('webkitfullscreenchange',fullscreenChanged);
$('fullscreen').addEventListener('click',toggleFullscreen);
document.fonts?.ready.then(fitRoundNumber);
function startTimers() { clearInterval(renderTimer); clearInterval(pollTimer); renderTimer=setInterval(render,250);pollTimer=setInterval(refresh,2500); }
window.addEventListener('pagehide',()=>{
  stopped = true; generation++; clearInterval(renderTimer); clearInterval(pollTimer);
  clearTimeout(reconnectTimer); clearTimeout(controlsTimer);
  const ws=socket;socket=null;ws?.close();
  const lock=wakeLock;wakeLock=null;void lock?.release().catch(()=>{});
});
startTimers();render(); void refresh(); connect(); void keepAwake(); showControls();
