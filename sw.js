const cacheName = "sn-marche-cache-v32";
const assets = [
  "./",
  "./index.html",
  "./offline.html",
  "./style.css",
  "./main.js",
  "./config.js",
  "./suivi.html",
  "./manifest.json",
  "./logo.webp",
  "./logo.png",
  "./images/brand/sn-market-logo.svg",
  "./images/boutiques/maison-casa.png",
  "./icons/icon-180.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./images/hero1.webp",
  "./images/orange-money.png",
  "./images/wave-logo.png",
  "./images/qr-orange-money.png",
  "./images/placeholder.png"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(cacheName).then(cache =>
      Promise.all(
        assets.map(url =>
          cache.add(url).catch(error => console.warn(`Cache ignoré pour ${url}:`, error))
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
      fetch(request)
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

  event.respondWith(
    caches.match(request).then(cached => {
      const network = fetch(request)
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
