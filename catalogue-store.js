/* SN Market — socle de données du nouveau catalogue (modèle produit / variantes / panier local).
   Fonctionne sans dépendance, en navigateur comme en test Node (localStorage remplacé par une mémoire). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(root);
  else root.SNMCatalogue = factory(root);
})(typeof window !== "undefined" ? window : globalThis, function (root) {
  "use strict";

  var VERSION = 3;
  var CLE_CATALOGUE = "snm_catalogue_v" + VERSION;
  var CLE_PANIER = "panier";

  var memoire = {};
  var navigateur = typeof window !== "undefined" && root === window;
  var stockage = {
    lire: function (cle) {
      try { if (navigateur && root.localStorage) return root.localStorage.getItem(cle); } catch (e) { /* ignoré */ }
      return Object.prototype.hasOwnProperty.call(memoire, cle) ? memoire[cle] : null;
    },
    ecrire: function (cle, valeur) {
      try {
        if (navigateur && root.localStorage) { root.localStorage.setItem(cle, valeur); return; }
      } catch (e) {
        if (e && (e.name === "QuotaExceededError" || e.code === 22 || e.code === 1014)) {
          throw new Error("Espace de stockage local insuffisant. Utilisez des photos plus légères.");
        }
        throw e;
      }
      memoire[cle] = valeur;
    },
    supprimer: function (cle) {
      try { if (navigateur && root.localStorage) { root.localStorage.removeItem(cle); return; } } catch (e) { /* ignoré */ }
      delete memoire[cle];
    }
  };

  var CATEGORIES = [
    { id: "mode", libelle: "Mode & Accessoires", court: "Mode", icone: "fa-shirt", image: "images/accueil/cat-mode.webp", description: "Vêtements, chaussures, sacs et accessoires", sousCategories: ["Vêtements", "Chaussures", "Sacs", "Bijoux", "Wax"] },
    { id: "tech", libelle: "Téléphones & Tech", court: "Tech", icone: "fa-mobile-screen-button", image: "images/accueil/cat-tech.webp", description: "Téléphones, accessoires, audio et informatique", sousCategories: ["Téléphones", "Accessoires", "Audio", "Informatique"] },
    { id: "beaute", libelle: "Beauté & Parfums", court: "Beauté", icone: "fa-spray-can-sparkles", image: "images/accueil/cat-beaute.webp", description: "Parfums, cosmétiques, soins et hygiène", sousCategories: ["Parfums", "Cosmétiques", "Cheveux", "Hygiène"] },
    { id: "electromenager", libelle: "Électroménager", court: "Électroménager", icone: "fa-blender", image: "images/accueil/cat-electromenager.webp", description: "Cuisine, froid, entretien et petit électroménager", sousCategories: ["Cuisine", "Froid", "Entretien", "Ventilation"] },
    { id: "alimentation", libelle: "Alimentation & Épicerie", court: "Alimentation", icone: "fa-basket-shopping", image: "images/accueil/cat-alimentation.webp", description: "Produits frais, épicerie, condiments et terroir", sousCategories: ["Épicerie", "Condiments", "Boissons", "Produits frais"] },
    { id: "maison", libelle: "Maison & Bureau", court: "Maison", icone: "fa-couch", description: "Mobilier, décoration, rangement et fournitures", sousCategories: ["Mobilier", "Décoration", "Linge", "Bureau"] },
    { id: "bebe", libelle: "Bébé/Enfants & Jouets", court: "Bébé & jouets", icone: "fa-baby", description: "Puériculture, vêtements enfants et jouets", sousCategories: ["Puériculture", "Vêtements", "Jouets", "École"] },
    { id: "sante", libelle: "Santé & Bien-être", court: "Santé", icone: "fa-heart-pulse", description: "Soins, bien-être, nutrition et matériel", sousCategories: ["Soins", "Bien-être", "Nutrition", "Matériel"] },
    { id: "sports", libelle: "Sports & Loisirs", court: "Sports", icone: "fa-futbol", description: "Sport, fitness, plein air et loisirs", sousCategories: ["Fitness", "Football", "Plein air", "Loisirs"] },
    { id: "bricolage", libelle: "Bricolage / Auto & Énergie", court: "Bricolage & auto", icone: "fa-screwdriver-wrench", description: "Outils, auto, quincaillerie et énergie", sousCategories: ["Outils", "Auto", "Quincaillerie", "Énergie"] }
  ];

  var AXES = {
    poids: { id: "poids", libelle: "Poids", icone: "fa-weight-hanging", valeursDefaut: "250 g, 500 g, 1 kg, 5 kg" },
    volume: { id: "volume", libelle: "Volume", icone: "fa-bottle-water", valeursDefaut: "50 cl, 1 L, 5 L" },
    taille: { id: "taille", libelle: "Taille", icone: "fa-ruler", valeursDefaut: "XS, S, M, L, XL, XXL" },
    pointure: { id: "pointure", libelle: "Pointure", icone: "fa-shoe-prints", valeursDefaut: "36, 37, 38, 39, 40, 41, 42, 43, 44" },
    couleur: { id: "couleur", libelle: "Couleur", icone: "fa-palette", valeursDefaut: "Rouge #d62828, Bleu #1d4ed8, Vert #166534, Noir #111827, Camel #b45309" },
    senteur: { id: "senteur", libelle: "Senteur / parfum", icone: "fa-leaf", valeursDefaut: "Vanille, Fleur de coton, Musc blanc, Rose, Coco" },
    conditionnement: { id: "conditionnement", libelle: "Conditionnement / pack", icone: "fa-box-open", valeursDefaut: "50 ml, 100 ml, 250 ml, Pot 50 g, Pot 100 g, Lot de 3" }
  };

  var ORDRE_AXES = ["poids", "volume", "taille", "pointure", "couleur", "senteur", "conditionnement"];

  function clone(valeur) { return JSON.parse(JSON.stringify(valeur)); }

  function normaliserTexte(texte) {
    return String(texte == null ? "" : texte).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }

  function slugifier(texte, secours) {
    var base = normaliserTexte(texte).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    return base || secours || "item";
  }

  function nombre(valeur, defaut) {
    if (valeur === null || valeur === undefined || valeur === "") return defaut;
    var n = Number(String(valeur).replace(",", "."));
    return Number.isFinite(n) ? n : defaut;
  }

  function couleurHexValide(hex) { return typeof hex === "string" && /^#[0-9a-fA-F]{6}$/.test(hex); }

  function urlImageValide(url) {
    return typeof url === "string" && (/^(data:image\/(webp|png|jpe?g);|https:\/\/|images\/)/i.test(url));
  }

  function nettoyerImage(url) { return urlImageValide(url) ? String(url) : ""; }

  function valeurDepuisTexte(axisId, texte) {
    var brut = String(texte == null ? "" : texte).trim();
    if (!brut) return null;
    if (axisId === "couleur") {
      var hexMatch = brut.match(/#[0-9a-fA-F]{6}\b/);
      var hex = hexMatch ? hexMatch[0] : "";
      var libelle = brut.replace(/#[0-9a-fA-F]{3,6}\b/g, "").replace(/[\s|:;,/=-]+$/g, "").trim();
      if (!libelle) libelle = hex ? "Couleur " + hex.slice(1) : brut;
      return { id: slugifier(libelle + (hex ? "-" + hex : "")), libelle: libelle, hex: hex, image_url: "" };
    }
    var valeur = { id: slugifier(brut), libelle: brut };
    var mesure = brut.match(/^(\d+(?:[.,]\d+)?)\s*(kg|g|ml|cl|l|cm|mm)?$/i);
    if (mesure) {
      valeur.valeur = nombre(mesure[1], 0);
      valeur.unite = (mesure[2] || "").toLowerCase();
    }
    return valeur;
  }

  function parserValeursAxe(axisId, texte) {
    var morceaux = String(texte == null ? "" : texte).split(/[\n,;]+/);
    var vues = {}, valeurs = [];
    morceaux.forEach(function (morceau) {
      var v = valeurDepuisTexte(axisId, morceau);
      if (!v) return;
      var id = v.id;
      if (vues[id]) {
        var suffixe = 2;
        while (vues[id + "-" + suffixe]) suffixe += 1;
        id = id + "-" + suffixe;
        v.id = id;
      }
      vues[id] = true;
      valeurs.push(v);
    });
    return valeurs;
  }

  function normaliserValeur(axisId, valeur, index) {
    if (typeof valeur === "string") {
      var depuisTexte = valeurDepuisTexte(axisId, valeur);
      if (depuisTexte && !depuisTexte.id) depuisTexte.id = "valeur-" + (index + 1);
      return depuisTexte;
    }
    if (!valeur || typeof valeur !== "object") return null;
    var libelle = String(valeur.libelle || valeur.label || valeur.nom || valeur.id || ("Valeur " + (index + 1))).trim();
    var item = { id: String(valeur.id || slugifier(libelle)) };
    item.libelle = libelle || item.id;
    if (axisId === "couleur") {
      if (couleurHexValide(valeur.hex)) item.hex = valeur.hex;
      if (urlImageValide(valeur.image_url)) item.image_url = valeur.image_url;
    } else if (valeur.valeur !== undefined || valeur.unite !== undefined) {
      item.valeur = nombre(valeur.valeur, undefined);
      item.unite = valeur.unite ? String(valeur.unite) : "";
    }
    return item;
  }

  function normaliserAxe(axe) {
    if (!axe) return null;
    var id = String(axe.id || "").toLowerCase();
    if (!id) return null;
    var valeurs = Array.isArray(axe.valeurs) ? axe.valeurs : (Array.isArray(axe.values) ? axe.values : []);
    valeurs = valeurs.map(function (v, i) { return normaliserValeur(id, v, i); }).filter(Boolean);
    var vues = {}, propres = [];
    valeurs.forEach(function (v) {
      var base = v.id, n = 2;
      while (vues[v.id]) { v.id = base + "-" + n; n += 1; }
      vues[v.id] = true;
      propres.push(v);
    });
    if (!propres.length) return null;
    return {
      id: id,
      libelle: String(axe.libelle || axe.label || (AXES[id] && AXES[id].libelle) || id),
      valeurs: propres
    };
  }

  function normaliserStock(valeur) {
    if (valeur === null || valeur === undefined || valeur === "") return null;
    var n = Math.floor(nombre(valeur, NaN));
    return Number.isFinite(n) ? Math.max(0, n) : null;
  }

  function normaliserVariante(produitId, variante, index) {
    var v = variante && typeof variante === "object" ? variante : {};
    var options = {};
    var brutes = v.options && typeof v.options === "object" ? v.options : {};
    Object.keys(brutes).forEach(function (cle) { options[cle] = String(brutes[cle]); });
    var id = String(v.id || v.sku || slugifier(produitId + "-" + (index + 1) + "-" + Object.keys(options).map(function (k) { return options[k]; }).join("-")));
    var prix = Math.max(0, nombre(v.price_fcfa !== undefined ? v.price_fcfa : v.price, 0));
    var promo = nombre(v.promo_price_fcfa, NaN);
    var item = {
      id: id,
      sku: String(v.sku || id),
      options: options,
      price_fcfa: Math.round(prix),
      stock: normaliserStock(v.stock),
      image_url: nettoyerImage(v.image_url || v.image)
    };
    if (v.offre_id) item.offre_id = String(v.offre_id);
    if (v.boutique_id) item.boutique_id = String(v.boutique_id);
    if (v.est_disponible === false) item.est_disponible = false;
    if (Number.isFinite(promo) && promo > 0 && promo < item.price_fcfa) item.promo_price_fcfa = Math.round(promo);
    return item;
  }

  function normaliserProduit(produit, index) {
    var p = produit && typeof produit === "object" ? clone(produit) : {};
    var id = String(p.id || slugifier(p.name || p.nom || "produit") + (index !== undefined ? "-" + index : ""));
    p.id = id;
    p.name = String(p.name || p.nom || "Produit sans nom").trim();
    p.category = String(p.category || "alimentation");
    p.brand = String(p.brand || p.marque || "").trim();
    p.description = String(p.description || "");
    p.rayon = String(p.rayon || "");
    p.shop_collection = String(p.shop_collection || "").trim();
    p.boutique_id = String(p.boutique_id || "ma-boutique");
    p.image_url = nettoyerImage(p.image_url || p.img || p.image);
    p.made_in_senegal = p.made_in_senegal === true;
    p.terroir = p.terroir === true;
    p.featured = p.featured === true;
    p.tags = Array.isArray(p.tags) ? p.tags.map(function (t) { return String(t).trim().toLowerCase(); }).filter(Boolean) : [];

    var axes = (Array.isArray(p.option_axes) ? p.option_axes : p.option_axes && typeof p.option_axes === "object"
      ? Object.keys(p.option_axes).map(function (cle) { var a = p.option_axes[cle] || {}; if (!a.id) a.id = cle; return a; })
      : []).map(normaliserAxe).filter(Boolean);
    var variantes = Array.isArray(p.variants) ? p.variants.map(function (v, i) { return normaliserVariante(id, v, i); }) : [];
    if (axes.length && variantes.length) {
      p.has_variants = true;
      p.option_axes = axes;
      p.variants = variantes;
    } else {
      p.has_variants = false;
      p.option_axes = [];
      p.variants = [];
      p.price_fcfa = Math.max(0, Math.round(nombre(p.price_fcfa !== undefined ? p.price_fcfa : p.price, 0)));
      p.stock = normaliserStock(p.stock);
      var promoSimple = nombre(p.promo_price_fcfa, NaN);
      if (Number.isFinite(promoSimple) && promoSimple > 0 && promoSimple < p.price_fcfa) p.promo_price_fcfa = Math.round(promoSimple);
      else delete p.promo_price_fcfa;
    }
    if (p.has_variants) delete p.price_fcfa;
    return p;
  }

  var BOUTIQUES_DEFAUT = [
    { id: "maison-casa", slug: "maison-casa", nom: "Maison Casa Casamance", categorie: "alimentation", quartier: "Casamance", description: "Épicerie casamançaise, huiles et produits du terroir." },
    { id: "maison-alkhalifa-by-janna-maj", slug: "maison-alkhalifa-by-janna-maj", nom: "Maison Alkhalifa by Janna Maj", categorie: "beaute", quartier: "Dakar", description: "Parfums, cosmétiques et soins de beauté." },
    { id: "teranga-wax", slug: "teranga-wax", nom: "Teranga Wax & Style", categorie: "mode", quartier: "Dakar", description: "Mode africaine, wax et accessoires artisanaux." },
    { id: "ma-boutique", slug: "ma-boutique", nom: "Ma boutique SN Market", categorie: "maison", quartier: "Sénégal", description: "Produits créés depuis l'espace vendeur." }
  ];

  var V = {
    "50cl": { id: "50cl", libelle: "50 cl", valeur: 50, unite: "cl" },
    "1l": { id: "1l", libelle: "1 L", valeur: 1, unite: "l" },
    "5l": { id: "5l", libelle: "5 L", valeur: 5, unite: "l" },
    "100g": { id: "100g", libelle: "100 g", valeur: 100, unite: "g" },
    "250g": { id: "250g", libelle: "250 g", valeur: 250, unite: "g" },
    "500g": { id: "500g", libelle: "500 g", valeur: 500, unite: "g" },
    "1kg": { id: "1kg", libelle: "1 kg", valeur: 1, unite: "kg" },
    "250ml": { id: "250ml", libelle: "250 ml", valeur: 250, unite: "ml" },
    "400ml": { id: "400ml", libelle: "400 ml", valeur: 400, unite: "ml" },
    "50ml": { id: "50ml", libelle: "50 ml", valeur: 50, unite: "ml" },
    "100ml": { id: "100ml", libelle: "100 ml", valeur: 100, unite: "ml" },
    "pot50g": { id: "pot50g", libelle: "Pot 50 g", valeur: 50, unite: "g" },
    "pot100g": { id: "pot100g", libelle: "Pot 100 g", valeur: 100, unite: "g" }
  };

  var COULEURS = {
    indigo: { id: "indigo", libelle: "Bleu indigo", hex: "#1e3a8a" },
    terracotta: { id: "terracotta", libelle: "Terracotta", hex: "#b91c1c" },
    vert: { id: "vert", libelle: "Vert forêt", hex: "#166534" },
    noir: { id: "noir", libelle: "Noir", hex: "#111827" },
    camel: { id: "camel", libelle: "Camel", hex: "#b45309" }
  };

  function axe(id, ids) {
    return { id: id, libelle: AXES[id].libelle, valeurs: ids.map(function (cle) { return clone(V[cle] || COULEURS[cle]); }).filter(Boolean) };
  }

  function variante(id, options, prix, stock, extra) {
    return Object.assign({ id: id, options: options, price_fcfa: prix, stock: stock, image_url: "" }, extra || {});
  }

  var PRODUITS_DEFAUT = [
    {
      id: "huile-palme-rouge", name: "Huile de palme rouge artisanale", category: "alimentation",
      brand: "Maison Casa Casamance", boutique_id: "maison-casa", rayon: "Huiles & condiments",
      description: "Huile de palme rouge pressée artisanalement en Casamance, idéale pour le thiéboudienne et les plats mijotés.",
      image_url: "images/catalogue/huile-palme.svg", made_in_senegal: true, terroir: true, featured: true,
      tags: ["huile", "palme", "casamance", "artisanal", "terroir"],
      option_axes: [axe("volume", ["50cl", "1l", "5l"])],
      variants: [
        variante("huile-50cl", { volume: "50cl" }, 2000, 18),
        variante("huile-1l", { volume: "1l" }, 3500, 12),
        variante("huile-5l", { volume: "5l" }, 15000, 4, { promo_price_fcfa: 13500 })
      ]
    },
    {
      id: "yett", name: "Yétt (coquillages séchés)", category: "alimentation",
      brand: "Maison Casa Casamance", boutique_id: "maison-casa", rayon: "Produits séchés",
      description: "Coquillages séchés soigneusement triés, parfumés et prêts pour vos sauces.",
      image_url: "images/yett.jpg", made_in_senegal: true, terroir: true, featured: true,
      tags: ["yett", "coquillages", "séché", "casamance", "terroir"],
      option_axes: [axe("poids", ["250g", "500g", "1kg"])],
      variants: [
        variante("yett-250g", { poids: "250g" }, 1500, 10),
        variante("yett-500g", { poids: "500g" }, 2800, 8),
        variante("yett-1kg", { poids: "1kg" }, 5200, 5)
      ]
    },
    {
      id: "guedj", name: "Guedj (poisson séché)", category: "alimentation",
      brand: "Maison Casa Casamance", boutique_id: "maison-casa", rayon: "Produits séchés",
      description: "Poisson séché de qualité, incontournable de la cuisine sénégalaise.",
      image_url: "images/guedj.png", made_in_senegal: true, terroir: true,
      tags: ["guedj", "poisson", "séché", "terroir"],
      option_axes: [axe("poids", ["250g", "500g"])],
      variants: [
        variante("guedj-250g", { poids: "250g" }, 2000, 12),
        variante("guedj-500g", { poids: "500g" }, 3800, 6)
      ]
    },
    {
      id: "netetou", name: "Nététou (condiment traditionnel)", category: "alimentation",
      brand: "Maison Casa Casamance", boutique_id: "maison-casa", rayon: "Condiments",
      description: "Condiment fermenté à base de néré, préparé selon la tradition casamançaise.",
      image_url: "images/netetou.png", made_in_senegal: true, terroir: true,
      tags: ["nététou", "netetou", "condiment", "néré", "terroir"],
      option_axes: [axe("poids", ["100g", "250g", "500g"])],
      variants: [
        variante("netetou-100g", { poids: "100g" }, 500, 30),
        variante("netetou-250g", { poids: "250g" }, 1100, 20),
        variante("netetou-500g", { poids: "500g" }, 2000, 0)
      ]
    },
    {
      id: "yokhoss", name: "Yokhoss (graines de courge)", category: "alimentation",
      brand: "Maison Casa Casamance", boutique_id: "maison-casa", rayon: "Produits du terroir",
      description: "Graines de courge séchées et décortiquées, riches en saveurs et en nutriments.",
      image_url: "images/catalogue/yokhoss.svg", made_in_senegal: true, terroir: true,
      tags: ["yokhoss", "graines", "courge", "terroir"],
      option_axes: [axe("poids", ["250g", "500g"])],
      variants: [
        variante("yokhoss-250g", { poids: "250g" }, 1000, 15),
        variante("yokhoss-500g", { poids: "500g" }, 1800, 7)
      ]
    },
    {
      id: "parfum-agrado", name: "Parfum Agrado", category: "beaute",
      brand: "Agrado", boutique_id: "maison-alkhalifa-by-janna-maj", rayon: "Parfums",
      description: "Eau de parfum au sillage élégant et tenace, disponible en plusieurs senteurs et contenances.",
      image_url: "images/catalogue/agrado.svg", featured: true,
      tags: ["agrado", "parfum", "beauté", "senteur"],
      option_axes: [
        { id: "senteur", libelle: "Senteur", valeurs: [
          { id: "fleur-de-coton", libelle: "Fleur de coton" },
          { id: "vanille", libelle: "Vanille" },
          { id: "musc-blanc", libelle: "Musc blanc" }
        ] },
        axe("conditionnement", ["50ml", "100ml"])
      ],
      variants: [
        variante("agrado-coton-50", { senteur: "fleur-de-coton", conditionnement: "50ml" }, 3500, 8),
        variante("agrado-coton-100", { senteur: "fleur-de-coton", conditionnement: "100ml" }, 5500, 5),
        variante("agrado-vanille-50", { senteur: "vanille", conditionnement: "50ml" }, 3800, 6),
        variante("agrado-vanille-100", { senteur: "vanille", conditionnement: "100ml" }, 5900, 0),
        variante("agrado-musc-50", { senteur: "musc-blanc", conditionnement: "50ml" }, 3700, 4),
        variante("agrado-musc-100", { senteur: "musc-blanc", conditionnement: "100ml" }, 5700, 3)
      ]
    },
    {
      id: "parfum-ever-rosa", name: "Parfum Ever Rosa", category: "beaute",
      brand: "Ever Rosa", boutique_id: "maison-alkhalifa-by-janna-maj", rayon: "Parfums",
      description: "Une fragrance florale et fruitée qui accompagne votre journée avec douceur.",
      image_url: "images/catalogue/ever-rosa.svg",
      tags: ["ever rosa", "parfum", "beaute", "fleur"],
      option_axes: [
        { id: "senteur", libelle: "Senteur", valeurs: [
          { id: "rose", libelle: "Rose" },
          { id: "fraise", libelle: "Fraise" },
          { id: "musc", libelle: "Musc" }
        ] },
        axe("conditionnement", ["50ml", "100ml"])
      ],
      variants: [
        variante("rosa-rose-50", { senteur: "rose", conditionnement: "50ml" }, 3000, 10),
        variante("rosa-rose-100", { senteur: "rose", conditionnement: "100ml" }, 4800, 6),
        variante("rosa-fraise-50", { senteur: "fraise", conditionnement: "50ml" }, 3200, 7),
        variante("rosa-fraise-100", { senteur: "fraise", conditionnement: "100ml" }, 5000, 4),
        variante("rosa-musc-50", { senteur: "musc", conditionnement: "50ml" }, 3100, 5),
        variante("rosa-musc-100", { senteur: "musc", conditionnement: "100ml" }, 4900, 0)
      ]
    },
    {
      id: "parfum-dolce", name: "Parfum Dolce", category: "beaute",
      brand: "Dolce", boutique_id: "maison-alkhalifa-by-janna-maj", rayon: "Parfums",
      description: "Un parfum gourmand et enveloppant, aux notes de vanille et de fruits blancs.",
      image_url: "images/catalogue/dolce.svg",
      tags: ["dolce", "parfum", "beaute", "gourmand"],
      option_axes: [
        { id: "senteur", libelle: "Senteur", valeurs: [
          { id: "vanille", libelle: "Vanille" },
          { id: "coco", libelle: "Coco" },
          { id: "fleur-d-oranger", libelle: "Fleur d'oranger" }
        ] },
        axe("conditionnement", ["50ml", "100ml"])
      ],
      variants: [
        variante("dolce-vanille-50", { senteur: "vanille", conditionnement: "50ml" }, 4000, 5),
        variante("dolce-vanille-100", { senteur: "vanille", conditionnement: "100ml" }, 6200, 3),
        variante("dolce-coco-50", { senteur: "coco", conditionnement: "50ml" }, 4200, 4),
        variante("dolce-coco-100", { senteur: "coco", conditionnement: "100ml" }, 6500, 2),
        variante("dolce-oranger-50", { senteur: "fleur-d-oranger", conditionnement: "50ml" }, 4100, 6),
        variante("dolce-oranger-100", { senteur: "fleur-d-oranger", conditionnement: "100ml" }, 6300, 0)
      ]
    },
    {
      id: "creme-disaar", name: "Crème éclaircissante Disaar", category: "beaute",
      brand: "Disaar", boutique_id: "maison-alkhalifa-by-janna-maj", rayon: "Cosmétiques",
      description: "Crème de soin hydratante pour une peau douce et lumineuse.",
      image_url: "images/catalogue/disaar.svg",
      tags: ["disaar", "crème", "cosmétique", "beaute"],
      option_axes: [axe("conditionnement", ["pot50g", "pot100g"])],
      variants: [
        variante("disaar-50g", { conditionnement: "pot50g" }, 2500, 14, { promo_price_fcfa: 2000 }),
        variante("disaar-100g", { conditionnement: "pot100g" }, 4000, 9)
      ]
    },
    {
      id: "lotion-dove", name: "Lotion corporelle Dove", category: "beaute",
      brand: "Dove", boutique_id: "maison-alkhalifa-by-janna-maj", rayon: "Soins du corps",
      description: "Lotion nourrissante pour les peaux sèches, au parfum délicat.",
      image_url: "images/catalogue/dove.svg",
      tags: ["dove", "lotion", "soin", "beaute"],
      option_axes: [axe("volume", ["250ml", "400ml"])],
      variants: [
        variante("dove-250", { volume: "250ml" }, 3000, 11),
        variante("dove-400", { volume: "400ml" }, 4500, 6)
      ]
    },
    {
      id: "robe-wax-elegante", name: "Robe wax élégante", category: "mode",
      brand: "Teranga Wax", boutique_id: "teranga-wax", rayon: "Robes",
      description: "Robe en wax aux couleurs éclatantes, coupe ajustée et finitions soignées.",
      image_url: "images/catalogue/robe-wax.svg", made_in_senegal: true, featured: true,
      tags: ["robe", "wax", "mode", "africain", "femme"],
      option_axes: [
        axe("couleur", ["indigo", "terracotta", "vert"]),
        { id: "taille", libelle: "Taille", valeurs: [
          { id: "s", libelle: "S" }, { id: "m", libelle: "M" }, { id: "l", libelle: "L" }, { id: "xl", libelle: "XL" }
        ] }
      ],
      variants: [
        variante("robe-indigo-s", { couleur: "indigo", taille: "s" }, 12500, 3, { image_url: "images/catalogue/robe-wax.svg" }),
        variante("robe-indigo-m", { couleur: "indigo", taille: "m" }, 12500, 2, { image_url: "images/catalogue/robe-wax.svg" }),
        variante("robe-indigo-l", { couleur: "indigo", taille: "l" }, 12500, 0, { image_url: "images/catalogue/robe-wax.svg" }),
        variante("robe-indigo-xl", { couleur: "indigo", taille: "xl" }, 13500, 1, { image_url: "images/catalogue/robe-wax.svg" }),
        variante("robe-terra-s", { couleur: "terracotta", taille: "s" }, 12500, 2, { image_url: "images/catalogue/robe-wax.svg" }),
        variante("robe-terra-m", { couleur: "terracotta", taille: "m" }, 12500, 2, { image_url: "images/catalogue/robe-wax.svg" }),
        variante("robe-terra-l", { couleur: "terracotta", taille: "l" }, 12500, 1, { image_url: "images/catalogue/robe-wax.svg" }),
        variante("robe-terra-xl", { couleur: "terracotta", taille: "xl" }, 13500, 0, { image_url: "images/catalogue/robe-wax.svg" }),
        variante("robe-vert-s", { couleur: "vert", taille: "s" }, 12500, 1, { image_url: "images/catalogue/robe-wax.svg" }),
        variante("robe-vert-m", { couleur: "vert", taille: "m" }, 12500, 0, { image_url: "images/catalogue/robe-wax.svg" }),
        variante("robe-vert-l", { couleur: "vert", taille: "l" }, 12500, 2, { image_url: "images/catalogue/robe-wax.svg" }),
        variante("robe-vert-xl", { couleur: "vert", taille: "xl" }, 13500, 1, { image_url: "images/catalogue/robe-wax.svg" })
      ]
    },
    {
      id: "sandales-cuir-tresse", name: "Sandales en cuir tressé", category: "mode",
      brand: "Artisans du Sénégal", boutique_id: "teranga-wax", rayon: "Chaussures",
      description: "Sandales artisanales en cuir tressé, confortables et durables.",
      image_url: "images/catalogue/sandales.svg", made_in_senegal: true,
      tags: ["sandales", "cuir", "chaussures", "artisanal", "mode"],
      option_axes: [
        axe("couleur", ["noir", "camel"]),
        { id: "pointure", libelle: "Pointure", valeurs: [
          { id: "38", libelle: "38" }, { id: "39", libelle: "39" }, { id: "40", libelle: "40" },
          { id: "41", libelle: "41" }, { id: "42", libelle: "42" }, { id: "43", libelle: "43" }
        ] }
      ],
      variants: [
        variante("sandale-noir-38", { couleur: "noir", pointure: "38" }, 8500, 2, { image_url: "images/catalogue/sandales.svg" }),
        variante("sandale-noir-39", { couleur: "noir", pointure: "39" }, 8500, 3, { image_url: "images/catalogue/sandales.svg" }),
        variante("sandale-noir-40", { couleur: "noir", pointure: "40" }, 8500, 0, { image_url: "images/catalogue/sandales.svg" }),
        variante("sandale-noir-41", { couleur: "noir", pointure: "41" }, 8500, 2, { image_url: "images/catalogue/sandales.svg" }),
        variante("sandale-noir-42", { couleur: "noir", pointure: "42" }, 9000, 1, { image_url: "images/catalogue/sandales.svg" }),
        variante("sandale-noir-43", { couleur: "noir", pointure: "43" }, 9000, 2, { image_url: "images/catalogue/sandales.svg" }),
        variante("sandale-camel-38", { couleur: "camel", pointure: "38" }, 8500, 1, { image_url: "images/catalogue/sandales.svg" }),
        variante("sandale-camel-39", { couleur: "camel", pointure: "39" }, 8500, 2, { image_url: "images/catalogue/sandales.svg" }),
        variante("sandale-camel-40", { couleur: "camel", pointure: "40" }, 8500, 1, { image_url: "images/catalogue/sandales.svg" }),
        variante("sandale-camel-41", { couleur: "camel", pointure: "41" }, 8500, 0, { image_url: "images/catalogue/sandales.svg" }),
        variante("sandale-camel-42", { couleur: "camel", pointure: "42" }, 9000, 2, { image_url: "images/catalogue/sandales.svg" }),
        variante("sandale-camel-43", { couleur: "camel", pointure: "43" }, 9000, 1, { image_url: "images/catalogue/sandales.svg" })
      ]
    }
  ];

  var CORRESPONDANCE_CATEGORIES = {
    legumes: "alimentation", fruits: "alimentation", epicerie: "alimentation", viande: "alimentation",
    poisson: "alimentation", boissons: "alimentation", condiments: "alimentation", produits: "alimentation",
    chaussures: "mode", vetements: "mode", sacs: "mode", accessoires: "mode", bijoux: "mode",
    telephonie: "tech", informatique: "tech", electronique: "tech", audio: "tech",
    cosmetique: "beaute", cosmetiques: "beaute", parfums: "beaute", parfum: "beaute", soins: "beaute",
    electromenager: "electromenager", cuisine: "electromenager", froid: "electromenager",
    meubles: "maison", decoration: "maison", bureau: "maison",
    jouets: "bebe", puericulture: "bebe", enfants: "bebe",
    sport: "sports", loisirs: "sports", outillage: "bricolage", auto: "bricolage", energie: "bricolage"
  };

  function categorieServeur(categorie) {
    var brut = normaliserTexte(categorie).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    if (!brut) return "alimentation";
    if (CORRESPONDANCE_CATEGORIES[brut]) return CORRESPONDANCE_CATEGORIES[brut];
    for (var i = 0; i < CATEGORIES.length; i++) if (CATEGORIES[i].id === brut) return brut;
    return CORRESPONDANCE_CATEGORIES[brut.split("-")[0]] || brut;
  }

  function boutiqueDepuisServeur(b) {
    var nom = String((b && (b.nom_public || b.nom || b.slug)) || "Boutique").trim();
    return {
      id: String(b.id || b.slug),
      slug: String(b.slug || b.id || ""),
      nom: nom,
      nom_public: nom,
      categorie: Array.isArray(b.categories) && b.categories.length ? categorieServeur(b.categories[0]) : "",
      quartier: String(b.quartier || ""),
      description: String(b.description || ""),
      logo_path: b.logo_path || "",
      banniere_path: b.banniere_path || "",
      note_moyenne: b.note_moyenne === undefined ? null : b.note_moyenne,
      nb_avis: Number(b.nb_avis) || 0,
      modes_livraison: Array.isArray(b.modes_livraison) ? b.modes_livraison.slice() : [],
      ouvert_maintenant: b.ouvert_maintenant,
      ouverte: b.ouverte,
      accepte_commandes: b.accepte_commandes
    };
  }

  function axesDepuisOptions(variantes) {
    var axes = [], cles = {}, ordre = [];
    variantes.forEach(function (v) {
      Object.keys(v.options || {}).forEach(function (cle) {
        if (!cles[cle]) { cles[cle] = {}; ordre.push(cle); }
        var valeur = String(v.options[cle]);
        if (!cles[cle][valeur]) cles[cle][valeur] = true;
      });
    });
    ordre.forEach(function (cle) {
      var valeurs = Object.keys(cles[cle]).map(function (valeur) { return { id: valeur, libelle: valeur }; });
      axes.push({ id: cle, libelle: (AXES[cle] && AXES[cle].libelle) || cle, valeurs: valeurs });
    });
    return axes;
  }

  function axesDepuisLegacy(variantes) {
    var axes = [], couleurs = {}, tailles = {}, listeCouleurs = [], listeTailles = [];
    variantes.forEach(function (v) {
      if (v.couleur) {
        var lib = String(v.couleur).trim(), id = slugifier(lib);
        if (!couleurs[id]) {
          couleurs[id] = true;
          var valeur = { id: id, libelle: lib };
          if (couleurHexValide(v.couleur_hex)) valeur.hex = v.couleur_hex;
          listeCouleurs.push(valeur);
        }
      }
      if (v.taille) {
        var libT = String(v.taille).trim(), idT = slugifier(libT);
        if (!tailles[idT]) { tailles[idT] = true; listeTailles.push({ id: idT, libelle: libT }); }
      }
    });
    if (listeCouleurs.length) axes.push({ id: "couleur", libelle: "Couleur", valeurs: listeCouleurs });
    if (listeTailles.length) axes.push({ id: "taille", libelle: "Taille", valeurs: listeTailles });
    return axes;
  }

  function fusionnerServeur(donnees) {
    if (!donnees || !Array.isArray(donnees.produits)) return clone(chargerBase());
    var boutiquesNouvelles = [], parId = {}, parSlug = {};
    function ajouterBoutique(b) {
      if (!b || b.id == null) return null;
      var bq = boutiqueDepuisServeur(b);
      boutiquesNouvelles.push(bq);
      parId[String(bq.id).toLowerCase()] = bq;
      parSlug[String(bq.slug).toLowerCase()] = bq;
      return bq;
    }
    (Array.isArray(donnees.boutiques) ? donnees.boutiques : []).forEach(ajouterBoutique);
    function trouverBoutique(id) {
      var cle = String(id || "").toLowerCase();
      if (parId[cle]) return parId[cle];
      if (parSlug[cle]) return parSlug[cle];
      var stub = ajouterBoutique({ id: cle, slug: cle, nom_public: "Boutique" });
      return stub;
    }

    var produitsNouveaux = [];
    donnees.produits.forEach(function (p) {
      if (!p) return;
      var image = p.image_url || p.img || "";
      var champsBase = {
        name: p.name || p.nom || "Produit",
        category: categorieServeur(p.category),
        brand: p.brand || "",
        rayon: p.rayon || "",
        shop_collection: p.shop_collection || "",
        description: p.description || "",
        image_url: image,
        tags: Array.isArray(p.tags) ? p.tags : [],
        made_in_senegal: p.made_in_senegal === true,
        terroir: p.terroir === true,
        featured: p.featured === true
      };
      var nouveaux = Array.isArray(p.variantes_produit) ? p.variantes_produit.filter(function (v) { return v && v.actif !== false; }) : [];
      var legacyVar = Array.isArray(p.variantes) ? p.variantes : [];
      var legacyOffres = Array.isArray(p.offres_toutes) && p.offres_toutes.length ? p.offres_toutes : (Array.isArray(p.offres) ? p.offres : []);
      var groupesNouveaux = {}, groupesVar = {}, groupesOffres = {}, ids = {}, ordre = [];
      function ajouterGroupe(map, id, valeur) {
        if (!id) return;
        var cle = String(id);
        if (!ids[cle]) { ids[cle] = true; ordre.push(cle); }
        if (!map[cle]) map[cle] = [];
        map[cle].push(valeur);
      }
      nouveaux.forEach(function (v) { ajouterGroupe(groupesNouveaux, v.boutique_id, v); });
      legacyVar.forEach(function (v) { ajouterGroupe(groupesVar, v.boutique_id, v); });
      legacyOffres.forEach(function (o) { ajouterGroupe(groupesOffres, o.boutique_id, o); });

      ordre.forEach(function (bid) {
        var bq = trouverBoutique(bid);
        if (!bq) return;
        var baseProduit = Object.assign({}, champsBase, { boutique_id: bq.id });
        var listeNouvelles = groupesNouveaux[bid] || [];
        var listeLegacyVar = groupesVar[bid] || [];
        var listeOffres = groupesOffres[bid] || [];
        var idSimple = String(p.id || slugifier(p.name || "produit")) + "~" + String(bq.slug || bq.id);

        if (listeNouvelles.length) {
          var axes = Array.isArray(p.option_axes) && p.option_axes.length ? p.option_axes : axesDepuisOptions(listeNouvelles);
          var premiere = listeNouvelles[0];
          var simple = !axes.length || (p.has_variants !== true && listeNouvelles.length === 1 && Object.keys(premiere.options || {}).length === 0);
          if (simple) {
            produitsNouveaux.push(Object.assign({}, baseProduit, {
              id: String(p.id || slugifier(p.name || "produit")),
              variant_sku: String(premiere.sku || ""),
              variant_id: premiere.id || null,
              price_fcfa: Number(premiere.price_fcfa) || 0,
              promo_price_fcfa: premiere.promo_price_fcfa === null ? undefined : premiere.promo_price_fcfa,
              stock: premiere.stock,
              est_disponible: premiere.est_disponible !== false,
              image_url: premiere.image_url || image
            }));
          } else {
            produitsNouveaux.push(Object.assign({}, baseProduit, {
              id: String(p.id || slugifier(p.name || "produit")),
              option_axes: axes,
              has_variants: true,
              variants: listeNouvelles.map(function (v) {
                return {
                  id: v.id || v.sku,
                  sku: v.sku,
                  options: v.options || {},
                  price_fcfa: v.price_fcfa,
                  promo_price_fcfa: v.promo_price_fcfa === null ? undefined : v.promo_price_fcfa,
                  stock: v.stock,
                  image_url: v.image_url || "",
                  est_disponible: v.est_disponible !== false,
                  boutique_id: bq.id
                };
              })
            }));
          }
          return;
        }

        if (listeLegacyVar.length) {
          var axesLegacy = axesDepuisLegacy(listeLegacyVar);
          if (axesLegacy.length) {
            produitsNouveaux.push(Object.assign({}, baseProduit, {
              id: idSimple,
              option_axes: axesLegacy,
              has_variants: true,
              variants: listeLegacyVar.map(function (v) {
                var options = {};
                if (v.couleur) options.couleur = slugifier(v.couleur);
                if (v.taille) options.taille = slugifier(v.taille);
                var basePrix = Number(v.prix_xof !== undefined ? v.prix_xof : (v.prix !== undefined ? v.prix : 0));
                var promo = Number(v.prix_promotionnel_xof);
                return {
                  id: v.offre_id || ("legacy-" + slugifier(String(p.id) + "-" + (v.couleur || "") + "-" + (v.taille || ""))),
                  sku: v.offre_id || null,
                  offre_id: v.offre_id || null,
                  boutique_id: bq.id,
                  options: options,
                  price_fcfa: Number.isFinite(Number(v.prix)) ? Number(v.prix) : basePrix,
                  stock: v.gestion_stock === true ? Number(v.stock_disponible || 0) : null,
                  image_url: v.image || image,
                  est_disponible: v.est_disponible !== false
                };
              })
            }));
            return;
          }
        }

        if (listeOffres.length) {
          var choisie = listeOffres.filter(function (o) {
            return o && o.est_disponible !== false && !(o.gestion_stock === true && Number(o.stock_disponible ?? 0) <= 0);
          })[0] || listeOffres[0];
          if (!choisie) return;
          produitsNouveaux.push(Object.assign({}, baseProduit, {
            id: idSimple,
            offre_id: choisie.offre_id || null,
            price_fcfa: Number(choisie.prix !== undefined ? choisie.prix : choisie.prix_xof) || 0,
            stock: choisie.gestion_stock === true ? Number(choisie.stock_disponible || 0) : null,
            est_disponible: choisie.est_disponible !== false,
            image_url: choisie.image || image
          }));
        }
      });
    });

    base = {
      version: VERSION,
      boutiques: boutiquesNouvelles,
      produits: produitsNouveaux.map(function (p, i) { return normaliserProduit(p, i); })
    };
    sauvegarderBase();
    return clone(base);
  }

  var base = null;

  function baseParDefaut() {
    return {
      version: VERSION,
      boutiques: clone(BOUTIQUES_DEFAUT),
      produits: PRODUITS_DEFAUT.map(function (p, i) { return normaliserProduit(p, i); })
    };
  }

  function chargerBase() {
    if (base) return base;
    var brut = stockage.lire(CLE_CATALOGUE);
    if (brut) {
      try {
        var donnees = JSON.parse(brut);
        if (donnees && donnees.version === VERSION && Array.isArray(donnees.produits)) {
          base = {
            version: VERSION,
            boutiques: Array.isArray(donnees.boutiques) && donnees.boutiques.length ? donnees.boutiques : clone(BOUTIQUES_DEFAUT),
            produits: donnees.produits.map(function (p, i) { return normaliserProduit(p, i); })
          };
          return base;
        }
      } catch (e) { /* base corrompue : on repart des données de démonstration */ }
    }
    base = baseParDefaut();
    try { stockage.ecrire(CLE_CATALOGUE, JSON.stringify(base)); } catch (e) { /* stockage indisponible */ }
    return base;
  }

  function sauvegarderBase() {
    if (!base) return;
    stockage.ecrire(CLE_CATALOGUE, JSON.stringify(base));
  }

  function categories() { return clone(CATEGORIES); }
  function categoriesParId(id) { return CATEGORIES.filter(function (c) { return c.id === id; })[0] || null; }
  function libelleCategorie(id) { var c = categoriesParId(id); return c ? c.libelle : String(id || ""); }

  function boutiques() { return clone(chargerBase().boutiques); }
  function boutiqueParId(id) { return chargerBase().boutiques.filter(function (b) { return b.id === id || b.slug === id; })[0] || null; }

  function produits() { return clone(chargerBase().produits); }
  function produit(id) {
    var trouver = chargerBase().produits.filter(function (p) { return p.id === id; })[0];
    return trouver ? clone(trouver) : null;
  }

  function idUnique(baseId) {
    var liste = chargerBase().produits;
    var id = baseId || "produit", n = 2;
    while (liste.some(function (p) { return p.id === id; })) { id = baseId + "-" + n; n += 1; }
    return id;
  }

  function enregistrerProduit(produitBrut) {
    var p = normaliserProduit(produitBrut);
    var originalId = produitBrut && produitBrut.id ? String(produitBrut.id) : "";
    var liste = chargerBase().produits;
    if (!originalId) p.id = idUnique(slugifier(p.name || "produit"));
    var index = liste.findIndex(function (x) { return x.id === p.id; });
    p.updated_at = new Date().toISOString();
    if (index >= 0) liste[index] = p;
    else {
      if (!p.created_at) p.created_at = p.updated_at;
      liste.push(p);
    }
    sauvegarderBase();
    return clone(p);
  }

  function recharger() {
    base = null;
    return clone(chargerBase());
  }

  function supprimerProduit(id) {
    var b = chargerBase();
    var avant = b.produits.length;
    b.produits = b.produits.filter(function (p) { return p.id !== id; });
    if (b.produits.length === avant) return false;
    sauvegarderBase();
    return true;
  }

  function reinitialiser() {
    base = baseParDefaut();
    sauvegarderBase();
    return clone(base);
  }

  function stockGere(stock) { return stock !== null && stock !== undefined && stock !== ""; }
  function stockEpuise(stock) { return stockGere(stock) && Number(stock) <= 0; }

  function prixEffectif(item) {
    var basePrix = Math.max(0, nombre(item && (item.price_fcfa !== undefined ? item.price_fcfa : item.price), 0));
    var promo = nombre(item && item.promo_price_fcfa, NaN);
    if (Number.isFinite(promo) && promo > 0 && promo < basePrix) return { prix: Math.round(promo), ancien: Math.round(basePrix), promo: true };
    return { prix: Math.round(basePrix), ancien: null, promo: false };
  }

  function estEpuise(produit) {
    if (!produit) return true;
    if (produit.est_disponible === false) return true;
    if (produit.has_variants && Array.isArray(produit.variants) && produit.variants.length) {
      return produit.variants.every(function (v) { return v.est_disponible === false || stockEpuise(v.stock); });
    }
    return stockEpuise(produit.stock);
  }

  function infosPrix(produit) {
    if (!produit) return { prix: 0, ancien: null, promo: false, aPartirDe: false };
    if (produit.has_variants && Array.isArray(produit.variants) && produit.variants.length) {
      var dispo = produit.variants.filter(function (v) { return v.est_disponible !== false && !stockEpuise(v.stock); });
      var pool = dispo.length ? dispo : produit.variants;
      var calculs = pool.map(function (v) { return { v: v, p: prixEffectif(v) }; });
      var mini = calculs.reduce(function (meilleur, item) { return item.p.prix < meilleur.p.prix ? item : meilleur; }, calculs[0]);
      var maxi = Math.max.apply(null, calculs.map(function (x) { return x.p.prix; }));
      return {
        prix: mini.p.prix,
        ancien: mini.p.ancien,
        promo: mini.p.promo,
        aPartirDe: produit.variants.length > 1 && mini.p.prix !== maxi
      };
    }
    var p = prixEffectif(produit);
    return { prix: p.prix, ancien: p.ancien, promo: p.promo, aPartirDe: false };
  }

  function formatFcfa(valeur) {
    var n = Number(valeur);
    if (!Number.isFinite(n)) return "0 FCFA";
    try { return new Intl.NumberFormat("fr-FR").format(Math.round(n)) + " FCFA"; }
    catch (e) { return Math.round(n) + " FCFA"; }
  }

  function genererMatrice(axes) {
    if (!Array.isArray(axes) || !axes.length) return [];
    var resultat = [{}];
    axes.forEach(function (axeItem) {
      var valeurs = Array.isArray(axeItem.valeurs) ? axeItem.valeurs : [];
      var suivant = [];
      resultat.forEach(function (combinaison) {
        valeurs.forEach(function (valeur) {
          var copie = Object.assign({}, combinaison);
          copie[axeItem.id] = valeur.id;
          suivant.push(copie);
        });
      });
      resultat = suivant;
    });
    return resultat;
  }

  function libelleCombinaison(axes, options) {
    if (!Array.isArray(axes)) return "";
    return axes.map(function (axeItem) {
      var valeurId = options ? options[axeItem.id] : null;
      var valeur = (axeItem.valeurs || []).filter(function (v) { return String(v.id) === String(valeurId); })[0];
      return valeur ? valeur.libelle : "";
    }).filter(Boolean).join(" · ");
  }

  function panier() {
    var brut = stockage.lire(CLE_PANIER);
    if (!brut) return [];
    try { var liste = JSON.parse(brut); return Array.isArray(liste) ? liste : []; } catch (e) { return []; }
  }

  function sauvegarderPanier(liste) {
    stockage.ecrire(CLE_PANIER, JSON.stringify(liste));
    try {
      if (root.dispatchEvent && typeof root.CustomEvent === "function") {
        root.dispatchEvent(new root.CustomEvent("snm:panier-change", { detail: { panier: liste } }));
      }
    } catch (e) { /* ignoré */ }
  }

  function ajouterAuPanier(produitItem, varianteItem, quantite) {
    if (!produitItem) return { ok: false, message: "Produit introuvable." };
    if (produitItem.est_disponible === false || (varianteItem && varianteItem.est_disponible === false)) {
      return { ok: false, message: "Cet article est actuellement indisponible." };
    }
    var qte = Math.max(1, Math.floor(nombre(quantite, 1)));
    var stock = varianteItem ? normaliserStock(varianteItem.stock) : (produitItem.has_variants ? null : normaliserStock(produitItem.stock));
    var prix = prixEffectif(varianteItem || produitItem);
    if (prix.prix <= 0) return { ok: false, message: "Ce produit n'a pas de prix valide." };
    if (stockEpuise(stock)) return { ok: false, message: "Cette variante est épuisée." };
    var bq = boutiqueParId(produitItem.boutique_id) || { id: produitItem.boutique_id, nom: produitItem.boutique_nom || "Boutique" };
    var label = varianteItem ? libelleCombinaison(produitItem.option_axes || [], varianteItem.options) : "";
    var ligneId = produitItem.id + "::" + (varianteItem ? varianteItem.id : "simple");
    var liste = panier();
    var existante = liste.filter(function (l) { return l.id === ligneId; })[0];
    var deja = existante ? Number(existante.quantity !== undefined ? existante.quantity : existante.quantite) || 0 : 0;
    var ajout = qte;
    if (stockGere(stock) && deja + qte > Number(stock)) {
      ajout = Math.max(0, Number(stock) - deja);
      if (ajout <= 0) return { ok: false, message: "Vous avez déjà tout le stock disponible dans votre panier." };
    }
    var offreId = varianteItem && varianteItem.offre_id ? varianteItem.offre_id : (produitItem.offre_id || null);
    var variantSku = null;
    if (!offreId) {
      if (varianteItem) variantSku = varianteItem.sku || varianteItem.id || null;
      else if (produitItem.variant_sku) variantSku = produitItem.variant_sku;
    }
    var nomComplet = produitItem.name + (label ? " — " + label : "");
    var quantiteTotale = deja + ajout;
    var ligne = {
      id: ligneId,
      name: nomComplet,
      price: prix.prix,
      quantity: quantiteTotale,
      offre_id: offreId,
      variant_sku: variantSku,
      boutique_id: bq.id,
      boutique_nom: bq.nom || bq.nom_public || "Boutique",
      produit_id: produitItem.id,
      variante_id: varianteItem ? varianteItem.id : (produitItem.variant_id || null),
      label: label,
      image_url: (varianteItem && varianteItem.image_url) || produitItem.image_url || "",
      nom: nomComplet,
      nom_produit: produitItem.name,
      options: varianteItem ? clone(varianteItem.options || {}) : {},
      prix_unitaire: prix.prix,
      quantite: quantiteTotale
    };
    if (existante) {
      Object.assign(existante, ligne);
    } else liste.push(ligne);
    sauvegarderPanier(liste);
    return { ok: true, ligne: clone(ligne), panier: clone(liste), quantite_ajoutee: ajout };
  }

  function viderPanier() {
    sauvegarderPanier([]);
  }

  function valeurParDefaut(axisId) { return parserValeursAxe(axisId, (AXES[axisId] && AXES[axisId].valeursDefaut) || ""); }

  return {
    VERSION: VERSION,
    CATEGORIES: clone(CATEGORIES),
    AXES: clone(AXES),
    ORDRE_AXES: ORDRE_AXES.slice(),
    categories: categories,
    categoriesParId: categoriesParId,
    libelleCategorie: libelleCategorie,
    boutiques: boutiques,
    boutiqueParId: boutiqueParId,
    produits: produits,
    produit: produit,
    enregistrerProduit: enregistrerProduit,
    supprimerProduit: supprimerProduit,
    recharger: recharger,
    fusionnerServeur: fusionnerServeur,
    reinitialiser: reinitialiser,
    parserValeursAxe: parserValeursAxe,
    valeurParDefaut: valeurParDefaut,
    valeurDepuisTexte: valeurDepuisTexte,
    normaliserAxe: normaliserAxe,
    normaliserProduit: normaliserProduit,
    genererMatrice: genererMatrice,
    libelleCombinaison: libelleCombinaison,
    prixEffectif: prixEffectif,
    infosPrix: infosPrix,
    estEpuise: estEpuise,
    stockGere: stockGere,
    stockEpuise: stockEpuise,
    formatFcfa: formatFcfa,
    normaliserTexte: normaliserTexte,
    slugifier: slugifier,
    panier: panier,
    ajouterAuPanier: ajouterAuPanier,
    viderPanier: viderPanier
  };
});
