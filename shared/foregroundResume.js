// Visibility, BFCache and network events often arrive together. One visible
// return is one recovery attempt; time spent away is never a reload command.
export function bindForegroundResume(callback, options = {}) {
  const doc = options.document || globalThis.document;
  const win = options.window || globalThis.window;
  const now = options.now || Date.now;
  const schedule = options.setTimer || globalThis.setTimeout;
  const cancel = options.clearTimer || globalThis.clearTimeout;
  if (!doc || !win) return () => {};
  let hiddenAt = doc.visibilityState === 'hidden' ? now() : null;
  let deliveredAt = -Infinity, timer = null, pending = null, stopped = false;
  const visible = () => doc.visibilityState === 'visible' && win.navigator?.onLine !== false;
  const markHidden = () => {
    if (hiddenAt === null) hiddenAt = now();
    deliveredAt = -Infinity;
    if (timer !== null) cancel(timer);
    timer = null;
  };
  const deliver = () => {
    timer = null;
    if (stopped || !visible()) return;
    const at = now(), away = hiddenAt === null ? 0 : Math.max(0, at - hiddenAt);
    hiddenAt = null;
    deliveredAt = at;
    callback({hiddenFor: away, reason: pending?.type || 'visible', persisted: pending?.persisted === true});
  };
  const resume = event => {
    if (!visible() || stopped) return;
    pending = event;
    if (timer !== null || hiddenAt === null && now() - deliveredAt < 750) return;
    // Media should wake in the visibility event, before queued network/data
    // reconciliation. Ordinary data consumers keep the coalesced timer path.
    if (options.immediate) deliver();
    else timer = schedule(deliver, 0);
  };
  const visibility = event => doc.visibilityState === 'hidden' ? markHidden() : resume(event);
  const listeners = [[doc, 'visibilitychange', visibility], [doc, 'freeze', markHidden],
    [doc, 'resume', resume], [win, 'pagehide', markHidden], [win, 'pageshow', resume],
    [win, 'focus', resume], [win, 'online', resume], [win, 'offline', markHidden]];
  for (const [target, name, fn] of listeners) target.addEventListener(name, fn);
  return () => {
    stopped = true;
    if (timer !== null) cancel(timer);
    for (const [target, name, fn] of listeners) target.removeEventListener(name, fn);
  };
}
