const CACHE_NAME = 'qc-toolbox-v60';
const ASSETS = [
  './index.html',
  './assets/bundles/index.css',
  './assets/bundles/dashboard.css',
  './assets/bundles/qc-dairy-v2.css',
  './assets/bundles/lab-calc-v1.css',
  './assets/bundles/checklist-hub.css',
  './assets/bundles/order-merge-v19.css',
  './assets/bundles/backup-manager.css',
  './foodlab-theme-controls-phaseI.js',
  './foodlab-core.js',
  './backup-manager.html',
  './order-merge-v19.html',
  './alis-export-print-logo.webp',
  './qc-brand-logo.webp',
  './qc-toolbox-logo-approved.webp',
  './qc-toolbox-logo-symbol.webp',
  './qc-dairy-v2.html',
  './qc-product-catalog.js',
  './alis-print.html',
  './alis-restaurant-print.html',
  './alis-restaurant-form-revision5-a5.png',
  './b-titr-bold.ttf',
  './alis-form-revision5-a5.png',
  './alis-official-template.svg',
  './lab-calc-v1.html',
  './checklist-hub.html',
  './dashboard.html',
  './manifest.json',
  './dashboard-manifest.json',
  './icon-192.png',
  './icon-512.png',
  './dashboard-icon-192.png',
  './dashboard-icon-512.png'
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
