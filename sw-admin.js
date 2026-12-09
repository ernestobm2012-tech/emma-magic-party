// v2 · Service worker mínimo del panel: permite instalarlo como app. No guarda datos en caché.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
// Pasa las peticiones de página a la red (sin caché); con un manejador real Chrome permite instalar.
self.addEventListener('fetch', e => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).catch(() => new Response('<meta charset="utf-8"><meta name="viewport" content="width=device-width"><body style="font-family:sans-serif;text-align:center;padding:40px"><h2>Sin conexión</h2><p>Conéctate a internet y vuelve a abrir el panel.</p>', { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
});
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch (_) { d = { title: 'Emma Magic Party', body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Emma Magic Party', { body: d.body || '', icon: 'assets/img/icon-192.png?v=2', data: { url: d.url || 'admin.html#reservas' } }));
});
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(clients.openWindow(e.notification.data.url)); });
