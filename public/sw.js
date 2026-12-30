// 인터넷이 끊겨도 화면은 열리고, 앱을 닫아도 사장님 알림이 온다
const V = 'brocally-1', SHELL = ['/', '/manifest.webmanifest', '/icon-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), font = /^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (e.request.method !== 'GET' || (u.origin !== location.origin && !font) || u.pathname.startsWith('/api/') || u.pathname === '/admin.html') return;
  const save = r => { if (r.ok || r.type === 'opaque') { const c = r.clone(); e.waitUntil(caches.open(V).then(x => x.put(e.request, c))); } return r; };
  e.respondWith(font ? caches.match(e.request).then(r => r || fetch(e.request).then(save))
    : fetch(e.request).then(save).catch(async () => (await caches.match(e.request)) || (e.request.mode === 'navigate' && await caches.match('/')) || Response.error()));
});
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(d.title || '새 손님이 옵니다', { body: d.body || '', tag: d.tag, icon: '/icon-192.png', badge: '/icon-192.png', lang: 'ko', data: '/#shop' }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async a => { const c = a[0]; if (!c) return self.clients.openWindow('/#shop'); await c.focus(); return c.navigate('/#shop').catch(() => {}); }));
});
