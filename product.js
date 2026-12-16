/* SN Market — fiche produit dynamique.
   Rendu DOM, sélection des axes, prix/image/stock, état Épuisé et ajout au panier local. */
(function () {
  "use strict";

  var S = window.SNMCatalogue;
  if (!S) { console.error("SNMCatalogue est requis avant product.js"); return; }

  var modal = null;
  var etat = null;
  var focusAvant = null;

  function esc(valeur) {
    return String(valeur == null ? "" : valeur).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function fcfa(valeur) { return S.formatFcfa(valeur); }
  function norm(valeur) { return S.normaliserTexte(valeur).trim(); }

  function axesProduit(produit) {
    if (!produit || !produit.has_variants || !Array.isArray(produit.option_axes)) return [];
    return produit.option_axes.filter(function (a) { return a && Array.isArray(a.valeurs) && a.valeurs.length; });
  }

  function variantesProduit(produit) {
    return produit && Array.isArray(produit.variants) ? produit.variants : [];
  }

  function valeurDe(axe, valeurId) {
    return (axe.valeurs || []).filter(function (v) { return String(v.id) === String(valeurId); })[0] || null;
  }

  function memeValeur(a, b) { return norm(a) === norm(b); }

  function varianteCorrespond(produit, selection) {
    var axes = axesProduit(produit);
    return variantesProduit(produit).filter(function (v) {
      var options = v.options && typeof v.options === "object" ? v.options : {};
      return axes.every(function (axe) { return memeValeur(options[axe.id], selection[axe.id]); });
    })[0] || null;
  }

  function varianteExistePourValeur(produit, axeId, valeurId, selection) {
    var axes = axesProduit(produit);
    var autres = axes.filter(function (a) { return a.id !== axeId; });
    return variantesProduit(produit).some(function (v) {
      if (!memeValeur(v.options && v.options[axeId], valeurId)) return false;
      return autres.every(function (axe) { return memeValeur(v.options && v.options[axe.id], selection[axe.id]); });
    });
  }

  function varianteEnStockPourValeur(produit, axeId, valeurId, selection) {
    var axes = axesProduit(produit);
    var autres = axes.filter(function (a) { return a.id !== axeId; });
    return variantesProduit(produit).some(function (v) {
      if (!memeValeur(v.options && v.options[axeId], valeurId)) return false;
      if (v.est_disponible === false || S.stockEpuise(v.stock)) return false;
      return autres.every(function (axe) { return memeValeur(v.options && v.options[axe.id], selection[axe.id]); });
    });
  }

  function selectionInitiale(produit) {
    var axes = axesProduit(produit);
    var selection = {};
    if (!axes.length) return selection;
    var variantes = variantesProduit(produit);
    var modele = variantes.filter(function (v) { return v.est_disponible !== false && !S.stockEpuise(v.stock); })[0] || variantes[0] || {};
    axes.forEach(function (axe) {
      var choix = modele.options && valeurDe(axe, modele.options[axe.id]);
      if (!choix) choix = axe.valeurs[0];
      selection[axe.id] = choix ? choix.id : "";
    });
    return selection;
  }

  function valeurCouleurSelectionnee(produit, selection) {
    var axe = axesProduit(produit).filter(function (a) { return a.id === "couleur"; })[0];
    return axe ? valeurDe(axe, selection.couleur) : null;
  }

  function imageCourante(produit, variante) {
    var couleur = valeurCouleurSelectionnee(produit, etat.selection);
    return (variante && variante.image_url) || (couleur && couleur.image_url) || produit.image_url || "";
  }

  function blocImage(src, alt) {
    var image = src
      ? '<img src="' + esc(src) + '" alt="' + esc(alt) + '" onerror="this.hidden=true;this.parentElement.classList.add(\'snm-product-noimg\')">'
      : "";
    return '<div class="snm-product-img' + (src ? "" : " snm-product-noimg") + '">' + image +
      '<span class="snm-product-noimg-ico" aria-hidden="true"><i class="fa-solid fa-image"></i></span></div>';
  }

  function htmlOptions(produit) {
    var axes = axesProduit(produit);
    if (!axes.length) return "";
    return axes.map(function (axe) {
      var estCouleur = axe.id === "couleur";
      var boutons = (axe.valeurs || []).map(function (v) {
        var selectionne = memeValeur(etat.selection[axe.id], v.id);
        var existe = varianteExistePourValeur(produit, axe.id, v.id, etat.selection);
        var enStock = varianteEnStockPourValeur(produit, axe.id, v.id, etat.selection);
        var classes = "snm-option" + (estCouleur ? " snm-option-couleur" : "") + (selectionne ? " selected" : "") + (!enStock ? " out" : "");
        var contenu = "";
        if (estCouleur) {
          var style = v.hex ? ' style="background:' + esc(v.hex) + '"' : "";
          var swatch = v.image_url
            ? '<span class="snm-swatch snm-swatch-photo"><img src="' + esc(v.image_url) + '" alt=""></span>'
            : '<span class="snm-swatch"' + style + "></span>";
          contenu = swatch + '<span class="snm-option-lib">' + esc(v.libelle) + "</span>";
        } else {
          contenu = esc(v.libelle);
        }
        return '<button type="button" class="' + classes + '" role="radio" aria-checked="' + (selectionne ? "true" : "false") + '"' +
          (existe ? "" : " disabled") + ' data-snm-axis="' + esc(axe.id) + '" data-snm-value="' + esc(v.id) + '"' +
          ' title="' + esc(v.libelle) + (enStock ? "" : " (épuisé)") + '">' + contenu + "</button>";
      }).join("");
      return '<div class="snm-choix">' +
        '<div class="snm-choix-titre"><span>' + esc(axe.libelle || axe.id) + "</span>" +
        (etat.selection[axe.id] ? '<small>' + esc((valeurDe(axe, etat.selection[axe.id]) || {}).libelle || "") + "</small>" : "") +
        '</div><div class="snm-options' + (estCouleur ? " snm-options-couleur" : "") + '" role="radiogroup" aria-label="' + esc(axe.libelle || axe.id) + '">' +
        boutons + "</div></div>";
    }).join("");
  }

  function texteStock(produit, variante) {
    var stock = variante ? variante.stock : (produit.has_variants ? null : produit.stock);
    if ((variante && variante.est_disponible === false) || (!variante && !produit.has_variants && produit.est_disponible === false)) {
      return { texte: "Indisponible", classe: " epuise" };
    }
    if (!S.stockGere(stock)) return { texte: "Disponible", classe: "" };
    var n = Number(stock);
    if (n <= 0) return { texte: "Épuisé", classe: " epuise" };
    if (n <= 5) return { texte: "Plus que " + n + " en stock", classe: " faible" };
    return { texte: "Stock disponible : " + n, classe: "" };
  }

  function rendre() {
    if (!modal || !etat) return;
    var p = etat.produit;
    var axes = axesProduit(p);
    var avecVariantes = axes.length > 0;
    var variante = avecVariantes ? varianteCorrespond(p, etat.selection) : null;
    var prix = variante
      ? S.prixEffectif(variante)
      : (avecVariantes ? S.infosPrix(p) : S.prixEffectif(p));
    var boutique = S.boutiqueParId(p.boutique_id);
    var nomBoutique = boutique ? boutique.nom : (p.boutique_nom || "SN Market");
    var marque = p.brand && S.normaliserTexte(p.brand) !== S.normaliserTexte(nomBoutique) ? p.brand : "";
    var stockInfo = texteStock(p, variante);
    var epuise = avecVariantes
      ? (!variante || variante.est_disponible === false || S.stockEpuise(variante.stock))
      : (p.est_disponible === false || S.stockEpuise(p.stock));
    var max = 20;
    var stockCourant = variante ? variante.stock : (avecVariantes ? null : p.stock);
    if (S.stockGere(stockCourant) && Number(stockCourant) > 0) max = Math.min(20, Number(stockCourant));
    if (etat.quantite > max) etat.quantite = max;
    if (etat.quantite < 1) etat.quantite = 1;
    var libelleBouton = epuise ? "Épuisé" : "Ajouter au panier";
    if (avecVariantes && !variante) libelleBouton = "Combinaison indisponible";
    var badges = [];
    if (prix.promo) badges.push('<span class="snm-badge promo">Promo</span>');
    if (p.terroir) badges.push('<span class="snm-badge terroir">Terroir</span>');
    if (p.made_in_senegal) badges.push('<span class="snm-badge senegal"><i class="fa-solid fa-location-dot" aria-hidden="true"></i> Made in Sénégal</span>');
    var prixHtml = '<span class="snm-prix-actuel">' + fcfa(prix.prix) + "</span>" +
      (prix.ancien ? ' <s class="snm-prix-ancien">' + fcfa(prix.ancien) + "</s>" : "");
    if (!variante && avecVariantes && prix.aPartirDe) prixHtml = '<small class="snm-apartir">À partir de</small> ' + prixHtml;

    modal.innerHTML =
      '<div class="snm-product-card" role="document">' +
        '<button type="button" class="snm-product-close" data-snm-close aria-label="Fermer la fiche produit"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>' +
        '<div class="snm-product-media">' +
          blocImage(imageCourante(p, variante), p.name) +
          '<div class="snm-product-badges">' + badges.join("") + "</div>" +
        "</div>" +
        '<div class="snm-product-body">' +
          '<p class="snm-product-kicker">' + esc(S.libelleCategorie(p.category)) + (p.rayon ? " · " + esc(p.rayon) : "") + "</p>" +
          '<h2 id="snmProductTitle">' + esc(p.name) + "</h2>" +
          '<p class="snm-product-shop"><i class="fa-solid fa-store" aria-hidden="true"></i> ' + esc(nomBoutique) + (marque ? " · " + esc(marque) : "") + "</p>" +
          '<div class="snm-product-prix">' + prixHtml + "</div>" +
          '<p class="snm-product-stock' + stockInfo.classe + '">' + esc(stockInfo.texte) + "</p>" +
          (p.description ? '<p class="snm-product-desc">' + esc(p.description) + "</p>" : "") +
          htmlOptions(p) +
          '<div class="snm-product-actions">' +
            '<div class="snm-qte" aria-label="Quantité">' +
              '<button type="button" data-snm-qte="-1" aria-label="Diminuer la quantité"' + (epuise || etat.quantite <= 1 ? " disabled" : "") + '><i class="fa-solid fa-minus" aria-hidden="true"></i></button>' +
              '<span aria-live="polite">' + etat.quantite + "</span>" +
              '<button type="button" data-snm-qte="1" aria-label="Augmenter la quantité"' + (epuise || etat.quantite >= max ? " disabled" : "") + '><i class="fa-solid fa-plus" aria-hidden="true"></i></button>' +
            "</div>" +
            '<button type="button" class="snm-add"' + (epuise ? " disabled" : "") + ' data-snm-add><i class="fa-solid ' + (epuise ? "fa-ban" : "fa-cart-plus") + '" aria-hidden="true"></i> ' + libelleBouton + "</button>" +
          "</div>" +
          '<p class="snm-product-toast" id="snmProductToast" role="status" aria-live="polite"></p>' +
        "</div>" +
      "</div>";
    brancher();
  }

  function brancher() {
    if (!modal) return;
    var fermer = modal.querySelector("[data-snm-close]");
    if (fermer) fermer.addEventListener("click", fermerFiche);
    modal.querySelectorAll("[data-snm-axis]").forEach(function (bouton) {
      bouton.addEventListener("click", function () {
        if (!etat) return;
        var axisId = bouton.getAttribute("data-snm-axis");
        var valeurId = bouton.getAttribute("data-snm-value");
        etat.selection[axisId] = valeurId;
        etat.quantite = 1;
        rendre();
        var refocus = modal.querySelector('[data-snm-axis="' + axisId.replace(/"/g, "") + '"][data-snm-value="' + valeurId.replace(/"/g, "") + '"]');
        if (refocus) refocus.focus();
      });
    });
    modal.querySelectorAll("[data-snm-qte]").forEach(function (bouton) {
      bouton.addEventListener("click", function () {
        if (!etat) return;
        var delta = Number(bouton.getAttribute("data-snm-qte"));
        etat.quantite = Math.max(1, Math.min(20, etat.quantite + delta));
        rendre();
      });
    });
    var ajouter = modal.querySelector("[data-snm-add]");
    if (ajouter) ajouter.addEventListener("click", ajouterAuPanier);
  }

  function ajouterAuPanier() {
    if (!etat) return;
    var p = etat.produit;
    var axes = axesProduit(p);
    var variante = axes.length ? varianteCorrespond(p, etat.selection) : null;
    var resultat = S.ajouterAuPanier(p, variante, etat.quantite);
    var toast = modal.querySelector("#snmProductToast");
    if (resultat.ok) {
      if (toast) {
        toast.textContent = "Ajouté au panier : " + p.name + (resultat.ligne.label ? " (" + resultat.ligne.label + ")" : "") + " × " + etat.quantite + ".";
        toast.classList.add("ok");
      }
      var bouton = modal.querySelector("[data-snm-add]");
      if (bouton) {
        bouton.classList.add("added");
        var libelle = bouton.lastChild;
        if (libelle) libelle.textContent = " Ajouté au panier";
      }
    } else if (toast) {
      toast.textContent = resultat.message || "Ajout au panier impossible.";
      toast.classList.remove("ok");
    }
  }

  function creerModal() {
    if (modal) return modal;
    modal = document.createElement("div");
    modal.className = "snm-product-modal";
    modal.id = "snmProductModal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", "snmProductTitle");
    modal.hidden = true;
    modal.addEventListener("click", function (e) { if (e.target === modal) fermerFiche(); });
    document.body.appendChild(modal);
    return modal;
  }

  function ouvrir(produitId) {
    if (!produitId) return;
    var p = typeof produitId === "string" ? S.produit(produitId) : produitId;
    if (!p) return;
    creerModal();
    focusAvant = document.activeElement;
    etat = { produit: p, selection: selectionInitiale(p), quantite: 1 };
    modal.hidden = false;
    modal.classList.add("open");
    document.body.classList.add("snm-modal-open");
    rendre();
    var boutonFermer = modal.querySelector("[data-snm-close]");
    if (boutonFermer) boutonFermer.focus();
  }

  function fermerFiche() {
    if (!modal || modal.hidden) return;
    modal.classList.remove("open");
    modal.hidden = true;
    modal.innerHTML = "";
    document.body.classList.remove("snm-modal-open");
    etat = null;
    if (focusAvant && typeof focusAvant.focus === "function") { try { focusAvant.focus(); } catch (e) { /* ignoré */ } }
  }

  function activerDeclencheurs() {
    document.addEventListener("click", function (e) {
      if (e.target.closest("[data-snm-close]")) return;
      var declencheur = e.target.closest("[data-snm-product]");
      if (!declencheur) return;
      if (e.target.closest("a[href], button[data-snm-product-action]")) return;
      ouvrir(declencheur.getAttribute("data-snm-product"));
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && modal && !modal.hidden) { fermerFiche(); return; }
      var cible = e.target.closest && e.target.closest("[data-snm-product]");
      if (cible && (e.key === "Enter" || e.key === " ")) {
        if (cible.tagName === "ARTICLE" || cible.tagName === "DIV") {
          e.preventDefault();
          ouvrir(cible.getAttribute("data-snm-product"));
        }
      }
    });
  }

  function ouvrirDepuisUrl() {
    try {
      var id = new URLSearchParams(location.search).get("produit");
      if (id && S.produit(id)) ouvrir(id);
    } catch (e) { /* ignoré */ }
  }

  activerDeclencheurs();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ouvrirDepuisUrl);
  else ouvrirDepuisUrl();

  window.SNMProduct = {
    ouvrir: ouvrir,
    fermer: fermerFiche,
    axesProduit: axesProduit,
    selectionInitiale: selectionInitiale,
    varianteCorrespond: varianteCorrespond
  };
})();
