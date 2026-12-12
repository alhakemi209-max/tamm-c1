/* تم للتحويلات — حفظ ملفات الواجهة على الجهاز: الشبكة أولاً، ثم النسخة المحفوظة عند انقطاع الاتصال */
const CACHE = 'tamm-shell-v110';
const CORE = ['./', 'index.html', 'engine.html', 'gas.js', 'code.js', 'app_engine.js', 'native.js', 'drive_bridge.gs', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/apple-touch-icon.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(CORE.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 8000);
      /* ملفات النظام تُطلب دائماً بأحدث نسخة منشورة (تتجاوز تخزين الشبكة المؤقت 10 دقائق) */
      const fresh = !/\/(vendor|icons)\//.test(url.pathname);
      let res = fresh
        ? await fetch(url.href + (url.search ? '&' : '?') + '_tv=' + Date.now(), { cache: 'no-store', signal: ctl.signal, credentials: 'same-origin' })
        : await fetch(req, { cache: 'no-store', signal: ctl.signal });
      if (res && (res.redirected || !res.ok) && fresh) res = await fetch(req, { cache: 'no-store' });
      clearTimeout(timer);
      if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
      return res;
    } catch (err) {
      const hit = await cache.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' ? await cache.match('index.html') : null);
      if (hit) return hit;
      throw err;
    }
  })());
});

/* إشعارات النظام والتطبيق مغلق (نسخة الآيفون والمتصفح) */
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { data: { title: 'تم للتحويلات', body: e.data ? e.data.text() : '' } }; }
  const m = Object.assign({}, d.notification || {}, d.data || {});
  const title = String(m.title || 'تم للتحويلات').slice(0, 120);
  e.waitUntil(self.registration.showNotification(title, {
    body: String(m.body || '').slice(0, 600),
    tag: String(m.tag || 'tamm'),
    icon: 'icons/icon-192.png',
    badge: 'icons/icon-192.png',
    dir: 'rtl', lang: 'ar',
    data: { url: './' }
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) { if ('focus' in c) { try { return await c.focus(); } catch (x) {} } }
    if (self.clients.openWindow) return self.clients.openWindow('./');
  })());
});
