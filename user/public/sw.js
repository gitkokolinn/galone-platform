self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(clients.claim()));
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (err) {
    // Payload wasn't valid JSON (e.g. DevTools test button sends plain text)
    data = {
      title: 'Notification',
      body: event.data ? event.data.text() : 'New message received'
    };
  }

  const title = data.title || 'ဂလုံးဂလုံး';
  const options = {
    body: data.body || 'New message received',
    icon: data.icon || '/brand-myanmar.webp',
    badge: data.badge || '/favicon.png',
    tag: data.data?.notification_id ? `notice-${data.data.notification_id}` : undefined,
    data: data.data || {},
    vibrate: data.vibrate || [200, 100, 200],
  };

  event.waitUntil(
    self.registration.showNotification(title, options)
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    let url = new URL('/notifications', self.location.origin);
    try {
      const requested = new URL(event.notification.data?.url || '/notifications', self.location.origin);
      if (requested.origin === self.location.origin && ['/', '/notifications', '/recharge', '/withdraw', '/customer-service'].includes(requested.pathname)) url = requested;
    } catch { /* Fall back to the inbox for malformed targets. */ }
    const windows = await clients.matchAll({type: 'window', includeUncontrolled: true});
    const userWindows = windows.filter(client => {
      const current = new URL(client.url);
      return current.origin === self.location.origin && !/^\/(owner-testing|live-staff|finance-staff|support-staff|live-board)(\/|$)/.test(current.pathname);
    });
    const existing = userWindows.find(client => client.focused) || userWindows[0];
    if (!existing) return clients.openWindow(url.href);
    await existing.focus();
    const handled = await new Promise(resolve => {
      const channel = new MessageChannel();
      const timer = setTimeout(() => {channel.port1.close(); resolve(false);}, 800);
      channel.port1.onmessage = event => {clearTimeout(timer); channel.port1.close(); resolve(event.data?.handled === true);};
      existing.postMessage({type: 'galone:open-notification', url: url.href}, [channel.port2]);
    });
    if (!handled) await existing.navigate(url.href);
  })());
});
