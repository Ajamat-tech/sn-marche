/* SN Market — page d'accueil orientée produits.
   Catégories (10), recherche globale produits/boutiques, carrousel et filtres terroir. */
(function () {
  "use strict";

  // Lu par accueil.js (chargé après) pour ne pas réécrire les nouvelles sections.
  window.SNM_HOME_V2 = true;

  var S = window.SNMCatalogue;
  if (!S) { console.error("SNMCatalogue est requis avant home.js"); return; }

  var etat = { categorie: "", filtre: "tous", terme: "" };
  var refs = {};
  var reduit = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function esc(valeur) {
    return String(valeur == null ? "" : valeur).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function norm(texte) { return S.normaliserTexte(texte); }
  function fcfa(valeur) { return S.formatFcfa(valeur); }
  function categoriesVisibles() { return S.CATEGORIES.filter(function (c) { return !c.masquee; }); }

  function texteProduit(p) {
    var bq = S.boutiqueParId(p.boutique_id);
    var axes = (p.option_axes || []).map(function (axe) {
      return (axe.valeurs || []).map(function (v) { return v.libelle; }).join(" ");
    }).join(" ");
    return norm([p.name, p.brand, p.description, p.rayon, (p.tags || []).join(" "),
      S.libelleCategorie(p.category), bq ? bq.nom : "", axes].join(" "));
  }

  function produitsFiltres() {
    var tokens = norm(etat.terme).trim().split(/\s+/).filter(Boolean);
    return S.produits().filter(function (p) {
      if (etat.categorie && p.category !== etat.categorie) return false;
      if (etat.filtre === "senegal" && !p.made_in_senegal) return false;
      if (etat.filtre === "terroir" && !p.terroir) return false;
      if (!tokens.length) return true;
      var texte = texteProduit(p);
      return tokens.every(function (token) { return texte.indexOf(token) !== -1; });
    }).sort(function (a, b) {
      return (Number(b.featured) - Number(a.featured)) || String(a.name).localeCompare(String(b.name), "fr");
    });
  }

  function renderCategories() {
    if (!refs.cats) return;
    var comptes = {};
    S.produits().forEach(function (p) { comptes[p.category] = (comptes[p.category] || 0) + 1; });
    refs.cats.textContent = "";
    categoriesVisibles().forEach(function (cat) {
      var bouton = document.createElement("button");
      bouton.type = "button";
      bouton.className = "home-cat" + (etat.categorie === cat.id ? " selected" : "");
      bouton.setAttribute("data-home-cat", cat.id);
      bouton.setAttribute("aria-pressed", etat.categorie === cat.id ? "true" : "false");
      bouton.setAttribute("aria-label", cat.libelle + " : " + cat.description);

      var visuel = document.createElement("span");
      visuel.className = "home-cat-visuel" + (cat.image ? " avec-image" : " sans-image" + " theme-" + cat.id);
      if (cat.image) visuel.style.backgroundImage = "url('" + cat.image + "')";
      var icone = document.createElement("i");
      icone.className = "fa-solid " + (cat.icone || "fa-tag");
      icone.setAttribute("aria-hidden", "true");
      visuel.appendChild(icone);

      var libelle = document.createElement("span");
      libelle.className = "home-cat-libelle";
      libelle.textContent = cat.libelle;

      var compteur = document.createElement("span");
      compteur.className = "home-cat-compteur";
      var n = comptes[cat.id] || 0;
      compteur.textContent = n + " produit" + (n > 1 ? "s" : "");

      bouton.append(visuel, libelle, compteur);
      refs.cats.appendChild(bouton);
    });
  }

  function renderFiltres() {
    if (!refs.filters) return;
    var filtres = [["tous", "Tous"], ["senegal", "Made in Sénégal"], ["terroir", "Terroir"]];
    refs.filters.textContent = "";
    filtres.forEach(function (item) {
      var bouton = document.createElement("button");
      bouton.type = "button";
      bouton.className = "home-filtre" + (etat.filtre === item[0] ? " selected" : "");
      bouton.setAttribute("data-home-filter", item[0]);
      bouton.setAttribute("aria-pressed", etat.filtre === item[0] ? "true" : "false");
      bouton.textContent = item[1];
      refs.filters.appendChild(bouton);
    });
  }

  function badgesProduit(p, infos) {
    var badges = [];
    if (infos.promo) badges.push('<span class="home-badge promo">Promo</span>');
    if (p.featured) badges.push('<span class="home-badge coeur">Coup de cœur</span>');
    if (p.terroir) badges.push('<span class="home-badge terroir">Terroir</span>');
    if (p.made_in_senegal) badges.push('<span class="home-badge senegal"><i class="fa-solid fa-location-dot" aria-hidden="true"></i> Made in Sénégal</span>');
    return badges.join("");
  }

  function carteProduit(p) {
    var infos = S.infosPrix(p);
    var bq = S.boutiqueParId(p.boutique_id);
    var nomBoutique = bq ? bq.nom : (p.boutique_nom || "SN Market");
    var marque = p.brand && norm(p.brand) !== norm(nomBoutique) ? p.brand : "";
    var epuise = S.estEpuise(p);
    var photo = p.image_url
      ? '<img src="' + esc(p.image_url) + '" alt="' + esc(p.name) + '" loading="lazy" decoding="async">'
      : "";
    return '<article class="home-produit' + (epuise ? " epuise" : "") + '" data-snm-product="' + esc(p.id) + '" tabindex="0" role="button" aria-label="Voir la fiche de ' + esc(p.name) + '">' +
      '<div class="home-produit-image' + (p.image_url ? "" : " noimg") + '">' +
        photo +
        '<span class="home-produit-image-vide" aria-hidden="true"><i class="fa-solid fa-image"></i></span>' +
        '<div class="home-produit-badges">' + badgesProduit(p, infos) + (epuise ? '<span class="home-badge rupture">Épuisé</span>' : "") + "</div>" +
      "</div>" +
      '<div class="home-produit-corps">' +
        '<span class="home-produit-cat">' + esc(S.libelleCategorie(p.category)) + "</span>" +
        "<h3>" + esc(p.name) + "</h3>" +
        '<p class="home-produit-boutique"><i class="fa-solid fa-store" aria-hidden="true"></i> ' + esc(nomBoutique) + (marque ? " · " + esc(marque) : "") + "</p>" +
        '<div class="home-produit-pied">' +
          '<p class="home-produit-prix">' +
            (infos.aPartirDe ? '<small>À partir de</small> ' : "") +
            "<strong>" + fcfa(infos.prix) + "</strong>" +
            (infos.ancien ? " <s>" + fcfa(infos.ancien) + "</s>" : "") +
          "</p>" +
          '<span class="home-produit-voir" aria-hidden="true"><i class="fa-solid fa-arrow-right"></i></span>' +
        "</div>" +
      "</div>" +
    "</article>";
  }

  function renderProduits() {
    if (!refs.rail) return;
    var liste = produitsFiltres();
    if (refs.title) {
      refs.title.textContent = etat.categorie ? S.libelleCategorie(etat.categorie) : "Produits des boutiques";
    }
    if (refs.state) {
      if (!liste.length) {
        refs.state.textContent = etat.terme || etat.categorie || etat.filtre !== "tous"
          ? "Aucun produit ne correspond à cette recherche."
          : "Les produits arrivent bientôt.";
      } else {
        refs.state.textContent = liste.length + " produit" + (liste.length > 1 ? "s" : "") +
          (etat.categorie ? " · " + S.libelleCategorie(etat.categorie) : "") +
          (etat.filtre === "senegal" ? " · Made in Sénégal" : etat.filtre === "terroir" ? " · Terroir" : "");
      }
    }
    if (!liste.length) {
      refs.rail.innerHTML = '<div class="home-vide"><i class="fa-solid fa-basket-shopping" aria-hidden="true"></i><p>Aucun produit trouvé pour le moment.</p></div>';
      if (refs.railCtl) refs.railCtl.hidden = true;
    } else {
      refs.rail.innerHTML = liste.map(carteProduit).join("");
      Array.prototype.forEach.call(refs.rail.querySelectorAll(".home-produit-image img"), function (img) {
        img.addEventListener("error", function () {
          img.style.display = "none";
          var parent = img.parentElement;
          if (parent) parent.classList.add("noimg");
        });
      });
      if (refs.railCtl) refs.railCtl.hidden = liste.length <= 1;
    }
    majFleches();
    renderBoutiquesTrouvees();
  }

  function majFleches() {
    if (!refs.rail || !refs.prev || !refs.next) return;
    var max = refs.rail.scrollWidth - refs.rail.clientWidth;
    refs.prev.disabled = refs.rail.scrollLeft <= 2;
    refs.next.disabled = max <= 2 || refs.rail.scrollLeft >= max - 2;
  }

  function defiler(direction) {
    if (!refs.rail) return;
    var carte = refs.rail.querySelector(".home-produit");
    var pas = carte ? carte.getBoundingClientRect().width + 14 : Math.max(240, refs.rail.clientWidth * .8);
    refs.rail.scrollBy({ left: direction * pas, behavior: reduit ? "auto" : "smooth" });
  }

  function renderBoutiquesTrouvees() {
    if (!refs.shopMatches) return;
    var tokens = norm(etat.terme).trim().split(/\s+/).filter(Boolean);
    if (!tokens.length) { refs.shopMatches.hidden = true; refs.shopMatches.textContent = ""; return; }
    var trouvees = S.boutiques().filter(function (b) {
      var texte = norm([b.nom, b.description, b.quartier, b.categorie].join(" "));
      return tokens.every(function (t) { return texte.indexOf(t) !== -1; });
    });
    if (!trouvees.length) { refs.shopMatches.hidden = true; refs.shopMatches.textContent = ""; return; }
    refs.shopMatches.hidden = false;
    refs.shopMatches.innerHTML = '<span class="home-shop-matches-titre">Boutiques</span>' + trouvees.map(function (b) {
      return '<a class="home-shop-match" href="boutique.html?b=' + encodeURIComponent(b.slug || b.id) + '"><i class="fa-solid fa-store" aria-hidden="true"></i> ' + esc(b.nom) + "</a>";
    }).join("");
  }

  function choisirCategorie(id) {
    etat.categorie = etat.categorie === id ? "" : id;
    Array.prototype.forEach.call(refs.cats.querySelectorAll(".home-cat"), function (b) {
      var actif = b.getAttribute("data-home-cat") === etat.categorie;
      b.classList.toggle("selected", actif);
      b.setAttribute("aria-pressed", actif ? "true" : "false");
    });
    renderProduits();
    if (etat.categorie && refs.section) refs.section.scrollIntoView({ behavior: reduit ? "auto" : "smooth", block: "start" });
  }

  function choisirFiltre(id) {
    etat.filtre = id;
    Array.prototype.forEach.call(refs.filters.querySelectorAll(".home-filtre"), function (b) {
      var actif = b.getAttribute("data-home-filter") === id;
      b.classList.toggle("selected", actif);
      b.setAttribute("aria-pressed", actif ? "true" : "false");
    });
    renderProduits();
  }

  function reinitialiser() {
    etat.categorie = "";
    etat.filtre = "tous";
    etat.terme = "";
    if (refs.input) refs.input.value = "";
    if (refs.cats) {
      Array.prototype.forEach.call(refs.cats.querySelectorAll(".home-cat"), function (b) {
        b.classList.remove("selected"); b.setAttribute("aria-pressed", "false");
      });
    }
    renderFiltres();
    renderProduits();
  }

  function brancher() {
    if (refs.cats) {
      refs.cats.addEventListener("click", function (e) {
        var bouton = e.target.closest("[data-home-cat]");
        if (bouton) choisirCategorie(bouton.getAttribute("data-home-cat"));
      });
    }
    if (refs.filters) {
      refs.filters.addEventListener("click", function (e) {
        var bouton = e.target.closest("[data-home-filter]");
        if (bouton) choisirFiltre(bouton.getAttribute("data-home-filter"));
      });
    }
    if (refs.prev) refs.prev.addEventListener("click", function () { defiler(-1); });
    if (refs.next) refs.next.addEventListener("click", function () { defiler(1); });
    if (refs.rail) refs.rail.addEventListener("scroll", majFleches, { passive: true });
    window.addEventListener("resize", majFleches);

    if (refs.input) {
      refs.input.addEventListener("input", function () {
        etat.terme = refs.input.value || "";
        renderProduits();
      });
    }
    if (refs.form) {
      refs.form.addEventListener("submit", function (e) {
        e.preventDefault();
        etat.terme = refs.input ? refs.input.value : "";
        renderProduits();
        if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        if (refs.section) refs.section.scrollIntoView({ behavior: reduit ? "auto" : "smooth", block: "start" });
      });
    }
    var reset = document.getElementById("resetFiltres");
    if (reset) reset.addEventListener("click", reinitialiser);
  }

  function rafraichirTout() {
    if (etat.categorie && !categoriesVisibles().some(function (c) { return c.id === etat.categorie; })) etat.categorie = "";
    renderCategories();
    renderFiltres();
    renderProduits();
  }

  function chargerServeur() {
    var api = window.APP_CONFIG && window.APP_CONFIG.API_URL;
    if (!api || typeof fetch !== "function") return;
    fetch(api + "/catalogue", { cache: "no-store" })
      .then(function (reponse) { return reponse.ok ? reponse.json() : null; })
      .then(function (data) {
        if (!data || !Array.isArray(data.produits)) return;
        S.fusionnerServeur(data);
        rafraichirTout();
      })
      .catch(function () { /* hors ligne : catalogue local conservé */ });
  }

  function init() {
    refs = {
      section: document.getElementById("homeProducts"),
      cats: document.getElementById("homeCats"),
      rail: document.getElementById("homeProductRail"),
      filters: document.getElementById("homeProductFilters"),
      title: document.getElementById("homeProductsTitle"),
      state: document.getElementById("homeProductState"),
      shopMatches: document.getElementById("homeShopMatches"),
      railCtl: document.getElementById("homeRailCtl"),
      prev: document.getElementById("homeRailPrev"),
      next: document.getElementById("homeRailNext"),
      input: document.getElementById("rechercheBoutiques"),
      form: document.getElementById("rechercheForm")
    };
    if (!refs.cats || !refs.rail) return;
    renderCategories();
    renderFiltres();
    brancher();
    renderProduits();
    chargerServeur();
  }

  if (document.readyState === "loading" && !document.getElementById("homeCats")) document.addEventListener("DOMContentLoaded", init);
  else init();

  window.SNMHome = {
    etat: etat,
    rafraichir: rafraichirTout,
    produitsFiltres: produitsFiltres
  };
})();
