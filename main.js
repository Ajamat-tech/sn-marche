// === CONFIGURATION ===
const API_URL = (window.APP_CONFIG && window.APP_CONFIG.API_URL) || "";
const API_ENABLED = Boolean(API_URL) && !API_URL.includes("TON-PROJECT-REF");
const WHATSAPP_NUMBER = (window.APP_CONFIG && window.APP_CONFIG.WHATSAPP_NUMBER) || "221762063629";
const WAVE_PAYMENT_LINK = "https://pay.wave.com/m/M_sn_12ozYFbVWHJd/c/sn/";
// Ce lien Wave est celui de Maison Casa, utilisé seulement sans marketplace ; sinon chaque boutique a le sien (boutiques.wave_link).
const DELIVERY_FEES = { "Zone A": 1000, "Zone B": 1500 };
let deliveryFee = DELIVERY_FEES["Zone A"];

// Boutiques marketplace actives et boutique actuellement parcourue.
let boutiquesMarketplace = [];
let boutiqueSelectionneeId = null;
const SHOP_STORAGE_KEY = "sn_boutique_slug";
let boutiqueSlugDemandee = "";
try { boutiqueSlugDemandee = new URLSearchParams(location.search).get("b") || ""; } catch (e) { /* ignoré */ }
let produitDemande = "";
try { produitDemande = new URLSearchParams(location.search).get("produit") || ""; } catch (e) { /* ignoré */ }
let ficheDemandeeOuverte = false;
let catalogueComplet = { produits: [], packs: [] };
const SESSION_KEY = "client_session";
let sessionClient = null;
let modeAuth = "connexion";
let adressesClient = [];
let espaceClientEnCours = false;

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function logoBoutique(bq) {
  const chemin = bq && typeof bq.logo_path === "string" ? bq.logo_path.trim() : "";
  return /^(images\/|https:\/\/)/.test(chemin) ? chemin : "";
}

function banniereBoutique(bq) {
  const chemin = bq && typeof bq.banniere_path === "string" ? bq.banniere_path.trim() : "";
  return /^(images\/[A-Za-z0-9._\/-]+|https:\/\/[^\s"'()\\]+)$/.test(chemin) ? chemin : "";
}

function appliquerBanniereBoutique(bq) {
  const hero = document.querySelector(".hero");
  if (!hero) return;
  const banniere = banniereBoutique(bq);
  if (banniere) {
    hero.style.backgroundImage = `url("${banniere.replace(/"/g, "%22")}")`;
    hero.classList.add("has-banner");
  } else {
    hero.style.backgroundImage = "";
    hero.classList.remove("has-banner");
  }
  placerBanniere();
}

// L'en-tête est fixe : sans ce décalage, il cacherait le haut de la bannière.
function placerBanniere() {
  const hero = document.querySelector(".hero"), entete = document.querySelector("header");
  if (!hero || !entete) return;
  hero.style.marginTop = hero.classList.contains("has-banner") ? `${Math.ceil(entete.getBoundingClientRect().bottom)}px` : "";
}
window.addEventListener("resize", placerBanniere);

function memoriserBoutique(bq) {
  if (!bq) return;
  boutiqueSlugDemandee = bq.slug || bq.id || "";
  try {
    if (boutiqueSlugDemandee) localStorage.setItem(SHOP_STORAGE_KEY, boutiqueSlugDemandee);
  } catch (e) { /* ignoré */ }
  try {
    if (boutiqueSlugDemandee) {
      const url = new URL(location.href);
      if (url.searchParams.get("b") !== boutiqueSlugDemandee) {
        url.searchParams.set("b", boutiqueSlugDemandee);
        history.replaceState(null, "", url);
      }
    }
  } catch (e) { /* ignoré */ }
}

function renderShopInfo() {
  majMoyensOrangeMoney();
  const el = document.getElementById("shopInfo");
  if (!el) return;
  const bq = boutiqueSelectionnee();
  if (!bq) {
    el.hidden = true;
    el.innerHTML = "";
    document.body.classList.remove("boutique-alimentation", "boutique-non-alimentation");
    const heroNomVide = document.getElementById("heroShopName");
    if (heroNomVide) heroNomVide.textContent = "";
    appliquerBanniereBoutique(null);
    return;
  }
  const logo = logoBoutique(bq);
  const ouvert = bq.ouvert_maintenant !== false;
  const nom = bq.nom_public || bq.nom || "Boutique";
  const alimentation = Array.isArray(bq.categories) && bq.categories.includes("alimentation");
  document.title = `${nom} - SN Market`;
  document.body.classList.toggle("boutique-alimentation", alimentation);
  document.body.classList.toggle("boutique-non-alimentation", !alimentation);
  const heroNom = document.getElementById("heroShopName");
  if (heroNom) heroNom.textContent = nom;
  appliquerBanniereBoutique(bq);
  const infos = [];
  if (bq.quartier) infos.push(bq.quartier);
  if (bq.horaire_debut && bq.horaire_fin) infos.push(`${bq.horaire_debut} – ${bq.horaire_fin}`);
  const moyenne = bq.note_moyenne == null ? NaN : Number(bq.note_moyenne);
  const nbAvis = Number(bq.nb_avis) || 0;
  const moyenneTexte = Number.isFinite(moyenne) ? moyenne.toLocaleString("fr-FR", { maximumFractionDigits: 1 }) : "";
  const noteHtml = nbAvis > 0 && moyenneTexte
    ? `<span class="si-note" aria-label="Note moyenne : ${moyenneTexte} sur 5 pour ${nbAvis} avis"><i class="fa-solid fa-star" aria-hidden="true"></i><strong>${moyenneTexte}/5</strong><span>(${nbAvis} avis)</span></span>`
    : "";
  el.innerHTML = (logo
    ? `<img src="${escapeHtml(logo)}" alt="">`
    : '<i class="fa-solid fa-store" aria-hidden="true"></i>') +
    `<div class="si-texte"><span class="si-nom">${escapeHtml(nom)}</span>` +
    (infos.length ? `<span class="si-meta">${escapeHtml(infos.join(" · "))}</span>` : "") +
    noteHtml +
    `</div><span class="si-badge${ouvert ? "" : " ferme"}">${ouvert ? "Ouvert" : "Fermé"}</span>`;
  el.hidden = false;
}

// === MESSAGE BIENVENUE DÉFILANT ===
function showWelcomeLoop() {
  const slogans = [
    "Vos courses sans stress !",
    "Livraison rapide à Dakar !",
    "Composez votre panier !",
    "Des produits frais du marché !",
    "Commandez et détendez-vous."
  ];
  let sloganIndex = 0;
  setInterval(() => {
    const welcomeEl = document.getElementById("welcome");
    if (!welcomeEl) return;
    welcomeEl.style.opacity = 0;
    setTimeout(() => {
      sloganIndex = (sloganIndex + 1) % slogans.length;
      welcomeEl.textContent = slogans[sloganIndex];
      welcomeEl.style.opacity = 1;
    }, 400);
  }, 5000);
}

// === DONNÉES PRODUITS ===
// Catalogue par défaut (hors ligne ou serveur indisponible). Source de vérité en production : table "produits".
const PRODUITS_DEFAUT = [
  // Légumes
  { name: "Oignons", price: 400, category: "legumes", img: "images/oignon.jpg" },
  { name: "Tomates", price: 600, category: "legumes", img: "images/tomate.png" },
  { name: "Gombo", price: 800, category: "legumes", img: "images/gombo.png" },
  { name: "Pomme de terre", price: 700, category: "legumes", img: "images/pomme de terre.jpg" },
  { name: "Concombre", price: 500, category: "legumes", img: "images/concombre.webp" },
  { name: "Chou", price: 600, category: "legumes", img: "images/choux.webp" },
  { name: "Aubergine", price: 500, category: "legumes", img: "images/aubergine.png" },
  { name: "Nadio", price: 600, category: "legumes", img: "images/nadio.jpg" },
  { name: "Poivron verts", price: 700, category: "legumes", img: "images/poivron vert.jpg" },
  { name: "Poivron jaune", price: 700, category: "legumes", img: "images/poivron jaune1.jpg" },
  { name: "Poivron rouge", price: 700, category: "legumes", img: "images/poivron rouge1.jpg" },
  { name: "Piment vert", price: 400, category: "legumes", img: "images/piment verts.jpg" },
  { name: "Haricots verts", price: 800, category: "legumes", img: "images/haricots verts.jpg" },
  { name: "Navet", price: 600, category: "legumes", img: "images/navet.jpg" },
  { name: "Betterave", price: 700, category: "legumes", img: "images/betterave.jpg" },
  { name: "Carottes", price: 500, category: "legumes", img: "images/carottes.jpg" },

  // Fruits
  { name: "Mangue", price: 300, category: "fruits", img: "images/mangues.webp" },
  { name: "Papaye", price: 400, category: "fruits", img: "images/papaye.jpg" },
  { name: "Pastèque", price: 500, category: "fruits", img: "images/pasteque.jpg" },
  { name: "Goyave", price: 600, category: "fruits", img: "images/goyave.jpg" },
  { name: "Banane local", price: 300, category: "fruits", img: "images/banane local.jpeg" },
  { name: "Banane importée", price: 400, category: "fruits", img: "images/banane-importee.jpeg" },
  { name: "Pomme", price: 800, category: "fruits", img: "images/pomme.webp" },
  { name: "Orange", price: 500, category: "fruits", img: "images/orange.png" },
  { name: "Clémentine", price: 500, category: "fruits", img: "images/clementine.webp" },
  { name: "Raisin", price: 1000, category: "fruits", img: "images/raisin.webp" },
  { name: "Poire", price: 800, category: "fruits", img: "images/poire.webp" },
  { name: "Kiwi", price: 900, category: "fruits", img: "images/kiwi.jpg" },
  { name: "Ananas", price: 700, category: "fruits", img: "images/ananas.jpeg" },
  { name: "Corossol", price: 800, category: "fruits", img: "images/corossol.jpg" },
  { name: "Ditakh", price: 300, category: "fruits", img: "images/ditakh.jpg" },
  { name: "Daqar", price: 300, category: "fruits", img: "images/tamarin.webp" },
  { name: "Bouye", price: 200, category: "fruits", img: "images/pain de singe.jpg" },
  { name: "Jujube", price: 400, category: "fruits", img: "images/jujube1.jpeg" },
  { name: "Noix de coco", price: 500, category: "fruits", img: "images/noix de coco.jpg" },
  { name: "Citron vert", price: 200, category: "fruits", img: "images/citron-vert.jpg" },

  // Feuilles et herbes
  { name: "Feuille de manioc", price: 200, category: "feuilles", img: "images/feuille de manioc.jpg" },
  { name: "Menthe", price: 200, category: "herbes", img: "images/menthe.jpg" },
  { name: "Persil", price: 200, category: "herbes", img: "images/persil.jpg" },
  { name: "Bissap", price: 300, category: "feuilles", img: "images/bissap.png" },
  { name: "Feuille de laurier", price: 100, category: "herbes", img: "images/feuilles de laurier.jpeg" },
  { name: "Basilic", price: 200, category: "herbes", img: "images/basilic.jpg" },
  { name: "Kadd", price: 200, category: "herbes", img: "images/kadd.jpg" },

  // Racines
  { name: "Manioc", price: 600, category: "racines", img: "images/manioc.png" },
  { name: "Patate douce", price: 500, category: "racines", img: "images/patate.jpeg" },
  { name: "Igname", price: 800, category: "racines", img: "images/igname.webp" },
  { name: "Diabéré", price: 700, category: "racines", img: "images/diabere1.webp" },

  // Poissons
  { name: "Thiof", price: 3500, category: "poisson", img: "images/thiof.webp" },
  { name: "Yaboy", price: 1000, category: "poisson", img: "images/yaboy.jpeg" },
  { name: "Capitaine", price: 3000, category: "poisson", img: "images/capitaine.jpg" },
  { name: "Sardine", price: 1500, category: "poisson", img: "images/sardine.jpg" },
  { name: "Sole", price: 2500, category: "poisson", img: "images/sole.jpg" },
  { name: "Carpe", price: 2200, category: "poisson", img: "images/carpe.jpg" },
  { name: "Wasse", price: 1800, category: "poisson", img: "images/wasse.webp" },
  { name: "Dorade", price: 3200, category: "poisson", img: "images/dorade.jpg" },

  // Viandes
  { name: "Poulet", price: 3000, category: "viande", img: "images/poulet.jpg" },
  { name: "Bœuf", price: 3500, category: "viande", img: "images/boeuf.jpg" },
  { name: "Mouton", price: 4000, category: "viande", img: "images/mouton.jpg" },
  { name: "Dinde", price: 3200, category: "viande", img: "images/dinde.webp" },
  { name: "Foie de bœuf", price: 2500, category: "viande", img: "images/foie.jpg" },
  { name: "Pieds de bœuf", price: 1800, category: "viande", img: "images/pieds.jpg" },
  { name: "Côtelettes", price: 3000, category: "viande", img: "images/cotelettes.webp" },

  // Produits secs
  { name: "Yétt", price: 2000, category: "secs", img: "images/yett.jpg" },
  { name: "Nététou", price: 500, category: "secs", img: "images/netetou.png" },
  { name: "Kétiakh", price: 500, category: "secs", img: "images/ketiakh.jpg" },
  { name: "Guedj", price: 500, category: "secs", img: "images/guedj.png" },
  { name: "Lalo", price: 400, category: "secs", img: "images/lalo.jpg" },
  { name: "Arachide", price: 700, category: "secs", img: "images/arachide.png" },
  { name: "Maïs", price: 600, category: "secs", img: "images/mais.jpg" },
  { name: "Mil", price: 500, category: "secs", img: "images/mil.jpg" },
  { name: "Riz brisé local", price: 800, category: "secs", img: "images/riz.jpg" },
  { name: "Farine de mil", price: 600, category: "secs", img: "images/farine de mil.jpg" }
];

// === PACKS PRÉDÉFINIS ===
const PACKS_DEFAUT = [
  {
    id: "pack-mafe",
    name: "Pack Mafé",
    price: 5000,
    products: [
      { name: "Bœuf", qty: 1 },
      { name: "Carottes", qty: 2 },
      { name: "Oignons", qty: 1 },
      { name: "Tomates", qty: 3 },
      { name: "Aubergine", qty: 1 }
    ],
    image: "mafe.webp"
  },
  {
    id: "pack-domoda",
    name: "Pack Domoda",
    price: 4500,
    products: [
      { name: "Poulet", qty: 1 },
      { name: "Gombo", qty: 2 },
      { name: "Oignons", qty: 1 },
      { name: "Tomates", qty: 3 },
      { name: "Carottes", qty: 1 }
    ],
    image: "domoda1.webp"
  },
  {
    id: "pack-yassa",
    name: "Pack Yassa",
    price: 4800,
    products: [
      { name: "Poulet", qty: 1 },
      { name: "Oignons", qty: 2 },
      { name: "Citron vert", qty: 1 },
      { name: "Piment vert", qty: 1 },
      { name: "Tomates", qty: 3 }
    ],
    image: "yassa1.webp"
  },
  {
    id: "pack-thieboudienne",
    name: "Pack Thiéboudienne",
    price: 5200,
    products: [
      { name: "Thiof", qty: 1 },
      { name: "Riz brisé local", qty: 2 },
      { name: "Tomates", qty: 3 },
      { name: "Oignons", qty: 1 },
      { name: "Carottes", qty: 1 }
    ],
    image: "thieboudienne1.webp"
  }
];

// Catalogue actif (remplacé par celui du serveur quand l'API est configurée)
let produits = PRODUITS_DEFAUT.map(p => ({ ...p, disponible: true }));
let packs = PACKS_DEFAUT.map(p => ({ ...p, img: "images/" + p.image, disponible: true }));

// État de la boutique (réglé par l'admin) : ouverte/fermée et créneaux de livraison
let boutique = { ouvert_maintenant: true, message: "", debut: "08:00", fin: "21:00" };

function appliquerBoutique() {
  const bandeau = document.getElementById("shopClosed");
  const ferme = !boutique.ouvert_maintenant;
  document.body.classList.toggle("shop-is-closed", ferme);
  placerBanniere();
  if (bandeau) {
    bandeau.classList.toggle("hidden", !ferme);
    bandeau.textContent = "";
    if (ferme) {
      const i = document.createElement("i");
      i.className = "fa-solid fa-store-slash";
      bandeau.append(i, boutique.message || "La boutique est fermée pour le moment.");
    }
  }
  const champDate = document.getElementById("deliveryDate");
  if (champDate) {
    const aujourdhui = dateAujourdhuiLocale();
    champDate.min = aujourdhui;
    if (!champDate.value || champDate.value < aujourdhui) champDate.value = aujourdhui;
  }
  if (marketplaceDisponible() || (panier.length === 0 && boutiqueSelectionnee())) {
    appliquerPlageLivraison();
    return;
  }
  const champHeure = document.getElementById("deliveryTime");
  if (champHeure && boutique.debut && boutique.fin) {
    champHeure.min = boutique.debut;
    champHeure.max = boutique.fin;
    champHeure.title = `Livraison entre ${boutique.debut} et ${boutique.fin}`;
  }
}

function planningBoutique(bq) {
  const source = Array.isArray(bq?.horaires_semaine) ? bq.horaires_semaine : [];
  const parJour = new Map(source.map(h => [Number(h?.jour), h]));
  if ([0, 1, 2, 3, 4, 5, 6].every(j => parJour.has(j))) {
    return [0, 1, 2, 3, 4, 5, 6].map(j => {
      const h = parJour.get(j);
      return { jour: j, debut: h.debut || "08:00", fin: h.fin || "21:00", ferme: h.ferme === true };
    });
  }
  const debut = bq?.horaire_debut || "08:00";
  const fin = bq?.horaire_fin || "21:00";
  const fermes = new Set((Array.isArray(bq?.jours_fermes) ? bq.jours_fermes : []).map(Number));
  return [0, 1, 2, 3, 4, 5, 6].map(jour => ({ jour, debut, fin, ferme: fermes.has(jour) }));
}

function horaireBoutiquePourDate(bq, date) {
  const jour = date ? new Date(`${date}T12:00:00`).getDay() : new Date().getDay();
  return planningBoutique(bq).find(h => h.jour === jour) || null;
}

function boutiquesPourPlage() {
  const ids = [...new Set(panier.map(item => item.boutique_id).filter(Boolean))];
  const liees = ids.map(boutiqueParId).filter(Boolean);
  if (liees.length) return liees;
  const bq = boutiqueSelectionnee();
  return bq ? [bq] : [];
}

function appliquerPlageLivraison() {
  const champ = document.getElementById("deliveryTime");
  if (!champ) return;
  const date = document.getElementById("deliveryDate")?.value || dateAujourdhuiLocale();
  const boutiques = boutiquesPourPlage();
  if (!boutiques.length) return;
  let debut = "00:00";
  let fin = "23:59";
  let blocage = "";
  for (const bq of boutiques) {
    const nom = bq.nom_public || bq.nom || "Cette boutique";
    if (bq.ouverte === false || bq.accepte_commandes === false) {
      blocage = bq.message_fermeture || `${nom} est fermée pour le moment`;
      break;
    }
    const h = horaireBoutiquePourDate(bq, date);
    if (!h || h.ferme) {
      blocage = `${nom} est fermée le ${formaterJourLivraison(date)}`;
      break;
    }
    if (h.debut > debut) debut = h.debut;
    if (h.fin < fin) fin = h.fin;
    if (debut >= fin) {
      blocage = "Aucun créneau commun entre les boutiques du panier";
      break;
    }
  }
  if (blocage) {
    champ.value = "";
    champ.min = "";
    champ.max = "";
    champ.title = blocage;
    champ.disabled = true;
    return;
  }
  champ.disabled = false;
  champ.min = debut;
  champ.max = fin;
  champ.title = `Livraison entre ${debut} et ${fin}`;
  if (champ.value && (champ.value < debut || champ.value > fin)) champ.value = "";
}

// Retourne true si on peut commander ; sinon affiche la raison.
function boutiqueOuverteOuAlerte() {
  if (boutique.ouvert_maintenant) return true;
  showToast(boutique.message || "La boutique est fermée pour le moment.", "error");
  return false;
}

function boutiqueParId(id) {
  return boutiquesMarketplace.find(b => b && b.id === id) || null;
}

function boutiqueSelectionnee() {
  return boutiqueParId(boutiqueSelectionneeId);
}

function packLibreAutorise() {
  const bq = boutiqueSelectionnee();
  const identifiant = String((bq && (bq.slug || bq.id)) || boutiqueSlugDemandee || "").trim().toLowerCase();
  const nom = String((bq && bq.nom_public) || "").trim().toLowerCase();
  return identifiant === "maison-casa" || nom === "maison casa";
}

function mettreAJourPackLibre() {
  const zone = document.getElementById("customPackWrap");
  if (!zone) return;
  const autorise = packLibreAutorise();
  zone.hidden = !autorise;
  zone.style.display = autorise ? "" : "none";
  if (!autorise) fermerPackLibre();
}

function offreDeBoutique(article, boutiqueId) {
  if (!article) return null;
  const liste = Array.isArray(article.offres) ? article.offres : [];
  const offre = liste.find(o => o && o.offre_id && o.boutique_id && (!boutiqueId || o.boutique_id === boutiqueId));
  if (offre) return offre;
  if (article.offre_id && article.boutique_id && (!boutiqueId || article.boutique_id === boutiqueId)) {
    return { offre_id: article.offre_id, boutique_id: article.boutique_id, prix: article.price };
  }
  return null;
}

function normaliserCatalogue(article) {
  return {
    id: article.id,
    name: article.name,
    price: article.price,
    category: article.category,
    img: article.img,
    disponible: article.disponible !== false,
    offre_id: article.offre_id || null,
    boutique_id: article.boutique_id || null,
    offres: Array.isArray(article.offres) ? article.offres : [],
    variantes: Array.isArray(article.variantes) ? article.variantes : [],
    variantes_produit: Array.isArray(article.variantes_produit) ? article.variantes_produit : [],
    public_cible: article.public_cible || null,
    description: article.description || "",
    cree_le: article.cree_le || null
  };
}

function normaliserArticle(article, boutiqueId) {
  const offre = offreDeBoutique(article, boutiqueId);
  if (boutiqueId && !offre) return null;
  const prix = Number(offre?.prix);
  return {
    ...article,
    price: Number.isFinite(prix) ? prix : article.price,
    offre_id: offre?.offre_id || null,
    boutique_id: offre?.boutique_id || null,
    offres: offre ? [offre] : article.offres,
    variantes: (article.variantes || []).filter(v => !boutiqueId || v.boutique_id === boutiqueId)
  };
}

function appliquerFiltreBoutique() {
  const id = boutiqueSelectionneeId;
  produits = catalogueComplet.produits.map(p => normaliserArticle(p, id)).filter(Boolean);
  packs = catalogueComplet.packs
    .map(p => {
      const article = normaliserArticle(p, id);
      return article ? { ...article, products: p.products || [] } : null;
    })
    .filter(Boolean);
  enrichirPanier();
}

function renderShopPicker() {
  const el = document.getElementById("shopPicker");
  if (!el) return;
  el.innerHTML = "";
  if (!boutiquesMarketplace.length) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  boutiquesMarketplace.forEach(bq => {
    const logo = logoBoutique(bq);
    const identite = logo
      ? `<img src="${escapeHtml(logo)}" alt="" loading="lazy" onerror="this.replaceWith(document.createElement('i')).className='fa-solid fa-store'">`
      : `<i class="fa-solid fa-store"></i>`;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "shop-chip" + (bq.id === boutiqueSelectionneeId ? " selected" : "") + (bq.ouvert_maintenant === false ? " fermee" : "");
    btn.setAttribute("aria-pressed", bq.id === boutiqueSelectionneeId ? "true" : "false");
    btn.innerHTML = `${identite}<span>${escapeHtml(bq.nom_public)}</span>` +
      (bq.ouvert_maintenant === false ? "<small>Fermée</small>" : "");
    btn.onclick = () => selectionnerBoutique(bq.id);
    el.appendChild(btn);
  });
}

function selectionnerBoutique(id) {
  if (!boutiqueParId(id) || id === boutiqueSelectionneeId) return;
  boutiqueSelectionneeId = id;
  memoriserBoutique(boutiqueParId(id));
  appliquerFiltreBoutique();
  rafraichirCatalogue();
}

function appliquerCatalogue(data) {
  if (!data || !Array.isArray(data.produits)) return;
  const boutiques = Array.isArray(data.boutiques)
    ? data.boutiques.filter(b => b && b.id && b.statut === "active")
    : [];
  boutiquesMarketplace = boutiques;
  const demandee = boutiques.find(b => b && (
    (b.slug && String(b.slug) === String(boutiqueSlugDemandee)) ||
    (b.id && String(b.id) === String(boutiqueSlugDemandee))
  ));
  if (boutiqueSlugDemandee && !demandee) {
    try { localStorage.removeItem(SHOP_STORAGE_KEY); } catch (e) { /* ignoré */ }
    location.replace("index.html");
    return;
  }
  if (demandee) {
    boutiqueSelectionneeId = demandee.id;
  } else if (!boutiqueSelectionneeId || !boutiqueParId(boutiqueSelectionneeId)) {
    const principale = boutiques.find(b => b.est_boutique_proprietaire) || boutiques[0];
    boutiqueSelectionneeId = principale ? principale.id : null;
  }
  memoriserBoutique(boutiqueParId(boutiqueSelectionneeId));
  const bqSelectionnee = boutiqueParId(boutiqueSelectionneeId);
  if (bqSelectionnee) {
    boutique = {
      ...(data.boutique && typeof data.boutique === "object" ? data.boutique : {}),
      ouvert_maintenant: bqSelectionnee.ouvert_maintenant !== false,
      message: bqSelectionnee.message_fermeture || bqSelectionnee.message || "",
      debut: bqSelectionnee.horaire_debut || "08:00",
      fin: bqSelectionnee.horaire_fin || "21:00"
    };
  } else if (data.boutique && typeof data.boutique === "object") {
    boutique = { ...data.boutique };
  }
  const frais = data.frais;
  if (frais) {
    DELIVERY_FEES["Zone A"] = frais.A;
    DELIVERY_FEES["Zone B"] = frais.B;
  }
  catalogueComplet = {
    produits: data.produits.filter(p => p.kind !== "pack").map(normaliserCatalogue),
    packs: data.produits.filter(p => p.kind === "pack").map(p => ({
      ...normaliserCatalogue(p),
      products: Array.isArray(p.contenu) ? p.contenu : []
    }))
  };
  appliquerFiltreBoutique();
  rafraichirCatalogue();
  ouvrirProduitDemande();
}

function rafraichirCatalogue() {
  appliquerBoutique();
  renderShopPicker();
  renderShopInfo();
  mettreAJourPackLibre();
  renderFilters(produits);
  appliquerFiltres();
  renderPacks();
  updateDeliveryFee();
}

let catalogueChargeUneFois = false;
async function chargerCatalogue() {
  if (!API_ENABLED) return;
  // Affichage immédiat depuis la dernière version connue, puis mise à jour réseau.
  if (!catalogueChargeUneFois) {
    catalogueChargeUneFois = true;
    try {
      const memo = JSON.parse(localStorage.getItem("catalogue_cache") || "null");
      if (memo && Array.isArray(memo.produits)) appliquerCatalogue(memo);
    } catch (e) { /* ignoré */ }
  }
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    const r = await fetch(`${API_URL}/catalogue`, { signal: ctrl.signal });
    clearTimeout(t);
    if (!r.ok) throw new Error(r.status);
    const data = await r.json();
    try { localStorage.setItem("catalogue_cache", JSON.stringify(data)); } catch (e) { /* ignoré */ }
    appliquerCatalogue(data);
  } catch (e) {
    console.warn("Catalogue serveur indisponible, utilisation du cache local:", e);
    try { appliquerCatalogue(JSON.parse(localStorage.getItem("catalogue_cache") || "null")); } catch (e2) { /* catalogue par défaut */ }
  }
}

function offrePourArticle(article) {
  if (!article) return null;
  const liste = Array.isArray(article.offres) ? article.offres : [];
  const trouvee = liste.find(o => o && o.offre_id && o.boutique_id &&
    (!boutiqueSelectionneeId || o.boutique_id === boutiqueSelectionneeId));
  if (trouvee) return trouvee;
  if (article.offre_id && article.boutique_id) {
    return { offre_id: article.offre_id, boutique_id: article.boutique_id };
  }
  return null;
}

function enrichirPanier() {
  let modifie = false;
  panier.forEach(item => {
    if (item.variant_sku) return;
    if (item.offre_id && item.boutique_id) return;
    const fiche = produits.find(p => p.name === item.name) || packs.find(p => p.name === item.name);
    const offre = offrePourArticle(fiche);
    if (offre) {
      item.offre_id = offre.offre_id;
      item.boutique_id = offre.boutique_id;
      item.boutique_nom = boutiqueParId(offre.boutique_id)?.nom_public || item.boutique_nom || null;
      modifie = true;
    }
  });
  if (modifie) saveCartToStorage();
}

function estIndisponible(nom) {
  const item = produits.find(p => p.name === nom) || packs.find(p => p.name === nom);
  return Boolean(item) && item.disponible === false;
}

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (window.__snmSwRefreshing) return;
    window.__snmSwRefreshing = true;
    window.location.reload();
  });
}

// === GESTION DU PANIER ===
let panier = [];

function toggleCart() {
  const cart = document.getElementById("cart");
  const overlay = document.querySelector(".cart-overlay");
  cart.classList.toggle("open");
  if (overlay) {
    overlay.classList.toggle("active", cart.classList.contains("open"));
  }
  document.body.classList.toggle("cart-open", cart.classList.contains("open"));
}

function fermerPanier() {
  const cart = document.getElementById("cart");
  const overlay = document.querySelector(".cart-overlay");
  cart.classList.remove("open");
  if (overlay) {
    overlay.classList.remove("active");
  }
  document.body.classList.remove("cart-open");
}

function viderPanier(silencieux = false) {
  panier = [];
  saveCartToStorage();
  updateCartDisplay();
  if (!silencieux) showToast("Panier vidé", "info");
}

function addToCart(nom, prix, quantite = 1, imgSrc = null, event = null, variante = null) {
  if (estIndisponible(nom)) {
    showToast(`${nom} est actuellement indisponible`, "warning");
    return;
  }
  const bq = boutiqueSelectionnee();
  if (bq && bq.ouvert_maintenant === false) {
    showToast(`${bq.nom_public} est fermée pour le moment`, "error");
    return;
  }
  if (bq && (!Array.isArray(bq.modes_livraison) || !bq.modes_livraison.includes("plateforme"))) {
    showToast(`${bq.nom_public} n'accepte pas la livraison SN MARKET`, "error");
    return;
  }
  const fiche = produits.find(p => p.name === nom) || packs.find(p => p.name === nom);
  // Produit à variantes : l'article du panier est la variante choisie (sa propre offre, son prix, son stock).
  if (fiche && Array.isArray(fiche.variantes) && fiche.variantes.length && !(variante && variante.offre_id)) {
    ouvrirFicheProduit(fiche.name);
    return;
  }
  const offre = variante && variante.offre_id ? { offre_id: variante.offre_id, boutique_id: variante.boutique_id } : offrePourArticle(fiche);
  const nomPanier = variante && variante.label ? `${nom} (${variante.label})` : nom;
  const index = panier.findIndex(p => offre ? p.offre_id === offre.offre_id : p.name === nomPanier);
  if (index !== -1) {
    panier[index].quantity += quantite;
  } else {
    panier.push({
      name: nomPanier,
      price: prix,
      quantity: quantite,
      offre_id: offre?.offre_id || null,
      boutique_id: offre?.boutique_id || null,
      boutique_nom: bq?.nom_public || null
    });
  }
  saveCartToStorage();
  updateCartDisplay();
  showToast(`${nomPanier} ajouté au panier !`);
  
  // Animation de vol vers le panier
  if (imgSrc && event) {
    createFlyAnimation(imgSrc, event);
  }
  
  // Animation du bouton panier
  const cartToggle = document.querySelector('.cart-toggle');
  if (cartToggle) {
    cartToggle.classList.add('has-items');
    setTimeout(() => cartToggle.classList.remove('has-items'), 2000);
  }
}

function updateQuantity(index, change) {
  if (panier[index]) {
    panier[index].quantity += change;
    if (panier[index].quantity <= 0) {
      panier.splice(index, 1);
    }
    saveCartToStorage();
    updateCartDisplay();
  }
}

function createFlyAnimation(imgSrc, event) {
  const img = document.createElement("img");
  img.src = imgSrc;
  img.className = "fly-img";
  img.style.position = "fixed";
  img.style.zIndex = "1000";
  img.style.pointerEvents = "none";
  img.style.width = "50px";
  img.style.height = "50px";
  img.style.borderRadius = "50%";
  img.style.objectFit = "cover";
  document.body.appendChild(img);

  const cartToggle = document.querySelector('.cart-toggle');
  const cartRect = cartToggle.getBoundingClientRect();
  
  const startX = event.clientX - 25;
  const startY = event.clientY - 25;
  const endX = cartRect.left + cartRect.width / 2 - 25;
  const endY = cartRect.top + cartRect.height / 2 - 25;

  img.style.left = startX + "px";
  img.style.top = startY + "px";
  img.style.transition = "all 0.8s cubic-bezier(0.2, 0.8, 0.2, 1.2)";
  
  requestAnimationFrame(() => {
    img.style.left = endX + "px";
    img.style.top = endY + "px";
    img.style.opacity = "0";
    img.style.transform = "scale(0.2)";
  });

  setTimeout(() => img.remove(), 800);
}

function updateCartDisplay() {
  majMoyensOrangeMoney();
  const cartItems = document.getElementById("cart-items");
  if (!cartItems) return;
  
  cartItems.innerHTML = "";
  let total = 0;
  let itemCount = 0;
  
  if (panier.length === 0) {
    cartItems.innerHTML = "<p style='text-align: center; color: #999; padding: 20px;'>Votre panier est vide</p>";
  } else {
    panier.forEach((item, index) => {
      const div = document.createElement("div");
      div.className = "cart-item";
      const bq = boutiqueParId(item.boutique_id);
      const nomBoutique = bq ? bq.nom_public : (item.boutique_nom || "");
      div.innerHTML = `
        <div class="item-info">
          <div class="item-name">${escapeHtml(item.name)}</div>
          ${nomBoutique ? `<div class="item-store"><i class="fa-solid fa-store"></i> ${escapeHtml(nomBoutique)}</div>` : ""}
          <div class="item-price">${item.price * item.quantity} FCFA</div>
        </div>
        <div class="item-qty">
          <button onclick="updateQuantity(${index}, -1)" aria-label="Diminuer">-</button>
          <span>${item.quantity}</span>
          <button onclick="updateQuantity(${index}, 1)" aria-label="Augmenter">+</button>
        </div>
      `;
      cartItems.appendChild(div);
      total += item.price * item.quantity;
      itemCount += item.quantity;
    });
  }
  
  document.getElementById("total").textContent = `${total} FCFA`;
  document.getElementById("cart-count").textContent = itemCount;
  updateDeliveryFee();
  appliquerPlageLivraison();
}

function calculerTotal() {
  return panier.reduce((sum, item) => sum + item.price * item.quantity, 0);
}

// === STOCKAGE LOCAL ===
function saveCartToStorage() {
  try {
    localStorage.setItem("panier", JSON.stringify(panier));
  } catch (e) {
    console.warn("Sauvegarde du panier impossible:", e);
  }
}

function restoreCartFromStorage() {
  let data = null;
  try {
    data = localStorage.getItem("panier");
  } catch (e) {
    return;
  }
  if (!data) return;
  try {
    const parsed = JSON.parse(data);
    panier = Array.isArray(parsed)
      ? parsed.filter(item =>
          item &&
          typeof item.name === "string" &&
          Number.isFinite(item.price) &&
          Number.isFinite(item.quantity) &&
          item.quantity > 0
        ).map(item => ({
          id: typeof item.id === "string" ? item.id : null,
          name: item.name,
          price: item.price,
          quantity: item.quantity,
          offre_id: typeof item.offre_id === "string" ? item.offre_id : null,
          variant_sku: typeof item.variant_sku === "string" ? item.variant_sku : null,
          boutique_id: typeof item.boutique_id === "string" ? item.boutique_id : null,
          boutique_nom: typeof item.boutique_nom === "string" ? item.boutique_nom : null,
          produit_id: typeof item.produit_id === "string" ? item.produit_id : null,
          variante_id: typeof item.variante_id === "string" ? item.variante_id : null,
          image_url: typeof item.image_url === "string" ? item.image_url : null,
          label: typeof item.label === "string" ? item.label : null,
          nom: typeof item.nom === "string" ? item.nom : item.name,
          prix_unitaire: Number.isFinite(item.prix_unitaire) ? item.prix_unitaire : item.price,
          quantite: item.quantity,
          options: item.options && typeof item.options === "object" && !Array.isArray(item.options) ? item.options : {}
        }))
      : [];
  } catch (e) {
    console.error("Erreur de restauration du panier:", e);
    panier = [];
  }
  updateCartDisplay();
}

// === GESTION DES FAVORIS ===
let favoris = [];
try {
  const storedFavoris = JSON.parse(localStorage.getItem("favoris") || "[]");
  favoris = Array.isArray(storedFavoris) ? storedFavoris.filter(f => typeof f === "string") : [];
} catch (e) {
  favoris = [];
}

function toggleFavorite(nom) {
  if (favoris.includes(nom)) {
    favoris = favoris.filter(f => f !== nom);
    showToast(`${nom} retiré des favoris`, "info");
  } else {
    favoris.push(nom);
    showToast(`${nom} ajouté aux favoris`);
  }
  try {
    localStorage.setItem("favoris", JSON.stringify(favoris));
  } catch (e) {
    console.warn("Sauvegarde des favoris impossible:", e);
  }
  updateFavButtons();
}

function updateFavButtons() {
  document.querySelectorAll("button[data-fav]").forEach(btn => {
    const isFav = favoris.includes(btn.dataset.fav);
    if (btn.classList.contains("cp-fav")) {
      btn.classList.toggle("on", isFav);
      btn.innerHTML = `<i class="${isFav ? "fa-solid" : "fa-regular"} fa-heart"></i>`;
      return;
    }
    btn.style.background = isFav ? "#ff4444" : "#f0f0f0";
    btn.style.color = isFav ? "white" : "#333";
    btn.innerHTML = `<i class="${isFav ? "fa-solid" : "fa-regular"} fa-heart"></i> Favori`;
  });
}

// === TOAST NOTIFICATION ===
let toastTimer;
const TOAST_ICONS = {
  success: "fa-circle-check",
  error: "fa-circle-xmark",
  warning: "fa-triangle-exclamation",
  info: "fa-circle-info"
};
function showToast(msg, type = "success") {
  const toast = document.getElementById("confirmationToast");
  if (!toast) return;
  clearTimeout(toastTimer);
  toast.textContent = "";
  const icon = document.createElement("i");
  icon.className = `fa-solid ${TOAST_ICONS[type] || TOAST_ICONS.info}`;
  toast.append(icon, " ", msg);
  toast.classList.remove("hidden");
  toast.classList.add("visible");
  toastTimer = setTimeout(() => {
    toast.classList.remove("visible");
    toast.classList.add("hidden");
  }, 3000);
}

// === GÉOLOCALISATION ===
function setLocationInfo(icon, text, cls = "map-info") {
  const el = document.getElementById("location-info");
  if (!el) return;
  el.className = cls;
  el.textContent = "";
  const i = document.createElement("i");
  i.className = `fa-solid ${icon}`;
  el.append(i, " ", text);
}

function geolocateUser() {
  const locationInfo = document.getElementById("location-info");
  if (!locationInfo) return;
  
  setLocationInfo("fa-location-dot", "Détection de votre position...");
  
  if (!navigator.geolocation) {
    setLocationInfo("fa-circle-xmark", "Géolocalisation non supportée", "map-info error");
    return;
  }
  
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const { latitude, longitude } = pos.coords;
      document.getElementById("lat").value = latitude;
      document.getElementById("lng").value = longitude;
      
      // Détermination de la zone (exemple pour Dakar)
      const zone = latitude < 14.72 ? "Zone B" : "Zone A";
      const mapsLink = `https://www.google.com/maps?q=${latitude},${longitude}`;
      
      const addressEl = document.getElementById("clientAddress");
      if (!addressEl.value.trim() || addressEl.dataset.auto === "1") {
        addressEl.value = `${zone} - ${mapsLink}`;
        addressEl.dataset.auto = "1";
      }
      updateDeliveryFee(zone);
      
      setLocationInfo("fa-circle-check", "Position détectée", "map-info success");
    },
    (error) => {
      console.error("Erreur géolocalisation:", error);
      setLocationInfo("fa-triangle-exclamation", "Activez votre localisation pour calculer les frais", "map-info error");
      updateDeliveryFee("Zone A"); // Zone par défaut
    },
    {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 0
    }
  );
}

// === FRAIS DE LIVRAISON ===
function updateDeliveryFee(zone = null) {
  const feeEl = document.getElementById("delivery-fee");
  if (!feeEl) return deliveryFee;
  
  let fee = DELIVERY_FEES["Zone A"];
  
  if (zone === "Zone B") {
    fee = DELIVERY_FEES["Zone B"];
  } else if (!zone) {
    const lat = parseFloat(document.getElementById("lat")?.value);
    if (!Number.isNaN(lat) && lat < 14.72) {
      fee = DELIVERY_FEES["Zone B"];
    }
  }
  
  deliveryFee = fee;
  feeEl.textContent = `Livraison SN MARKET : ${fee} FCFA`;
  const grandEl = document.getElementById("grand-total");
  const cartTotal = calculerTotal();
  if (grandEl) grandEl.textContent = `${cartTotal > 0 ? cartTotal + fee : 0} FCFA`;
  return fee;
}

// === AFFICHAGE DES PRODUITS ===
const IMAGES_PACK_GENERIQUES = new Set(["mafe.webp", "domoda1.webp", "yassa1.webp", "thieboudienne1.webp"]);

function imagePackGenerique(img) {
  const nom = String(img || "").split("/").pop().toLowerCase();
  return IMAGES_PACK_GENERIQUES.has(nom);
}

/* ===== Catalogue v2 : cartes, filtres à deux niveaux, fiche produit ===== */
const PUBLICS_CATALOGUE = [
  ["femme", "Femme", "fa-venus"],
  ["homme", "Homme", "fa-mars"],
  ["enfant", "Enfant", "fa-child"]
];
const LIBELLE_PUBLIC = { femme: "Femme", homme: "Homme", enfant: "Enfant", tous: "Tous" };
let filtreAudience = "";   // "", "populaire", "femme", "homme", "enfant", "nouveau"
let filtreType = "";       // catégorie (type de produit)
let termeRecherche = "";
let populairesIds = new Set();
const NOUVEAU_JOURS = 30;

const LIBELLES_TYPES = {
  vetements: "Vêtements", beaute: "Beauté", electromenager: "Électroménager", telephones: "Téléphones",
  legumes: "Légumes", feculents: "Féculents", epicerie: "Épicerie", boissons: "Boissons", bebe: "Bébé", maison: "Maison"
};

function capitaliser(texte) {
  const t = String(texte || "");
  return LIBELLES_TYPES[t.toLowerCase()] || t.charAt(0).toUpperCase() + t.slice(1);
}

function offreProduit(p) {
  return p && Array.isArray(p.offres) && p.offres[0] ? p.offres[0] : null;
}

function estNouveau(p) {
  const t = Date.parse(p && p.cree_le ? p.cree_le : "");
  return Number.isFinite(t) && Date.now() - t < NOUVEAU_JOURS * 86400000;
}

function calculerPopulaires(liste) {
  const ids = new Set();
  liste
    .map(p => ({ p, v: Number((offreProduit(p) || {}).ventes_30j) || 0 }))
    .filter(x => x.v > 0)
    .sort((x, y) => y.v - x.v)
    .slice(0, 8)
    .forEach(x => ids.add(x.p.id));
  liste.forEach(p => { if ((offreProduit(p) || {}).mis_en_avant === true) ids.add(p.id); });
  return ids;
}

function correspondAudience(p, f) {
  if (!f) return true;
  if (f === "populaire") return populairesIds.has(p.id);
  if (f === "nouveau") return estNouveau(p);
  return p.public_cible === f || p.public_cible === "tous";
}

function produitsFiltres() {
  const t = termeRecherche;
  return produits.filter(p =>
    correspondAudience(p, filtreAudience) &&
    (!filtreType || p.category === filtreType) &&
    (!t || p.name.toLowerCase().includes(t) || String(p.category).toLowerCase().includes(t))
  );
}

function aVariantes(p) { return Boolean(p) && Array.isArray(p.variantes) && p.variantes.length > 0; }
function toutEpuise(p) { return aVariantes(p) && p.variantes.every(v => v.epuise); }
function couleursDe(p) {
  const vues = new Map();
  (p.variantes || []).forEach(v => {
    if (!v.couleur) return;
    const k = v.couleur.toLowerCase();
    const c = vues.get(k) || { couleur: v.couleur, hex: v.couleur_hex || null, image: null, dispo: false };
    if (!c.image && v.image) c.image = v.image;
    if (!c.hex && v.couleur_hex) c.hex = v.couleur_hex;
    if (!v.epuise) c.dispo = true;
    vues.set(k, c);
  });
  return [...vues.values()];
}
function taillesDe(p) {
  const vues = new Map();
  (p.variantes || []).forEach(v => { if (v.taille && !vues.has(v.taille.toLowerCase())) vues.set(v.taille.toLowerCase(), v.taille); });
  return [...vues.values()];
}
function prixVariante(v) {
  const normal = Number(v.prix_xof), promo = v.prix_promotionnel_xof != null ? Number(v.prix_promotionnel_xof) : NaN;
  if (Number.isFinite(promo) && promo > 0 && promo < normal) return { prix: promo, ancien: normal, remise: Math.round((1 - promo / normal) * 100) };
  return { prix: Number(v.prix), ancien: null, remise: 0 };
}

function infosPrix(p) {
  if (aVariantes(p)) {
    const prix = p.variantes.filter(v => !v.epuise).map(v => Number(v.prix)).filter(Number.isFinite);
    const tous = prix.length ? prix : p.variantes.map(v => Number(v.prix)).filter(Number.isFinite);
    const mini = Math.min(...tous), maxi = Math.max(...tous);
    if (Number.isFinite(mini)) return { prix: mini, ancien: null, remise: 0, aPartirDe: mini !== maxi };
  }
  const o = offreProduit(p);
  const normal = o ? Number(o.prix_xof) : NaN;
  const promo = o && o.prix_promotionnel_xof != null ? Number(o.prix_promotionnel_xof) : NaN;
  if (Number.isFinite(normal) && Number.isFinite(promo) && promo > 0 && promo < normal) {
    return { prix: promo, ancien: normal, remise: Math.round((1 - promo / normal) * 100) };
  }
  return { prix: p.price, ancien: null, remise: 0 };
}

function imageEchec(img) {
  const vide = document.createElement("div");
  vide.className = "cp-vide";
  vide.innerHTML = '<i class="fa-solid fa-image" aria-hidden="true"></i>';
  img.replaceWith(vide);
}

function renderProduits(list) {
  const container = document.getElementById("menu");
  if (!container) return;
  container.innerHTML = "";
  if (list.length === 0) {
    container.innerHTML = "<p class='menu-vide'>Aucun produit trouvé</p>";
    return;
  }
  list.forEach(p => {
    const isFav = favoris.includes(p.name);
    const pr = infosPrix(p);
    const out = p.disponible === false || toutEpuise(p);
    const couleurs = couleursDe(p);
    const imageCarte = (couleurs.find(c => c.image) || {}).image || p.img;
    const div = document.createElement("article");
    div.className = "item carte-produit" + (out ? " out" : "");
    div.dataset.produit = p.name;
    const photo = imageCarte && !/placeholder\.png$/i.test(imageCarte)
      ? `<img src="${escapeHtml(imageCarte)}" alt="${escapeHtml(p.name)}" loading="lazy" onerror="imageEchec(this)">`
      : '<div class="cp-vide"><i class="fa-solid fa-image" aria-hidden="true"></i></div>';
    const badges = [
      pr.remise ? `<span class="cp-badge promo">-${pr.remise} %</span>` : "",
      estNouveau(p) ? '<span class="cp-badge nouveau">Nouveau</span>' : "",
      populairesIds.has(p.id) ? '<span class="cp-badge populaire"><i class="fa-solid fa-fire" aria-hidden="true"></i> Populaire</span>' : ""
    ].join("");
    div.innerHTML = `
      <div class="cp-photo">
        ${photo}
        <div class="cp-badges">${badges}</div>
        <button type="button" class="cp-fav${isFav ? " on" : ""}" data-fav="${escapeHtml(p.name)}" aria-label="Favori : ${escapeHtml(p.name)}"><i class="${isFav ? "fa-solid" : "fa-regular"} fa-heart"></i></button>
      </div>
      <div class="cp-body">
        <span class="cp-cat">${escapeHtml(capitaliser(p.category))}</span>
        <h3>${escapeHtml(p.name)}</h3>
        ${couleurs.length ? `<div class="cp-pastilles" aria-label="Couleurs disponibles">${couleurs.slice(0, 5).map(c => `<span class="${c.dispo ? "" : "off"}${c.image ? " photo" : ""}" title="${escapeHtml(c.couleur)}" style="${c.image ? `background-image:url('${escapeHtml(c.image)}')` : `background:${escapeHtml(c.hex || "#ddd")}`}"></span>`).join("")}${couleurs.length > 5 ? `<em>+${couleurs.length - 5}</em>` : ""}</div>` : ""}
        <div class="cp-foot">
          <p class="price">${pr.aPartirDe ? '<small class="cp-apartir">À partir de</small>' : ""}${formaterFcfa(pr.prix)}${pr.ancien ? ` <s>${formaterFcfa(pr.ancien)}</s>` : ""}</p>
          ${out
            ? '<span class="cp-rupture">Indisponible</span>'
            : `<button type="button" class="cp-add" data-add="${escapeHtml(p.name)}" aria-label="Ajouter ${escapeHtml(p.name)} au panier"><i class="fa-solid fa-plus"></i></button>`}
        </div>
      </div>`;
    container.appendChild(div);
  });
}

function appliquerFiltres() {
  renderProduits(produitsFiltres());
}

function renderFilters(liste) {
  const rangPublic = document.getElementById("filtersPublic");
  const rangType = document.getElementById("filters");
  if (!rangType) return;
  populairesIds = calculerPopulaires(liste);

  const options = [];
  if (populairesIds.size) options.push(["populaire", "Populaire", "fa-fire"]);
  PUBLICS_CATALOGUE.forEach(([k, l, ic]) => { if (liste.some(p => p.public_cible === k)) options.push([k, l, ic]); });
  if (liste.some(estNouveau)) options.push(["nouveau", "Nouveautés", "fa-wand-magic-sparkles"]);
  if (!options.some(o => o[0] === filtreAudience)) filtreAudience = "";

  if (rangPublic) {
    rangPublic.hidden = options.length === 0;
    rangPublic.innerHTML = "";
    const ajouter = (cle, libelle, icone) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.audience = cle;
      btn.innerHTML = (icone ? `<i class="fa-solid ${icone}" aria-hidden="true"></i> ` : "") + escapeHtml(libelle);
      btn.classList.toggle("selected", filtreAudience === cle);
      rangPublic.appendChild(btn);
    };
    if (options.length) {
      ajouter("", "Tout", "");
      options.forEach(o => ajouter(o[0], o[1], o[2]));
    }
    rangPublic.onclick = (e) => {
      const b = e.target.closest("button[data-audience]");
      if (!b) return;
      filtreAudience = b.dataset.audience;
      filtreType = "";
      renderFilters(liste);
      appliquerFiltres();
    };
  }

  const dansAudience = liste.filter(p => correspondAudience(p, filtreAudience));
  const types = [...new Set(dansAudience.map(p => p.category))];
  if (filtreType && !types.includes(filtreType)) filtreType = "";
  rangType.hidden = types.length <= 1;
  rangType.innerHTML = "";
  if (types.length > 1) {
    const ajouterType = (cle, libelle) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.type = cle;
      btn.textContent = libelle;
      btn.classList.toggle("selected", filtreType === cle);
      rangType.appendChild(btn);
    };
    ajouterType("", "Tous");
    types.forEach(t => ajouterType(t, capitaliser(t)));
    rangType.onclick = (e) => {
      const b = e.target.closest("button[data-type]");
      if (!b) return;
      filtreType = b.dataset.type;
      rangType.querySelectorAll("button").forEach(x => x.classList.toggle("selected", x === b));
      appliquerFiltres();
    };
  }
}

let ficheQuantite = 1;
let ficheChoix = { couleur: null, taille: null };

function varianteChoisie(p) {
  const c = couleursDe(p).length > 0, t = taillesDe(p).length > 0;
  if ((c && !ficheChoix.couleur) || (t && !ficheChoix.taille)) return null;
  return p.variantes.find(v => (v.couleur || null) === (c ? ficheChoix.couleur : null) && (v.taille || null) === (t ? ficheChoix.taille : null)) || null;
}

function ouvrirFicheProduit(nom) {
  const p = produits.find(x => x.name === nom);
  const modal = document.getElementById("produitModal");
  if (!p || !modal) return;
  ficheQuantite = 1;
  ficheChoix = { couleur: null, taille: null };
  if (aVariantes(p)) {
    // Présélection : la première couleur disponible ; la taille s'il n'y en a qu'une seule possible.
    const cs = couleursDe(p);
    if (cs.length) ficheChoix.couleur = (cs.find(c => c.dispo) || cs[0]).couleur;
    const ts = taillesDe(p);
    if (ts.length === 1) ficheChoix.taille = ts[0];
  }
  rendreFiche(p);
  modal.classList.add("active");
}

function ouvrirProduitDemande() {
  if (!produitDemande || ficheDemandeeOuverte) return;
  const fiche = produits.find(p => p.id === produitDemande || p.name === produitDemande);
  if (!fiche) return;
  ficheDemandeeOuverte = true;
  try {
    const url = new URL(location.href);
    url.searchParams.delete("produit");
    history.replaceState(null, "", url);
  } catch (e) { /* ignoré */ }
  ouvrirFicheProduit(fiche.name);
}

function rendreFiche(p) {
  const contenu = document.getElementById("produitModalContent");
  if (!contenu) return;
  const avec = aVariantes(p);
  const cs = avec ? couleursDe(p) : [], ts = avec ? taillesDe(p) : [];
  const v = avec ? varianteChoisie(p) : null;
  const o = offreProduit(p);
  const out = p.disponible === false || toutEpuise(p);
  const pr = v ? prixVariante(v) : infosPrix(p);
  const stock = v ? (v.stock_disponible != null ? Number(v.stock_disponible) : null) : (o && o.gestion_stock === true ? Number(o.stock_disponible) : null);
  const stockFaible = stock != null && stock > 0 && stock <= 5;
  const couleurSel = cs.find(c => c.couleur === ficheChoix.couleur);
  const imageGrande = (v && v.image) || (couleurSel && couleurSel.image) || p.img;
  const photo = imageGrande && !/placeholder\.png$/i.test(imageGrande)
    ? `<img src="${escapeHtml(imageGrande)}" alt="${escapeHtml(p.name)}" onerror="imageEchec(this)">`
    : '<div class="cp-vide"><i class="fa-solid fa-image" aria-hidden="true"></i></div>';
  const etiquettes = [
    p.public_cible && LIBELLE_PUBLIC[p.public_cible] ? `<span>${escapeHtml(LIBELLE_PUBLIC[p.public_cible])}</span>` : "",
    `<span>${escapeHtml(capitaliser(p.category))}</span>`
  ].join("");
  const blocCouleurs = cs.length ? `
      <div class="fiche-choix">
        <h4>Couleur${ficheChoix.couleur ? ` <span>${escapeHtml(ficheChoix.couleur)}</span>` : ""}</h4>
        <div class="fiche-couleurs" role="radiogroup" aria-label="Couleur">
          ${cs.map(c => `<button type="button" role="radio" aria-checked="${c.couleur === ficheChoix.couleur}" aria-label="${escapeHtml(c.couleur)}${c.dispo ? "" : " (épuisé)"}" class="fc${c.couleur === ficheChoix.couleur ? " sel" : ""}${c.dispo ? "" : " off"}" data-couleur="${escapeHtml(c.couleur)}" title="${escapeHtml(c.couleur)}${c.dispo ? "" : " (épuisé)"}">
            ${c.image ? `<img src="${escapeHtml(c.image)}" alt="" loading="lazy" onerror="this.remove()">` : ""}
            ${!c.image ? `<span class="pastille" style="background:${escapeHtml(c.hex || "#ddd")}"></span>` : ""}
          </button>`).join("")}
        </div>
      </div>` : "";
  const blocTailles = ts.length ? `
      <div class="fiche-choix">
        <h4>Taille${ficheChoix.taille ? ` <span>${escapeHtml(ficheChoix.taille)}</span>` : ""}</h4>
        <div class="fiche-tailles" role="radiogroup" aria-label="Taille">
          ${ts.map(t => {
            const existe = p.variantes.some(x => (x.taille || "").toLowerCase() === t.toLowerCase() && (!cs.length || !ficheChoix.couleur || x.couleur === ficheChoix.couleur));
            const dispo = p.variantes.some(x => (x.taille || "").toLowerCase() === t.toLowerCase() && (!cs.length || !ficheChoix.couleur || x.couleur === ficheChoix.couleur) && !x.epuise);
            return `<button type="button" role="radio" aria-checked="${t === ficheChoix.taille}" class="ft${t === ficheChoix.taille ? " sel" : ""}${dispo ? "" : " off"}" data-taille="${escapeHtml(t)}"${existe ? "" : " disabled"}>${escapeHtml(t)}</button>`;
          }).join("")}
        </div>
      </div>` : "";
  let aide = "";
  if (avec && !v) aide = cs.length && !ficheChoix.couleur ? "Choisissez une couleur" : "Choisissez une taille";
  const indispo = out || (avec && v && v.epuise);
  contenu.innerHTML = `
    <button type="button" class="fiche-close" id="ficheFermer" aria-label="Fermer"><i class="fa-solid fa-xmark"></i></button>
    <div class="fiche-photo">${photo}</div>
    <div class="fiche-corps">
      <div class="fiche-etiquettes">${etiquettes}</div>
      <h2 id="produitModalTitre">${escapeHtml(p.name)}</h2>
      <p class="fiche-prix">${!v && pr.aPartirDe ? '<small class="cp-apartir">À partir de</small> ' : ""}${formaterFcfa(pr.prix)}${pr.ancien ? ` <s>${formaterFcfa(pr.ancien)}</s> <span class="cp-badge promo">-${pr.remise} %</span>` : ""}</p>
      ${p.description ? `<h4 class="fiche-titre-desc">Description</h4><p class="fiche-desc">${escapeHtml(p.description)}</p>` : ""}
      ${blocCouleurs}${blocTailles}
      ${stockFaible ? `<p class="fiche-stock"><i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i> Plus que ${stock} en stock</p>` : ""}
      ${stock != null && stock > 5 ? `<p class="fiche-stock"><i class="fa-solid fa-boxes-stacked" aria-hidden="true"></i> Stock disponible : ${stock}</p>` : ""}
      ${avec && v && v.epuise ? '<p class="fiche-stock"><i class="fa-solid fa-ban" aria-hidden="true"></i> Cette combinaison est épuisée</p>' : ""}
      <div class="fiche-actions">
        ${out
          ? '<button type="button" class="fiche-ajouter" disabled><i class="fa-solid fa-ban"></i> Indisponible</button>'
          : `<div class="fiche-qte"><button type="button" id="ficheMoins" aria-label="Diminuer"><i class="fa-solid fa-minus"></i></button><span id="ficheQte">${ficheQuantite}</span><button type="button" id="fichePlus" aria-label="Augmenter"><i class="fa-solid fa-plus"></i></button></div>
             <button type="button" class="fiche-ajouter" id="ficheAjouter"${aide || indispo ? " disabled" : ""}><i class="fa-solid fa-cart-plus"></i> ${aide || (indispo ? "Épuisé" : "Ajouter au panier")}</button>`}
      </div>
    </div>`;
  const maj = () => { const q = document.getElementById("ficheQte"); if (q) q.textContent = String(ficheQuantite); };
  const on = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener("click", fn); };
  on("ficheFermer", fermerFicheProduit);
  on("ficheMoins", () => { ficheQuantite = Math.max(1, ficheQuantite - 1); maj(); });
  on("fichePlus", () => { ficheQuantite = Math.min(20, ficheQuantite + 1); maj(); });
  contenu.querySelectorAll("[data-couleur]").forEach(el => el.addEventListener("click", () => {
    ficheChoix.couleur = el.dataset.couleur;
    // Si la taille choisie n'existe pas ou est épuisée dans cette couleur, on la retire.
    const ok = p.variantes.some(x => x.couleur === ficheChoix.couleur && (x.taille || null) === (ficheChoix.taille || null) && !x.epuise);
    if (ficheChoix.taille && !ok && ts.length > 1) ficheChoix.taille = null;
    rendreFiche(p);
  }));
  contenu.querySelectorAll("[data-taille]").forEach(el => el.addEventListener("click", () => { ficheChoix.taille = el.dataset.taille; rendreFiche(p); }));
  on("ficheAjouter", () => {
    if (avec) {
      const choisie = varianteChoisie(p);
      if (!choisie || choisie.epuise) return;
      const label = [choisie.couleur, choisie.taille].filter(Boolean).join(", ");
      addToCart(p.name, Number(choisie.prix), ficheQuantite, null, null, { offre_id: choisie.offre_id, boutique_id: choisie.boutique_id, label });
    } else {
      addToCart(p.name, p.price, ficheQuantite, null, null);
    }
    fermerFicheProduit();
  });
}

function fermerFicheProduit() {
  const modal = document.getElementById("produitModal");
  if (modal) modal.classList.remove("active");
}

function renderPacks() {
  const container = document.getElementById("packs");
  if (!container) return;
  
  container.innerHTML = "";
  
  const bq = boutiqueSelectionnee();
  packs.forEach(pack => {
    const photoPack = pack.img && !imagePackGenerique(pack.img) ? pack.img : "";
    const div = document.createElement("div");
    div.className = "item pack-card" + (photoPack ? "" : " carte-sans-photo") + (pack.disponible === false ? " out" : "");
    const bouton = pack.disponible === false
      ? `<button type="button" class="btn-rupture" disabled><i class="fa-solid fa-ban"></i> Indisponible</button>`
      : `<button data-add="${escapeHtml(pack.name)}"><i class="fa-solid fa-cart-plus"></i> Ajouter au panier</button>`;
    div.innerHTML = `
      ${photoPack ? `<img src="${escapeHtml(photoPack)}" alt="${escapeHtml(pack.name)}" loading="lazy" onerror="this.onerror=null;this.closest('.item').classList.add('carte-sans-photo');this.remove()">` : ""}
      <h3>${escapeHtml(pack.name)}</h3>
      ${bq ? `<div class="item-store"><i class="fa-solid fa-store"></i> ${escapeHtml(bq.nom_public)}</div>` : ""}
      <p class="price">${pack.price} FCFA</p>
      ${bouton}
      <button data-pack="${escapeHtml(pack.name)}" style="background: #666; margin-top: 4px;"><i class="fa-solid fa-list"></i> Voir contenu</button>
    `;
    container.appendChild(div);
  });
}

// === GESTION DES MODALES ===
function openPackModal(nomPack) {
  const modal = document.getElementById("packModal");
  const contenu = document.getElementById("packModalContent");
  const pack = packs.find(p => p.name === nomPack);
  
  if (!modal || !contenu || !pack) return;
  
  contenu.innerHTML = `
    <h2>${escapeHtml(pack.name)}</h2>
    <div class="pack-items">
      ${pack.products.map(p => `
        <div style="display: flex; justify-content: space-between; padding: 8px; border-bottom: 1px solid #eee;">
          <span>${escapeHtml(p.name)}</span>
          <span style="font-weight: bold;">x${p.qty}</span>
        </div>
      `).join("")}
    </div>
    <p style="text-align: center; font-size: 1.2em; font-weight: bold; margin: 15px 0; color: #f7931e;">
      Prix total: ${pack.price} FCFA
    </p>
    <div class="modal-actions">
      <button class="cancel" onclick="closePackModal()">Fermer</button>
      ${pack.disponible === false
        ? `<button class="confirm" disabled><i class="fa-solid fa-ban"></i> Indisponible</button>`
        : `<button class="confirm" data-add-close="${escapeHtml(pack.name)}"><i class="fa-solid fa-cart-plus"></i> Ajouter au panier</button>`}
    </div>
  `;
  modal.classList.add("active");
}

function closePackModal() {
  const modal = document.getElementById("packModal");
  if (modal) modal.classList.remove("active");
}

function openQrModal() {
  if (!boutiqueOuverteOuAlerte()) return;
  if (calculerTotal() <= 0) {
    showToast("Votre panier est vide", "error");
    return;
  }
  ouvrirModaleOrangeMoney();
}

function closeQrModal() {
  const modal = document.getElementById("qrModal");
  if (modal) modal.classList.remove("active");
}

function ouvrirPackLibre() {
  if (!packLibreAutorise()) {
    showToast("Le pack libre est réservé à la boutique Maison Casa", "error");
    return;
  }
  const modal = document.getElementById("customPackModal");
  const container = document.getElementById("customPackItems");
  
  if (!modal || !container) return;
  
  container.innerHTML = "";
  
  // Grouper par catégorie
  const categories = {};
  produits.forEach(prod => {
    if (!categories[prod.category]) {
      categories[prod.category] = [];
    }
    categories[prod.category].push(prod);
  });
  
  // Créer les sections par catégorie
  for (const [cat, prods] of Object.entries(categories)) {
    const catTitle = document.createElement("h3");
    catTitle.style.cssText = "margin: 15px 0 10px; color: #f7931e; text-transform: uppercase; font-size: 0.9em;";
    catTitle.textContent = cat;
    container.appendChild(catTitle);
    
    prods.forEach(prod => {
      const label = document.createElement("label");
      label.style.cssText = "display: flex; justify-content: space-between; align-items: center; padding: 10px; margin: 5px 0; background: #f9f9f9; border-radius: 8px; cursor: pointer;";
      const rupture = prod.disponible === false;
      label.innerHTML = `
        <span>${escapeHtml(prod.name)} - ${prod.price} FCFA${rupture ? " (indisponible)" : ""}</span>
        <input type="number" min="0" max="20" value="0" ${rupture ? "disabled" : ""} data-name="${escapeHtml(prod.name)}" data-price="${prod.price}" style="width: 60px; padding: 5px; border: 1px solid #ddd; border-radius: 5px;">
      `;
      container.appendChild(label);
    });
  }
  
  modal.classList.add("active");
}

function fermerPackLibre() {
  const modal = document.getElementById("customPackModal");
  if (modal) modal.classList.remove("active");
}

// === GESTION DES FILTRES ===
// === COMPTE CLIENT (marketplace) ===
function lireSessionClient() {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
    if (!s || typeof s.access_token !== "string" || typeof s.refresh_token !== "string") return null;
    return s;
  } catch (e) {
    return null;
  }
}

function ecrireSessionClient(session) {
  try {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(SESSION_KEY);
  } catch (e) { /* stockage indisponible */ }
}

function fusionnerSessionSession(data, precedent = null) {
  const expiresIn = Number(data.expires_in);
  const expiresAt = Number.isFinite(expiresIn) && expiresIn > 0
    ? Date.now() + Math.max(30, expiresIn - 60) * 1000
    : (precedent && precedent.expires_at) || null;
  return {
    ...(precedent || {}),
    ...data,
    client: data.client || (precedent && precedent.client) || null,
    expires_at: expiresAt
  };
}

function appliquerSessionClient(session, remplacerChamps = false) {
  sessionClient = session;
  ecrireSessionClient(session);
  updateAccountUI();
  if (session && session.client) preremplirClient(remplacerChamps);
}

function clientConnecte() {
  return Boolean(sessionClient && sessionClient.access_token);
}

function deconnecterClient(silencieux = false) {
  sessionClient = null;
  adressesClient = [];
  ecrireSessionClient(null);
  updateAccountUI();
  if (!silencieux) showToast("Vous êtes déconnecté", "info");
}

function updateAccountUI() {
  const connecte = Boolean(sessionClient && sessionClient.access_token);
  const label = document.getElementById("accountLabel");
  if (label) {
    const prenom = connecte && sessionClient.client && sessionClient.client.nom
      ? String(sessionClient.client.nom).trim().split(/\s+/)[0]
      : "";
    label.textContent = connecte ? (prenom || "Mon compte") : "Compte";
  }
  const deconnecte = document.getElementById("accountLoggedOut");
  const connecteBloc = document.getElementById("accountLoggedIn");
  if (deconnecte) deconnecte.hidden = connecte;
  if (connecteBloc) connecteBloc.hidden = !connecte;
  const nomEl = document.getElementById("accountName");
  const telEl = document.getElementById("accountPhone");
  if (nomEl) nomEl.textContent = connecte && sessionClient.client ? (sessionClient.client.nom || "") : "";
  if (telEl) telEl.textContent = connecte && sessionClient.client ? (sessionClient.client.tel || "") : "";
}

function preremplirClient(forcer = false) {
  if (!sessionClient || !sessionClient.client) return;
  const nom = document.getElementById("clientName");
  const tel = document.getElementById("clientPhone");
  if (nom && sessionClient.client.nom && (forcer || !nom.value.trim())) nom.value = sessionClient.client.nom;
  if (tel && sessionClient.client.tel && (forcer || !tel.value.trim())) tel.value = sessionClient.client.tel;
}

function afficherMessageAuth(message) {
  const el = document.getElementById("authMessage");
  if (!el) return;
  el.textContent = message || "";
  el.hidden = !message;
}

function setModeAuth(mode) {
  modeAuth = mode === "inscription" ? "inscription" : "connexion";
  const inscription = modeAuth === "inscription";
  const nom = document.getElementById("authName");
  const nomLabel = document.getElementById("authNameLabel");
  const mdp = document.getElementById("authPassword");
  const submit = document.getElementById("authSubmit");
  const aide = document.getElementById("authHelp");
  const tabC = document.getElementById("authTabConnexion");
  const tabI = document.getElementById("authTabInscription");
  if (nom) { nom.hidden = !inscription; nom.required = inscription; }
  if (nomLabel) nomLabel.hidden = !inscription;
  if (mdp) mdp.autocomplete = inscription ? "new-password" : "current-password";
  if (submit) submit.textContent = inscription ? "Créer mon compte" : "Se connecter";
  if (aide) aide.textContent = inscription
    ? "6 caractères minimum. Aucun SMS n'est envoyé."
    : "Entrez votre numéro et votre mot de passe.";
  if (tabC) { tabC.classList.toggle("active", !inscription); tabC.setAttribute("aria-selected", String(!inscription)); }
  if (tabI) { tabI.classList.toggle("active", inscription); tabI.setAttribute("aria-selected", String(inscription)); }
  afficherMessageAuth("");
}

function ouvrirCompte(mode = "connexion") {
  setModeAuth(mode);
  updateAccountUI();
  const modal = document.getElementById("accountModal");
  if (modal) modal.classList.add("active");
  if (clientConnecte()) chargerEspaceClient();
  setTimeout(() => {
    const champ = document.getElementById(modeAuth === "inscription" ? "authName" : "authPhone");
    if (champ) champ.focus();
  }, 50);
}

function fermerCompte() {
  const modal = document.getElementById("accountModal");
  if (modal) modal.classList.remove("active");
}

async function appelClientCompte(body = null, jeton = null, methode = "POST", requete = "") {
  if (!API_ENABLED) return { ok: false, status: 0, data: { error: "Service indisponible" } };
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 10000);
    const headers = {};
    if (body) headers["Content-Type"] = "application/json";
    if (jeton) headers.Authorization = `Bearer ${jeton}`;
    const r = await fetch(`${API_URL}/client-compte${requete}`, {
      method: methode,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal
    });
    clearTimeout(t);
    const data = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, data };
  } catch (e) {
    return { ok: false, status: 0, data: { error: "Connexion impossible. Vérifiez votre réseau." } };
  }
}

async function appelClientAvis(sousCommandeId, note, commentaire, jeton) {
  if (!API_ENABLED) return { ok: false, status: 0, data: { error: "Service indisponible" } };
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 10000);
    const r = await fetch(`${API_URL}/client-avis`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${jeton}` },
      body: JSON.stringify({ sous_commande_id: sousCommandeId, note, commentaire: commentaire || null }),
      signal: ctrl.signal
    });
    clearTimeout(t);
    const data = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, data };
  } catch (e) {
    return { ok: false, status: 0, data: { error: "Connexion impossible. Vérifiez votre réseau." } };
  }
}

async function connexionClient(tel, motDePasse) {
  const res = await appelClientCompte({ action: "connexion", tel, mot_de_passe: motDePasse });
  if (!res.ok || !res.data.access_token) {
    return { ok: false, message: res.data.error || "Connexion impossible", code: res.data.code };
  }
  appliquerSessionClient(fusionnerSessionSession(res.data), true);
  return { ok: true };
}

async function inscriptionClient(nom, tel, motDePasse) {
  const res = await appelClientCompte({ action: "inscription", nom, tel, mot_de_passe: motDePasse });
  if (!res.ok || !res.data.access_token) {
    return { ok: false, message: res.data.error || "Inscription impossible", code: res.data.code };
  }
  appliquerSessionClient(fusionnerSessionSession(res.data), true);
  return { ok: true };
}

async function rafraichirSessionClient() {
  if (!sessionClient || !sessionClient.refresh_token) return false;
  const res = await appelClientCompte({ action: "rafraichir", refresh_token: sessionClient.refresh_token });
  if (!res.ok || !res.data.access_token) {
    deconnecterClient(true);
    return false;
  }
  sessionClient = fusionnerSessionSession(res.data, sessionClient);
  ecrireSessionClient(sessionClient);
  updateAccountUI();
  return true;
}

async function obtenirJetonClient() {
  if (!sessionClient) return null;
  const expiration = Number(sessionClient.expires_at) || 0;
  if (expiration - Date.now() > 30000) return sessionClient.access_token;
  if (await rafraichirSessionClient()) return sessionClient.access_token;
  return null;
}

async function verifierSessionClient() {
  if (!sessionClient) return;
  const res = await appelClientCompte(null, sessionClient.access_token, "GET");
  if (res.ok && res.data && res.data.client) {
    sessionClient = { ...sessionClient, client: res.data.client };
    ecrireSessionClient(sessionClient);
    updateAccountUI();
    preremplirClient();
    return;
  }
  if (res.status === 401) {
    if (!(await rafraichirSessionClient())) deconnecterClient(true);
  }
}

function formaterFcfa(montant) {
  return Number(montant || 0).toLocaleString("fr-FR") + " FCFA";
}

function libelleStatut(statut) {
  const libelles = {
    nouvelle: "Reçue",
    preparation: "En préparation",
    livraison: "En livraison",
    livree: "Livrée",
    annulee: "Annulée"
  };
  return libelles[statut] || "Reçue";
}

function libellePaiement(statut) {
  if (statut === "confirme") return "";
  if (statut === "echec") return "Paiement refusé : voir le motif dans le suivi";
  if (statut === "annule") return "Paiement annulé";
  return "Paiement à vérifier";
}

function dateCourte(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });
}

function dateAujourdhuiLocale() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formaterJourLivraison(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ""))) return "";
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

function renderAccountOrders(commandes) {
  const el = document.getElementById("accountOrders");
  if (!el) return;
  if (!Array.isArray(commandes) || commandes.length === 0) {
    el.innerHTML = '<p class="account-empty">Aucune commande pour le moment.</p>';
    return;
  }
  el.innerHTML = commandes.map(c => {
    const sous = (c.sous_commandes || []).map(sc => {
      const articles = (sc.articles || []).map(a =>
        `<li><span>${escapeHtml(a.nom)}</span><span>x${escapeHtml(a.quantite)}</span></li>`
      ).join("");
      const paiement = libellePaiement(sc.paiement_statut);
      const noteBoutique = Number(sc.avis_boutique);
      let avis = "";
      if (sc.statut === "livree" && sc.id) {
        if (noteBoutique >= 1 && noteBoutique <= 5) {
          avis = `<span class="account-rated"><i class="fa-solid fa-star" aria-hidden="true"></i> Votre note : ${noteBoutique}/5</span>`;
        } else {
          const etoiles = [1, 2, 3, 4, 5].map(n =>
            `<button type="button" class="account-star" data-rate-star="${n}" aria-label="${n} étoile${n > 1 ? "s" : ""} sur 5" aria-pressed="false"><i class="fa-regular fa-star" aria-hidden="true"></i></button>`
          ).join("");
          avis = `<button type="button" class="account-link-btn account-rate-open" data-rate-open aria-expanded="false" aria-controls="accountRateBox-${escapeHtml(sc.id)}"><i class="fa-regular fa-star" aria-hidden="true"></i> Noter la boutique</button>
          <div class="account-rate-box" id="accountRateBox-${escapeHtml(sc.id)}" data-rate-box hidden>
            <div class="account-rate-stars" role="group" aria-label="Choisissez une note de 1 à 5 étoiles">${etoiles}</div>
            <div class="account-rate-comment-head">
              <label class="account-rate-label" for="accountRateText-${escapeHtml(sc.id)}">Commentaire (facultatif)</label>
              <span class="account-rate-count" data-rate-count>0/500</span>
            </div>
            <textarea class="account-rate-text" id="accountRateText-${escapeHtml(sc.id)}" data-rate-text rows="2" maxlength="500" placeholder="Partagez votre expérience (500 caractères maximum)"></textarea>
            <div class="account-rate-actions">
              <button type="button" class="account-rate-submit" data-rate-submit disabled>Envoyer</button>
              <button type="button" class="account-link-btn" data-rate-cancel>Annuler</button>
            </div>
            <p class="account-rate-msg" data-rate-msg role="alert" hidden></p>
          </div>`;
        }
      }
      return `<div class="account-suborder" data-suborder-id="${escapeHtml(sc.id || "")}">
        <div><strong>${escapeHtml(sc.boutique || "Boutique")}</strong> <span class="account-status ${escapeHtml(sc.statut)}">${libelleStatut(sc.statut)}</span></div>
        <ul>${articles}</ul>
        <p class="account-subtotal">${formaterFcfa(sc.total)}</p>
        ${paiement ? `<span class="account-payment"><i class="fa-solid fa-clock"></i> ${paiement}</span>` : ""}
        ${avis}
      </div>`;
    }).join("");
    return `<article class="account-order">
      <div class="account-order-head"><strong>${escapeHtml(c.reference)}</strong><span class="account-status ${escapeHtml(c.statut)}">${libelleStatut(c.statut)}</span></div>
      <p class="account-order-meta">${dateCourte(c.date)} · ${formaterFcfa(c.total)}</p>
      ${sous}
      <a class="account-order-link" href="suivi.html?id=${encodeURIComponent(c.reference)}">Suivre cette commande <i class="fa-solid fa-arrow-right"></i></a>
    </article>`;
  }).join("");
}

function fermerBlocAvis(box) {
  if (!box) return;
  box.hidden = true;
  box.dataset.note = "0";
  box.dataset.envoi = "";
  box.querySelectorAll("[data-rate-star]").forEach(b => {
    b.setAttribute("aria-pressed", "false");
    const icone = b.querySelector("i");
    if (icone) icone.className = "fa-regular fa-star";
  });
  const submit = box.querySelector("[data-rate-submit]");
  if (submit) { submit.disabled = true; submit.textContent = "Envoyer"; }
  const msg = box.querySelector("[data-rate-msg]");
  if (msg) { msg.hidden = true; msg.textContent = ""; }
  const texte = box.querySelector("[data-rate-text]");
  if (texte) texte.value = "";
  const compteur = box.querySelector("[data-rate-count]");
  if (compteur) compteur.textContent = "0/500";
  const open = box.closest("[data-suborder-id]")?.querySelector("[data-rate-open]");
  if (open) { open.hidden = false; open.setAttribute("aria-expanded", "false"); }
}

async function soumettreAvisBoutique(box) {
  const sub = box.closest("[data-suborder-id]");
  const sousCommandeId = sub?.dataset.suborderId || "";
  const note = Number(box.dataset.note);
  if (!sousCommandeId || !Number.isInteger(note) || note < 1 || note > 5 || box.dataset.envoi === "1") return;
  const submit = box.querySelector("[data-rate-submit]");
  const msg = box.querySelector("[data-rate-msg]");
  const champTexte = box.querySelector("[data-rate-text]");
  const commentaire = champTexte ? champTexte.value.trim() : "";
  if (commentaire.length > 500) {
    if (msg) { msg.textContent = "Le commentaire ne doit pas dépasser 500 caractères"; msg.hidden = false; }
    if (champTexte) champTexte.focus();
    return;
  }
  const jeton = await obtenirJetonClient();
  if (!jeton) {
    if (msg) { msg.textContent = "Session expirée. Reconnectez-vous."; msg.hidden = false; }
    return;
  }
  box.dataset.envoi = "1";
  if (submit) { submit.disabled = true; submit.textContent = "Envoi…"; }
  if (msg) { msg.hidden = true; msg.textContent = ""; }
  const res = await appelClientAvis(sousCommandeId, note, commentaire, jeton);
  if (res.ok) {
    showToast("Merci, votre avis a été envoyé et sera publié après validation");
    await chargerEspaceClient(true);
    return;
  }
  if (res.status === 401) {
    deconnecterClient(true);
    fermerCompte();
    showToast("Session expirée. Reconnectez-vous.", "error");
    return;
  }
  box.dataset.envoi = "";
  if (submit) { submit.disabled = false; submit.textContent = "Envoyer"; }
  if (msg) {
    msg.textContent = res.data?.error || "Envoi impossible. Réessayez.";
    msg.hidden = false;
  }
  if (res.status === 409) await chargerEspaceClient(true);
}

async function gererClicAvisClient(e) {
  const cible = e.target instanceof Element ? e.target : null;
  if (!cible) return;
  const open = cible.closest("[data-rate-open]");
  if (open) {
    const sub = open.closest("[data-suborder-id]");
    const box = sub?.querySelector("[data-rate-box]");
    if (!box) return;
    sub.querySelectorAll("[data-rate-box]").forEach(other => { if (other !== box) fermerBlocAvis(other); });
    fermerBlocAvis(box);
    box.hidden = false;
    open.hidden = true;
    open.setAttribute("aria-expanded", "true");
    box.querySelector('[data-rate-star="5"]')?.focus();
    return;
  }
  const box = cible.closest("[data-rate-box]");
  if (!box) return;
  if (cible.closest("[data-rate-cancel]")) {
    fermerBlocAvis(box);
    return;
  }
  const star = cible.closest("[data-rate-star]");
  if (star && !box.hidden && !box.dataset.envoi) {
    const note = Number(star.dataset.rateStar);
    box.dataset.note = String(note);
    box.querySelectorAll("[data-rate-star]").forEach(b => {
      const actif = Number(b.dataset.rateStar) <= note;
      b.setAttribute("aria-pressed", actif ? "true" : "false");
      const icone = b.querySelector("i");
      if (icone) icone.className = actif ? "fa-solid fa-star" : "fa-regular fa-star";
    });
    const submit = box.querySelector("[data-rate-submit]");
    if (submit) submit.disabled = false;
    return;
  }
  if (cible.closest("[data-rate-submit]") && !box.dataset.envoi) await soumettreAvisBoutique(box);
}

function renderAccountAddresses(adresses) {
  const el = document.getElementById("accountAddresses");
  if (!el) return;
  adressesClient = Array.isArray(adresses) ? adresses : [];
  if (adressesClient.length === 0) {
    el.innerHTML = '<p class="account-empty">Aucune adresse enregistrée.</p>';
    return;
  }
  el.innerHTML = adressesClient.map(a => `<div class="account-address">
    <div><strong>${escapeHtml(a.libelle || "Adresse")}</strong>${a.principale ? '<span class="account-badge">Principale</span>' : ""}</div>
    <p>${escapeHtml(a.adresse)}</p>
    ${a.ville ? `<p class="account-address-meta">${escapeHtml(a.ville)}</p>` : ""}
    <div class="account-address-actions">
      <button type="button" class="account-link-btn" data-address-use="${escapeHtml(a.id)}">Utiliser</button>
      <button type="button" class="account-link-btn danger" data-address-delete="${escapeHtml(a.id)}">Supprimer</button>
    </div>
  </div>`).join("");
}

function afficherMessageAdresse(message) {
  const el = document.getElementById("accountAddressMessage");
  if (!el) return;
  el.textContent = message || "";
  el.hidden = !message;
}

async function chargerEspaceClient(forcer = false) {
  if (!clientConnecte() || espaceClientEnCours) return;
  espaceClientEnCours = true;
  const ordersEl = document.getElementById("accountOrders");
  if (ordersEl && forcer) ordersEl.innerHTML = '<p class="account-empty">Chargement…</p>';
  try {
    const jeton = await obtenirJetonClient();
    if (!jeton) {
      if (ordersEl) ordersEl.innerHTML = '<p class="account-empty">Session expirée. Reconnectez-vous.</p>';
      return;
    }
    const res = await appelClientCompte(null, jeton, "GET", "?commandes=1");
    if (res.status === 401) {
      deconnecterClient(true);
      return;
    }
    if (!res.ok) {
      if (ordersEl) ordersEl.innerHTML = '<p class="account-empty">Impossible de charger vos commandes.</p>';
      return;
    }
    if (res.data.client) {
      sessionClient = { ...sessionClient, client: res.data.client };
      ecrireSessionClient(sessionClient);
      updateAccountUI();
    }
    renderAccountAddresses(res.data.adresses || []);
    renderAccountOrders(res.data.commandes || []);
  } finally {
    espaceClientEnCours = false;
  }
}

async function enregistrerAdresseClient(e) {
  e.preventDefault();
  const adresse = document.getElementById("addressText")?.value.trim() || "";
  if (adresse.length < 5) {
    afficherMessageAdresse("Adresse trop courte.");
    return;
  }
  const jeton = await obtenirJetonClient();
  if (!jeton) {
    afficherMessageAdresse("Session expirée. Reconnectez-vous.");
    return;
  }
  const bouton = e.target.querySelector('button[type="submit"]');
  if (bouton) bouton.disabled = true;
  afficherMessageAdresse("");
  const res = await appelClientCompte({
    action: "adresse_enregistrer",
    libelle: document.getElementById("addressLibelle")?.value.trim() || "",
    adresse,
    ville: document.getElementById("addressVille")?.value.trim() || "",
    instructions: document.getElementById("addressInstructions")?.value.trim() || "",
    principale: adressesClient.length === 0
  }, jeton);
  if (bouton) bouton.disabled = false;
  if (!res.ok) {
    afficherMessageAdresse(res.data.error || "Enregistrement impossible.");
    return;
  }
  const form = document.getElementById("accountAddressForm");
  if (form) { form.reset(); form.hidden = true; }
  showToast("Adresse enregistrée");
  await chargerEspaceClient(true);
}

async function supprimerAdresseClient(id) {
  if (!id || !window.confirm("Supprimer cette adresse ?")) return;
  const jeton = await obtenirJetonClient();
  if (!jeton) return;
  const res = await appelClientCompte({ action: "adresse_supprimer", id }, jeton);
  if (!res.ok) {
    showToast(res.data.error || "Suppression impossible", "error");
    return;
  }
  showToast("Adresse supprimée", "info");
  await chargerEspaceClient(true);
}

async function soumettreAuth(e) {
  e.preventDefault();
  const tel = document.getElementById("authPhone")?.value.trim();
  const mdp = document.getElementById("authPassword")?.value || "";
  const nom = document.getElementById("authName")?.value.trim() || "";
  if (!tel || !mdp) { afficherMessageAuth("Numéro et mot de passe requis."); return; }
  if (modeAuth === "inscription" && nom.length < 2) { afficherMessageAuth("Indiquez votre nom complet."); return; }
  const bouton = document.getElementById("authSubmit");
  if (bouton) bouton.disabled = true;
  afficherMessageAuth("");
  const res = modeAuth === "inscription"
    ? await inscriptionClient(nom, tel, mdp)
    : await connexionClient(tel, mdp);
  if (bouton) bouton.disabled = false;
  if (!res.ok) {
    if (res.code === "connexion_requise") setModeAuth("connexion");
    afficherMessageAuth(res.message);
    return;
  }
  const mdpEl = document.getElementById("authPassword");
  if (mdpEl) mdpEl.value = "";
  fermerCompte();
  showToast(sessionClient && sessionClient.client ? `Bienvenue ${sessionClient.client.nom || ""}` : "Connexion réussie");
}

// === MARKETPLACE ===
function marketplaceDisponible() {
  return Boolean(API_ENABLED && boutiquesMarketplace.length) &&
    panier.length > 0 &&
    panier.every(item => item.boutique_id && (item.offre_id || item.variant_sku));
}

function verifierBoutiquesPanier(heure, date) {
  const dateLivraison = date || dateAujourdhuiLocale();
  const ids = [...new Set(panier.map(item => item.boutique_id).filter(Boolean))];
  for (const id of ids) {
    const bq = boutiqueParId(id);
    if (!bq) {
      showToast("Une boutique du panier n'est plus disponible", "error");
      return false;
    }
    if (bq.ouverte === false || bq.accepte_commandes === false) {
      showToast(bq.message_fermeture || `${bq.nom_public} est fermée pour le moment`, "error");
      return false;
    }
    if (!Array.isArray(bq.modes_livraison) || !bq.modes_livraison.includes("plateforme")) {
      showToast(`${bq.nom_public} n'accepte pas la livraison SN MARKET`, "error");
      return false;
    }
    const h = horaireBoutiquePourDate(bq, dateLivraison);
    if (!h || h.ferme) {
      showToast(`${bq.nom_public} est fermée le ${formaterJourLivraison(dateLivraison)}`, "error");
      return false;
    }
    if (heure && (heure < h.debut || heure > h.fin)) {
      showToast(`${bq.nom_public} livre entre ${h.debut} et ${h.fin}`, "error");
      return false;
    }
  }
  return true;
}

function modeLivraisonMarketplace() {
  return "plateforme";
}

function construirePayloadMarketplace(commande) {
  const groupes = new Map();
  panier.forEach(item => {
    if (!item.boutique_id || (!item.offre_id && !item.variant_sku)) return;
    if (!groupes.has(item.boutique_id)) groupes.set(item.boutique_id, []);
    const ligne = { quantite: item.quantity, prix_attendu: item.price };
    if (item.offre_id) ligne.offre_id = item.offre_id;
    else ligne.variante_sku = item.variant_sku;
    groupes.get(item.boutique_id).push(ligne);
  });
  const lat = Number.parseFloat(commande.lat);
  const lng = Number.parseFloat(commande.lng);
  return {
    adresse: commande.adresse,
    ville: "",
    instructions: "",
    date_livraison: commande.dateLivraison,
    heure: commande.heure,
    lat: Number.isFinite(lat) ? lat : null,
    lng: Number.isFinite(lng) ? lng : null,
    cle_idempotence: commande.id,
    sous_commandes: [...groupes.entries()].map(([boutique_id, lignes]) => ({
      boutique_id,
      mode_livraison: modeLivraisonMarketplace(),
      lignes,
      paiement: paiementDeclare && paiementDeclare.refs[boutique_id]
        ? { mode: paiementDeclare.mode, reference: paiementDeclare.refs[boutique_id] }
        : null
    }))
  };
}

async function envoyerCommandeMarketplace(payload, jeton = null) {
  const token = jeton || await obtenirJetonClient();
  if (!token) return { refusee: true, code: "connexion_requise", message: "Connectez-vous pour commander" };
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 12000);
    const r = await fetch(`${API_URL}/commande-marketplace`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
      signal: ctrl.signal
    });
    clearTimeout(t);
    const data = await r.json().catch(() => ({}));
    if (r.ok) return { ok: true, ...data };
    if (r.status >= 400 && r.status < 500) {
      return { refusee: true, code: data.code, message: data.error || "Commande refusée" };
    }
    return { echec: true };
  } catch (e) {
    console.error("Erreur API marketplace:", e);
    return { echec: true };
  }
}

function construireMessageMarketplace(commande) {
  const date = new Date(commande.date).toLocaleDateString("fr-FR");
  return `*NOUVELLE COMMANDE MARKETPLACE - SN MARKET*\n\n` +
    `*Commande n° :* ${commande.id}\n` +
    `*Date :* ${date}\n` +
    `*Client :* ${commande.nom}\n` +
    `*Téléphone :* ${commande.tel}\n` +
    `*Adresse :* ${commande.adresse}\n` +
    (commande.dateLivraison ? `*Jour de livraison :* ${formaterJourLivraison(commande.dateLivraison)}\n` : "") +
    `*Heure souhaitée :* ${commande.heure}\n\n` +
    `*Contenu de la commande :*\n` +
    commande.panier.map(p => `  - ${p.boutique_nom ? `[${p.boutique_nom}] ` : ""}${p.name} x${p.quantity} = ${p.price * p.quantity} FCFA`).join("\n") +
    `\n\n*Sous-total :* ${commande.sousTotal} FCFA` +
    `\n*Livraison SN MARKET :* ${commande.fraisLivraison} FCFA` +
    `\n*TOTAL :* ${commande.total} FCFA` +
    (commande.paiement ? `\n*Paiement :* ${commande.paiement.mode}, référence ${commande.paiement.ref}` : "");
}

async function finaliserCommandeMarketplace(commande) {
  if (!clientConnecte()) {
    ouvrirCompte("connexion");
    showToast("Connectez-vous pour finaliser votre commande", "info");
    return;
  }
  const submitBtn = document.querySelector("#orderForm button[type=submit]");
  if (submitBtn) submitBtn.disabled = true;
  const onglet = window.open("", "_blank");
  if (onglet) onglet.opener = null;
  const jeton = await obtenirJetonClient();
  if (!jeton) {
    if (onglet) onglet.close();
    if (submitBtn) submitBtn.disabled = false;
    ouvrirCompte("connexion");
    showToast("Votre session a expiré. Reconnectez-vous.", "warning");
    return;
  }
  const payload = construirePayloadMarketplace(commande);
  const res = await envoyerCommandeMarketplace(payload, jeton);
  if (submitBtn) submitBtn.disabled = false;

  if (res.refusee) {
    if (onglet) onglet.close();
    showToast(res.message, "error");
    if (res.code === "connexion_requise") ouvrirCompte("connexion");
    if (res.code === "reference_utilisee") ouvrirModaleWave();
    if (["prix_modifies", "frais_modifies", "indisponible", "variante_requise", "article_inconnu", "boutique_fermee", "stock_insuffisant"].includes(res.code)) {
      await chargerCatalogue();
      retirerArticlesIndisponibles();
    }
    return;
  }
  if (res.echec) {
    ajouterEnAttente({ ...commande, marketplace: true, payload });
  } else {
    if (res.reference) commande.id = res.reference;
    if (res.total) {
      commande.total = res.total;
      const fraisServeur = res.total - commande.sousTotal;
      if (fraisServeur >= 0) commande.fraisLivraison = fraisServeur;
    }
    commande.statut = "nouvelle";
    commande.mode = "marketplace";
    commande.sousCommandes = res.sous_commandes || [];
  }
  const waUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(construireMessageMarketplace(commande))}`;
  if (onglet) onglet.location.href = waUrl; else window.location.href = waUrl;
  terminerCommande(commande, !res.echec);
}

// === GESTION DU FORMULAIRE DE COMMANDE ===
async function handleOrderSubmit(e) {
  e.preventDefault();
  
  // Récupération des valeurs
  const nom = document.getElementById("clientName")?.value.trim();
  const tel = document.getElementById("clientPhone")?.value.trim();
  const adresse = document.getElementById("clientAddress")?.value.trim();
  const dateLivraison = document.getElementById("deliveryDate")?.value;
  const heure = document.getElementById("deliveryTime")?.value;
  
  // Validation
  if (!nom || !tel || !adresse || !dateLivraison || !heure) {
    showToast("Veuillez remplir tous les champs", "error");
    return;
  }
  if (dateLivraison < dateAujourdhuiLocale()) {
    showToast("Choisissez un jour de livraison à partir d'aujourd'hui", "error");
    return;
  }
  
  if (panier.length === 0) {
    showToast("Votre panier est vide", "error");
    return;
  }
  if (marketplaceDisponible()) {
    if (!verifierBoutiquesPanier(heure, dateLivraison)) return;
  } else {
    if (!boutiqueOuverteOuAlerte()) return;
    if (boutique.debut && boutique.fin && (heure < boutique.debut || heure > boutique.fin)) {
      showToast(`Livraison possible entre ${boutique.debut} et ${boutique.fin}`, "error");
      return;
    }
  }

  // Calcul des totaux
  const sousTotal = calculerTotal();
  const fraisLivraison = updateDeliveryFee();
  const total = sousTotal + fraisLivraison;
  const date = new Date().toLocaleDateString('fr-FR');
  
  const numero = "CMD-" + Date.now().toString(36).toUpperCase();

  // Le paiement déclaré n'est valable que si le montant correspond toujours au panier
  let paiementValide = paiementDeclare;
  if (paiementValide && (paiementValide.montant !== total || paiementValide.cle !== cleGroupesWave(groupesPaiementWave()))) {
    paiementValide = null;
    paiementDeclare = null;
    showToast("Le panier a changé depuis le paiement Wave. Rouvrez Wave pour vérifier le montant, ou validez sans référence.", "warning");
    return;
  }

  // Construction du message WhatsApp
  const message = `*NOUVELLE COMMANDE - SN MARKET*\n\n` +
    `*Commande n° :* ${numero}\n` +
    `*Date :* ${date}\n` +
    `*Client :* ${nom}\n` +
    `*Téléphone :* ${tel}\n` +
    `*Adresse :* ${adresse}\n` +
    `*Jour de livraison :* ${formaterJourLivraison(dateLivraison)}\n` +
    `*Heure souhaitée :* ${heure}\n\n` +
    `*Contenu de la commande :*\n` +
    panier.map(p => `  - ${p.boutique_nom ? `[${p.boutique_nom}] ` : ""}${p.name} x${p.quantity} = ${p.price * p.quantity} FCFA`).join("\n") +
    `\n\n*Sous-total :* ${sousTotal} FCFA` +
    `\n*Livraison SN MARKET :* ${fraisLivraison} FCFA` +
    `\n*TOTAL :* ${total} FCFA` +
    (paiementValide ? `\n*Paiement :* Wave, référence ${paiementValide.ref} (${paiementValide.montant} FCFA)` : "");

  // Commande structurée (utilisée par la vue vendeur)
  const commande = {
    id: numero,
    date: new Date().toISOString(),
    nom, tel, adresse, dateLivraison, heure,
    lat: document.getElementById("lat")?.value || null,
    lng: document.getElementById("lng")?.value || null,
    panier: panier.map(p => ({
      name: p.name, price: p.price, quantity: p.quantity,
      boutique_id: p.boutique_id || null,
      boutique_nom: p.boutique_nom || boutiqueParId(p.boutique_id)?.nom_public || null
    })),
    sousTotal,
    fraisLivraison,
    total,
    statut: "nouvelle",
    paiement: paiementValide ? { mode: paiementValide.mode, ref: paiementValide.ref } : null
  };

  // Marketplace : la commande est rattachée au compte client et validée par le serveur.
  if (marketplaceDisponible()) {
    finaliserCommandeMarketplace(commande);
    return;
  }

  const waUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;

  // Mode local (sans serveur) : copie dans le navigateur pour tester l'espace vendeur
  if (!API_ENABLED) {
    try {
      const liste = JSON.parse(localStorage.getItem("commandes") || "[]");
      liste.unshift(commande);
      localStorage.setItem("commandes", JSON.stringify(liste.slice(0, 200)));
    } catch (e) {
      console.warn("Sauvegarde locale de la commande impossible:", e);
    }
    window.open(waUrl, "_blank", "noopener");
    terminerCommande(commande);
    return;
  }

  // Mode serveur : la commande est validée (prix, stock, frais) avant l'ouverture de WhatsApp.
  // On réserve l'onglet maintenant pour que le navigateur ne le bloque pas après l'attente réseau.
  const submitBtn = document.querySelector("#orderForm button[type=submit]");
  if (submitBtn) submitBtn.disabled = true;
  const onglet = window.open("", "_blank");
  if (onglet) onglet.opener = null;
  const res = await envoyerCommande(commande);
  if (submitBtn) submitBtn.disabled = false;

  if (res.refusee) {
    if (onglet) onglet.close();
    showToast(res.message, "error");
    if (["prix_modifies", "frais_modifies", "indisponible", "article_inconnu", "boutique_fermee"].includes(res.code)) {
      await chargerCatalogue();
      retirerArticlesIndisponibles();
    }
    return;
  }
  // WhatsApp reste le canal de secours : la boutique reçoit toujours le message.
  // Si le serveur n'a pas confirmé, on ne dit PAS "enregistrée" : file d'attente + nouvel essai (même numéro).
  if (res.echec) ajouterEnAttente(commande);
  if (onglet) onglet.location.href = waUrl; else window.location.href = waUrl;
  terminerCommande(commande, !res.echec);
}

// === FILE D'ATTENTE (commandes pas encore confirmées par le serveur) ===
const CLE_ATTENTE = "commandes_en_attente";
function lireAttente() { try { return JSON.parse(localStorage.getItem(CLE_ATTENTE) || "[]"); } catch (e) { return []; } }
function ecrireAttente(l) { try { localStorage.setItem(CLE_ATTENTE, JSON.stringify(l.slice(0, 20))); } catch (e) { /* ignoré */ } }
function ajouterEnAttente(c) { const l = lireAttente().filter(x => x.id !== c.id); l.push(c); ecrireAttente(l); }
let syncEnCours = false;
async function synchroniserEnAttente() {
  if (!API_ENABLED || syncEnCours) return;
  const liste = lireAttente();
  if (!liste.length) return;
  syncEnCours = true;
  try {
    for (const c of liste) {
      if (Date.now() - new Date(c.date).getTime() > 24 * 3600 * 1000) { ecrireAttente(lireAttente().filter(x => x.id !== c.id)); continue; }
      const res = c.marketplace
        ? (c.payload ? await envoyerCommandeMarketplace(c.payload) : { echec: true })
        : await envoyerCommande(c);
      if (res.echec) break; // toujours hors ligne : on réessaiera
      if (res.refusee && res.code === "connexion_requise") break;
      ecrireAttente(lireAttente().filter(x => x.id !== c.id));
      if (res.ok) {
        const reference = res.reference || c.id;
        showToast(`Commande ${reference} enregistrée`, "success");
        const idEl = document.getElementById("orderDoneId");
        if (idEl && idEl.textContent === c.id) {
          idEl.textContent = reference;
          const lien = document.getElementById("orderDoneLink");
          if (lien) lien.href = `suivi.html?id=${encodeURIComponent(reference)}`;
          marquerEnregistree(true);
        }
      } else {
        showToast(`Commande ${c.id} refusée par le serveur : ${res.message}. Contactez la boutique par WhatsApp.`, "error");
      }
    }
  } finally { syncEnCours = false; }
}
function marquerEnregistree(ok) {
  const note = document.getElementById("orderDoneNote"), lien = document.getElementById("orderDoneLink"), hint = document.getElementById("orderDoneHint");
  const titre = document.getElementById("orderDoneTitle");
  if (note) note.style.display = ok ? "none" : "block";
  if (lien) lien.style.display = ok ? "" : "none";
  if (hint) hint.style.display = ok ? "" : "none";
  if (titre) titre.innerHTML = ok ? '<i class="fa-solid fa-circle-check" style="color:#2e7d32"></i> Commande envoyée' : '<i class="fa-brands fa-whatsapp" style="color:#25d366"></i> Transmise par WhatsApp';
}
window.addEventListener("online", synchroniserEnAttente);
setInterval(synchroniserEnAttente, 30000);

function terminerCommande(commande, enregistree = true) {
  paiementDeclare = null;
  showToast(enregistree ? "Commande envoyée avec succès" : "Commande transmise par WhatsApp, enregistrement en attente", enregistree ? "success" : "warning");
  if (commande) {
    try { localStorage.setItem("derniere_commande", JSON.stringify({ id: commande.id, tel4: String(commande.tel).replace(/\D/g, "").slice(-4) })); } catch (e) { /* ignoré */ }
    const idEl = document.getElementById("orderDoneId"), lien = document.getElementById("orderDoneLink"), modal = document.getElementById("orderDoneModal");
    if (idEl && lien && modal) {
      idEl.textContent = commande.id;
      lien.href = `suivi.html?id=${encodeURIComponent(commande.id)}`;
      marquerEnregistree(enregistree);
      modal.classList.add("active");
    }
  }
  setTimeout(() => viderPanier(true), 2000);
}

// Retourne { ok } | { refusee, code, message } (rejet métier) | { echec } (réseau / erreur serveur)
async function envoyerCommande(commande) {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    const r = await fetch(`${API_URL}/commande`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(commande),
      signal: ctrl.signal
    });
    clearTimeout(t);
    if (r.ok) return { ok: true };
    if (r.status >= 400 && r.status < 500) {
      const body = await r.json().catch(() => ({}));
      return { refusee: true, code: body.code, message: body.error || "Commande refusée" };
    }
    return { echec: true };
  } catch (e) {
    console.error("Erreur API commande:", e);
    return { echec: true };
  }
}

function retirerArticlesIndisponibles() {
  const avant = panier.length;
  // L'offre de base d'un produit vendu par variantes ne se commande pas : le client choisit une variante.
  const parVariantes = (p, o) => (p.variantes || []).some(v => v.boutique_id === o.boutique_id)
    || (p.variantes_produit || []).some(v => v.boutique_id === o.boutique_id && Object.keys(v.options || {}).length > 0);
  const offres = [...catalogueComplet.produits, ...catalogueComplet.packs].flatMap(p => [...(p.offres || []).filter(o => !parVariantes(p, o)), ...(p.variantes || [])]);
  panier = panier.filter(item => {
    if (!item.offre_id) return item.variant_sku ? true : !estIndisponible(item.name);
    const offre = offres.find(o => o && o.offre_id === item.offre_id);
    return Boolean(offre) && offre.est_disponible !== false && offre.epuise !== true;
  });
  // Aligner les prix du panier sur les offres à jour, sans mélanger les boutiques.
  panier.forEach(item => {
    const offre = offres.find(o => o && o.offre_id === item.offre_id);
    if (offre && Number.isFinite(Number(offre.prix))) item.price = Number(offre.prix);
  });
  saveCartToStorage();
  updateCartDisplay();
  if (panier.length < avant) showToast("Certains articles indisponibles ont été retirés du panier", "warning");
}

// === PAIEMENT ORANGE MONEY : chaque boutique est payée sur son numéro ou son QR code, jamais sur ceux d'une autre ===
function numeroOrangeMoney(v) {
  const n = String(v || "").replace(/\D/g, "").replace(/^(00)?221(?=\d{9}$)/, "");
  return /^7[05678]\d{7}$/.test(n) ? n : null;
}
function qrOrangeMoney(v) {
  return typeof v === "string" && /^(https:\/\/|images\/)/.test(v) ? v : null;
}

// Un paiement par boutique du panier ; la livraison est portée par la première, comme dans la commande.
// Panier vide : la boutique visitée, pour savoir quels moyens proposer.
function groupesOrangeMoney() {
  const montants = new Map();
  panier.forEach(p => { const id = p.boutique_id || boutiqueSelectionneeId; montants.set(id, (montants.get(id) || 0) + p.price * p.quantity); });
  if (!montants.size) montants.set(boutiqueSelectionneeId, 0);
  return [...montants.entries()].map(([id, montant], i) => {
    const bq = boutiqueParId(id);
    return {
      nom: bq ? bq.nom_public : "Cette boutique", montant: montant + (i === 0 ? deliveryFee : 0),
      numero: numeroOrangeMoney(bq && bq.om_numero), qr: qrOrangeMoney(bq && bq.om_qr)
    };
  });
}
const lienUssd = g => `tel:${encodeURIComponent(`*144*2*1*${g.numero}*${g.montant}#`)}`;

// Masque ce que les boutiques du panier n'ont pas configuré.
function majMoyensOrangeMoney() {
  const groupes = groupesOrangeMoney();
  const numero = groupes.some(g => g.numero), qr = groupes.some(g => g.qr);
  const bouton = document.getElementById("orangeMoneyBtn"), boutonQr = document.getElementById("qrOmBtn"), aide = document.getElementById("paymentHint");
  if (bouton) bouton.hidden = !numero;
  if (boutonQr) boutonQr.hidden = !qr;
  if (aide) {
    if (!aide.dataset.texte) aide.dataset.texte = aide.textContent;
    const om = [numero && "montant pré-rempli", qr && "QR code"].filter(Boolean).join(" ou ");
    aide.textContent = (om ? `Orange Money : ${om}. ` : "") + aide.dataset.texte.replace(/^Orange Money[^.]*\.\s*/, "");
  }
}

function ouvrirModaleOrangeMoney() {
  const el = (tag, classe, texte) => { const e = document.createElement(tag); if (classe) e.className = classe; if (texte) e.textContent = texte; return e; };
  const groupes = groupesOrangeMoney();
  document.getElementById("omBlocs").replaceChildren(...groupes.map(g => {
    const bloc = el("section", "om-bloc");
    bloc.append(el("h3", "", g.nom));
    if (!g.numero && !g.qr) {
      bloc.append(el("p", "qr-help", "N'accepte pas encore Orange Money : ne la payez pas ici."));
      return bloc;
    }
    const montant = el("p", "qr-amount", "Montant à payer : ");
    montant.append(el("strong", "", `${g.montant} FCFA`));
    bloc.append(montant);
    if (g.numero) {
      const a = el("a", "om-appel"); a.href = lienUssd(g);
      const i = el("i", "fa-solid fa-phone"); i.setAttribute("aria-hidden", "true");
      a.append(i, " Payer depuis ce téléphone");
      bloc.append(a);
    }
    if (g.qr) {
      const img = el("img", "qr-image"); img.src = g.qr; img.alt = `QR code Orange Money de ${g.nom}`;
      const lien = el("a", "om-lien", "Ouvrir le QR code pour l'enregistrer"); lien.href = g.qr; lien.target = "_blank"; lien.rel = "noopener";
      bloc.append(img, el("p", "qr-help", "Scannez ce QR code avec l'application Orange Money, puis saisissez le montant exact."), lien);
    }
    return bloc;
  }));
  document.getElementById("qrModal").classList.add("active");
}

function handleOrangeMoneyPayment() {
  if (!boutiqueOuverteOuAlerte()) return;
  if (calculerTotal() <= 0) {
    showToast("Votre panier est vide", "error");
    return;
  }
  const groupes = groupesOrangeMoney();
  if (groupes.length !== 1 || !groupes[0].numero) { ouvrirModaleOrangeMoney(); return; }
  showToast(`Orange Money : ${groupes[0].montant} FCFA à ${groupes[0].nom} (livraison incluse)`);
  window.location.href = lienUssd(groupes[0]);
}

// === PAIEMENT WAVE : le client paie chaque boutique directement, puis donne la référence ===
let paiementDeclare = null;   // { mode: "wave", ref, refs: { boutique_id: référence }, montant, cle }
let champsWave = [];

// Un paiement par boutique : le même découpage que la commande (la livraison est portée par la première boutique).
function groupesPaiementWave() {
  if (!marketplaceDisponible()) {
    return [{ boutique_id: "", nom: "", montant: calculerTotal() + deliveryFee, lien: SNMPaiementWave.lienSur(WAVE_PAYMENT_LINK) }];
  }
  const montants = new Map();
  panier.forEach(p => montants.set(p.boutique_id, (montants.get(p.boutique_id) || 0) + p.price * p.quantity));
  return [...montants.entries()].map(([id, montant], i) => {
    const bq = boutiqueParId(id);
    return { boutique_id: id, nom: bq ? bq.nom_public : "Boutique", montant: montant + (i === 0 ? deliveryFee : 0), lien: SNMPaiementWave.lienSur(bq && bq.wave_link) };
  });
}
const cleGroupesWave = groupes => groupes.map(g => `${g.boutique_id}:${g.montant}`).join("|");

function handleWavePayment() {
  if (!boutiqueOuverteOuAlerte()) return;
  if (calculerTotal() <= 0) {
    showToast("Votre panier est vide", "error");
    return;
  }
  if (!groupesPaiementWave().some(g => g.lien)) {
    showToast("Cette boutique n'accepte pas encore Wave. Validez votre commande : elle vous dira comment payer.", "warning");
    return;
  }
  ouvrirModaleWave();
}

function ouvrirModaleWave() {
  const groupes = groupesPaiementWave(), cle = cleGroupesWave(groupes);
  const deja = paiementDeclare && paiementDeclare.cle === cle ? paiementDeclare.refs : {};
  champsWave = [];
  const blocs = groupes.map((g, i) => {
    if (!g.lien) {
      const info = document.createElement("p");
      info.className = "pw-bloc";
      info.textContent = `${g.nom} n'accepte pas encore Wave : ne la payez pas ici, elle vous contactera.`;
      return info;
    }
    const f = SNMPaiementWave.blocPayer({ boutique: g.nom, montant: g.montant, lien: g.lien, valeur: deja[g.boutique_id], suffixe: i });
    champsWave.push({ ...f, groupe: g });
    return f.bloc;
  });
  document.getElementById("waveBlocs").replaceChildren(...blocs);
  document.getElementById("waveAide").replaceChildren(SNMPaiementWave.aide());
  const modal = document.getElementById("waveModal");
  modal.dataset.cle = cle;
  modal.dataset.total = String(calculerTotal() + deliveryFee);
  modal.classList.add("active");
}

function fermerModaleWave() {
  document.getElementById("waveModal").classList.remove("active");
}

function confirmerPaiementWave() {
  const modal = document.getElementById("waveModal"), refs = {}, vues = new Set();
  let erreur = null;
  champsWave.forEach(({ champ, erreur: zone, groupe }) => {
    zone.textContent = "";
    if (!champ.value.trim()) return;
    const ref = SNMPaiementWave.normaliser(champ.value);
    if (!ref) zone.textContent = "Référence invalide : 8 à 30 lettres et chiffres, comme dans le reçu Wave.";
    else if (vues.has(ref)) zone.textContent = "Chaque boutique est payée à part : cette référence est déjà saisie.";
    else { vues.add(ref); refs[groupe.boutique_id] = ref; return; }
    erreur = erreur || champ;
  });
  if (!erreur && !vues.size) {
    erreur = champsWave[0].champ;
    champsWave[0].erreur.textContent = "Saisissez la référence de votre paiement Wave.";
  }
  if (erreur) { erreur.focus(); return; }
  paiementDeclare = { mode: "wave", ref: [...vues].join(", "), refs, montant: Number(modal.dataset.total), cle: modal.dataset.cle };
  fermerModaleWave();
  showToast(vues.size < champsWave.length
    ? "Référence enregistrée. Vous pourrez déclarer l'autre paiement depuis le suivi. Validez maintenant votre commande."
    : "Référence enregistrée. Validez maintenant votre commande.", "success");
}

// === INITIALISATION ===
document.addEventListener("DOMContentLoaded", () => {
  console.log("SN MARKET initialisé");

  if (!boutiqueSlugDemandee) {
    try { boutiqueSlugDemandee = localStorage.getItem(SHOP_STORAGE_KEY) || ""; } catch (e) { /* ignoré */ }
  }
  if (!boutiqueSlugDemandee) {
    location.replace("index.html");
    return;
  }
  try {
    const url = new URL(location.href);
    if (url.searchParams.get("b") !== boutiqueSlugDemandee) {
      url.searchParams.set("b", boutiqueSlugDemandee);
      history.replaceState(null, "", url);
    }
  } catch (e) { /* ignoré */ }

  sessionClient = lireSessionClient();
  updateAccountUI();
  preremplirClient();
  if (sessionClient) verifierSessionClient();

  const paymentHint = document.getElementById("paymentHint");
  if (paymentHint) {
    paymentHint.textContent = WAVE_PAYMENT_LINK
      ? "Orange Money : montant pré-rempli ou QR. Wave : payez le montant exact, puis donnez la référence."
      : "Orange Money : montant pré-rempli ou QR. Wave : lien bientôt disponible.";
  }
  
  // Lancer le message de bienvenue
  showWelcomeLoop();
  
  // Rendu initial
  rafraichirCatalogue();
  chargerCatalogue();
  synchroniserEnAttente();
  restoreCartFromStorage();
  enrichirPanier();
  window.addEventListener("snm:panier-change", () => {
    restoreCartFromStorage();
    enrichirPanier();
  });
  window.addEventListener("storage", (e) => {
    if (e.key === "panier") restoreCartFromStorage();
  });
  geolocateUser();
  fermerPanier();
  
  // Créer l'overlay pour le panier
  const overlay = document.createElement('div');
  overlay.className = 'cart-overlay';
  overlay.onclick = fermerPanier;
  document.body.appendChild(overlay);
  
  // Gestionnaire de recherche avec debounce
  let searchTimeout;
  const searchBar = document.getElementById("searchBar");
  if (searchBar) {
    searchBar.addEventListener("input", function () {
      clearTimeout(searchTimeout);
      searchTimeout = setTimeout(() => {
        termeRecherche = this.value.toLowerCase().trim();
        appliquerFiltres();
      }, 300);
    });
  }
  
  // Formulaire de pack libre
  const customPackForm = document.getElementById("customPackForm");
  if (customPackForm) {
    customPackForm.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!packLibreAutorise()) {
        fermerPackLibre();
        showToast("Le pack libre est réservé à la boutique Maison Casa", "error");
        return;
      }
      const inputs = document.querySelectorAll('#customPackItems input[type="number"]');
      let added = false;
      inputs.forEach(input => {
        const qty = parseInt(input.value);
        const name = input.dataset.name;
        const price = parseInt(input.dataset.price);
        if (qty > 0 && name && price) {
          addToCart(name, price, qty);
          added = true;
        }
      });
      if (added) {
        fermerPackLibre();
        showToast("Pack personnalisé ajouté au panier !");
      } else {
        showToast("Veuillez choisir au moins un produit", "error");
      }
    });
  }
  
  // Si le client modifie l'adresse, on ne la remplace plus automatiquement
  const addressField = document.getElementById("clientAddress");
  if (addressField) {
    addressField.addEventListener("input", () => { addressField.dataset.auto = "0"; });
  }
  const deliveryDateField = document.getElementById("deliveryDate");
  if (deliveryDateField) {
    deliveryDateField.addEventListener("change", appliquerPlageLivraison);
  }

  // Formulaire de commande
  const orderForm = document.getElementById("orderForm");
  if (orderForm) {
    orderForm.addEventListener("submit", handleOrderSubmit);
  }

  // Compte client
  const accountBtn = document.getElementById("accountBtn");
  if (accountBtn) accountBtn.addEventListener("click", () => ouvrirCompte("connexion"));
  const authForm = document.getElementById("authForm");
  if (authForm) authForm.addEventListener("submit", soumettreAuth);
  const authTabConnexion = document.getElementById("authTabConnexion");
  if (authTabConnexion) authTabConnexion.addEventListener("click", () => setModeAuth("connexion"));
  const authTabInscription = document.getElementById("authTabInscription");
  if (authTabInscription) authTabInscription.addEventListener("click", () => setModeAuth("inscription"));
  const accountClose = document.getElementById("accountClose");
  if (accountClose) accountClose.addEventListener("click", fermerCompte);
  const accountCloseBottom = document.getElementById("accountCloseBottom");
  if (accountCloseBottom) accountCloseBottom.addEventListener("click", fermerCompte);
  const accountLogout = document.getElementById("accountLogout");
  if (accountLogout) accountLogout.addEventListener("click", () => { deconnecterClient(); fermerCompte(); });

  const accountOrdersRefresh = document.getElementById("accountOrdersRefresh");
  if (accountOrdersRefresh) accountOrdersRefresh.addEventListener("click", () => chargerEspaceClient(true));
  const accountOrders = document.getElementById("accountOrders");
  if (accountOrders) {
    accountOrders.addEventListener("click", (e) => { gererClicAvisClient(e); });
    accountOrders.addEventListener("input", (e) => {
      const champ = e.target instanceof Element ? e.target.closest("[data-rate-text]") : null;
      if (!champ) return;
      const compteur = champ.closest("[data-rate-box]")?.querySelector("[data-rate-count]");
      if (compteur) compteur.textContent = `${champ.value.length}/500`;
    });
  }

  const accountAddressAdd = document.getElementById("accountAddressAdd");
  if (accountAddressAdd) accountAddressAdd.addEventListener("click", () => {
    const form = document.getElementById("accountAddressForm");
    if (!form) return;
    form.hidden = !form.hidden;
    if (!form.hidden) document.getElementById("addressText")?.focus();
  });
  const accountAddressCancel = document.getElementById("accountAddressCancel");
  if (accountAddressCancel) accountAddressCancel.addEventListener("click", () => {
    const form = document.getElementById("accountAddressForm");
    if (form) { form.reset(); form.hidden = true; }
    afficherMessageAdresse("");
  });
  const accountAddressForm = document.getElementById("accountAddressForm");
  if (accountAddressForm) accountAddressForm.addEventListener("submit", enregistrerAdresseClient);
  const accountAddresses = document.getElementById("accountAddresses");
  if (accountAddresses) accountAddresses.addEventListener("click", (e) => {
    const use = e.target.closest("[data-address-use]");
    if (use) {
      const adresse = adressesClient.find(a => a.id === use.dataset.addressUse);
      const champ = document.getElementById("clientAddress");
      if (adresse && champ) {
        champ.value = [adresse.adresse, adresse.ville, adresse.instructions].filter(Boolean).join(" · ");
        champ.dataset.auto = "0";
        fermerCompte();
        champ.focus();
        champ.scrollIntoView({ behavior: "smooth", block: "center" });
        showToast("Adresse ajoutée au formulaire", "info");
      }
      return;
    }
    const del = e.target.closest("[data-address-delete]");
    if (del) supprimerAdresseClient(del.dataset.addressDelete);
  });
  
  // Bouton Orange Money
  const omBtn = document.getElementById("orangeMoneyBtn");
  if (omBtn) {
    omBtn.addEventListener("click", handleOrangeMoneyPayment);
  }
  
  // Bouton Wave
  const waveBtn = document.getElementById("waveBtn");
  if (waveBtn) {
    waveBtn.addEventListener("click", handleWavePayment);
  }
  
  const bind = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener("click", fn); };
  bind("waveConfirm", confirmerPaiementWave);
  bind("waveClose", fermerModaleWave);

  // Cartes produit : favori, ou ouverture de la fiche (hors bouton d'ajout)
  const menuProduits = document.getElementById("menu");
  if (menuProduits) {
    menuProduits.addEventListener("click", (e) => {
      const fav = e.target.closest("button[data-fav]");
      if (fav) { toggleFavorite(fav.dataset.fav); return; }
      if (e.target.closest("button")) return;
      const carte = e.target.closest(".carte-produit");
      if (carte && carte.dataset.produit) ouvrirFicheProduit(carte.dataset.produit);
    });
  }

  // Boutons générés dynamiquement (ajout au panier, détail d'un pack)
  document.addEventListener("click", (e) => {
    const add = e.target.closest("button[data-add]");
    if (add) {
      const nom = add.dataset.add;
      const item = produits.find(p => p.name === nom) || packs.find(p => p.name === nom);
      if (item && aVariantes(item)) ouvrirFicheProduit(item.name);
      else if (item) addToCart(item.name, item.price, 1, item.img, e);
      return;
    }
    const pk = e.target.closest("button[data-pack]");
    if (pk) { openPackModal(pk.dataset.pack); return; }
    const addClose = e.target.closest("button[data-add-close]");
    if (addClose) {
      const pack = packs.find(p => p.name === addClose.dataset.addClose);
      if (pack) addToCart(pack.name, pack.price);
      closePackModal();
    }
  });

  // Fermer les modales en cliquant à l'extérieur
  window.addEventListener('click', (e) => {
    if (e.target.classList.contains('modal')) {
      e.target.classList.remove('active');
    }
  });
  
  // Fermer avec la touche Échap
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal.active').forEach(modal => {
        modal.classList.remove('active');
      });
      fermerPanier();
    }
  });
  
  // Observer les changements de classe du panier pour l'overlay
  const cart = document.getElementById('cart');
  if (cart) {
    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        if (mutation.target.id === 'cart') {
          const overlay = document.querySelector('.cart-overlay');
          if (overlay) {
            overlay.classList.toggle('active', mutation.target.classList.contains('open'));
          }
        }
      });
    });
    
    observer.observe(cart, { attributes: true, attributeFilter: ['class'] });
  }
});
