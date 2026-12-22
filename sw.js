// Service worker: l'app si apre anche offline; le immagini delle carte restano in cache.
// Cambiare VERSION a ogni rilascio per far scaricare i file nuovi.
const VERSION = 'v77';
const SHELL = `cb-shell-${VERSION}`;
const IMAGES = 'cb-images';
const IMAGE_MAX = 400;

const FILES = [
  './', 'index.html', 'css/style.css', 'manifest.webmanifest',
  'js/app.js', 'js/api.js', 'js/config.js', 'js/rules.js', 'js/store.js', 'js/deckio.js', 'js/edhrec.js', 'js/bracket.js', 'js/comboit.js', 'js/sumisura.js',
  'icons/edh-lab-192.png', 'icons/edh-lab-512.png',
  'fonts/inter-latin.woff2', 'fonts/cinzel-latin.woff2',
];

self.addEventListener('install', (e) => {
  // cache: 'reload' = scarica sempre dal server, mai dalla cache del browser (GitHub Pages la tiene 10 minuti)
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('cb-shell-') && k !== SHELL).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function trim(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - IMAGE_MAX; i++) await cache.delete(keys[i]);
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;

  // Immagini e simboli: prima la cache, poi la rete.
  if (url.hostname === 'cards.scryfall.io' || url.hostname === 'svgs.scryfall.io') {
    e.respondWith(
      caches.open(IMAGES).then(async (cache) => {
        const hit = await cache.match(e.request);
        if (hit) return hit;
        const res = await fetch(e.request);
        if (res.ok || res.type === 'opaque') { cache.put(e.request, res.clone()); trim(cache); }
        return res;
      })
    );
    return;
  }

  // API Scryfall: sempre dalla rete (prezzi aggiornati).
  if (url.hostname === 'api.scryfall.com') return;

  // File dell'app: prima la rete, la cache se offline.
  if (url.origin === self.location.origin) {
    e.respondWith(
      fetch(e.request.url, { cache: 'no-cache' })
        .then((res) => { const copy = res.clone(); caches.open(SHELL).then((c) => c.put(e.request, copy)); return res; })
        .catch(() => caches.match(e.request).then((r) => r || caches.match('index.html')))
    );
  }
});
