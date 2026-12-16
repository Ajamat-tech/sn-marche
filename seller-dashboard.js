/* SN Market — formulaire vendeur en 3 étapes pour le catalogue à variantes.
   S'appuie sur SNMCatalogue (catalogue-store.js) sans modifier le backend existant. */
(function () {
  "use strict";

  var S = window.SNMCatalogue;
  if (!S) { console.error("SNMCatalogue est requis avant seller-dashboard.js"); return; }

  var etat = etatVide();
  var ui = { detailsOuvert: false, filtreListe: "", toastMinuteur: null };
  var refs = {};
  var dernierFocus = null;

  function etatVide() {
    return {
      mode: "create", id: null, etape: 1,
      boutique_id: "ma-boutique", name: "", brand: "", category: "alimentation", rayon: "", shop_collection: "", description: "", tags: "",
      image_url: "", image_chargement: false,
      made_in_senegal: false, terroir: false, featured: false,
      has_variants: true,
      axes: [],
      brouillons: {},
      variantes: {},
      price_fcfa: "", promo_price_fcfa: "", stock: ""
    };
  }

  function esc(valeur) {
    return String(valeur == null ? "" : valeur).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function notifier(message) {
    if (typeof window.toast === "function") { try { window.toast(message); return; } catch (e) { /* fallback */ } }
    var t = document.getElementById("toast");
    if (!t) return;
    t.textContent = message;
    t.classList.remove("hidden");
    clearTimeout(ui.toastMinuteur);
    ui.toastMinuteur = setTimeout(function () { t.classList.add("hidden"); }, 2600);
  }

  function apiUrl() { return (window.APP_CONFIG && window.APP_CONFIG.API_URL) || ""; }
  function jetonVendeur() {
    try { return sessionStorage.getItem("token") || ""; } catch (e) { return ""; }
  }
  function boutiqueSession() {
    try { return sessionStorage.getItem("boutiqueId") || ""; } catch (e) { return ""; }
  }
  function roleVendeur() {
    try { return sessionStorage.getItem("role") || ""; } catch (e) { return ""; }
  }
  function estAdmin() { return roleVendeur() === "admin"; }
  function modeServeur() { return Boolean(apiUrl() && jetonVendeur()); }

  function boutiquesVisibles() {
    var toutes = S.boutiques();
    if (!modeServeur() || estAdmin()) return toutes;
    var propre = boutiqueSession();
    if (!propre) return toutes;
    var filtrees = toutes.filter(function (b) { return b.id === propre; });
    return filtrees.length ? filtrees : toutes;
  }

  function produitsVisibles() {
    var produits = S.produits();
    if (!modeServeur() || estAdmin()) return produits;
    var propre = boutiqueSession();
    return propre ? produits.filter(function (p) { return p.boutique_id === propre; }) : produits;
  }

  function produitModifiable(p) {
    if (!p) return false;
    if (!modeServeur()) return true;
    if (!estAdmin() && boutiqueSession() && p.boutique_id !== boutiqueSession()) return false;
    return /^[a-z0-9-]{2,120}$/.test(String(p.id || ""));
  }

  async function televerserImage(dataUrl, boutiqueId) {
    if (!dataUrl || dataUrl.indexOf("data:image/") !== 0) return dataUrl;
    var base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
    var corps = { data: base64 };
    if (estAdmin() && boutiqueId) corps.boutique_id = boutiqueId;
    var reponse = await fetch(apiUrl() + "/vendeur-image", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + jetonVendeur() },
      body: JSON.stringify(corps)
    });
    var data = await reponse.json().catch(function () { return {}; });
    if (reponse.status === 401 || reponse.status === 403) throw new Error("Session expirée. Reconnectez-vous puis réessayez.");
    if (!reponse.ok || !data.url) throw new Error(data.error || "Envoi de la photo impossible.");
    return data.url;
  }

  async function enregistrerServeur(donnees) {
    var payload = JSON.parse(JSON.stringify(donnees));
    if (!estAdmin()) delete payload.boutique_id;
    if (payload.image_url) payload.image_url = await televerserImage(payload.image_url, payload.boutique_id);
    if (Array.isArray(payload.option_axes)) {
      for (var i = 0; i < payload.option_axes.length; i++) {
        var valeurs = payload.option_axes[i].valeurs || [];
        for (var j = 0; j < valeurs.length; j++) {
          if (valeurs[j] && valeurs[j].image_url) valeurs[j].image_url = await televerserImage(valeurs[j].image_url, payload.boutique_id);
        }
      }
    }
    if (Array.isArray(payload.variants)) {
      for (var k = 0; k < payload.variants.length; k++) {
        if (payload.variants[k] && payload.variants[k].image_url) {
          payload.variants[k].image_url = await televerserImage(payload.variants[k].image_url, payload.boutique_id);
        }
      }
    }
    var reponse = await fetch(apiUrl() + "/vendeur-produit-variantes", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + jetonVendeur() },
      body: JSON.stringify(payload)
    });
    var data = await reponse.json().catch(function () { return {}; });
    if (reponse.status === 401 || reponse.status === 403) throw new Error("Session expirée. Reconnectez-vous puis réessayez.");
    if (!reponse.ok || !data.produit) throw new Error(data.error || "Enregistrement du produit impossible.");
    return data.produit;
  }

  async function supprimerServeur(id, boutiqueId) {
    var corps = { action: "supprimer", id: id };
    if (estAdmin() && boutiqueId) corps.boutique_id = boutiqueId;
    var reponse = await fetch(apiUrl() + "/vendeur-produit-variantes", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + jetonVendeur() },
      body: JSON.stringify(corps)
    });
    var data = await reponse.json().catch(function () { return {}; });
    if (reponse.status === 401 || reponse.status === 403) throw new Error("Session expirée. Reconnectez-vous puis réessayez.");
    if (!reponse.ok) throw new Error(data.error || "Suppression impossible.");
  }

  function cleOptions(options) {
    var o = options || {};
    return Object.keys(o).sort().map(function (k) { return k + "=" + String(o[k]); }).join("|");
  }

  function axeParId(id) {
    for (var i = 0; i < etat.axes.length; i++) if (etat.axes[i].id === id) return etat.axes[i];
    return null;
  }

  function axesTries() {
    var tries = [];
    S.ORDRE_AXES.forEach(function (id) { var a = axeParId(id); if (a) tries.push(a); });
    etat.axes.forEach(function (a) { if (tries.indexOf(a) === -1) tries.push(a); });
    return tries;
  }

  function axesValides() {
    return axesTries().filter(function (a) { return a.valeurs && a.valeurs.length > 0; });
  }

  function idValeurUnique(axe, baseId) {
    var id = baseId || "valeur", n = 2;
    while (axe.valeurs.some(function (v) { return v.id === id; })) { id = baseId + "-" + n; n += 1; }
    return id;
  }

  function definirErreur(message) {
    if (refs.error) refs.error.textContent = message || "";
  }

  // ===== Compression d'image côté client =====
  function compresserImage(fichier, dimensionMax, qualite) {
    return new Promise(function (resolve, reject) {
      if (!fichier || !/^image\//.test(fichier.type || "")) { reject(new Error("Choisissez une image (JPG, PNG ou WebP).")); return; }
      if (fichier.size > 8 * 1024 * 1024) { reject(new Error("Image trop lourde (8 Mo maximum).")); return; }
      var lecteur = new FileReader();
      lecteur.onerror = function () { reject(new Error("Impossible de lire cette image.")); };
      lecteur.onload = function () {
        var img = new Image();
        img.onerror = function () { reject(new Error("Format d'image non reconnu.")); };
        img.onload = function () {
          var largeur = img.naturalWidth || img.width, hauteur = img.naturalHeight || img.height;
          if (!largeur || !hauteur) { reject(new Error("Image vide ou illisible.")); return; }
          var echelle = Math.min(1, (dimensionMax || 900) / Math.max(largeur, hauteur));
          var w = Math.max(1, Math.round(largeur * echelle)), h = Math.max(1, Math.round(hauteur * echelle));
          var canvas = document.createElement("canvas");
          canvas.width = w; canvas.height = h;
          var ctx = canvas.getContext("2d");
          if (!ctx) { reject(new Error("Compression d'image indisponible sur cet appareil.")); return; }
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          var data = canvas.toDataURL("image/webp", qualite || 0.78);
          if (data.indexOf("data:image/webp") !== 0) data = canvas.toDataURL("image/jpeg", 0.82);
          if (!data || data.length < 32) { reject(new Error("La compression de l'image a échoué.")); return; }
          resolve(data);
        };
        img.src = String(lecteur.result);
      };
      lecteur.readAsDataURL(fichier);
    });
  }

  // ===== Interface =====
  var MODAL_HTML = `
  <div id="sdModal" class="sd-modal" hidden>
    <div class="sd-card" role="dialog" aria-modal="true" aria-labelledby="sdTitle">
      <div class="sd-head">
        <div>
          <p class="sd-kicker">Catalogue SN Market</p>
          <h2 id="sdTitle">Nouveau produit</h2>
        </div>
        <button type="button" class="sd-close" id="sdClose" aria-label="Fermer le formulaire"><i class="fa-solid fa-xmark"></i></button>
      </div>
      <ol class="sd-steps" aria-label="Étapes du formulaire">
        <li data-sd-step-indicator="1"><span>1</span> Produit</li>
        <li data-sd-step-indicator="2"><span>2</span> Variantes</li>
        <li data-sd-step-indicator="3"><span>3</span> Prix &amp; récap</li>
      </ol>
      <form id="sdForm" novalidate>
        <div class="sd-scroll">
          <p class="sd-error" id="sdError" role="alert"></p>
          <section class="sd-panel" data-sd-panel="1" aria-label="Informations du produit">
            <div class="sd-grid2">
              <label class="sd-field">Boutique
                <select id="sdBoutique"></select>
              </label>
              <label class="sd-field">Catégorie
                <select id="sdCategorie"></select>
              </label>
              <label class="sd-field">Nom du produit *
                <input id="sdName" type="text" maxlength="80" placeholder="ex : Parfum Vanille 100 ml" autocomplete="off">
              </label>
              <label class="sd-field">Marque
                <input id="sdMarque" type="text" maxlength="60" placeholder="ex : Agrado" autocomplete="off">
              </label>
              <label class="sd-field">Rayon / sous-catégorie
                <input id="sdRayon" type="text" maxlength="60" list="sdRayonList" placeholder="ex : Parfums" autocomplete="off">
                <datalist id="sdRayonList"></datalist>
              </label>
              <label class="sd-field">Collection / univers <small>(optionnel)</small>
                <input id="sdCollection" type="text" maxlength="60" placeholder="ex : Nouveautés, Terroir" autocomplete="off">
              </label>
              <label class="sd-field">Mots-clés <small>(séparés par des virgules)</small>
                <input id="sdTags" type="text" maxlength="160" placeholder="ex : parfum, vanille, femme" autocomplete="off">
              </label>
            </div>
            <label class="sd-field">Description
              <textarea id="sdDescription" rows="3" maxlength="500" placeholder="Matière, utilisation, particularités..."></textarea>
            </label>
            <div class="sd-photo">
              <div class="sd-photo-box" id="sdPhotoBox">
                <img id="sdImagePreview" alt="Aperçu de la photo du produit" hidden>
                <span id="sdImageVide"><i class="fa-solid fa-camera" aria-hidden="true"></i></span>
              </div>
              <div class="sd-photo-actions">
                <label class="sd-btn ghost" for="sdImageFile"><i class="fa-solid fa-upload" aria-hidden="true"></i> Choisir une photo</label>
                <input type="file" id="sdImageFile" accept="image/webp,image/png,image/jpeg" hidden>
                <button type="button" class="sd-btn ghost danger" id="sdImageRemove" hidden><i class="fa-solid fa-trash" aria-hidden="true"></i> Retirer</button>
                <p class="sd-hint" id="sdImageHint">Photo convertie automatiquement en WebP pour un chargement rapide.</p>
              </div>
            </div>
            <div class="sd-checks">
              <label><input type="checkbox" id="sdMadeInSenegal"> <span>Made in Sénégal</span></label>
              <label><input type="checkbox" id="sdTerroir"> <span>Produit du terroir</span></label>
              <label><input type="checkbox" id="sdFeatured"> <span>Mettre en avant</span></label>
            </div>
          </section>

          <section class="sd-panel" data-sd-panel="2" hidden aria-label="Axes et valeurs des variantes">
            <label class="sd-toggle">
              <input type="checkbox" id="sdHasVariants">
              <span>Ce produit a des variantes (poids, volume, taille, couleur…)</span>
            </label>
            <p class="sd-hint" id="sdVariantsHint"></p>
            <div id="sdAxesWrap">
              <div class="sd-axis-checks" id="sdAxesChecks" role="group" aria-label="Choisir les axes de variantes"></div>
              <div id="sdAxesEditeurs"></div>
            </div>
          </section>

          <section class="sd-panel" data-sd-panel="3" hidden aria-label="Prix, stock et récapitulatif">
            <div id="sdEtape3Corps"></div>
          </section>
        </div>
        <div class="sd-foot">
          <button type="button" class="sd-btn ghost" id="sdPrev"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Précédent</button>
          <button type="button" class="sd-btn primary" id="sdNext">Suivant <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></button>
          <button type="submit" class="sd-btn primary" id="sdSave" hidden><i class="fa-solid fa-check" aria-hidden="true"></i> Enregistrer le produit</button>
        </div>
      </form>
    </div>
  </div>`;

  function injecterInterface() {
    var boutonExistant = document.getElementById("newProductBtn");
    if (!boutonExistant || document.getElementById("sdOpenBtn")) return false;
    var ouvrir = document.createElement("button");
    ouvrir.type = "button";
    ouvrir.id = "sdOpenBtn";
    ouvrir.className = "sd-open";
    ouvrir.innerHTML = '<i class="fa-solid fa-layer-group" aria-hidden="true"></i> Nouveau produit à variantes';
    boutonExistant.parentNode.insertBefore(ouvrir, boutonExistant.nextSibling);

    var zone = document.createElement("div");
    zone.id = "sdManage";
    zone.className = "sd-manage";
    boutonExistant.parentNode.insertBefore(zone, ouvrir.nextSibling);

    document.body.insertAdjacentHTML("beforeend", MODAL_HTML);
    return true;
  }

  function collecterRefs() {
    refs = {
      modal: document.getElementById("sdModal"),
      card: document.querySelector("#sdModal .sd-card"),
      title: document.getElementById("sdTitle"),
      close: document.getElementById("sdClose"),
      form: document.getElementById("sdForm"),
      scroll: document.querySelector("#sdModal .sd-scroll"),
      error: document.getElementById("sdError"),
      prev: document.getElementById("sdPrev"),
      next: document.getElementById("sdNext"),
      save: document.getElementById("sdSave"),
      panels: Array.prototype.slice.call(document.querySelectorAll("#sdModal [data-sd-panel]")),
      indicators: Array.prototype.slice.call(document.querySelectorAll("#sdModal [data-sd-step-indicator]")),
      boutique: document.getElementById("sdBoutique"),
      categorie: document.getElementById("sdCategorie"),
      name: document.getElementById("sdName"),
      marque: document.getElementById("sdMarque"),
      rayon: document.getElementById("sdRayon"),
      rayonList: document.getElementById("sdRayonList"),
      collection: document.getElementById("sdCollection"),
      tags: document.getElementById("sdTags"),
      description: document.getElementById("sdDescription"),
      photoBox: document.getElementById("sdPhotoBox"),
      imagePreview: document.getElementById("sdImagePreview"),
      imageVide: document.getElementById("sdImageVide"),
      imageFile: document.getElementById("sdImageFile"),
      imageRemove: document.getElementById("sdImageRemove"),
      imageHint: document.getElementById("sdImageHint"),
      madeIn: document.getElementById("sdMadeInSenegal"),
      terroir: document.getElementById("sdTerroir"),
      featured: document.getElementById("sdFeatured"),
      hasVariants: document.getElementById("sdHasVariants"),
      variantsHint: document.getElementById("sdVariantsHint"),
      axesWrap: document.getElementById("sdAxesWrap"),
      axesChecks: document.getElementById("sdAxesChecks"),
      axesEditeurs: document.getElementById("sdAxesEditeurs"),
      etape3: document.getElementById("sdEtape3Corps"),
      manage: document.getElementById("sdManage"),
      openBtn: document.getElementById("sdOpenBtn")
    };
  }

  function majRayonList() {
    if (!refs.categorie || !refs.rayonList) return;
    var cat = S.categoriesParId(refs.categorie.value);
    refs.rayonList.innerHTML = (cat && cat.sousCategories ? cat.sousCategories : []).map(function (s) {
      return '<option value="' + esc(s) + '"></option>';
    }).join("");
  }

  function majApercuImage(message) {
    if (!refs.imagePreview) return;
    if (etat.image_url) {
      refs.imagePreview.src = etat.image_url;
      refs.imagePreview.hidden = false;
      refs.imageVide.hidden = true;
      refs.imageRemove.hidden = false;
    } else {
      refs.imagePreview.removeAttribute("src");
      refs.imagePreview.hidden = true;
      refs.imageVide.hidden = false;
      refs.imageRemove.hidden = true;
    }
    if (refs.imageHint) refs.imageHint.textContent = message || "Photo convertie automatiquement en WebP pour un chargement rapide.";
  }

  function remplirEtape1() {
    var boutiques = boutiquesVisibles();
    refs.boutique.innerHTML = boutiques.map(function (b) {
      return '<option value="' + esc(b.id) + '">' + esc(b.nom) + "</option>";
    }).join("");
    refs.categorie.innerHTML = S.CATEGORIES.map(function (c) {
      return '<option value="' + esc(c.id) + '">' + esc(c.libelle) + "</option>";
    }).join("");
    if (!boutiques.some(function (b) { return b.id === etat.boutique_id; })) {
      etat.boutique_id = boutiques.length ? boutiques[0].id : "ma-boutique";
    }
    refs.boutique.value = etat.boutique_id;
    if (!refs.boutique.value) refs.boutique.value = "ma-boutique";
    refs.categorie.value = etat.category;
    if (!refs.categorie.value) refs.categorie.value = S.CATEGORIES[0].id;
    refs.name.value = etat.name || "";
    refs.marque.value = etat.brand || "";
    refs.rayon.value = etat.rayon || "";
    if (refs.collection) refs.collection.value = etat.shop_collection || "";
    refs.tags.value = etat.tags || "";
    refs.description.value = etat.description || "";
    refs.madeIn.checked = etat.made_in_senegal === true;
    refs.terroir.checked = etat.terroir === true;
    refs.featured.checked = etat.featured === true;
    refs.imageFile.value = "";
    majRayonList();
    majApercuImage();
  }

  function lireEtape1() {
    etat.boutique_id = refs.boutique.value || "ma-boutique";
    etat.name = refs.name.value.trim();
    etat.category = refs.categorie.value || "alimentation";
    etat.brand = refs.marque.value.trim();
    etat.rayon = refs.rayon.value.trim();
    if (refs.collection) etat.shop_collection = refs.collection.value.trim();
    etat.tags = refs.tags.value.trim();
    etat.description = refs.description.value.trim();
    etat.made_in_senegal = refs.madeIn.checked;
    etat.terroir = refs.terroir.checked;
    etat.featured = refs.featured.checked;
  }

  function validerEtape1() {
    lireEtape1();
    if (etat.image_chargement) { definirErreur("La compression de la photo est en cours. Patientez un instant."); return false; }
    if (etat.name.length < 2) { definirErreur("Indiquez le nom du produit (2 caractères minimum)."); return false; }
    if (!S.categoriesParId(etat.category)) { definirErreur("Choisissez une catégorie."); return false; }
    if (!S.boutiqueParId(etat.boutique_id)) { definirErreur("Choisissez une boutique."); return false; }
    definirErreur("");
    return true;
  }

  // ===== Étape 2 : axes et valeurs =====
  function renderEtape2() {
    refs.hasVariants.checked = etat.has_variants === true;
    refs.axesWrap.hidden = !etat.has_variants;
    refs.variantsHint.textContent = etat.has_variants
      ? "Cochez les axes utiles, puis ajoutez leurs valeurs. Chaque croisement deviendra une variante à l'étape 3."
      : "Produit sans variante : vous renseignerez directement son prix et son stock à l'étape 3.";

    refs.axesChecks.innerHTML = S.ORDRE_AXES.map(function (id) {
      var axe = S.AXES[id];
      var actif = Boolean(axeParId(id));
      return '<label class="sd-axis-check' + (actif ? " on" : "") + '">' +
        '<input type="checkbox" data-sd-axis="' + esc(id) + '"' + (actif ? " checked" : "") + ">" +
        '<span><i class="fa-solid ' + esc(axe.icone) + '" aria-hidden="true"></i> ' + esc(axe.libelle) + "</span>" +
      "</label>";
    }).join("");

    renderAxesEditeurs();
  }

  function renderAxesEditeurs() {
    if (!etat.has_variants) { refs.axesEditeurs.innerHTML = ""; return; }
    var actifs = axesTries();
    if (!actifs.length) {
      refs.axesEditeurs.innerHTML = '<p class="sd-empty">Cochez au moins un axe ci-dessus pour définir vos variantes.</p>';
      return;
    }
    refs.axesEditeurs.innerHTML = actifs.map(function (axe) {
      var def = S.AXES[axe.id] || { libelle: axe.id, icone: "fa-tag", valeursDefaut: "" };
      var head = '<div class="sd-axis-head"><strong><i class="fa-solid ' + esc(def.icone || "fa-tag") + '" aria-hidden="true"></i> ' + esc(def.libelle) + "</strong>" +
        '<span class="sd-axis-nb">' + axe.valeurs.length + " valeur" + (axe.valeurs.length > 1 ? "s" : "") + "</span></div>";
      if (axe.id === "couleur") {
        var lignes = axe.valeurs.map(function (v, i) {
          var photo = v.image_url
            ? '<img src="' + esc(v.image_url) + '" alt="">'
            : '<i class="fa-solid fa-image" aria-hidden="true"></i>';
          return '<div class="sd-color-row">' +
            '<input type="color" data-sd-color-hex="' + i + '" value="' + esc(v.hex || "#d97706") + '" aria-label="Couleur ' + esc(v.libelle) + '">' +
            '<input type="text" data-sd-color-libelle="' + i + '" value="' + esc(v.libelle || "") + '" maxlength="40" aria-label="Nom de la couleur">' +
            '<label class="sd-color-photo" title="Ajouter une photo pour cette couleur">' +
              '<input type="file" accept="image/*" data-sd-color-photo="' + i + '" hidden>' + photo +
            "</label>" +
            '<button type="button" class="sd-x" data-sd-color-remove="' + i + '" aria-label="Retirer ' + esc(v.libelle || "cette couleur") + '"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>' +
          "</div>";
        }).join("");
        return '<div class="sd-axis-card" data-sd-axis-card="couleur">' + head +
          '<div class="sd-color-rows">' + (lignes || '<p class="sd-empty small">Aucune couleur pour le moment.</p>') + "</div>" +
          '<button type="button" class="sd-add-color" data-sd-color-add="1"><i class="fa-solid fa-plus" aria-hidden="true"></i> Ajouter une couleur</button>' +
        "</div>";
      }
      var chips = axe.valeurs.map(function (v, i) {
        return '<span class="sd-chip">' + esc(v.libelle) +
          '<button type="button" data-sd-remove-value="' + esc(axe.id) + '" data-index="' + i + '" aria-label="Retirer ' + esc(v.libelle) + '"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button></span>';
      }).join("");
      var brouillon = etat.brouillons[axe.id] || "";
      return '<div class="sd-axis-card" data-sd-axis-card="' + esc(axe.id) + '">' + head +
        '<div class="sd-chips">' + (chips || '<span class="sd-empty small">Aucune valeur pour le moment.</span>') + "</div>" +
        '<div class="sd-add-row">' +
          '<input type="text" data-sd-axis-input="' + esc(axe.id) + '" value="' + esc(brouillon) + '" placeholder="ex : ' + esc(def.valeursDefaut || "valeur 1, valeur 2") + '" aria-label="Nouvelles valeurs pour ' + esc(def.libelle) + '">' +
          '<button type="button" class="sd-btn primary small" data-sd-axis-add="' + esc(axe.id) + '">Ajouter</button>' +
          '<button type="button" class="sd-link" data-sd-axis-suggest="' + esc(axe.id) + '">Valeurs suggérées</button>' +
        "</div>" +
      "</div>";
    }).join("");
  }

  function renderEtape2Conserve() {
    var y = refs.scroll.scrollTop;
    renderEtape2();
    refs.scroll.scrollTop = y;
  }

  function ajouterValeursAxe(id, texte) {
    var axe = axeParId(id);
    if (!axe || id === "couleur") return;
    var brut = texte != null ? texte : (etat.brouillons[id] || "");
    var nouvelles = S.parserValeursAxe(id, brut);
    if (!nouvelles.length) { definirErreur("Saisissez au moins une valeur valide pour « " + (S.AXES[id] ? S.AXES[id].libelle : id) + " »."); return; }
    nouvelles.forEach(function (v) { v.id = idValeurUnique(axe, v.id); axe.valeurs.push(v); });
    etat.brouillons[id] = "";
    definirErreur("");
    renderEtape2Conserve();
  }

  function consommerBrouillons() {
    if (!etat.has_variants) return;
    axesTries().forEach(function (axe) {
      if (axe.id === "couleur") return;
      var texte = (etat.brouillons[axe.id] || "").trim();
      if (!texte) return;
      var nouvelles = S.parserValeursAxe(axe.id, texte);
      nouvelles.forEach(function (v) { v.id = idValeurUnique(axe, v.id); axe.valeurs.push(v); });
      etat.brouillons[axe.id] = "";
    });
  }

  function validerEtape2() {
    if (!etat.has_variants) { definirErreur(""); return true; }
    consommerBrouillons();
    if (!etat.axes.length) { definirErreur("Cochez au moins un axe de variante (poids, taille, couleur…) ou décochez « Ce produit a des variantes »."); return false; }
    for (var i = 0; i < etat.axes.length; i++) {
      var axe = etat.axes[i];
      var def = S.AXES[axe.id] || { libelle: axe.id };
      if (!axe.valeurs.length) { definirErreur("Ajoutez au moins une valeur pour l'axe « " + def.libelle + " »."); return false; }
      if (axe.id === "couleur") {
        for (var j = 0; j < axe.valeurs.length; j++) {
          var v = axe.valeurs[j];
          if (!String(v.libelle || "").trim()) { definirErreur("Donnez un nom à chaque couleur."); return false; }
          if (!/^#[0-9a-fA-F]{6}$/.test(v.hex || "")) { definirErreur("Choisissez une couleur valide pour « " + (v.libelle || "couleur") + " »."); return false; }
        }
      }
    }
    var combinaisons = S.genererMatrice(axesValides()).length;
    if (combinaisons > 120) { definirErreur("Cela crée " + combinaisons + " variantes (120 maximum). Réduisez le nombre de valeurs."); return false; }
    definirErreur("");
    return true;
  }

  // ===== Étape 3 : variantes, prix, stock et récap =====
  function assurerVariantes() {
    var axes = axesValides();
    var matrice = S.genererMatrice(axes);
    matrice.forEach(function (combo) {
      var cle = cleOptions(combo);
      if (!etat.variantes[cle]) etat.variantes[cle] = { id: "", price_fcfa: "", promo_price_fcfa: "", stock: "", image_url: "" };
    });
    return { axes: axes, matrice: matrice };
  }

  function pastilleCombinaison(axes, combo) {
    var cAxe = null;
    axes.forEach(function (a) { if (a.id === "couleur") cAxe = a; });
    if (!cAxe) return "";
    var valeur = null;
    cAxe.valeurs.forEach(function (v) { if (String(v.id) === String(combo.couleur)) valeur = v; });
    if (!valeur) return "";
    if (valeur.image_url) return '<span class="sd-dot photo"><img src="' + esc(valeur.image_url) + '" alt=""></span>';
    return '<span class="sd-dot" style="background:' + esc(valeur.hex || "#ddd") + '"></span>';
  }

  function renderEtape3() {
    if (!etat.has_variants) {
      refs.etape3.innerHTML =
        '<p class="sd-hint">Produit sans variante : renseignez son prix et son stock.</p>' +
        '<div class="sd-simple-grid">' +
          '<label class="sd-field">Prix de vente (FCFA) *<input id="sdSimplePrice" type="number" min="1" step="1" inputmode="numeric" value="' + esc(etat.price_fcfa) + '"></label>' +
          '<label class="sd-field">Prix promotionnel (FCFA)<input id="sdSimplePromo" type="number" min="1" step="1" inputmode="numeric" value="' + esc(etat.promo_price_fcfa) + '"></label>' +
          '<label class="sd-field">Stock disponible<input id="sdSimpleStock" type="number" min="0" step="1" inputmode="numeric" value="' + esc(etat.stock) + '"><small class="sd-hint">Laisser vide si le stock n\'est pas géré.</small></label>' +
        "</div>" +
        '<div class="sd-recap" id="sdRecap"></div>';
      majRecap();
      return;
    }

    var prepares = assurerVariantes();
    var axes = prepares.axes, matrice = prepares.matrice;
    var lignes = matrice.map(function (combo) {
      var cle = cleOptions(combo);
      var v = etat.variantes[cle] || {};
      var libelle = S.libelleCombinaison(axes, combo);
      return '<tr data-sd-var-row="' + esc(cle) + '">' +
        "<td><span class=\"sd-combo\">" + pastilleCombinaison(axes, combo) + esc(libelle) + "</span></td>" +
        '<td><input type="number" min="1" step="1" inputmode="numeric" data-sd-var-key="' + esc(cle) + '" data-sd-champ="price_fcfa" value="' + esc(v.price_fcfa) + '" aria-label="Prix pour ' + esc(libelle) + '" placeholder="0"></td>' +
        '<td><input type="number" min="1" step="1" inputmode="numeric" data-sd-var-key="' + esc(cle) + '" data-sd-champ="promo_price_fcfa" value="' + esc(v.promo_price_fcfa) + '" aria-label="Prix promotionnel pour ' + esc(libelle) + '" placeholder="—"></td>' +
        '<td><input type="number" min="0" step="1" inputmode="numeric" data-sd-var-key="' + esc(cle) + '" data-sd-champ="stock" value="' + esc(v.stock) + '" aria-label="Stock pour ' + esc(libelle) + '" placeholder="∞"></td>' +
      "</tr>";
    }).join("");

    refs.etape3.innerHTML =
      '<div class="sd-bulk">' +
        '<label class="sd-field">Appliquer un prix à toutes les lignes (FCFA)<input id="sdBulkPrice" type="number" min="1" step="1" inputmode="numeric" placeholder="ex : 3500"></label>' +
        '<button type="button" class="sd-btn ghost" data-sd-bulk-apply="price"><i class="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i> Appliquer</button>' +
      "</div>" +
      '<div class="sd-table-wrap"><table class="sd-table">' +
        "<thead><tr><th>Combinaison</th><th>Prix (FCFA) *</th><th>Promo (FCFA)</th><th>Stock</th></tr></thead>" +
        "<tbody>" + lignes + "</tbody>" +
      "</table></div>" +
      '<p class="sd-hint">Stock vide = non géré (illimité). Promo vide = pas de promotion.</p>' +
      '<div class="sd-recap" id="sdRecap"></div>';
    majRecap();
  }

  function synchroniserEtape3() {
    if (!refs.etape3) return;
    if (!etat.has_variants) {
      var prix = document.getElementById("sdSimplePrice"), promo = document.getElementById("sdSimplePromo"), stock = document.getElementById("sdSimpleStock");
      if (prix) etat.price_fcfa = prix.value;
      if (promo) etat.promo_price_fcfa = promo.value;
      if (stock) etat.stock = stock.value;
      return;
    }
    Array.prototype.forEach.call(refs.etape3.querySelectorAll("[data-sd-var-key]"), function (input) {
      var cle = input.getAttribute("data-sd-var-key"), champ = input.getAttribute("data-sd-champ");
      if (!cle || !champ) return;
      if (!etat.variantes[cle]) etat.variantes[cle] = { id: "", price_fcfa: "", promo_price_fcfa: "", stock: "", image_url: "" };
      etat.variantes[cle][champ] = input.value;
    });
  }

  function recapLigne(libelle, valeur) {
    return '<div class="sd-recap-row"><span>' + esc(libelle) + "</span><strong>" + esc(valeur) + "</strong></div>";
  }

  function majRecap() {
    var zone = document.getElementById("sdRecap");
    if (!zone) return;
    if (!etat.name) { lireEtape1(); }
    var bq = S.boutiqueParId(etat.boutique_id);
    var html = recapLigne("Produit", etat.name || "Sans nom") +
      recapLigne("Boutique", bq ? bq.nom : etat.boutique_id) +
      recapLigne("Catégorie", S.libelleCategorie(etat.category));

    if (!etat.has_variants) {
      synchroniserEtape3();
      var prixSimple = Number(etat.price_fcfa);
      html += recapLigne("Type", "Produit sans variante");
      html += recapLigne("Prix", etat.price_fcfa !== "" && Number.isFinite(prixSimple) && prixSimple > 0 ? S.formatFcfa(prixSimple) : "À compléter");
      if (etat.promo_price_fcfa !== "") html += recapLigne("Prix promotionnel", S.formatFcfa(etat.promo_price_fcfa));
      html += recapLigne("Stock", etat.stock === "" ? "Non géré" : etat.stock + " unité" + (Number(etat.stock) > 1 ? "s" : ""));
      zone.innerHTML = html;
      return;
    }

    synchroniserEtape3();
    var prepares = assurerVariantes();
    var cles = prepares.matrice.map(cleOptions);
    var prix = [], manquants = 0, promos = 0, stockGere = 0, stockTotal = 0;
    cles.forEach(function (cle) {
      var v = etat.variantes[cle] || {};
      var p = Number(v.price_fcfa);
      if (v.price_fcfa === "" || v.price_fcfa == null || !Number.isFinite(p) || p <= 0) manquants += 1;
      else prix.push(p);
      if (v.promo_price_fcfa !== "" && v.promo_price_fcfa != null && Number(v.promo_price_fcfa) > 0) promos += 1;
      if (v.stock !== "" && v.stock != null && Number.isFinite(Number(v.stock))) { stockGere += 1; stockTotal += Math.max(0, Number(v.stock)); }
    });
    var fourchette = "À compléter";
    if (prix.length) {
      var mini = Math.min.apply(null, prix), maxi = Math.max.apply(null, prix);
      fourchette = mini === maxi ? S.formatFcfa(mini) : S.formatFcfa(mini) + " – " + S.formatFcfa(maxi);
    }
    html += recapLigne("Type", "Produit à variantes");
    html += recapLigne("Variantes", cles.length + (manquants ? " (" + manquants + " prix manquant" + (manquants > 1 ? "s" : "") + ")" : ""));
    html += recapLigne("Prix", fourchette);
    if (promos) html += recapLigne("Promotions", promos + " variante" + (promos > 1 ? "s" : ""));
    html += recapLigne("Stock suivi", stockGere ? stockTotal + " unité" + (stockTotal > 1 ? "s" : "") + " sur " + stockGere + " variante" + (stockGere > 1 ? "s" : "") : "Non géré");
    zone.innerHTML = html;
  }

  function validerEtape3() {
    synchroniserEtape3();
    if (!etat.has_variants) {
      var p = Number(etat.price_fcfa);
      if (etat.price_fcfa === "" || !Number.isFinite(p) || p <= 0) { definirErreur("Indiquez un prix de vente valide (supérieur à 0 FCFA)."); return false; }
      if (etat.promo_price_fcfa !== "") {
        var promo = Number(etat.promo_price_fcfa);
        if (!Number.isFinite(promo) || promo <= 0 || promo >= p) { definirErreur("Le prix promotionnel doit être inférieur au prix de vente."); return false; }
      }
      if (etat.stock !== "") {
        var st = Number(etat.stock);
        if (!Number.isFinite(st) || !Number.isInteger(st) || st < 0) { definirErreur("Le stock doit être un nombre entier positif ou vide."); return false; }
      }
      definirErreur("");
      return true;
    }
    var prepares = assurerVariantes();
    var axes = prepares.axes, matrice = prepares.matrice;
    for (var i = 0; i < matrice.length; i++) {
      var combo = matrice[i], cle = cleOptions(combo), v = etat.variantes[cle] || {};
      var libelle = S.libelleCombinaison(axes, combo) || "cette combinaison";
      var prix = Number(v.price_fcfa);
      if (v.price_fcfa === "" || v.price_fcfa == null || !Number.isFinite(prix) || prix <= 0) { definirErreur("Renseignez un prix valide pour « " + libelle + " »."); return false; }
      if (v.promo_price_fcfa !== "" && v.promo_price_fcfa != null) {
        var promoVar = Number(v.promo_price_fcfa);
        if (!Number.isFinite(promoVar) || promoVar <= 0 || promoVar >= prix) { definirErreur("Le prix promotionnel de « " + libelle + " » doit être inférieur à son prix de vente."); return false; }
      }
      if (v.stock !== "" && v.stock != null) {
        var stockVar = Number(v.stock);
        if (!Number.isFinite(stockVar) || !Number.isInteger(stockVar) || stockVar < 0) { definirErreur("Le stock de « " + libelle + " » doit être un entier positif ou vide."); return false; }
      }
    }
    definirErreur("");
    return true;
  }

  function construireProduit() {
    lireEtape1();
    var p = {
      name: etat.name,
      category: etat.category,
      brand: etat.brand,
      description: etat.description,
      rayon: etat.rayon,
      shop_collection: etat.shop_collection || "",
      boutique_id: etat.boutique_id,
      image_url: etat.image_url,
      made_in_senegal: etat.made_in_senegal === true,
      terroir: etat.terroir === true,
      featured: etat.featured === true,
      tags: etat.tags.split(",").map(function (t) { return t.trim(); }).filter(Boolean)
    };
    if (etat.id) p.id = etat.id;
    if (etat.has_variants) {
      var axes = axesValides();
      var matrice = S.genererMatrice(axes);
      p.has_variants = true;
      p.option_axes = axes.map(function (a) {
        return { id: a.id, libelle: a.libelle, valeurs: a.valeurs.map(function (v) { return Object.assign({}, v); }) };
      });
      p.variants = matrice.map(function (combo) {
        var cle = cleOptions(combo), v = etat.variantes[cle] || {};
        var item = {
          options: combo,
          price_fcfa: Math.round(Number(v.price_fcfa)),
          stock: v.stock === "" || v.stock == null ? null : Math.floor(Number(v.stock)),
          image_url: v.image_url || ""
        };
        if (v.id) item.id = v.id;
        if (v.promo_price_fcfa !== "" && v.promo_price_fcfa != null) item.promo_price_fcfa = Math.round(Number(v.promo_price_fcfa));
        return item;
      });
    } else {
      p.has_variants = false;
      p.price_fcfa = Math.round(Number(etat.price_fcfa));
      p.stock = etat.stock === "" || etat.stock == null ? null : Math.floor(Number(etat.stock));
      if (etat.promo_price_fcfa !== "" && etat.promo_price_fcfa != null) p.promo_price_fcfa = Math.round(Number(etat.promo_price_fcfa));
    }
    return p;
  }

  // ===== Navigation et enregistrement =====
  function renderEtape(garderErreur) {
    refs.panels.forEach(function (panneau) {
      panneau.hidden = Number(panneau.getAttribute("data-sd-panel")) !== etat.etape;
    });
    refs.indicators.forEach(function (ind) {
      var n = Number(ind.getAttribute("data-sd-step-indicator"));
      ind.classList.toggle("on", n === etat.etape);
      ind.classList.toggle("done", n < etat.etape);
      if (n === etat.etape) ind.setAttribute("aria-current", "step"); else ind.removeAttribute("aria-current");
    });
    refs.prev.hidden = etat.etape === 1;
    refs.next.hidden = etat.etape === 3;
    refs.save.hidden = etat.etape !== 3;
    refs.title.textContent = etat.mode === "edit" ? "Modifier le produit" : "Nouveau produit";
    if (!garderErreur) definirErreur("");
    if (etat.etape === 2) renderEtape2();
    if (etat.etape === 3) renderEtape3();
    if (refs.scroll) refs.scroll.scrollTop = 0;
  }

  function etapeSuivante() {
    if (etat.etape === 1) {
      if (!validerEtape1()) { refs.name.focus(); return; }
      etat.etape = 2; renderEtape(); return;
    }
    if (etat.etape === 2) {
      if (!validerEtape2()) { renderEtape2Conserve(); return; }
      etat.etape = 3; renderEtape(); return;
    }
  }

  function etapePrecedente() {
    if (etat.etape <= 1) return;
    if (etat.etape === 3) { synchroniserEtape3(); }
    else if (etat.etape === 2) { consommerBrouillons(); }
    etat.etape -= 1;
    if (etat.etape === 1) remplirEtape1();
    renderEtape();
  }

  async function soumettre(e) {
    if (e) e.preventDefault();
    if (refs.save && refs.save.disabled) return;
    if (!validerEtape1()) { etat.etape = 1; renderEtape(true); return; }
    if (!validerEtape2()) { etat.etape = 2; renderEtape(true); return; }
    if (!validerEtape3()) return;
    var donnees = construireProduit();
    var etaitCreation = etat.mode === "create";
    var libelleInitial = refs.save ? refs.save.innerHTML : "";
    if (refs.save) { refs.save.disabled = true; refs.save.innerHTML = '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Enregistrement…'; }
    try {
      var produitFinal = donnees;
      if (modeServeur()) produitFinal = await enregistrerServeur(donnees);
      var enregistre = S.enregistrerProduit(produitFinal);
      etat.id = enregistre.id;
      ui.filtreListe = enregistre.boutique_id;
      ui.detailsOuvert = true;
      fermerModal();
      renderListe();
      notifier(etaitCreation ? "Produit ajouté au catalogue." : "Produit modifié.");
      try {
        window.dispatchEvent(new CustomEvent("snm:catalogue-change", { detail: { produit: enregistre } }));
      } catch (err) { /* ignoré */ }
    } catch (err) {
      definirErreur(err && err.message ? err.message : "Impossible d'enregistrer le produit.");
    } finally {
      if (refs.save) { refs.save.disabled = false; refs.save.innerHTML = libelleInitial || "Enregistrer le produit"; }
    }
  }

  function ouvrirModal() {
    dernierFocus = document.activeElement;
    document.body.classList.add("sd-modal-open");
    refs.modal.hidden = false;
    refs.close.focus();
  }

  function fermerModal() {
    if (!refs.modal || refs.modal.hidden) return;
    refs.modal.hidden = true;
    document.body.classList.remove("sd-modal-open");
    etat.image_chargement = false;
    if (dernierFocus && typeof dernierFocus.focus === "function") { try { dernierFocus.focus(); } catch (e) { /* ignoré */ } }
  }

  function ouvrirCreation() {
    var candidates = boutiquesVisibles();
    var boutique = "";
    if (modeServeur() && !estAdmin() && boutiqueSession() && S.boutiqueParId(boutiqueSession())) {
      boutique = boutiqueSession();
    } else if (ui.filtreListe && ui.filtreListe !== "all" && S.boutiqueParId(ui.filtreListe)) {
      boutique = ui.filtreListe;
    }
    if (!boutique && !modeServeur() && S.boutiqueParId("ma-boutique")) boutique = "ma-boutique";
    if (!boutique) boutique = candidates.length ? candidates[0].id : "ma-boutique";
    etat = etatVide();
    etat.boutique_id = boutique;
    etat.category = (S.CATEGORIES[0] && S.CATEGORIES[0].id) || "alimentation";
    remplirEtape1();
    renderEtape();
    ouvrirModal();
    refs.name.focus();
  }

  function ouvrirEdition(id) {
    var p = S.produit(id);
    if (!p) { notifier("Produit introuvable."); return; }
    if (!produitModifiable(p)) { notifier("Cette offre historique se gère dans Catalogue et Stock."); return; }
    etat = etatVide();
    etat.mode = "edit";
    etat.id = p.id;
    etat.boutique_id = p.boutique_id || "ma-boutique";
    etat.name = p.name || "";
    etat.brand = p.brand || "";
    etat.category = p.category || "alimentation";
    etat.rayon = p.rayon || "";
    etat.shop_collection = p.shop_collection || "";
    etat.description = p.description || "";
    etat.tags = (p.tags || []).join(", ");
    etat.image_url = p.image_url || "";
    etat.made_in_senegal = p.made_in_senegal === true;
    etat.terroir = p.terroir === true;
    etat.featured = p.featured === true;
    etat.has_variants = p.has_variants === true;

    var parId = {};
    (p.option_axes || []).forEach(function (a) { parId[a.id] = a; });
    etat.axes = [];
    var ajoutes = {};
    function ajouterAxe(a) {
      ajoutes[a.id] = true;
      etat.axes.push({
        id: a.id, libelle: a.libelle,
        valeurs: (a.valeurs || []).map(function (v) {
          var copie = Object.assign({}, v);
          if (a.id === "couleur") {
            copie.hex = /^#[0-9a-fA-F]{6}$/.test(copie.hex || "") ? copie.hex : "#d97706";
            copie.image_url = copie.image_url || "";
          }
          return copie;
        })
      });
    }
    S.ORDRE_AXES.forEach(function (aid) { if (parId[aid]) ajouterAxe(parId[aid]); });
    (p.option_axes || []).forEach(function (a) { if (!ajoutes[a.id]) ajouterAxe(a); });

    etat.variantes = {};
    (p.variants || []).forEach(function (v) {
      var cle = cleOptions(v.options);
      etat.variantes[cle] = {
        id: v.id || "",
        price_fcfa: v.price_fcfa != null ? String(v.price_fcfa) : "",
        promo_price_fcfa: v.promo_price_fcfa != null ? String(v.promo_price_fcfa) : "",
        stock: v.stock != null ? String(v.stock) : "",
        image_url: v.image_url || ""
      };
    });
    etat.price_fcfa = p.price_fcfa != null ? String(p.price_fcfa) : "";
    etat.promo_price_fcfa = p.promo_price_fcfa != null ? String(p.promo_price_fcfa) : "";
    etat.stock = p.stock != null ? String(p.stock) : "";

    remplirEtape1();
    renderEtape();
    ouvrirModal();
    refs.name.focus();
  }

  // ===== Liste des produits du catalogue local =====
  function renderListe() {
    if (!refs.manage) return;
    var produits = produitsVisibles();
    var boutiques = boutiquesVisibles();
    var idsBoutiques = boutiques.map(function (b) { return b.id; });
    if (!ui.filtreListe) {
      if (modeServeur() && !estAdmin() && boutiqueSession() && idsBoutiques.indexOf(boutiqueSession()) !== -1) ui.filtreListe = boutiqueSession();
      else ui.filtreListe = produits.some(function (p) { return p.boutique_id === "ma-boutique"; }) ? "ma-boutique" : "all";
    }
    if (ui.filtreListe !== "all" && idsBoutiques.indexOf(ui.filtreListe) === -1) {
      ui.filtreListe = idsBoutiques.length === 1 ? idsBoutiques[0] : "all";
    }
    var filtres = produits.filter(function (p) { return ui.filtreListe === "all" || p.boutique_id === ui.filtreListe; });

    var options = '<option value="all"' + (ui.filtreListe === "all" ? " selected" : "") + ">Toutes les boutiques (" + produits.length + ")</option>" +
      boutiques.map(function (b) {
        var n = produits.filter(function (p) { return p.boutique_id === b.id; }).length;
        return '<option value="' + esc(b.id) + '"' + (ui.filtreListe === b.id ? " selected" : "") + ">" + esc(b.nom) + " (" + n + ")</option>";
      }).join("");

    var lignes = filtres.map(function (p) {
      var bq = S.boutiqueParId(p.boutique_id);
      var infos = S.infosPrix(p);
      var nbVariantes = p.has_variants ? (p.variants || []).length : 0;
      var meta = nbVariantes ? nbVariantes + " variante" + (nbVariantes > 1 ? "s" : "") : "Produit simple";
      var prix = S.formatFcfa(infos.prix || 0);
      if (infos.aPartirDe) prix = "À partir de " + prix;
      var image = p.image_url
        ? '<img src="' + esc(p.image_url) + '" alt="" loading="lazy">'
        : '<i class="fa-solid fa-box" aria-hidden="true"></i>';
      var actions = produitModifiable(p)
        ? '<div class="sd-item-actions">' +
            '<button type="button" data-sd-edit="' + esc(p.id) + '" aria-label="Modifier ' + esc(p.name) + '" title="Modifier"><i class="fa-solid fa-pen" aria-hidden="true"></i></button>' +
            '<button type="button" class="danger" data-sd-delete="' + esc(p.id) + '" aria-label="Supprimer ' + esc(p.name) + '" title="Supprimer"><i class="fa-solid fa-trash" aria-hidden="true"></i></button>' +
          "</div>"
        : "";
      return '<div class="sd-item">' +
        '<div class="sd-item-img">' + image + "</div>" +
        '<div class="sd-item-info"><strong>' + esc(p.name) + "</strong>" +
          "<span>" + esc(S.libelleCategorie(p.category)) + (bq ? " · " + esc(bq.nom) : "") + "</span>" +
          "<small>" + esc(prix) + " · " + esc(meta) + "</small></div>" +
        actions +
      "</div>";
    }).join("");

    refs.manage.innerHTML = '<details class="sd-manage-box"' + (ui.detailsOuvert ? " open" : "") + ">" +
      '<summary><span><i class="fa-solid fa-boxes-stacked" aria-hidden="true"></i> Catalogue SN Market</span><small>' + produits.length + " produit" + (produits.length > 1 ? "s" : "") + "</small></summary>" +
      '<div class="sd-manage-body">' +
        '<p class="sd-hint">Ajoutez ou modifiez des produits à variantes. En mode connecté, ils sont enregistrés sur le serveur et apparaissent sur l\'accueil SN Market.</p>' +
        '<label class="sd-field">Afficher<select id="sdFilterList">' + options + "</select></label>" +
        '<div class="sd-items">' + (lignes || '<p class="sd-empty">Aucun produit pour ce filtre. Cliquez sur « Nouveau produit à variantes » pour en créer un.</p>') + "</div>" +
      "</div>" +
    "</details>";

    var details = refs.manage.querySelector("details");
    if (details) details.addEventListener("toggle", function () { ui.detailsOuvert = details.open; });
    Array.prototype.forEach.call(refs.manage.querySelectorAll(".sd-item-img img"), function (img) {
      img.addEventListener("error", function () { img.style.display = "none"; });
    });
  }

  async function supprimerProduit(id) {
    var p = S.produit(id);
    if (!p) return;
    if (!produitModifiable(p)) { notifier("Cette offre historique se gère dans Catalogue et Stock."); return; }
    if (!window.confirm("Supprimer « " + p.name + " » du catalogue ?")) return;
    try {
      if (modeServeur()) await supprimerServeur(id, p.boutique_id);
      if (S.supprimerProduit(id)) {
        renderListe();
        notifier("Produit supprimé.");
        try { window.dispatchEvent(new CustomEvent("snm:catalogue-change", { detail: { supprime: id } })); } catch (e) { /* ignoré */ }
      }
    } catch (err) {
      notifier(err && err.message ? err.message : "Suppression impossible.");
    }
  }

  // ===== Événements =====
  function brancherEvenements() {
    refs.openBtn.addEventListener("click", ouvrirCreation);
    refs.close.addEventListener("click", fermerModal);
    refs.modal.addEventListener("click", function (e) { if (e.target === refs.modal) fermerModal(); });
    refs.prev.addEventListener("click", etapePrecedente);
    refs.next.addEventListener("click", etapeSuivante);
    refs.form.addEventListener("submit", soumettre);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && refs.modal && !refs.modal.hidden) { e.preventDefault(); fermerModal(); }
    });

    refs.manage.addEventListener("click", function (e) {
      var edition = e.target.closest("[data-sd-edit]");
      if (edition) { ouvrirEdition(edition.getAttribute("data-sd-edit")); return; }
      var suppression = e.target.closest("[data-sd-delete]");
      if (suppression) { supprimerProduit(suppression.getAttribute("data-sd-delete")); }
    });
    refs.manage.addEventListener("change", function (e) {
      if (e.target && e.target.id === "sdFilterList") {
        ui.filtreListe = e.target.value;
        renderListe();
      }
    });

    refs.categorie.addEventListener("change", majRayonList);

    refs.form.addEventListener("input", function (e) {
      definirErreur("");
      var cible = e.target;
      if (cible.closest('[data-sd-panel="1"]')) { lireEtape1(); majRecap(); }
    });
    refs.form.addEventListener("change", function (e) {
      var cible = e.target;
      if (cible.closest('[data-sd-panel="1"]')) { lireEtape1(); }
    });

    refs.imageFile.addEventListener("change", function () {
      var fichier = refs.imageFile.files && refs.imageFile.files[0];
      if (!fichier) return;
      definirErreur("");
      etat.image_chargement = true;
      majApercuImage("Compression de la photo en cours…");
      compresserImage(fichier, 900, 0.78).then(function (dataUrl) {
        etat.image_url = dataUrl;
        etat.image_chargement = false;
        majApercuImage("Photo prête (WebP).");
        refs.imageFile.value = "";
      }).catch(function (err) {
        etat.image_chargement = false;
        refs.imageFile.value = "";
        majApercuImage();
        definirErreur(err && err.message ? err.message : "Impossible de traiter cette image.");
      });
    });
    refs.imageRemove.addEventListener("click", function () {
      etat.image_url = "";
      refs.imageFile.value = "";
      definirErreur("");
      majApercuImage();
    });

    refs.hasVariants.addEventListener("change", function () {
      etat.has_variants = refs.hasVariants.checked;
      renderEtape2Conserve();
    });

    refs.form.addEventListener("click", function (e) {
      var cible = e.target;
      if (!cible.closest('[data-sd-panel="2"]')) return;
      var axisAdd = cible.closest("[data-sd-axis-add]");
      if (axisAdd) { ajouterValeursAxe(axisAdd.getAttribute("data-sd-axis-add")); return; }
      var axisSuggest = cible.closest("[data-sd-axis-suggest]");
      if (axisSuggest) {
        var id = axisSuggest.getAttribute("data-sd-axis-suggest");
        var axe = axeParId(id);
        if (axe) {
          axe.valeurs = S.valeurParDefaut(id).map(function (v) { v.id = idValeurUnique(axe, v.id); return v; });
          etat.brouillons[id] = "";
          definirErreur("");
          renderEtape2Conserve();
        }
        return;
      }
      var removeVal = cible.closest("[data-sd-remove-value]");
      if (removeVal) {
        var axeId = removeVal.getAttribute("data-sd-remove-value");
        var index = Number(removeVal.getAttribute("data-index"));
        var axe2 = axeParId(axeId);
        if (axe2 && index >= 0 && index < axe2.valeurs.length) {
          axe2.valeurs.splice(index, 1);
          renderEtape2Conserve();
        }
        return;
      }
      var colorAdd = cible.closest("[data-sd-color-add]");
      if (colorAdd) {
        var axeCouleur = axeParId("couleur");
        if (axeCouleur) {
          axeCouleur.valeurs.push({
            id: "couleur-" + Date.now().toString(36) + "-" + axeCouleur.valeurs.length,
            libelle: "Nouvelle couleur", hex: "#d97706", image_url: ""
          });
          definirErreur("");
          renderEtape2Conserve();
        }
        return;
      }
      var colorRemove = cible.closest("[data-sd-color-remove]");
      if (colorRemove) {
        var axeC2 = axeParId("couleur");
        var idx = Number(colorRemove.getAttribute("data-sd-color-remove"));
        if (axeC2 && idx >= 0 && idx < axeC2.valeurs.length) {
          axeC2.valeurs.splice(idx, 1);
          renderEtape2Conserve();
        }
      }
    });

    refs.form.addEventListener("change", function (e) {
      var cible = e.target;
      if (cible.closest('[data-sd-panel="2"]')) {
        definirErreur("");
        if (cible.matches("[data-sd-axis]")) {
          var id = cible.getAttribute("data-sd-axis");
          if (cible.checked) {
            if (!axeParId(id)) etat.axes.push({ id: id, libelle: (S.AXES[id] && S.AXES[id].libelle) || id, valeurs: [] });
          } else {
            etat.axes = etat.axes.filter(function (a) { return a.id !== id; });
            delete etat.brouillons[id];
          }
          renderEtape2Conserve();
          return;
        }
        if (cible.matches("[data-sd-color-hex]")) {
          var axeC = axeParId("couleur");
          var iHex = Number(cible.getAttribute("data-sd-color-hex"));
          if (axeC && axeC.valeurs[iHex] && /^#[0-9a-fA-F]{6}$/.test(cible.value)) axeC.valeurs[iHex].hex = cible.value;
          return;
        }
        if (cible.matches("[data-sd-color-libelle]")) {
          var axeL = axeParId("couleur");
          var iLib = Number(cible.getAttribute("data-sd-color-libelle"));
          if (axeL && axeL.valeurs[iLib]) axeL.valeurs[iLib].libelle = cible.value.trim();
          return;
        }
        if (cible.matches("[data-sd-color-photo]")) {
          var fichier = cible.files && cible.files[0];
          if (!fichier) return;
          var axeP = axeParId("couleur");
          var iPhoto = Number(cible.getAttribute("data-sd-color-photo"));
          if (!axeP || !axeP.valeurs[iPhoto]) return;
          var cibleIndex = iPhoto;
          compresserImage(fichier, 320, 0.76).then(function (dataUrl) {
            var axeMaj = axeParId("couleur");
            if (axeMaj && axeMaj.valeurs[cibleIndex]) axeMaj.valeurs[cibleIndex].image_url = dataUrl;
            renderEtape2Conserve();
          }).catch(function (err) {
            definirErreur(err && err.message ? err.message : "Impossible de traiter la photo de la couleur.");
          });
          return;
        }
      }
      if (cible.closest('[data-sd-panel="3"]')) {
        synchroniserEtape3();
        majRecap();
      }
    });

    refs.form.addEventListener("input", function (e) {
      var cible = e.target;
      if (cible.closest('[data-sd-panel="2"]')) {
        if (cible.matches("[data-sd-axis-input]")) {
          etat.brouillons[cible.getAttribute("data-sd-axis-input")] = cible.value;
        } else if (cible.matches("[data-sd-color-libelle]")) {
          var axe = axeParId("couleur");
          var i = Number(cible.getAttribute("data-sd-color-libelle"));
          if (axe && axe.valeurs[i]) axe.valeurs[i].libelle = cible.value;
        } else if (cible.matches("[data-sd-color-hex]")) {
          var axeH = axeParId("couleur");
          var j = Number(cible.getAttribute("data-sd-color-hex"));
          if (axeH && axeH.valeurs[j] && /^#[0-9a-fA-F]{6}$/.test(cible.value)) axeH.valeurs[j].hex = cible.value;
        }
        return;
      }
      if (cible.closest('[data-sd-panel="3"]')) {
        synchroniserEtape3();
        majRecap();
      }
    });

    refs.form.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && e.target && e.target.matches("[data-sd-axis-input]")) {
        e.preventDefault();
        ajouterValeursAxe(e.target.getAttribute("data-sd-axis-input"), e.target.value);
      }
    });

    refs.form.addEventListener("click", function (e) {
      if (!e.target.closest('[data-sd-panel="3"]')) return;
      var bulk = e.target.closest("[data-sd-bulk-apply]");
      if (!bulk) return;
      var champ = document.getElementById("sdBulkPrice");
      var valeur = champ ? Number(champ.value) : NaN;
      if (!champ || champ.value === "" || !Number.isFinite(valeur) || valeur <= 0) { definirErreur("Saisissez un prix valide à appliquer à toutes les lignes."); return; }
      synchroniserEtape3();
      var prepares = assurerVariantes();
      prepares.matrice.forEach(function (combo) {
        var cle = cleOptions(combo);
        if (!etat.variantes[cle]) etat.variantes[cle] = { id: "", price_fcfa: "", promo_price_fcfa: "", stock: "", image_url: "" };
        etat.variantes[cle].price_fcfa = String(Math.round(valeur));
      });
      definirErreur("");
      var y = refs.scroll.scrollTop;
      renderEtape3();
      refs.scroll.scrollTop = y;
    });
  }

  function synchroniserServeur() {
    if (!modeServeur()) return Promise.resolve();
    return fetch(apiUrl() + "/catalogue", { cache: "no-store" })
      .then(function (reponse) { return reponse.ok ? reponse.json() : null; })
      .then(function (data) {
        if (!data || !Array.isArray(data.produits)) return;
        S.fusionnerServeur(data);
        ui.filtreListe = "";
        renderListe();
      })
      .catch(function () { /* catalogue local conservé */ });
  }

  function init() {
    if (!injecterInterface()) return;
    collecterRefs();
    brancherEvenements();
    renderListe();
    synchroniserServeur();
    window.SNMSellerDashboard = {
      ouvrirCreation: ouvrirCreation,
      ouvrirEdition: ouvrirEdition,
      fermer: fermerModal,
      etat: function () { return etat; },
      rafraichirListe: renderListe,
      rafraichir: synchroniserServeur
    };
  }

  if (document.getElementById("newProductBtn")) init();
  else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
