// Service worker do PWA. A prioridade é sempre a rede — o painel mostra
// dados reais que mudam com frequência, então cache-first serviria dado
// desatualizado. O cache aqui existe só como fallback de instalação/offline;
// toda resposta de rede bem-sucedida atualiza o cache, então o "offline"
// nunca fica preso numa versão antiga por muito tempo.
const CACHE_NAME = "gestao-pessoas-v11";
const CORE_ASSETS = [
  "inicio.html",
  "selecionar-obra.html",
  "banco-talentos.html",
  "envio-documentos.html",
  "css/styles.css",
  "js/ugbs.js",
  "js/voltar.js",
  "js/app.js",
  "js/talentos-comum.js",
  "js/talentos-entrevista.js",
  "js/form47.js",
  "js/leitura-docs.js",
  "js/banco-talentos.js",
  "manifest.json",
  "assets/icons/icon-192.png",
  "assets/icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).catch(() => {})
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return; // currículo nunca fica em cache

  event.respondWith(
    fetch(req)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match("inicio.html")))
  );
});
