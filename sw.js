const CACHE_NAME = 'aprimora-v46';
const SDK = 'https://www.gstatic.com/firebasejs/13.4.0/';

const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/base.css',
  './css/cloud.css',
  './css/compact.css',
  './css/components.css',
  './css/settings.css',
  './css/theme.css',
  './css/tokens.css',
  './css/ux.css',
  './css/views.css',
  './js/app.js',
  './js/cloud.js',
  './js/compact.js',
  './js/components/modal.js',
  './js/components/search.js',
  './css/search.css',
  './css/chart.css',
  './css/boxes.css',
  './js/views/boxesView.js',
  './js/data/auth.js',
  './js/data/firebase.js',
  './js/data/storage.js',
  './js/domain/dateFormat.js',
  './js/domain/feedback.js',
  './js/domain/notifications.js',
  './js/domain/recurrence.js',
  './js/views/calendarView.js',
  './js/views/dashboardView.js',
  './js/views/financesView.js',
  './js/views/goalsView.js',
  './js/views/settingsView.js',
  './js/views/tasksView.js',
  './js/views/timerView.js',
  './assets/fundo.svg',
  './assets/mascote/mascote_04_cofrinho.png',
  './assets/mascote/mascote_02_foco_fones.png',
  './assets/mascote/mascote_10_trofeu.png',
  './assets/mascote/mascote_saudacao.webp',
  './assets/mascote/mascote_login.png',
  './assets/mascote/koda_natal.png',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  // só o código do SDK (arquivos fixos); login e Firestore não passam pelo cache
  SDK + 'firebase-app.js',
  SDK + 'firebase-auth.js',
  SDK + 'firebase-firestore.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('aprimora-') && k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function networkFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request, { cache: 'no-cache' });
    if (response.ok && !response.redirected) await cache.put(request, response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match(request, { ignoreSearch: true })
      || (request.mode === 'navigate' && await cache.match('./'));
    if (cached) return cached;
    throw error;
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (request.url.startsWith(SDK)) {
    event.respondWith(caches.match(request).then((cached) => cached || fetch(request)));
    return;
  }
  const url = new URL(request.url);
  // /__/ é reservado ao fluxo de login do Firebase
  if (url.origin !== self.location.origin || url.pathname.startsWith('/__/')) return;
  event.respondWith(networkFirst(request));
});

// toque na notificação: volta para o app aberto ou abre um novo
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then((list) => (list.length ? list[0].focus() : self.clients.openWindow(event.notification.data?.url || '/')))
  );
});
