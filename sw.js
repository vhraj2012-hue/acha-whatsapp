// Acha whatsapp service worker: offline app shell + notifications.
const CACHE = 'acha-202612020754';
const SUPABASE_URL = 'https://dizmvycabxrbdfnckvwx.supabase.co';
const SUPABASE_KEY = 'sb_publishable_xLRzt-vpP5xVNHVUOyu45w_yc_H5Wl2';
const SHELL = [
  './',
  'index.html',
  'styles.css?v=202612020754',
  'app.js?v=202612020754',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/badge-96.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Network first, so updates reach the phones by themselves; the cache is only for when offline.
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(event.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(event.request).then((hit) => hit || caches.match('index.html'))),
  );
});

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (_) { data = { body: event.data && event.data.text() }; }
  event.waitUntil((async () => {
    markDelivered(data); // second tick for the sender, as soon as the phone gets it
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = windows.find((w) => w.visibilityState === 'visible');
    if (open) {
      open.postMessage({ type: 'push', data }); // chat is on screen: no notification needed
      return;
    }
    await self.registration.showNotification(data.title || 'Acha whatsapp', {
      body: data.body || 'New message',
      icon: 'icons/icon-192.png',
      badge: 'icons/badge-96.png',
      tag: 'acha-chat',
      renotify: true,
      timestamp: data.ts ? Date.parse(data.ts) : Date.now(),
      data: { url: './' },
    });
  })());
});

function markDelivered(data) {
  if (!data.id || !data.rt) return Promise.resolve();
  return fetch(SUPABASE_URL + '/rest/v1/rpc/mark_delivered', {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_id: data.id, p_token: data.rt }),
  }).catch(() => {});
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    markDelivered(data); // second tick for the sender, as soon as the phone gets it
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of windows) {
      if ('focus' in w) return w.focus();
    }
    return self.clients.openWindow('./');
  })());
});
