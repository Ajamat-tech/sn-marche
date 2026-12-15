const cacheName = "sn-marche-cache-v57";
const assets = [
  "./",
  "./index.html",
  "./boutique.html",
  "./a-propos.html",
  "./mentions-legales.html",
  "./conditions.html",
  "./confidentialite.html",
  "./offline.html",
  "./style.css",
  "./boutique-polish.css",
  "./accueil.css",
  "./main.js",
  "./accueil.js",
  "./accueil-photos.js",
  "./config.js",
  "./boutique-vitrine.js",
  "./medias-boutique.js",
  "./visuels-site.js",
  "./suivi.html",
  "./manifest.json",
  "./logo.webp",
  "./logo.png",
  "./images/favicon.png",
  "./images/brand/sn-market-logo.svg",
  "./images/brand/sn-market-logo-sombre.svg",
  "./icons/apple-touch-icon.png",
  "./icons/icon-180.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./images/placeholder.png",
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(cacheName).then(cache =>
      Promise.all(
        assets.map(url =>
          cache.add(new Request(url, { cache: "reload" })).catch(error => console.warn(`Cache ignoré pour ${url}:`, error))
        )
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(key => key !== cacheName).map(key => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  const isFontAwesome = (url.hostname === "cdnjs.cloudflare.com" && url.pathname.includes("/font-awesome/")) || url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com";
  if (url.origin !== self.location.origin && !isFontAwesome) return;

  if (isFontAwesome) {
    event.respondWith(
      caches.match(request).then(cached =>
        cached || fetch(request).then(response => {
          caches.open(cacheName).then(cache => cache.put(request, response.clone()));
          return response;
        })
      )
    );
    return;
  }

  const isNavigation =
    request.mode === "navigate" ||
    (request.headers.get("accept") || "").includes("text/html");

  if (isNavigation) {
    event.respondWith(
      fetch(request, { cache: "no-store" })
        .then(response => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(cacheName).then(cache => cache.put(request, copy));
          }
          return response;
        })
        .catch(() =>
          caches.match(request).then(cached => cached || caches.match("./offline.html"))
        )
    );
    return;
  }

  if (request.destination === "image") {
    // Images : cache d'abord, sans revalider à chaque affichage (mises en cache à la première vue).
    event.respondWith(
      caches.match(request).then(cached => cached || fetch(request).then(response => {
        if (response.ok) { const copy = response.clone(); caches.open(cacheName).then(cache => cache.put(request, copy)); }
        return response;
      }).catch(() => caches.match("./images/placeholder.png")))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(cached => {
      const network = fetch(request, { cache: "no-cache" })
        .then(response => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(cacheName).then(cache => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached || caches.match("./images/placeholder.png"));
      return cached || network;
    })
  );
});
