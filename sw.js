const CACHE_NAME = 'qc-toolbox-v70';
const ASSETS = [
  './index.html',
  './assets/bundles/index.css',
  './assets/bundles/dashboard.css',
  './assets/bundles/qc-dairy-v2.css',
  './assets/bundles/lab-calc-v1.css',
  './assets/bundles/checklist-hub.css',
  './assets/bundles/order-merge-v19.css',
  './assets/bundles/backup-manager.css',
  './assets/design-system.css',
  './foodlab-theme-controls-phaseI.js',
  './foodlab-core.js',
  './qc-config.js',
  './qc-auth.js',
  './mandegari.html',
  './assets/mandegari/app.css',
  './assets/mandegari/print.css',
  './assets/mandegari/media.js',
  './assets/mandegari/jalali.js',
  './assets/mandegari/print.js',
  './assets/mandegari/app.js',
  './backup-manager.html',
  './order-merge-v19.html',
  './alis-export-print-logo.webp',
  './qc-toolbox-logo-approved.webp',
  './qc-toolbox-logo-symbol.webp',
  './qc-dairy-v2.html',
  './qc-product-catalog.js',
  './alis-print.html',
  './alis-restaurant-print.html',
  './alis-restaurant-form-revision5-a5.png',
  './b-titr-bold.ttf',
  './alis-form-revision5-a5.png',
  './lab-calc-v1.html',
  './checklist-hub.html',
  './dashboard.html',
  './qc-print-designer.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', (event) => {
  // Precache asset by asset: a single missing or renamed file must not abort
  // the whole install and silently kill offline support for every other page.
  // Failures are logged by name so the missing asset is visible in the console.
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const results = await Promise.allSettled(ASSETS.map(asset => cache.add(asset)));
    results.forEach((result, i) => {
      if (result.status === 'rejected') {
        console.warn('[qc-toolbox] precache failed for ' + ASSETS[i] + ':', result.reason);
      }
    });
  })());
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(k => k.startsWith('qc-toolbox-') && k !== CACHE_NAME).map(k => caches.delete(k))
  )));
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const request=event.request;
  if(request.method !== 'GET')return;
  // Never intercept, cache, or replay Supabase / auth / CDN responses.
  if(new URL(request.url).origin !== self.location.origin)return;
  const html=request.mode==='navigate'||(request.headers.get('accept')||'').includes('text/html');
  if(html){
    // Strip query parameters from the cache key. Print previews have unique values
    // in the URL and must still open from the cached HTML when offline.
    const url=new URL(request.url);
    const normalized=new Request(url.origin+url.pathname);
    event.respondWith(fetch(request).then(response=>{
      if(!response.ok)throw new Error('HTML request failed');
      const copy=response.clone();
      event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.put(normalized,copy)));
      return response;
    }).catch(async()=> (await caches.match(normalized)) || (await caches.match('./index.html')) || Response.error()));
    return;
  }
  event.respondWith(caches.match(request).then(cached=>cached || fetch(request).then(response=>{
    if(response.ok && response.type==='basic'){
      const copy=response.clone();
      event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.put(request,copy)));
    }
    return response;
  })));
});

/* Shelf-life (mandegari) push notifications, merged from the standalone
   mandegari service worker in Phase AH. The 09:00 Tehran scheduler and the
   subscription/delivery tables are unchanged; subscriptions are per origin,
   so each device enables notifications once on this origin. */
self.addEventListener('push', (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch (e) { /* generic notification */ }
  const title = payload.title || 'فرم‌های ماندگاری | سررسید تست امروز';
  const body = payload.body || 'امروز تست ماندگاری سررسید شده است. برای مشاهده وارد برنامه شوید.';
  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: new URL('./icon-192.png', self.registration.scope).href,
    badge: new URL('./icon-192.png', self.registration.scope).href,
    tag: payload.tag || 'mandegari-due',
    renotify: false,
    dir: 'rtl',
    lang: 'fa',
    data: { url: new URL('./mandegari.html', self.registration.scope).href }
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) ||
    new URL('./mandegari.html', self.registration.scope).href;
  event.waitUntil((async () => {
    const clientsList = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clientsList) {
      if (client.url.startsWith(self.registration.scope)) {
        if ('navigate' in client) {
          try { await client.navigate(url); } catch (e) { /* keep current page */ }
        }
        return client.focus();
      }
    }
    return clients.openWindow(url);
  })());
});
