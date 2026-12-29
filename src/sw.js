// Keeps the app's own files on the device, so that it opens without a connection. BUILD and FILES are filled in when the app is built.
// Study content and her work are kept separately by the app itself, never here.
const BUILD = '__BUILD__', FILES = __FILES__;
const NAME = `pol113-${BUILD}`;

self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== NAME && k.startsWith('pol113-')) await caches.delete(k);
  await self.clients.claim();
})()));
// A new version waits until she taps Update.
self.addEventListener('message', e => { if (e.data === 'take-over') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  const page = e.request.mode === 'navigate';
  e.respondWith(caches.open(NAME).then(c => c.match(page ? '/index.html' : e.request, { ignoreSearch: page })).then(hit => hit ?? fetch(e.request)));
});
