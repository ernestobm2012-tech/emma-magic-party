// Service worker mínimo del panel: permite instalarlo como app. No guarda datos en caché.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch (_) { d = { title: 'Emma Magic Party', body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Emma Magic Party', { body: d.body || '', icon: 'assets/img/icon-192.png', data: { url: d.url || 'admin.html#reservas' } }));
});
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(clients.openWindow(e.notification.data.url)); });
