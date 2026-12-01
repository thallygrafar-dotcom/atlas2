self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', function (event) {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'ClickAtlas', {
      body: data.body || 'Você recebeu uma nova atualização.',
      icon: '/clickatlas-logo.png',
      badge: '/clickatlas-logo.png',
      tag: data.tag || 'clickatlas',
      renotify: true,
      data: { url: data.url || '/painel' },
    }),
  );
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  const target = new URL(
    event.notification.data?.url || '/painel',
    self.location.origin,
  ).href;
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(function (clients) {
        for (const client of clients) {
          if ('navigate' in client) client.navigate(target);
          if ('focus' in client) return client.focus();
        }
        return self.clients.openWindow(target);
      }),
  );
});
