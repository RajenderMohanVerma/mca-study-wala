const CACHE = 'mca-study-v15';
const SHELL = ['/', '/index.html', '/styles.css', '/app.js', '/content.json', '/mcqs.json',
  '/manifest.webmanifest', '/logo.svg', '/icons/icon-192.png', '/icons/icon-512.png'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  // Syllabus PDF (2.2 MB) is never precached or runtime-cached — always from network.
  if (event.request.method !== 'GET' || url.pathname.startsWith('/api/') || url.pathname === '/MCA-Syllabus.pdf') return;
  event.respondWith(
    fetch(event.request).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(event.request, copy));
      return res;
    }).catch(() => caches.match(event.request).then(hit => hit || caches.match('/index.html')))
  );
});
