/* Учёт расходов — Service Worker.
   Кэш-first для оболочки приложения, чтобы работать без интернета.
   При изменении файлов проекта — увеличьте CACHE_VERSION. */

const CACHE_VERSION = 'v1';
const CACHE_NAME = 'expenses-' + CACHE_VERSION;

const ASSETS = [
    './',
    './index.html',
    './manifest.json',
    './css/styles.css',
    './js/config.js',
    './js/utils.js',
    './js/db.js',
    './js/store.js',
    './js/chart.js',
    './js/sounds.js',
    './js/ui.js',
    './js/app.js',
    './icons/icon.svg',
    './icons/icon-maskable.svg',
];

/* Установка: кэшируем всё сразу. */
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => cache.addAll(ASSETS))
            .then(() => self.skipWaiting())
    );
});

/* Активация: удаляем старые версии кэша. */
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(
                keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
            ))
            .then(() => self.clients.claim())
    );
});

/* Fetch: навигация — сеть, при офлайне — index.html;
   статика — cache-first. */
self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;

    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;

    if (req.mode === 'navigate') {
        event.respondWith(
            fetch(req).catch(() => caches.match('./index.html'))
        );
        return;
    }

    event.respondWith(
        caches.match(req).then((hit) => {
            if (hit) return hit;
            return fetch(req)
                .then((res) => {
                    if (res && res.ok) {
                        const clone = res.clone();
                        caches.open(CACHE_NAME).then((c) => c.put(req, clone));
                    }
                    return res;
                })
                .catch(() => new Response('', { status: 503, statusText: 'Offline' }));
        })
    );
});