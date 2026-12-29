/* Ajout rapide d'un produit (espace vendeur) : photo, nom, prix, catégorie, stock facultatif.
   S'appuie sur vendeur-image et vendeur-produit (création = produit + offre sans variantes, règle D5).
   La saisie est gardée sur le téléphone tant que la publication n'est pas confirmée. */
(function () {
  "use strict";

  var DELAI = 45000;
  var DEFAUTS = { mode: "vetements", beaute: "beaute", tech: "telephones", electromenager: "electromenager", alimentation: "epicerie", maison: "maison", bebe: "bebe", sante: "sante", sports: "sports", bricolage: "bricolage" };
  var cfg = null, ui = null, photo = "", url = "", envoi = null, essai = null, preparation = null, occupe = false, aRafraichir = false, dernier = null, choix = 0;

  var slug = function (s) { return String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/œ/g, "oe").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60); };
  var cle = function (nom) { return nom + (cfg.boutique() || "boutique"); };
  var lire = function (k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } };
  var ecrire = function (k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); return true; } catch (e) { return false; } };

  function el(tag, classe, texte) {
    var n = document.createElement(tag);
    if (classe) n.className = classe;
    if (texte != null) n.textContent = texte;
    return n;
  }
  function icone(nom) { var i = el("i", "fa-solid " + nom); i.setAttribute("aria-hidden", "true"); return i; }
  function bouton(classe, ic, texte) {
    var b = el("button", classe); b.type = "button";
    if (ic) b.appendChild(icone(ic));
    b.appendChild(el("span", null, texte));
    return b;
  }

  function construire() {
    var fond = el("div", "ar hidden"); fond.id = "arModal";
    fond.setAttribute("role", "dialog"); fond.setAttribute("aria-modal", "true"); fond.setAttribute("aria-labelledby", "arTitre");
    var form = el("form", "ar-carte"); form.id = "arForm"; form.noValidate = true;
    var tete = el("div", "ar-tete"), titre = el("h2", null, "Ajout rapide"); titre.id = "arTitre";
    var fermer = bouton("ar-fermer", "fa-xmark", "Fermer"); fermer.id = "arFermer";
    tete.appendChild(titre); tete.appendChild(fermer);

    var succes = el("div", "ar-succes hidden"); succes.id = "arSucces"; succes.setAttribute("role", "status");
    var succesTexte = el("span"), fiche = bouton("ar-lien", "fa-pen", "Compléter la fiche"); fiche.id = "arFiche";
    succes.appendChild(icone("fa-circle-check")); succes.appendChild(succesTexte); succes.appendChild(fiche);

    var cadre = el("div", "ar-photo"), vide = icone("fa-image"), img = el("img", "hidden"); img.id = "arApercu"; img.alt = "Photo du produit";
    cadre.appendChild(vide); cadre.appendChild(img);
    var sources = el("div", "ar-sources"), appareil = champFichier("arAppareil", "fa-camera", "Appareil", true), galerie = champFichier("arGalerie", "fa-images", "Galerie", false);
    sources.appendChild(appareil.label); sources.appendChild(galerie.label);
    var etatPhoto = el("p", "ar-etat"); etatPhoto.id = "arEtatPhoto"; etatPhoto.setAttribute("aria-live", "polite");

    var nom = champ("arNom", "Nom du produit", { type: "text", maxLength: 80, autocomplete: "off", enterKeyHint: "next" });
    var prix = champ("arPrix", "Prix (FCFA)", { type: "number", inputMode: "numeric", min: 1, max: 1000000 });
    var stock = champ("arStock", "Stock (facultatif)", { type: "number", inputMode: "numeric", min: 0, max: 100000, placeholder: "non suivi" });
    var ligne = el("div", "ar-ligne"); ligne.appendChild(prix.label); ligne.appendChild(stock.label);
    var cat = champ("arCat", "Catégorie", { type: "text", maxLength: 30, autocomplete: "off" });
    var puces = el("div", "ar-puces"); puces.id = "arPuces";

    var message = el("p", "ar-erreur"); message.id = "arMessage"; message.setAttribute("role", "alert");
    var publier = bouton("ar-publier", "fa-paper-plane", "Publier"); publier.type = "submit"; publier.id = "arPublier";
    var vider = bouton("ar-lien", "fa-eraser", "Vider la saisie"); vider.id = "arVider";

    [tete, succes, cadre, sources, etatPhoto, nom.label, ligne, cat.label, puces, message, publier, vider].forEach(function (n) { form.appendChild(n); });
    fond.appendChild(form); document.body.appendChild(fond);

    ui = { fond: fond, form: form, succes: succes, succesTexte: succesTexte, vide: vide, img: img, etatPhoto: etatPhoto, fichiers: [appareil.input, galerie.input],
      nom: nom.input, prix: prix.input, stock: stock.input, cat: cat.input, puces: puces, message: message, publier: publier };

    fermer.addEventListener("click", fermerTout);
    fiche.addEventListener("click", completer);
    vider.addEventListener("click", function () { if (!occupe) { vider_(); garder(); } });
    form.addEventListener("submit", function (e) { e.preventDefault(); publierProduit(); });
    form.addEventListener("input", function (e) { if (e.target.type !== "file") { garder(); if (e.target === ui.cat) marquerPuce(); } });
    ui.fichiers.forEach(function (input) { input.addEventListener("change", function () { var f = input.files && input.files[0]; input.value = ""; if (f) preparation = choisirPhoto(f); }); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !fond.classList.contains("hidden")) fermerTout(); });
  }

  function champFichier(id, ic, texte, appareil) {
    var label = el("label", "ar-source"), input = el("input"); input.type = "file"; input.accept = "image/*"; input.id = id;
    if (appareil) input.setAttribute("capture", "environment");
    label.appendChild(icone(ic)); label.appendChild(el("span", null, texte)); label.appendChild(input);
    return { label: label, input: input };
  }
  function champ(id, libelle, attributs) {
    var label = el("label", "ar-champ"), input = el("input"); input.id = id;
    Object.keys(attributs).forEach(function (k) { if (k === "enterKeyHint" || k === "inputMode") input.setAttribute(k.toLowerCase(), attributs[k]); else input[k] = attributs[k]; });
    label.appendChild(el("span", null, libelle)); label.appendChild(input);
    return { label: label, input: input };
  }

  /* ---------- Catégorie ---------- */
  function categoriesMiennes() {
    var n = {};
    cfg.produits().forEach(function (p) { if (p.mien && p.category) n[p.category] = (n[p.category] || 0) + 1; });
    return Object.keys(n).sort(function (a, b) { return n[b] - n[a]; });
  }
  function categoriesProposees() {
    var defauts = cfg.categoriesBoutique().map(function (c) { return DEFAUTS[c]; }).filter(Boolean);
    return [lire(cle("sn_ar_cat_"))].concat(categoriesMiennes(), defauts).filter(function (c, i, l) { return c && l.indexOf(c) === i; }).slice(0, 6);
  }
  function rendrePuces() {
    var liste = categoriesProposees();
    ui.puces.textContent = "";
    liste.forEach(function (c) {
      var b = el("button", "ar-puce", c); b.type = "button"; b.dataset.cat = c;
      b.addEventListener("click", function () { ui.cat.value = c; marquerPuce(); garder(); });
      ui.puces.appendChild(b);
    });
    if (!ui.cat.value && liste.length) ui.cat.value = liste[0];
    marquerPuce();
  }
  function marquerPuce() {
    Array.prototype.forEach.call(ui.puces.children, function (b) { b.setAttribute("aria-pressed", b.dataset.cat === ui.cat.value ? "true" : "false"); });
  }

  /* ---------- Saisie gardée sur le téléphone ---------- */
  function saisie() { return { nom: ui.nom.value, prix: ui.prix.value, stock: ui.stock.value, cat: ui.cat.value }; }
  function garder() {
    var s = saisie();
    if (!s.nom && !s.prix && !s.stock && !photo) { ecrire(cle("sn_ar_brouillon_"), ""); return; }
    s.photo = photo; s.url = url; s.essai = essai;
    if (!ecrire(cle("sn_ar_brouillon_"), JSON.stringify(s))) { s.photo = ""; s.url = ""; ecrire(cle("sn_ar_brouillon_"), JSON.stringify(s)); }
  }
  function reprendre() {
    var b = null;
    try { b = JSON.parse(lire(cle("sn_ar_brouillon_")) || "null"); } catch (e) { /* brouillon illisible : ignoré */ }
    vider_();
    if (!b) return;
    ui.nom.value = b.nom || ""; ui.prix.value = b.prix || ""; ui.stock.value = b.stock || ""; ui.cat.value = b.cat || "";
    photo = typeof b.photo === "string" && b.photo.indexOf("data:image/") === 0 ? b.photo : "";
    url = typeof b.url === "string" ? b.url : ""; essai = typeof b.essai === "string" ? b.essai : null;
    afficherPhoto();
    ui.message.textContent = "Saisie reprise : elle n'a pas encore été publiée.";
  }
  // La catégorie reste d'un produit à l'autre.
  function vider_() {
    choix++; photo = ""; url = ""; envoi = null; essai = null; preparation = null;
    ui.nom.value = ""; ui.prix.value = ""; ui.stock.value = ""; ui.message.textContent = ""; ui.etatPhoto.textContent = "";
    afficherPhoto();
  }

  /* ---------- Photo ---------- */
  function afficherPhoto() {
    if (photo) ui.img.src = photo; else ui.img.removeAttribute("src");
    ui.img.classList.toggle("hidden", !photo); ui.vide.classList.toggle("hidden", !!photo);
  }
  async function choisirPhoto(fichier) {
    var n = ++choix;
    ui.etatPhoto.textContent = "Préparation de la photo…"; ui.message.textContent = "";
    try {
      var image = await window.SNMMedias.preparer(fichier, "produit");
      if (n !== choix) return;
      photo = image.apercu; url = ""; envoi = null; essai = null; afficherPhoto(); garder();
      // L'envoi commence tout de suite : la photo part pendant que le vendeur tape le nom et le prix.
      envoyerPhoto().catch(function () { /* état déjà affiché, renvoi à la publication */ });
    } catch (e) { if (n === choix) ui.etatPhoto.textContent = e.message || "Photo illisible"; }
  }
  function envoyerPhoto() {
    if (url) return Promise.resolve(url);
    if (envoi) return envoi;
    var n = choix;
    ui.etatPhoto.textContent = "Envoi de la photo…";
    var p = appel("vendeur-image", { data: photo.slice(photo.indexOf(",") + 1) }).then(function (d) {
      if (n !== choix) throw new Error("Photo remplacée");
      url = d.url; envoi = null; ui.etatPhoto.textContent = "Photo envoyée"; garder(); return url;
    }, function (e) {
      if (n === choix) { envoi = null; ui.etatPhoto.textContent = "Photo gardée sur le téléphone : elle repartira à la publication."; }
      throw e;
    });
    envoi = p;
    return p;
  }

  /* ---------- Réseau ---------- */
  async function requete(chemin, options) {
    var arret = new AbortController(), minuteur = setTimeout(function () { arret.abort(); }, DELAI), r, d;
    options.signal = arret.signal;
    options.headers = Object.assign({ Authorization: "Bearer " + cfg.jeton() }, options.headers || {});
    try {
      r = await fetch(cfg.api + "/" + chemin, options);
      d = await r.json().catch(function () { return null; });
    } catch (e) {
      var panne = new Error("Connexion trop faible. Votre saisie est gardée, appuyez de nouveau sur Publier."); panne.incertain = true; throw panne;
    } finally { clearTimeout(minuteur); }
    if (r.status === 401) { garder(); ui.fond.classList.add("hidden"); cfg.session(); var fin = new Error("Session expirée"); fin.session = true; throw fin; }
    if (!r.ok || !d) {
      var err = new Error((d && d.error) || (r.status === 403 ? "Action non autorisée" : "Échec de l'enregistrement. Votre saisie est gardée."));
      err.incertain = r.status >= 500 || r.ok; throw err;
    }
    return d;
  }
  function appel(chemin, corps) { return requete(chemin, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) }); }

  /* ---------- Publication ---------- */
  // Après une réponse perdue : le produit existe peut-être déjà. L'adresse de la photo est unique à chaque envoi.
  async function dejaPublie(img) {
    var d = await requete("vendeur-catalogue", {});
    return (d.produits || []).find(function (p) { return p.mien && p.img === img; }) || null;
  }
  async function publierProduit() {
    if (occupe) return;
    // La photo peut être encore en préparation sur un téléphone lent.
    if (preparation) { occupe = true; await preparation; occupe = false; }
    var s = saisie(), nom = s.nom.trim(), prix = Number(s.prix), categorie = slug(s.cat), stock = s.stock === "" ? null : Number(s.stock);
    var erreur = !photo ? ["Ajoutez une photo", null]
      : nom.length < 2 ? ["Indiquez le nom du produit", ui.nom]
      : !Number.isInteger(prix) || prix < 1 || prix > 1000000 ? ["Prix invalide", ui.prix]
      : !categorie ? ["Indiquez la catégorie", ui.cat]
      : stock !== null && (!Number.isInteger(stock) || stock < 0 || stock > 100000) ? ["Stock invalide", ui.stock] : null;
    ui.succes.classList.add("hidden");
    ui.message.textContent = erreur ? erreur[0] : "";
    if (erreur) { if (erreur[1]) erreur[1].focus(); return; }

    occupe = true; ui.publier.disabled = true; ui.publier.lastChild.textContent = "Publication…";
    try {
      var img = await envoyerPhoto();
      var existant = essai === img ? await dejaPublie(img) : null;
      var id = existant && existant.id;
      if (!id) {
        essai = img; garder();
        var d = await appel("vendeur-produit", { action: "creer", name: nom, category: categorie, price: prix, img: img, gestion_stock: stock !== null, stock_disponible: stock, est_disponible: true });
        id = d.id;
      }
      dernier = id; aRafraichir = true;
      cfg.produits().push({ id: id, name: nom, price: prix, category: categorie, img: img, mien: true, offre: null, variantes: [], nouvelles: [] });
      ecrire(cle("sn_ar_cat_"), categorie);
      vider_(); garder(); ui.cat.value = categorie; rendrePuces();
      ui.succesTexte.textContent = existant && (existant.name !== nom || Number(existant.price) !== prix)
        ? "« " + existant.name + " » avait déjà été publié. Modifiez-le depuis sa fiche."
        : "« " + nom + " » est publié";
      ui.succes.classList.remove("hidden");
      ui.fond.scrollTop = 0;
    } catch (e) {
      if (!e.session) {
        if (!e.incertain) essai = null;
        ui.message.textContent = e.message || "Échec. Votre saisie est gardée.";
        garder();
      }
    } finally {
      occupe = false; ui.publier.disabled = false; ui.publier.lastChild.textContent = "Publier";
    }
  }

  /* ---------- Ouverture et fermeture ---------- */
  function ouvrir() {
    if (!ui) construire();
    ui.succes.classList.add("hidden"); ui.cat.value = "";
    reprendre(); rendrePuces();
    ui.fond.classList.remove("hidden"); ui.fond.scrollTop = 0;
  }
  async function fermerTout() {
    ui.fond.classList.add("hidden");
    if (aRafraichir) { aRafraichir = false; await cfg.rafraichir(); }
  }
  async function completer() {
    var id = dernier;
    await fermerTout();
    cfg.fiche(id);
  }

  window.SNMAjoutRapide = {
    brancher: function (options) {
      cfg = options;
      var ancre = document.getElementById("newProductBtn");
      if (!ancre || document.getElementById("arOuvrir")) return;
      var b = bouton("ar-ouvrir", "fa-bolt", "Ajout rapide"); b.id = "arOuvrir";
      b.addEventListener("click", ouvrir);
      ancre.parentNode.insertBefore(b, ancre);
    }
  };
})();
