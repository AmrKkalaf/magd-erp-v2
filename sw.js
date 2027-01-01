// Service Worker — Magd ERP v3.9.0
// الشبكة أولاً للصفحة والأكواد، والكاش عند انقطاع الإنترنت.
// xlsx.full.min.js (881KB) يُخزّن وقت الطلب الأول (runtime cache) لتسريع التثبيت.
const CACHE = 'magd-erp-v3901';
const CORE = [
  './',
  './index.html',
  './magd-hooks.js',
  './magd-sec.js',
  './magd-health.js',
  './magd-barcode.js',
  './magd-aging.js',
  './magd-store.js',
  './magd-time.js',
  './magd-dash.js',
  './magd-profit.js',
  './magd-cash.js',
  './magd-epay.js',
  './magd-growth.js',
  './magd-expert.js',
  './magd-read.js',
  './magd-charts.js',
  './magd-vision.js',
  './magd-pro.js',
  './magd-scope.js',
  './magd-analytics.js',
  './magd-demo.js',
  './magd-daily.js',
  './magd-cfo.js',
  './magd-bi.js',
  './magd-cust-bi.js',
  './magd-ux.js',
  './magd-ui-pro.js',
  './magd-ops.js',
  './magd-intel.js',
  './chart.umd.min.js',
  './jsbarcode.min.js',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
  './favicon.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.allSettled(
        CORE.map((u) => c.add(new Request(u, { cache: 'reload' })).catch((err) => {
          console.warn('[SW] pre-cache failed:', u, err && err.message || err);
        }))
      ))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (e) => {
  if (e.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;

  const isDoc = req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');
  const isCode = /\.(?:js|css|webmanifest)$/i.test(url.pathname);

  const fromCache = () =>
    caches.match(req, { ignoreSearch: false }).then((exact) =>
      exact || caches.match(req, { ignoreSearch: true }).then((loose) =>
        loose || (isDoc ? caches.match('./index.html', { ignoreSearch: true }) : undefined)));

  const putOk = (res) => {
    try {
      if (res && res.ok && !(isDoc && url.search)) {
        const exact = res.clone();
        const base = isCode ? res.clone() : null;
        caches.open(CACHE).then((c) => Promise.allSettled([
          c.put(req, exact),
          base ? c.put(url.pathname, base) : Promise.resolve()
        ])).catch(() => {});
      }
    } catch (err) {}
    return res;
  };

  if (isDoc || isCode) {
    e.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((res) => {
          if (res && res.ok) return putOk(res);
          return fromCache().then((r) => r || res);
        })
        .catch(() => fromCache())
    );
    return;
  }

  e.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok) return putOk(res);
          return cached || res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ('focus' in c) return c.focus();
      }
      return self.clients.openWindow('./');
    })
  );
});
