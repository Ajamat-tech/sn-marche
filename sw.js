const cacheName = "sn-marche-cache-v45";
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
  "./suivi.html",
  "./manifest.json",
  "./logo.webp",
  "./logo.png",
  "./images/favicon.png",
  "./images/brand/sn-market-logo.svg",
  "./images/brand/sn-market-logo-sombre.svg",
  "./images/boutiques/maison-casa.png",
  "./images/boutiques/maison-casa.webp",
  "./icons/apple-touch-icon.png",
  "./icons/icon-180.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./images/hero1.webp",
  "./images/orange-money.png",
  "./images/wave-logo.png",
  "./images/qr-orange-money.png",
  "./images/placeholder.png",
  "./images/accueil/affiche-beaute.webp",
  "./images/accueil/affiche-high-tech.webp",
  "./images/accueil/affiche-lancement-dakar.webp",
  "./images/accueil/affiche-mode-wax.webp",
  "./images/accueil/affiche-multi-categories.webp",
  "./images/accueil/affiche-partenaire-commander.webp",
  "./images/accueil/affiche-partenaire-pack.webp",
  "./images/accueil/affiche-pop-geometrique.webp",
  "./images/accueil/affiche-sombre-premium.webp",
  "./images/accueil/affiche-vendez.webp",
  "./images/accueil/affiche-ventes-flash.webp",
  "./images/accueil/banniere-hero-dakar.webp",
  "./images/accueil/banniere-livraison.webp",
  "./images/accueil/banniere-vitrine.webp",
  "./images/accueil/cat-mode.webp",
  "./images/accueil/cat-tech.webp",
  "./images/accueil/cat-electromenager.webp",
  "./images/accueil/cat-beaute.webp",
  "./images/accueil/cat-alimentation.webp"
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
