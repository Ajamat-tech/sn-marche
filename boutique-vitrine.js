/* Bannières d'une boutique : carrousel en haut de la page boutique.
   Fichier autonome : ne modifie ni main.js ni le panier. Sans bannière, rien ne s'affiche. */
(function () {
  "use strict";
  var API = (window.APP_CONFIG && window.APP_CONFIG.API_URL) || "";
  var zone = document.getElementById("vitrine");
  if (!zone || !API || API.indexOf("TON-PROJECT-REF") !== -1) return;

  var REDUIT = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var cache = {}, affiche = null, minuteur = null, enPause = false;

  var css = document.createElement("style");
  css.textContent =
    "#vitrine{max-width:960px;margin:10px auto 4px;padding:0 12px}#vitrine[hidden]{display:none}" +
    ".vit-piste{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;border-radius:16px;aspect-ratio:3/1;background:#FFF7E8;-webkit-overflow-scrolling:touch}" +
    ".vit-piste::-webkit-scrollbar{display:none}" +
    ".vit-piste img{flex:0 0 100%;width:100%;height:100%;object-fit:cover;scroll-snap-align:center;display:block}" +
    ".vit-points{display:flex;justify-content:center;gap:6px;margin-top:6px}" +
    ".vit-points button{width:8px;height:8px;border-radius:50%;border:0;padding:0;background:#d9c8a8;cursor:pointer}" +
    ".vit-points button[aria-current='true']{background:#FF7800;width:20px;border-radius:4px}" +
    ".vit-points button:focus-visible,.vit-piste:focus-visible{outline:2px solid #FF7800;outline-offset:2px}";
  document.head.appendChild(css);

  function slugCourant() {
    var p = ""; try { p = new URLSearchParams(location.search).get("b") || ""; } catch (e) { /* ignoré */ }
    if (p) return p;
    try { return localStorage.getItem("sn_boutique_slug") || ""; } catch (e) { return ""; }
  }
  var urlSure = function (u) { return typeof u === "string" && /^https:\/\/[^\s"'<>]+$/.test(u); };

  function arreter() { if (minuteur) { clearInterval(minuteur); minuteur = null; } }
  function afficher(liste) {
    arreter(); zone.textContent = "";
    liste = (liste || []).filter(function (x) { return x && urlSure(x.url); }).slice(0, 3);
    if (!liste.length) { zone.hidden = true; return; }
    var piste = document.createElement("div");
    piste.className = "vit-piste"; piste.tabIndex = 0;
    piste.setAttribute("role", "region"); piste.setAttribute("aria-roledescription", "carrousel"); piste.setAttribute("aria-label", "Bannières de la boutique");
    liste.forEach(function (x, i) {
      var img = document.createElement("img");
      img.src = x.url; img.alt = x.alt || ""; img.decoding = "async"; img.loading = i === 0 ? "eager" : "lazy";
      img.width = 1200; img.height = 400;
      piste.appendChild(img);
    });
    zone.appendChild(piste);
    if (liste.length > 1) {
      var points = document.createElement("div"); points.className = "vit-points";
      var boutons = liste.map(function (_, i) {
        var b = document.createElement("button"); b.type = "button"; b.setAttribute("aria-label", "Bannière " + (i + 1) + " sur " + liste.length);
        b.addEventListener("click", function () { aller(i); });
        points.appendChild(b); return b;
      });
      var courant = function () { return Math.max(0, Math.min(liste.length - 1, Math.round(piste.scrollLeft / Math.max(1, piste.clientWidth)))); };
      var marquer = function () { var c = courant(); boutons.forEach(function (b, i) { if (i === c) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); }); };
      var aller = function (i) { piste.scrollTo({ left: i * piste.clientWidth, behavior: REDUIT ? "auto" : "smooth" }); };
      var attente = false;
      piste.addEventListener("scroll", function () { if (attente) return; attente = true; requestAnimationFrame(function () { attente = false; marquer(); }); });
      ["pointerdown", "focusin", "mouseenter", "touchstart"].forEach(function (e) { piste.addEventListener(e, function () { enPause = true; }, { passive: true }); });
      ["mouseleave", "focusout", "touchend"].forEach(function (e) { piste.addEventListener(e, function () { enPause = false; }, { passive: true }); });
      zone.appendChild(points); marquer();
      if (!REDUIT) minuteur = setInterval(function () {
        if (enPause || document.hidden) return;
        aller((courant() + 1) % liste.length);
      }, 5000);
    }
    zone.hidden = false;
  }

  function charger() {
    var slug = slugCourant();
    if (!slug || slug === affiche) return;
    affiche = slug;
    if (cache[slug]) return afficher(cache[slug]);
    zone.hidden = true;
    fetch(API + "/boutique-bannieres?b=" + encodeURIComponent(slug))
      .then(function (r) { return r.ok ? r.json() : { bannieres: [] }; })
      .then(function (d) { cache[slug] = Array.isArray(d.bannieres) ? d.bannieres : []; if (affiche === slug) afficher(cache[slug]); })
      .catch(function () { /* pas de bannière : la page reste identique */ });
  }

  charger();
  // La boutique affichée peut changer sans rechargement (sélecteur de boutique) : on suit le bloc d'information.
  var info = document.getElementById("shopInfo");
  if (info && window.MutationObserver) new MutationObserver(charger).observe(info, { childList: true, subtree: true, characterData: true });
  document.addEventListener("visibilitychange", function () { if (document.hidden) enPause = true; else enPause = false; });
})();
