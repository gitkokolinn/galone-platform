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

  const title = data.title || 'Notification';
  const options = {
    body: data.body || 'New message received',
    icon: data.icon || '/favicon.ico',
    badge: data.badge || '/favicon.ico',
    data: data.data || {},
    vibrate: data.vibrate || [200, 100, 200],
  };

  event.waitUntil(
    self.registration.showNotification(title, options)
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/', self.location.origin);
  const url = target.origin === self.location.origin ? target.href : '/';
  event.waitUntil(
    clients.openWindow(url)
  );
});
