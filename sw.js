const cacheName = "sn-marche-cache-v74";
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
  "./home.css",
  "./product.css",
  "./seller-dashboard.css",
  "./main.js",
  "./accueil.js",
  "./accueil-photos.js",
  "./home.js",
  "./catalogue-store.js",
  "./product.js",
  "./boutique-catalogue.js",
  "./seller-dashboard.js",
  "./config.js",
  "./boutique-vitrine.js",
  "./avis-boutique.js",
  "./medias-boutique.js",
  "./ajout-rapide.js",
  "./ajout-rapide.css",
  "./visuels-site.js",
  "./alertes.js",
  "./paiement-wave.js",
  "./paiement-wave.css",
  "./suivi.html",
  "./manifest.json",
  "./manifest-vendeur.json",
  "./manifest-admin.json",
  "./manifest-livreur.json",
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
  "./images/accueil/cat-mode.webp",
  "./images/accueil/cat-tech.webp",
  "./images/accueil/cat-electromenager.webp",
  "./images/accueil/cat-beaute.webp",
  "./images/accueil/cat-alimentation.webp",
  "./images/catalogue/huile-palme.svg",
  "./images/catalogue/yokhoss.svg",
  "./images/catalogue/agrado.svg",
  "./images/catalogue/ever-rosa.svg",
  "./images/catalogue/dolce.svg",
  "./images/catalogue/disaar.svg",
  "./images/catalogue/dove.svg",
  "./images/catalogue/robe-wax.svg",
  "./images/catalogue/sandales.svg",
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

self.addEventListener("push", event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; }
  catch { data = { body: event.data ? event.data.text() : "" }; }
  const titre = data.title || "SN MARKET";
  const options = {
    body: data.body || "Nouvelle alerte SN MARKET",
    icon: data.icon || "./icons/icon-192.png",
    badge: "./icons/icon-192.png",
    tag: data.tag || "sn-market",
    renotify: true,
    requireInteraction: true,
    vibrate: [400, 120, 400, 120, 650],
    data: { url: data.url || "./index.html", ...(data.data || {}) },
    actions: [{ action: "ouvrir", title: "Ouvrir" }],
  };
  event.waitUntil(self.registration.showNotification(titre, options));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  let cible = "./index.html";
  try { cible = new URL(event.notification.data?.url || cible, self.registration.scope).href; } catch {}
  event.waitUntil((async () => {
    const fenetres = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const existante = fenetres.find(c => c.url.startsWith(self.registration.scope));
    if (existante) {
      await existante.focus();
      if ("navigate" in existante) await existante.navigate(cible).catch(() => {});
      return;
    }
    await self.clients.openWindow(cible);
  })());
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
