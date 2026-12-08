// Service worker mínimo: torna o app instalável e guarda só o shell estático.
// NUNCA cacheia páginas/dados autenticados nem chamadas ao Supabase.
const CACHE = "caronas-shell-v1";
const SHELL = ["/offline.html", "/icons/icon-192.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || req.mode !== "navigate") return;
  // Só navegação: tenta rede; se offline, mostra página de aviso (sem dados em cache).
  e.respondWith(fetch(req).catch(() => caches.match("/offline.html")));
});
