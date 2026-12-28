// The off switch for app/sw.js: copy this over it and merge. Phones then throw the kept copy away and get the app from the network on every open.
// (No signal means no app until the real one is put back.) README, "If the kept copy ever goes wrong".
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
