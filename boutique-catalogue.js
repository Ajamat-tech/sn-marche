/* SN Market — produits du catalogue local (SNMCatalogue) sur la page boutique.
   Complète la vitrine backend avec les produits créés/modifiés depuis l'espace vendeur. */
(function () {
  "use strict";
  var S = window.SNMCatalogue;
  if (!S) return;

  var zone = null;
  var courant = "";
  var collectionActive = "";

  function esc(valeur) {
    return String(valeur == null ? "" : valeur).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function slugCourant() {
    var p = "";
    try { p = new URLSearchParams(location.search).get("b") || ""; } catch (e) { /* ignoré */ }
    if (!p) { try { p = localStorage.getItem("sn_boutique_slug") || ""; } catch (e) { /* ignoré */ } }
    return p;
  }

  function creerZone() {
    if (zone) return zone;
    var ancre = document.getElementById("packs") || document.getElementById("menu");
    if (!ancre) return null;
    zone = document.createElement("section");
    zone.id = "catalogueLocal";
    zone.className = "bq-local";
    zone.setAttribute("aria-labelledby", "bqLocalTitre");
    zone.hidden = true;
    ancre.parentNode.insertBefore(zone, ancre);
    return zone;
  }

  function carte(p) {
    var infos = S.infosPrix(p);
    var epuise = S.estEpuise(p);
    var nbVariantes = p.has_variants ? (p.variants || []).length : 0;
    var photo = p.image_url
      ? '<img src="' + esc(p.image_url) + '" alt="' + esc(p.name) + '" loading="lazy" decoding="async">'
      : "";
    var badges = [];
    if (infos.promo) badges.push('<span class="bq-local-badge promo">Promo</span>');
    if (p.featured) badges.push('<span class="bq-local-badge coeur">Coup de cœur</span>');
    if (p.terroir) badges.push('<span class="bq-local-badge terroir">Terroir</span>');
    if (epuise) badges.push('<span class="bq-local-badge rupture">Épuisé</span>');
    return '<article class="bq-local-carte' + (epuise ? " epuise" : "") + '" data-snm-product="' + esc(p.id) + '" tabindex="0" role="button" aria-label="Voir ' + esc(p.name) + '">' +
      '<div class="bq-local-img' + (p.image_url ? "" : " noimg") + '">' + photo +
        '<span class="bq-local-vide" aria-hidden="true"><i class="fa-solid fa-image"></i></span>' +
        '<div class="bq-local-badges">' + badges.join("") + "</div>" +
      "</div>" +
      '<div class="bq-local-corps">' +
        "<h3>" + esc(p.name) + "</h3>" +
        (p.brand ? '<p class="bq-local-marque">' + esc(p.brand) + "</p>" : "") +
        '<div class="bq-local-pied">' +
          '<p class="bq-local-prix">' + (infos.aPartirDe ? "<small>À partir de</small> " : "") + "<strong>" + S.formatFcfa(infos.prix) + "</strong>" + (infos.ancien ? " <s>" + S.formatFcfa(infos.ancien) + "</s>" : "") + "</p>" +
          '<span class="bq-local-voir">' + (nbVariantes ? nbVariantes + " variante" + (nbVariantes > 1 ? "s" : "") : "Voir") + ' <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></span>' +
        "</div>" +
      "</div>" +
    "</article>";
  }

  function basculerSections(visible) {
    ["packs", "menu"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.hidden = visible;
    });
  }

  function afficher() {
    var slug = slugCourant();
    if (!slug) { if (zone) zone.hidden = true; basculerSections(false); return; }
    var bq = S.boutiqueParId(slug);
    if (!bq) { if (zone) zone.hidden = true; basculerSections(false); return; }
    var produits = S.produits().filter(function (p) { return p.boutique_id === bq.id; });
    if (!produits.length) { if (zone) zone.hidden = true; basculerSections(false); return; }
    if (!creerZone()) return;
    courant = bq.id;
    var collections = [];
    produits.forEach(function (p) {
      var c = p.shop_collection ? String(p.shop_collection).trim() : "";
      if (c && collections.indexOf(c) === -1) collections.push(c);
    });
    if (collectionActive && collections.indexOf(collectionActive) === -1) collectionActive = "";
    var visibles = collectionActive
      ? produits.filter(function (p) { return String(p.shop_collection || "").trim() === collectionActive; })
      : produits;
    var filtres = "";
    if (collections.length > 1 || (collections.length === 1 && collections[0])) {
      filtres = '<div class="bq-local-collections" role="group" aria-label="Filtrer par collection">' +
        '<button type="button" class="bq-local-chip' + (collectionActive ? "" : " selected") + '" data-bq-collection="" aria-pressed="' + (collectionActive ? "false" : "true") + '">Tout</button>' +
        collections.map(function (c) {
          var actif = collectionActive === c;
          return '<button type="button" class="bq-local-chip' + (actif ? " selected" : "") + '" data-bq-collection="' + esc(c) + '" aria-pressed="' + (actif ? "true" : "false") + '">' + esc(c) + "</button>";
        }).join("") + "</div>";
    }
    zone.innerHTML = '<div class="bq-local-tete"><h2 id="bqLocalTitre">Produits de ' + esc(bq.nom) + '</h2><span>' + visibles.length + " produit" + (visibles.length > 1 ? "s" : "") + "</span></div>" +
      '<p class="bq-local-sous">Choisissez vos variantes et ajoutez au panier SN Market.</p>' +
      filtres +
      '<div class="bq-local-grille">' + visibles.map(carte).join("") + "</div>";
    zone.hidden = false;
    basculerSections(true);
    zone.querySelectorAll("[data-bq-collection]").forEach(function (bouton) {
      bouton.addEventListener("click", function () {
        collectionActive = bouton.getAttribute("data-bq-collection") || "";
        afficher();
      });
    });
    Array.prototype.forEach.call(zone.querySelectorAll(".bq-local-img img"), function (img) {
      img.addEventListener("error", function () {
        img.style.display = "none";
        var parent = img.parentElement;
        if (parent) parent.classList.add("noimg");
      });
    });
  }

  function chargerServeur() {
    var api = window.APP_CONFIG && window.APP_CONFIG.API_URL;
    if (!api || typeof fetch !== "function") { afficher(); return; }
    fetch(api + "/catalogue", { cache: "no-store" })
      .then(function (reponse) { return reponse.ok ? reponse.json() : null; })
      .then(function (data) {
        if (data && Array.isArray(data.produits)) S.fusionnerServeur(data);
        afficher();
      })
      .catch(function () { afficher(); });
  }

  function init() {
    if (!document.getElementById("packs") && !document.getElementById("menu")) return;
    window.addEventListener("snm:catalogue-change", afficher);
    window.addEventListener("storage", function (e) {
      if (e.key === "snm_catalogue_v3") {
        if (S.recharger) S.recharger();
        afficher();
      }
    });
    chargerServeur();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
