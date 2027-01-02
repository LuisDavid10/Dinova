const CACHE = 'dinova-v6';
const BASE = ['./','index.html','estilos.css','manifest.webmanifest','js/app.js','js/acceso.js','js/reto.js','js/logica.js','js/sat.js','js/lectores.js','js/datos.js','js/config.js','iconos/icono-192.png','iconos/mascota.png','iconos/logo.jpg'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(BASE)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  const propio = u.origin === location.origin, sdk = u.host === 'www.gstatic.com';
  if (e.request.method !== 'GET' || !(propio || sdk) || (u.pathname.startsWith('/__/') && !u.pathname.endsWith('init.json'))) return;
  // Red primero (para recibir actualizaciones); sin conexión, la copia guardada.
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copia = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copia)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
