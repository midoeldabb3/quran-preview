// shell cache only: downloads live in their own cache (quran-audio-v1) and must never be deleted here
const CACHE = 'quran-shell-v13';
// Only small files are precached. The page, stylesheet and fonts are already
// fetched by the page itself; precaching them here downloaded everything twice
// on a cold open. They are cached at runtime on first use instead.
const SHELL = [
  './index.html', './manifest.json', './icon-32.png', './icon-192.png', './icon-512.png',
  './icon-mask-512.png', './icon-180.png'
];
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(SHELL).catch(() => {})).then(() => self.skipWaiting())
  );
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(
        ks.filter((k) => k.indexOf('quran-shell-') === 0 && k !== CACHE).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // audio and anything external: never cached
  if (url.pathname.slice(-12) === 'version.json') { e.respondWith(fetch(req)); return; } // always fresh
  if (url.pathname.slice(-9) === 'text.json') { // stale-while-revalidate: a corrected text must ship
    e.respondWith(
      caches.open(CACHE).then((c) => c.match(req)).then((hit) => {
        const net = fetch(req).then((r) => {
          if (r && r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {}); }
          return r;
        }).catch(() => hit);
        return hit || net;
      })
    );
    return;
  }
  if (req.mode === 'navigate') {
    // GitHub Pages serves index.html with max-age=600, so a plain fetch can hand
    // back the previous build for ten minutes after a deploy. Navigations must
    // bypass the HTTP cache; the worker's own cache is only the offline fallback.
    e.respondWith(
      fetch(req, { cache: 'no-store' }).then((r) => {
        if (r && r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put('./index.html', copy)).catch(() => {}); }
        return r;
      }).catch(() => caches.match('./index.html').then((m) => m || caches.match('./')))
    );
    return;
  }
  e.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((r) => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {}); }
      return r;
    }).catch(() => hit))
  );
});
