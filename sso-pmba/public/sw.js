// GPE — service worker: permite instalar o aplicativo e abrir a tela mesmo com rede instável.
// Dados (Supabase) NUNCA são guardados em cache: só a casca da aplicação e os arquivos estáticos.
const CACHE = "gpe-v1";
const CASCA = ["/", "/index.html", "/manifest.webmanifest", "/escudo.svg", "/icons/icon-192.png", "/icons/icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CASCA)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase, fontes externas etc.: direto na rede
  // páginas: rede primeiro (sempre a versão publicada); sem rede, a casca guardada
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).then((r) => {
      const copia = r.clone();
      caches.open(CACHE).then((c) => c.put("/index.html", copia));
      return r;
    }).catch(() => caches.match("/index.html")));
    return;
  }
  // arquivos com hash no nome (/assets/...): cache primeiro
  if (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/icons/")) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => {
      if (r.ok) { const copia = r.clone(); caches.open(CACHE).then((c) => c.put(req, copia)); }
      return r;
    })));
  }
});
