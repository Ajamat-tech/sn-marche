// Page d'accueil SN Market : liste des boutiques actives, recherche et filtre par catégorie.
// Autonome : ne dépend pas de main.js. Une boutique s'ouvre sur boutique.html?b=<slug>.
(function () {
  "use strict";
  var CFG = window.APP_CONFIG || {};
  var API_URL = CFG.API_URL || "";
  var API_ON = Boolean(API_URL) && API_URL.indexOf("TON-PROJECT-REF") === -1;
  var WHATSAPP = CFG.WHATSAPP_NUMBER || "221762063629";
  var PAGE_BOUTIQUE = "boutique.html";
  var LOGO_OK = /^(https:\/\/[^\s<>"']+|[A-Za-z0-9_.\/-]+\.(png|webp|jpe?g|svg))$/;
  var CATEGORIES = {
    mode: "Mode", tech: "Téléphones et tech", electromenager: "Électroménager",
    beaute: "Beauté", alimentation: "Alimentation"
  };
  // Boutique d'origine, utilisée seulement sans serveur (mode local).
  var DEFAUT = [{ id: "maison-casa", nom: "Maison Casa", logo: "images/boutiques/maison-casa.webp", quartier: "Dakar",
    description: "Vos courses du marché livrées à Dakar.", categorie: "alimentation", ouvert_maintenant: true }];

  var liste = [], categorie = "", terme = "";
  var grille = document.getElementById("shopGrid");
  var etat = document.getElementById("shopState");
  var reset = document.getElementById("resetFiltres");
  var champ = document.getElementById("rechercheBoutiques");

  function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function icone(cls) { var i = document.createElement("i"); i.className = cls; i.setAttribute("aria-hidden", "true"); return i; }
  function cats(b) { var c = b.categories || b.categorie || []; return (Array.isArray(c) ? c : [c]).filter(Boolean); }

  function carte(b) {
    var a = el("a", "shop rev" + (b.ouvert_maintenant ? "" : " ferme"));
    a.href = PAGE_BOUTIQUE + "?b=" + encodeURIComponent(b.id);
    var tete = el("div", "shop-tete");
    if (typeof b.logo === "string" && LOGO_OK.test(b.logo)) {
      var img = el("img", "shop-logo"); img.src = b.logo; img.alt = ""; img.loading = "lazy"; tete.appendChild(img);
    } else {
      var ph = el("span", "shop-ph"); ph.appendChild(icone("fa-solid fa-store")); tete.appendChild(ph);
    }
    var bloc = el("div");
    bloc.appendChild(el("h3", "shop-nom", b.nom));
    var lieu = [];
    var c = cats(b).map(function (k) { return CATEGORIES[k]; }).filter(Boolean);
    if (c.length) lieu.push(c.join(", "));
    if (b.quartier) lieu.push(b.quartier);
    if (lieu.length) bloc.appendChild(el("span", "shop-lieu", lieu.join(" - ")));
    tete.appendChild(bloc);
    a.appendChild(tete);
    if (b.description) a.appendChild(el("p", "shop-desc", b.description));
    var pied = el("div", "shop-pied");
    var badge = el("span", "badge" + (b.ouvert_maintenant ? "" : " ferme"));
    badge.appendChild(icone("fa-solid fa-circle"));
    badge.appendChild(document.createTextNode(b.ouvert_maintenant
      ? (b.debut && b.fin ? "Ouvert " + b.debut + " - " + b.fin : "Ouvert")
      : "Fermé pour le moment"));
    pied.appendChild(badge);
    var go = el("span", "shop-go", "Visiter "); go.appendChild(icone("fa-solid fa-arrow-right"));
    pied.appendChild(go);
    a.appendChild(pied);
    return a;
  }

  function afficher() {
    var t = norm(terme);
    var vues = liste.filter(function (b) {
      if (categorie && cats(b).indexOf(categorie) === -1) return false;
      if (!t) return true;
      return norm([b.nom, b.quartier, b.description].concat(cats(b).map(function (k) { return CATEGORIES[k]; })).join(" ")).indexOf(t) !== -1;
    });
    grille.textContent = "";
    vues.forEach(function (b, i) { var c = carte(b); c.style.setProperty("--i", i % 6); grille.appendChild(c); });
    reveler(grille.querySelectorAll(".rev"));
    if (!liste.length) etat.textContent = "Aucune boutique n'est disponible pour le moment. Revenez bientôt.";
    else if (!vues.length) etat.textContent = categorie && !t
      ? "Aucune boutique dans cette catégorie pour le moment."
      : "Aucune boutique ne correspond à votre recherche.";
    else etat.textContent = "";
    reset.classList.toggle("hidden", !categorie && !t);
  }

  function choisirCategorie(c, force) {
    categorie = (categorie === c && !force) ? "" : c;
    Array.prototype.forEach.call(document.querySelectorAll(".cat"), function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-cat") === categorie ? "true" : "false");
    });
    afficher();
    document.getElementById("boutiques").scrollIntoView({ block: "start" });
  }


  // ===== Animations et interactions =====
  var REDUIT = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var IMAGE_OK = /^(https:\/\/[^\s<>"']+|images\/[A-Za-z0-9_.\/-]+\.(png|webp|jpe?g|svg))$/i;
  function listePhotos(l, action) {
    return (Array.isArray(l) ? l : []).filter(function (p) { return p && IMAGE_OK.test(String(p.url || p.src || "")); })
      .map(function (p) { return { src: String(p.url || p.src), alt: String(p.alt || ""), action: action ? String(p.action || "boutiques") : "" }; });
  }
  var BANNIERES_DEFAUT = listePhotos(window.SNM_BANNIERES), PORTRAITS_DEFAUT = listePhotos(window.SNM_PORTRAITS);
  var AFFICHES_DEFAUT = listePhotos(window.SNM_AFFICHES, true), AFFICHES = AFFICHES_DEFAUT.slice();
  var affichesLiees = false;
  var mq = window.matchMedia ? window.matchMedia("(max-width: 700px)") : { matches: false };
  function jeuBannieres() { var l = mq.matches ? window.SNM_PORTRAITS : window.SNM_BANNIERES; return (l || []).filter(function (p) { return p && p.src; }); }
  var MOTS = window.SNM_MOTS || [];

  function melanger(t) { var a = t.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var x = a[i]; a[i] = a[j]; a[j] = x; } return a; }

  // Révélation au défilement
  var obs = null;
  if ("IntersectionObserver" in window && !REDUIT) {
    obs = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("vu"); obs.unobserve(e.target); } });
    }, { threshold: 0.12 });
  }
  function reveler(nodes) {
    Array.prototype.forEach.call(nodes, function (n) { if (obs) obs.observe(n); else n.classList.add("vu"); });
  }

  // Salutation selon l'heure, avec le prénom si le client est connecté
  function salutation() {
    var h = new Date().getHours();
    var base = h < 5 ? "Bonsoir" : h < 12 ? "Bonjour" : h < 18 ? "Bon après-midi" : "Bonsoir";
    var nom = "";
    try { var s = window.MC && window.MC.session(); nom = s && s.client && s.client.nom ? s.client.nom.split(/\s+/)[0] : ""; } catch (e) { /* ignoré */ }
    document.getElementById("salut").textContent = base + (nom ? ", " + nom : "") + " !";
  }

  // Messages de bienvenue aléatoires
  var ordreMots = [], iMot = 0, minuteurMots = null;
  function motsAleatoires() {
    var zone = document.getElementById("motAlea");
    if (!zone || !MOTS.length) return;
    ordreMots = melanger(MOTS); iMot = 0;
    zone.textContent = ordreMots[0];
    if (REDUIT || minuteurMots) return;
    minuteurMots = setInterval(function () {
      if (document.hidden || ordreMots.length < 2) return;
      zone.classList.add("sortie");
      setTimeout(function () { iMot = (iMot + 1) % ordreMots.length; zone.textContent = ordreMots[iMot]; zone.classList.remove("sortie"); }, 450);
    }, 6000);
  }

  // Diaporama de bannières dans un ordre aléatoire (paysage sur ordinateur, portrait sur téléphone)
  var minuteur = null, pause = false;
  function diaporama() {
    var zone = document.getElementById("slides"), ctl = document.getElementById("slideCtl"), dots = document.getElementById("dots");
    if (!zone) return;
    clearInterval(minuteur); zone.textContent = ""; dots.textContent = "";
    var ph = melanger(jeuBannieres()), cur = 0;
    if (!ph.length) return;
    var slides = ph.map(function (p, i) {
      var d = el("div", "slide" + (i === 0 ? " on" : ""));
      var img = el("img"); img.src = p.src; img.alt = p.alt || ""; if (i > 0) img.loading = "lazy"; else img.fetchPriority = "high";
      d.appendChild(img); zone.appendChild(d); return d;
    });
    ctl.hidden = ph.length < 2;
    if (ph.length < 2) return;
    var pts = ph.map(function (p, i) {
      var b = el("button", "dot" + (i === 0 ? " on" : "")); b.type = "button"; b.setAttribute("aria-label", "Bannière " + (i + 1));
      b.addEventListener("click", function () { aller(i); relancer(); }); dots.appendChild(b); return b;
    });
    function aller(i) { slides[cur].classList.remove("on"); pts[cur].classList.remove("on"); cur = i; slides[cur].classList.add("on"); pts[cur].classList.add("on"); }
    function relancer() { clearInterval(minuteur); if (!pause && !REDUIT) minuteur = setInterval(function () { if (!document.hidden) aller((cur + 1) % slides.length); }, 6000); }
    relancer();
  }
  function pauseBouton() {
    var bp = document.getElementById("slidePause"); if (!bp) return;
    bp.addEventListener("click", function () {
      pause = !pause;
      bp.setAttribute("aria-label", pause ? "Reprendre le diaporama" : "Mettre le diaporama en pause");
      bp.firstChild.className = pause ? "fa-solid fa-play" : "fa-solid fa-pause";
      if (pause) clearInterval(minuteur); else diaporama();
    });
  }

  // Affiches "À la une" : ordre aléatoire, chaque affiche mène quelque part
  function affiches() {
    var sec = document.getElementById("uneSection"), zone = document.getElementById("une");
    if (!sec || !AFFICHES.length) { if (sec) sec.classList.add("hidden"); return; }
    sec.classList.remove("hidden"); zone.textContent = "";
    melanger(AFFICHES).forEach(function (p, i) {
      var a = el("a", "affiche rev"); a.style.setProperty("--i", i % 6);
      var act = p.action || "boutiques";
      if (act === "vendre") a.href = document.getElementById("vendreBtn").href;
      else if (act.indexOf("shop:") === 0) a.href = PAGE_BOUTIQUE + "?b=" + encodeURIComponent(act.slice(5));
      else { a.href = "#boutiques"; if (act.indexOf("cat:") === 0) a.addEventListener("click", function (e) { e.preventDefault(); choisirCategorie(act.slice(4), true); }); }
      var img = el("img"); img.src = p.src; img.alt = p.alt || ""; img.loading = "lazy"; a.appendChild(img); zone.appendChild(a);
    });
    reveler(zone.querySelectorAll(".rev"));
    if (!affichesLiees) {
      affichesLiees = true;
      function defiler(s) { zone.scrollBy({ left: s * Math.max(260, zone.clientWidth * .8), behavior: REDUIT ? "auto" : "smooth" }); }
      document.getElementById("uneG").addEventListener("click", function () { defiler(-1); });
      document.getElementById("uneD").addEventListener("click", function () { defiler(1); });
    }
  }

  function appliquerVisuels(v) {
    if (!v) return;
    var b = listePhotos(v.bannieres), p = listePhotos(v.portraits), a = listePhotos(v.affiches, true);
    var cibleB = b.length ? b : BANNIERES_DEFAUT, cibleP = p.length ? p : PORTRAITS_DEFAUT, cibleA = a.length ? a : AFFICHES_DEFAUT;
    var change = JSON.stringify(window.SNM_BANNIERES || []) !== JSON.stringify(cibleB)
      || JSON.stringify(window.SNM_PORTRAITS || []) !== JSON.stringify(cibleP)
      || JSON.stringify(AFFICHES) !== JSON.stringify(cibleA);
    if (!change) return;
    window.SNM_BANNIERES = cibleB; window.SNM_PORTRAITS = cibleP; AFFICHES = cibleA.slice();
    diaporama(); affiches();
  }

  // Bandeau défilant
  function bandeau(liste) {
    var piste = document.getElementById("piste"); if (!piste) return;
    var mots = liste && liste.length ? liste : ["Mode", "Téléphones", "Électroménager", "Beauté", "Alimentation", "Livraison au Sénégal", "Wave", "Orange Money"];
    piste.textContent = "";
    for (var k = 0; k < 2; k++) mots.forEach(function (m) { var s = el("span", null, m); s.appendChild(icone("fa-solid fa-circle")); piste.appendChild(s); });
  }

  // Légère inclinaison des catégories (souris uniquement)
  function inclinaison() {
    if (REDUIT || !window.matchMedia("(hover: hover)").matches) return;
    Array.prototype.forEach.call(document.querySelectorAll(".cat"), function (c) {
      c.addEventListener("pointermove", function (e) {
        var r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
        c.classList.add("tilt"); c.style.transform = "perspective(500px) rotateX(" + (-y * 10).toFixed(1) + "deg) rotateY(" + (x * 10).toFixed(1) + "deg) translateY(-2px)";
      });
      c.addEventListener("pointerleave", function () { c.style.transform = ""; });
    });
  }

  // Surprends-moi : la sélection saute de carte en carte puis ouvre une boutique au hasard
  function surprise() {
    var bt = document.getElementById("surprise");
    bt.addEventListener("click", function () {
      var cartes = Array.prototype.slice.call(grille.querySelectorAll(".shop"));
      var ouvertes = cartes.filter(function (c) { return !c.classList.contains("ferme"); });
      var pool = ouvertes.length ? ouvertes : cartes;
      if (!pool.length) { document.getElementById("boutiques").scrollIntoView({ block: "start" }); return; }
      var gagnante = pool[Math.floor(Math.random() * pool.length)];
      if (REDUIT || cartes.length < 2) { location.href = gagnante.href; return; }
      document.getElementById("boutiques").scrollIntoView({ block: "center" });
      var n = 0, total = 10 + Math.floor(Math.random() * 4);
      var tour = setInterval(function () {
        cartes.forEach(function (c) { c.classList.remove("choix"); });
        var c = n >= total ? gagnante : cartes[n % cartes.length];
        c.classList.add("choix"); n++;
        if (n > total) { clearInterval(tour); setTimeout(function () { location.href = gagnante.href; }, 700); }
      }, 140);
    });
  }

  // ===== Vitrine des produits partenaires =====
  function fcfa(n) { return new Intl.NumberFormat("fr-FR").format(n) + " FCFA"; }
  function imageVitrine(src) {
    return typeof src === "string" && /^(https:\/\/[^\s<>"']+|[A-Za-z0-9_.\/-]+\.(png|webp|jpe?g|svg))$/i.test(src) && !/placeholder/i.test(src);
  }
  var vitrineMinuteur = null, vitrinePause = false, vitrineIndex = 0, vitrineCartes = [];
  function afficherVitrine(produits, boutiques) {
    var sec = document.getElementById("vitrineSection"), rail = document.getElementById("vitrine");
    if (!sec || !rail) return;
    var parBoutique = {};
    (boutiques || []).forEach(function (b) { if (b && b.id) parBoutique[String(b.id)] = b; });
    var vus = {};
    var choix = [];
    (produits || []).forEach(function (p) {
      if (!p || p.kind === "pack" || p.disponible === false) return;
      var offres = (Array.isArray(p.offres) ? p.offres : []).filter(function (o) { return o && o.est_disponible !== false; });
      offres.sort(function (a, b) { return (b.mis_en_avant === true) - (a.mis_en_avant === true); });
      var o = offres[0] || p;
      var bq = parBoutique[String(p.boutique_id || o.boutique_id || "")];
      if (!bq || !bq.slug || !imageVitrine(p.img)) return;
      var cle = String(bq.id) + "|" + norm(p.name);
      if (vus[cle]) return;
      vus[cle] = true;
      var prix = Number(o.prix ?? o.prix_xof ?? p.price);
      var promo = Number(o.prix_promotionnel_xof ?? 0);
      var variantes = Array.isArray(p.variantes) ? p.variantes.filter(function (v) { return v && v.epuise !== true && Number(v.prix) > 0; }) : [];
      var aPartir = false;
      if (variantes.length) {
        var mini = Math.min.apply(null, variantes.map(function (v) { return Number(v.prix); }));
        if (Number.isFinite(mini) && mini > 0) { prix = mini; promo = 0; aPartir = true; }
      }
      if (!Number.isFinite(prix) || prix <= 0) return;
      choix.push({ produit: p, boutique: bq, offre: o, prix: prix, promo: promo > 0 && promo < prix ? promo : 0, aPartir: aPartir });
    });
    choix = choix.slice(0, 6);
    if (!choix.length) { sec.classList.add("hidden"); return; }
    rail.textContent = "";
    vitrineCartes = choix.map(function (x) {
      var a = el("a", "vitrine-carte");
      a.href = PAGE_BOUTIQUE + "?b=" + encodeURIComponent(x.boutique.slug) + "&produit=" + encodeURIComponent(x.produit.id);
      a.className += " vitrine-lien";
      a.setAttribute("aria-label", "Voir " + x.produit.name + " chez " + x.boutique.nom_public);
      var img = el("img", "vitrine-photo"); img.src = x.produit.img; img.alt = x.produit.name; img.loading = "lazy"; img.decoding = "async"; a.appendChild(img);
      var corps = el("div", "vitrine-corps");
      var marque = el("div", "vitrine-marque");
      if (imageVitrine(x.boutique.logo_path)) {
        var logo = el("img"); logo.src = x.boutique.logo_path; logo.alt = ""; logo.loading = "lazy"; marque.appendChild(logo);
      } else marque.appendChild(icone("fa-solid fa-store"));
      marque.appendChild(document.createTextNode(x.boutique.nom_public));
      corps.appendChild(marque);
      corps.appendChild(el("h3", "vitrine-nom", x.produit.name));
      if (x.offre.mis_en_avant === true) corps.appendChild(el("span", "vitrine-badge", "Coup de cœur"));
      else if (x.promo) corps.appendChild(el("span", "vitrine-badge", "Promo"));
      var prix = el("p", "vitrine-prix");
      if (x.aPartir) prix.appendChild(el("small", null, "À partir de"));
      prix.appendChild(document.createTextNode(fcfa(x.promo || x.prix)));
      if (x.promo) { var old = el("s"); old.textContent = fcfa(x.prix); prix.appendChild(old); }
      corps.appendChild(prix);
      var voir = el("span", "vitrine-voir", "Voir le produit "); voir.appendChild(icone("fa-solid fa-arrow-right")); corps.appendChild(voir);
      a.appendChild(corps);
      rail.appendChild(a);
      return a;
    });
    sec.classList.remove("hidden");
    var ctl = document.getElementById("vitrineCtl"), dots = document.getElementById("vitrineDots");
    var pause = document.getElementById("vitrinePause");
    if (dots) dots.textContent = "";
    if (vitrineCartes.length < 2) { if (ctl) ctl.hidden = true; return; }
    if (ctl) ctl.hidden = false;
    if (pause) pause.hidden = REDUIT;
    vitrineCartes.forEach(function (a, i) {
      var b = el("button"); b.type = "button"; b.setAttribute("aria-label", "Produit " + (i + 1)); b.className = i === 0 ? "on" : "";
      b.addEventListener("click", function () { allerVitrine(i, "smooth"); });
      if (dots) dots.appendChild(b);
    });
    function marquerVitrine(i) { vitrineIndex = i; if (dots) Array.prototype.forEach.call(dots.children, function (d, k) { d.className = k === i ? "on" : ""; }); }
    function allerVitrine(i, comportement) {
      i = Math.max(0, Math.min(vitrineCartes.length - 1, i));
      var c = vitrineCartes[i];
      rail.scrollTo({ left: c.offsetLeft - rail.offsetLeft, behavior: comportement || "auto" });
      marquerVitrine(i);
    }
    function relancerVitrine() {
      clearInterval(vitrineMinuteur); vitrineMinuteur = null;
      if (REDUIT || vitrinePause || vitrineCartes.length < 2) return;
      vitrineMinuteur = setInterval(function () {
        if (!document.hidden) allerVitrine((vitrineIndex + 1) % vitrineCartes.length, "smooth");
      }, 6000);
    }
    rail.addEventListener("scroll", function () {
      var pos = rail.scrollLeft + rail.clientWidth * .35, meilleur = 0, ecart = Infinity;
      vitrineCartes.forEach(function (c, i) { var d = Math.abs(c.offsetLeft - rail.offsetLeft - rail.scrollLeft); if (d < ecart) { ecart = d; meilleur = i; } });
      if (meilleur !== vitrineIndex) marquerVitrine(meilleur);
    }, { passive: true });
    var survol = false;
    rail.addEventListener("pointerenter", function () { survol = true; clearInterval(vitrineMinuteur); vitrineMinuteur = null; });
    rail.addEventListener("pointerleave", function () { survol = false; relancerVitrine(); });
    rail.addEventListener("focusin", function () { clearInterval(vitrineMinuteur); vitrineMinuteur = null; });
    rail.addEventListener("focusout", function () { relancerVitrine(); });
    if (pause) pause.addEventListener("click", function () {
      vitrinePause = !vitrinePause;
      pause.setAttribute("aria-label", vitrinePause ? "Reprendre la vitrine" : "Mettre la vitrine en pause");
      pause.firstChild.className = vitrinePause ? "fa-solid fa-play" : "fa-solid fa-pause";
      if (vitrinePause) clearInterval(vitrineMinuteur); else relancerVitrine();
    });
    relancerVitrine();
  }

  async function charger() {
    if (!API_ON) { liste = DEFAUT; return afficher(); }
    try {
      var ctrl = new AbortController(), t = setTimeout(function () { ctrl.abort(); }, 8000);
      var r = await fetch(API_URL + "/catalogue", { signal: ctrl.signal });
      clearTimeout(t);
      if (!r.ok) throw new Error(r.status);
      var data = await r.json();
      if (!window.SNM_HOME_V2) afficherVitrine(data.produits, data.boutiques);
      liste = (Array.isArray(data.boutiques) ? data.boutiques : [])
        .filter(function (b) { return b && b.statut === "active"; })
        .map(function (b) {
          return {
            id: b.slug || b.id,
            nom: b.nom_public || b.nom || "Boutique",
            logo: b.logo_path || b.logo || "",
            quartier: b.quartier || "",
            description: b.description || "",
            categories: b.categories || b.categorie || [],
            ouvert_maintenant: b.ouvert_maintenant !== false,
            debut: b.horaire_debut || b.debut || "",
            fin: b.horaire_fin || b.fin || ""
          };
        });
      try { localStorage.setItem("boutiques_cache", JSON.stringify(liste)); } catch (e) { /* ignoré */ }
    } catch (e) {
      try { liste = JSON.parse(localStorage.getItem("boutiques_cache") || "null") || []; } catch (e2) { liste = []; }
      if (!liste.length) { etat.textContent = "Impossible de charger les boutiques. Vérifiez votre connexion."; return; }
    }
    afficher();
  }

  var zoneCats = document.getElementById("cats");
  if (zoneCats) zoneCats.addEventListener("click", function (e) {
    var b = e.target.closest(".cat"); if (b) choisirCategorie(b.getAttribute("data-cat"));
  });
  Array.prototype.forEach.call(document.querySelectorAll(".cat"), function (b) { b.setAttribute("aria-pressed", "false"); });
  champ.addEventListener("input", function () { terme = champ.value; afficher(); });
  document.getElementById("rechercheForm").addEventListener("submit", function (e) {
    e.preventDefault(); terme = champ.value; afficher();
    if (!window.SNM_HOME_V2) document.getElementById("boutiques").scrollIntoView({ block: "start" });
  });
  reset.addEventListener("click", function () {
    categorie = ""; terme = ""; champ.value = "";
    Array.prototype.forEach.call(document.querySelectorAll(".cat"), function (b) { b.setAttribute("aria-pressed", "false"); });
    afficher();
  });
  document.getElementById("vendreBtn").href = "https://wa.me/" + encodeURIComponent(WHATSAPP) +
    "?text=" + encodeURIComponent("Bonjour, je souhaite ouvrir ma boutique sur SN Market.");
  var vendre2 = document.getElementById("vendreBtn2");
  if (vendre2) vendre2.href = document.getElementById("vendreBtn").href;

  // ===== Contenu modifiable depuis l'administration (annonce, textes, catégories, contact) =====
  var IMAGES_CATEGORIES = {
    mode: "images/accueil/cat-mode.webp",
    tech: "images/accueil/cat-tech.webp",
    electromenager: "images/accueil/cat-electromenager.webp",
    beaute: "images/accueil/cat-beaute.webp",
    alimentation: "images/accueil/cat-alimentation.webp"
  };
  function lienSur(v) {
    if (!v) return false;
    if (/^https:\/\/[^\s<>"']+$/.test(v)) return true;
    return /^[A-Za-z0-9_.\/#?=&-]+$/.test(v) && v.indexOf("//") !== 0 && !/^[a-z]+:/i.test(v);
  }
  function majLienVendre() {
    var h = "https://wa.me/" + encodeURIComponent(WHATSAPP) + "?text=" + encodeURIComponent("Bonjour, je souhaite ouvrir ma boutique sur SN Market.");
    var a = document.getElementById("vendreBtn"), b = document.getElementById("vendreBtn2");
    if (a) a.href = h; if (b) b.href = h;
  }
  function appliquerContenu(c) {
    if (!c || typeof c !== "object") return;
    try {
      var an = document.getElementById("annonce");
      if (an) {
        var a = c.annonce;
        if (a && a.actif && a.texte) {
          document.getElementById("annonceTexte").textContent = a.texte;
          var al = document.getElementById("annonceLien");
          if (a.lien && lienSur(a.lien)) {
            al.href = a.lien; al.textContent = a.libelle_lien || "En savoir plus"; al.hidden = false;
            if (/^https:/.test(a.lien)) { al.target = "_blank"; al.rel = "noopener"; } else { al.removeAttribute("target"); al.removeAttribute("rel"); }
          } else al.hidden = true;
          an.hidden = false;
        } else an.hidden = true;
      }
      var ac = c.accueil;
      if (ac) {
        if (Array.isArray(ac.messages) && ac.messages.length) { MOTS = ac.messages.slice(); motsAleatoires(); }
        if (Array.isArray(ac.defilant) && ac.defilant.length) bandeau(ac.defilant);
        var g = document.getElementById("garanties");
        if (g && Array.isArray(ac.garanties) && ac.garanties.length) {
          g.textContent = "";
          ac.garanties.forEach(function (x) {
            var li = el("li", "rev vu"); li.appendChild(icone("fa-solid " + String(x.icone || "fa-circle-check")));
            var s = el("span"); s.appendChild(el("strong", null, x.titre || "")); s.appendChild(document.createTextNode(x.texte || ""));
            li.appendChild(s); g.appendChild(li);
          });
        }
        if (ac.vendre_titre) { var vt = document.getElementById("vendreTitle"); if (vt) vt.textContent = ac.vendre_titre; }
        if (ac.vendre_texte) { var vx = document.getElementById("vendreTexte"); if (vx) vx.textContent = ac.vendre_texte; }
      }
      appliquerVisuels(c.visuels);
      if (c.contact && /^\d{8,15}$/.test(c.contact.whatsapp_partenaires || "")) { WHATSAPP = c.contact.whatsapp_partenaires; majLienVendre(); }
      if (Array.isArray(c.categories) && c.categories.length) {
        c.categories.forEach(function (k) { CATEGORIES[k.code] = k.libelle; });
        var zone = document.getElementById("cats");
        if (zone) {
          zone.textContent = "";
          c.categories.filter(function (k) { return k.actif; }).forEach(function (k) {
            var src = k.image === undefined ? (IMAGES_CATEGORIES[k.code] || "") : k.image;
            var b = el("button", "cat rev vu" + (src ? "" : " sans-img")); b.type = "button"; b.setAttribute("data-cat", k.code);
            b.setAttribute("aria-pressed", k.code === categorie ? "true" : "false");
            if (src) {
              var im = el("img"); im.src = src; im.alt = ""; im.loading = "lazy"; im.width = 320; im.height = 240;
              im.onerror = function () { im.remove(); b.classList.add("sans-img"); };
              b.appendChild(im);
            }
            var lab = el("span", "cat-lab"); lab.appendChild(icone("fa-solid " + String(k.icone || "fa-tag"))); lab.appendChild(document.createTextNode(k.libelle));
            b.appendChild(lab); zone.appendChild(b);
          });
          inclinaison();
        }
        if (window.SNM_HOME_V2 && window.SNMCatalogue && Array.isArray(window.SNMCatalogue.CATEGORIES)) {
          var base = window.SNMCatalogue.CATEGORIES.map(function (h) { return Object.assign({}, h); });
          var parId = {};
          base.forEach(function (h) { parId[h.id] = h; });
          var utilises = {}, actives = [], masquees = [];
          var normCat = function (v) { return String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); };
          c.categories.forEach(function (k) {
            var h = parId[k.code] || null, id = k.code;
            if (!h) {
              var libelle = normCat(k.libelle);
              for (var i = 0; i < base.length; i++) {
                if (!utilises[base[i].id] && normCat(base[i].libelle) === libelle) { h = base[i]; id = h.id; break; }
              }
            }
            var src = k.image === undefined ? (IMAGES_CATEGORIES[k.code] || "") : k.image;
            var item = {
              id: id,
              libelle: k.libelle,
              court: (h && h.court) || k.libelle,
              icone: k.icone || (h && h.icone) || "fa-tag",
              image: src,
              description: (h && h.description) || ("Découvrez les produits de la catégorie " + k.libelle),
              sousCategories: (h && h.sousCategories) || []
            };
            utilises[id] = true;
            if (k.actif) actives.push(item);
            else masquees.push(Object.assign({}, item, { masquee: true }));
          });
          base.forEach(function (h) {
            if (!utilises[h.id]) masquees.push(Object.assign({}, h, { masquee: true }));
          });
          if (actives.length) {
            var finales = actives.concat(masquees);
            if (JSON.stringify(window.SNMCatalogue.CATEGORIES) !== JSON.stringify(finales)) {
              window.SNMCatalogue.CATEGORIES.splice.apply(window.SNMCatalogue.CATEGORIES, [0, window.SNMCatalogue.CATEGORIES.length].concat(finales));
              if (window.SNMHome && typeof window.SNMHome.rafraichir === "function") window.SNMHome.rafraichir();
            }
          }
        }
        if (liste.length) afficher();
      }
    } catch (e) { /* un contenu inattendu ne doit jamais casser la page */ }
  }
  function chargerContenu() {
    var cache = null;
    try { cache = JSON.parse(localStorage.getItem("snm_contenu") || "null"); } catch (e) { /* ignoré */ }
    if (cache) appliquerContenu(cache);
    if (!API_ON) return;
    var ctrl = new AbortController(), t = setTimeout(function () { ctrl.abort(); }, 6000);
    fetch(API_URL + "/contenu-site", { signal: ctrl.signal })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (c) { clearTimeout(t); try { localStorage.setItem("snm_contenu", JSON.stringify(c)); } catch (e) { /* ignoré */ } appliquerContenu(c); })
      .catch(function () { /* on garde le contenu déjà affiché */ });
  }

  salutation(); motsAleatoires(); diaporama(); pauseBouton(); affiches(); bandeau(); inclinaison(); surprise();
  if (mq.addEventListener) mq.addEventListener("change", diaporama);
  reveler(document.querySelectorAll(".rev"));
  window.addEventListener("storage", salutation);
  charger(); chargerContenu();
})();

/* ---- Switch client / partenaire ---- */
(function () {
  var tabs = [document.getElementById("tabClient"), document.getElementById("tabPartenaire")];
  var pans = [document.getElementById("panClient"), document.getElementById("panPartenaire")];
  if (!tabs[0] || !tabs[1]) return;
  function choisir(i, focus) {
    tabs.forEach(function (t, k) {
      t.classList.toggle("on", k === i); t.setAttribute("aria-selected", k === i ? "true" : "false"); t.tabIndex = k === i ? 0 : -1;
      pans[k].classList.toggle("hidden", k !== i);
    });
    if (focus) tabs[i].focus();
  }
  tabs.forEach(function (t, i) {
    t.addEventListener("click", function () { choisir(i); });
    t.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); choisir(1 - i, true); }
    });
  });
  function ouvrirPartenaire() { choisir(1); }
  if (location.hash === "#partenaire") ouvrirPartenaire();
  window.addEventListener("hashchange", function () {
    if (location.hash === "#partenaire") ouvrirPartenaire();
  });
})();
