// Service worker : l'application fonctionne entièrement hors ligne.
const VERSION = 'sudoku-v1.2.1';
const ASSETS = [
  './', 'index.html', 'manifest.webmanifest', 'manifest.fr.webmanifest', 'src/i18n.js',
  'locales/index.json', 'locales/en.json', 'locales/fr.json', 'src/styles.css', 'src/main.js', 'src/worker.js',
  'src/engine/core.js', 'src/engine/solver.js', 'src/engine/logic.js', 'src/engine/generator.js',
  'src/game/game.js', 'src/ui/board.js', 'src/ui/icons.js', 'src/ui/feedback.js', 'src/ui/confetti.js', 'src/ui/store.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-180.png',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Réseau d'abord (mises à jour immédiates), cache en secours (hors ligne).
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then((res) => {
      const copy = res.clone();
      caches.open(VERSION).then((c) => c.put(e.request, copy));
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html')))
  );
});
