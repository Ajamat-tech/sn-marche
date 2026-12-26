/* Espace partenaire SN Market.
   Aucune donnée serveur n'est insérée en HTML : tout passe par textContent.
   Le serveur décide de tout (portée, permissions). Le menu ne fait que refléter
   les permissions renvoyées par partenaire-auth. */
(function () {
  "use strict";

  const API_URL = (window.APP_CONFIG && window.APP_CONFIG.API_URL) || "";
  const CLE_SESSION = "sn_partenaire_session";
  const LOGIN = /^[a-z0-9._-]{3,30}$/;
  const PIN = /^\d{6,8}$/;

  const ROLES = {
    proprietaire: "Propriétaire",
    responsable: "Responsable",
    acquisition: "Acquisition",
    catalogue: "Catalogue",
    relation: "Relation client",
    logistique: "Logistique",
    finance: "Finance",
    lecture: "Lecture seule",
  };

  /* Modules du Partner Dashboard (MAQUETTE_FONCTIONNELLE, §2.3).
     Un module n'apparaît que si le serveur renvoie sa permission. */
  const MODULES = [
    { id: "accueil", titre: "Vue d'ensemble", icone: "fa-gauge-high", perm: "partenaire.tableau.voir", texte: "Ce qui demande votre attention et l'état de vos ventes." },
    { id: "commandes", titre: "Commandes", icone: "fa-bag-shopping", perm: "partenaire.commandes.voir", texte: "Suivre et traiter les commandes de vos boutiques." },
    { id: "produits", titre: "Produits", icone: "fa-box-open", perm: "partenaire.catalogue.voir", texte: "Consulter et gérer le catalogue de vos boutiques." },
    { id: "stock", titre: "Stock", icone: "fa-boxes-stacked", perm: "partenaire.stock.voir", texte: "Voir ce qui est disponible, ce qui manque et ce qui a bougé." },
    { id: "clients", titre: "Clients", icone: "fa-users", perm: "partenaire.clients.voir", texte: "Retrouver un client lié à vos commandes." },
    { id: "statistiques", titre: "Statistiques", icone: "fa-chart-line", perm: "partenaire.tableau.voir", texte: "Ventes, commandes et produits sur la période de votre choix." },
    { id: "finances", titre: "Finances", icone: "fa-wallet", perm: "partenaire.finance.voir", texte: "Commissions et relevés de vos boutiques." },
    { id: "reglements", titre: "Règlements", icone: "fa-file-invoice-dollar", perm: "partenaire.finance.voir", texte: "Statut de vos relevés de commission." },
    { id: "promotions", titre: "Promotions", icone: "fa-tags", perm: "partenaire.promotions.voir", texte: "Produits vendus à prix promotionnel." },
    { id: "vitrine", titre: "Vitrine", icone: "fa-store", perm: "partenaire.boutiques.modifier", texte: "Ce que voient vos clients : identité, horaires, contacts." },
    { id: "avis", titre: "Avis", icone: "fa-star", perm: "partenaire.avis.voir", texte: "Avis de vos clients et réponses." },
    { id: "equipe", titre: "Équipe", icone: "fa-user-group", perm: "partenaire.equipe.voir", texte: "Membres de l'organisation et leurs rôles." },
    { id: "assistance", titre: "Assistance", icone: "fa-headset", perm: "partenaire.assistance.voir", texte: "Joindre l'équipe SN Market." },
    { id: "notifications", titre: "Notifications", icone: "fa-bell", perm: "partenaire.notifications.voir", texte: "Commandes, avis et relevés récents de votre organisation." },
    { id: "journal", titre: "Journal", icone: "fa-clock-rotate-left", perm: "partenaire.journal.voir", texte: "Historique des actions de l'organisation." },
  ];

  const etat = {
    token: null, exp: 0, compte: null, organisations: [], active: null, permissions: [],
    vue: "chargement", message: null, pinForce: false,
    filtres: {}, boutiques: [], boutique: "",
  };

  /* ---------- Utilitaires ---------- */
  function h(tag, attrs) {
    const el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        const v = attrs[k];
        if (v === false || v === null || v === undefined) return;
        if (k === "class") el.className = v;
        else if (k === "text") el.textContent = v;
        else if (k.indexOf("on") === 0 && typeof v === "function") el.addEventListener(k.slice(2), v);
        else el.setAttribute(k, v === true ? "" : String(v));
      });
    }
    for (let i = 2; i < arguments.length; i++) ajouter(el, arguments[i]);
    return el;
  }
  function ajouter(parent, enfant) {
    if (enfant === null || enfant === undefined || enfant === false) return;
    if (Array.isArray(enfant)) { enfant.forEach(function (e) { ajouter(parent, e); }); return; }
    parent.appendChild(typeof enfant === "string" ? document.createTextNode(enfant) : enfant);
  }
  function icone(nom) { return h("i", { class: "fa-solid " + nom, "aria-hidden": "true" }); }

  const stockage = {
    lire() { try { const v = sessionStorage.getItem(CLE_SESSION); return v ? JSON.parse(v) : null; } catch (e) { return null; } },
    ecrire(o) { try { sessionStorage.setItem(CLE_SESSION, JSON.stringify(o)); } catch (e) { /* stockage indisponible */ } },
    effacer() { try { sessionStorage.removeItem(CLE_SESSION); } catch (e) { /* stockage indisponible */ } },
  };

  function sauver() {
    stockage.ecrire({ token: etat.token, exp: etat.exp, organisation_id: etat.active ? etat.active.id : null });
  }

  function aPermission(p) { return etat.permissions.indexOf(p) !== -1; }
  function modulesAccessibles() { return MODULES.filter(function (m) { return aPermission(m.perm); }); }
  function prenom() { return String((etat.compte && etat.compte.nom) || "").trim().split(/\s+/)[0] || ""; }

  /* ---------- Appels API ---------- */
  function appeler(corps, avecJeton) {
    return requete("/partenaire-auth", { method: "POST", body: JSON.stringify(corps) }, avecJeton);
  }

  async function requete(chemin, options, avecJeton) {
    if (!API_URL) return { status: 0, data: { error: "Le service n'est pas configuré." } };
    if (avecJeton && etat.exp && Date.now() > etat.exp) {
      sortir("Votre session a expiré. Reconnectez-vous.");
      return { status: 401, data: {} };
    }
    const entetes = { "Content-Type": "application/json" };
    if (avecJeton && etat.token) entetes.Authorization = "Bearer " + etat.token;
    const jeton = etat.token;
    let reponse;
    try {
      reponse = await fetch(API_URL + chemin, Object.assign({ headers: entetes }, options));
    } catch (e) {
      return { status: 0, data: { error: "Connexion impossible. Vérifiez votre réseau et réessayez." } };
    }
    let data = {};
    try { data = await reponse.json(); } catch (e) { data = {}; }
    /* Réponse arrivée après une déconnexion ou une nouvelle connexion : elle ne concerne plus cette session. */
    if (avecJeton && etat.token !== jeton) return { status: 401, data: {} };
    if (avecJeton && reponse.status === 401) {
      sortir("Votre session a expiré. Reconnectez-vous.");
    } else if (avecJeton && reponse.status === 403 && data && data.code === "pin_a_changer") {
      etat.pinForce = true; etat.vue = "pin"; rendre();
    }
    return { status: reponse.status, data: data || {} };
  }

  function oublierFiltres() { etat.filtres = {}; etat.boutiques = []; etat.boutique = ""; }

  function sortir(message) {
    oublierFiltres();
    etat.token = null; etat.exp = 0; etat.compte = null; etat.organisations = []; etat.active = null;
    etat.permissions = []; etat.pinForce = false; etat.vue = "connexion";
    etat.message = message ? { type: "info", texte: message } : null;
    stockage.effacer();
    rendre();
  }

  function appliquerSession(data) {
    if (data.compte) etat.compte = data.compte;
    if (Array.isArray(data.organisations)) etat.organisations = data.organisations;
    etat.active = data.organisation_active || null;
    etat.permissions = Array.isArray(data.permissions) ? data.permissions : [];
  }

  /* ---------- Vues d'authentification ---------- */
  function messageBloc() {
    if (!etat.message) return null;
    const m = etat.message;
    return h("div", { class: "alerte " + m.type, role: m.type === "erreur" ? "alert" : "status" },
      icone(m.type === "erreur" ? "fa-circle-exclamation" : m.type === "ok" ? "fa-circle-check" : "fa-circle-info"),
      h("span", { text: m.texte }));
  }

  function carteAuth(titre, sousTitre, contenu, pied) {
    return h("main", { class: "ecran-centre", id: "contenu" },
      h("section", { class: "carte-connexion" },
        h("img", { class: "logo", src: "logo.webp", alt: "SN Market", width: "72", height: "72" }),
        h("h1", { text: titre, tabindex: "-1" }),
        h("p", { class: "sous-titre", text: sousTitre }),
        messageBloc(), contenu, pied));
  }

  function champ(id, libelle, attrs, aide) {
    const base = { id: id, name: id, class: "", required: true };
    Object.keys(attrs).forEach(function (k) { base[k] = attrs[k]; });
    return h("div", { class: "champ" },
      h("label", { for: id, text: libelle }),
      h("input", base),
      aide ? h("span", { class: "aide", id: id + "-aide", text: aide }) : null);
  }

  function vueConnexion() {
    const formulaire = h("form", { novalidate: true, onsubmit: soumettreConnexion },
      champ("login", "Identifiant", { type: "text", autocomplete: "username", autocapitalize: "none", spellcheck: "false", inputmode: "text" }),
      champ("pin", "Code PIN", { type: "password", autocomplete: "current-password", inputmode: "numeric", maxlength: "8" }),
      h("button", { class: "btn btn-plein", type: "submit", id: "envoyer" }, icone("fa-right-to-bracket"), "Se connecter"));
    return carteAuth("Espace partenaire", "Connectez-vous pour gérer vos boutiques.", formulaire,
      h("p", { class: "mention", text: "Ne partagez jamais votre code PIN. En cas de blocage, contactez l'administration SN Market." }));
  }

  async function soumettreConnexion(ev) {
    ev.preventDefault();
    const login = String(ev.target.login.value || "").trim().toLowerCase();
    const pin = String(ev.target.pin.value || "");
    if (!LOGIN.test(login)) { etat.message = { type: "erreur", texte: "Identifiant invalide : 3 à 30 caractères (lettres, chiffres, point, tiret)." }; return rendre(); }
    if (!PIN.test(pin)) { etat.message = { type: "erreur", texte: "Le code PIN contient de 6 à 8 chiffres." }; return rendre(); }
    const bouton = ev.target.querySelector("#envoyer");
    bouton.disabled = true; bouton.textContent = "Connexion en cours";
    const r = await appeler({ action: "connexion", login: login, pin: pin }, false);
    if (r.status === 200 && r.data.token) {
      etat.token = r.data.token;
      etat.exp = Date.now() + Number(r.data.expires_in || 28800) * 1000;
      appliquerSession(r.data);
      etat.message = null;
      etat.pinForce = r.data.pin_a_changer === true;
      sauver();
      etat.vue = etat.pinForce ? "pin" : "coque";
      if (!location.hash) location.hash = "#/accueil";
      return rendre();
    }
    let texte = "Identifiant ou code PIN incorrect.";
    if (r.status === 429) texte = "Trop d'essais. Réessayez dans quelques minutes.";
    else if (r.status === 403 && r.data.code === "module_desactive") texte = "L'espace partenaire n'est pas activé pour votre organisation. Contactez l'administration.";
    else if (r.status === 0) texte = r.data.error;
    else if (r.status >= 500) texte = "Le service rencontre un problème. Réessayez dans un instant.";
    etat.message = { type: "erreur", texte: texte };
    rendre();
  }

  function vuePin() {
    const formulaire = h("form", { novalidate: true, onsubmit: soumettrePin },
      champ("pin_actuel", "Code PIN actuel", { type: "password", autocomplete: "current-password", inputmode: "numeric", maxlength: "8" }),
      champ("nouveau_pin", "Nouveau code PIN", { type: "password", autocomplete: "new-password", inputmode: "numeric", maxlength: "8", "aria-describedby": "nouveau_pin-aide" }, "De 6 à 8 chiffres, différent de l'actuel."),
      champ("confirmation", "Confirmer le nouveau code", { type: "password", autocomplete: "new-password", inputmode: "numeric", maxlength: "8" }),
      h("button", { class: "btn btn-plein", type: "submit", id: "envoyer" }, icone("fa-key"), "Enregistrer le nouveau code"));
    const pied = h("p", { class: "pied" },
      etat.pinForce
        ? h("button", { class: "lien", type: "button", onclick: function () { sortir(null); } }, "Se déconnecter")
        : h("button", { class: "lien", type: "button", onclick: function () { etat.vue = "coque"; etat.message = null; location.hash = "#/profil"; rendre(); } }, "Retour"));
    return carteAuth(
      etat.pinForce ? "Choisissez votre code PIN" : "Changer mon code PIN",
      etat.pinForce ? "Votre code provisoire doit être remplacé avant d'utiliser l'espace." : "Pour votre sécurité, vous devrez vous reconnecter ensuite.",
      formulaire, pied);
  }

  async function soumettrePin(ev) {
    ev.preventDefault();
    const actuel = String(ev.target.pin_actuel.value || "");
    const nouveau = String(ev.target.nouveau_pin.value || "");
    const confirmation = String(ev.target.confirmation.value || "");
    if (!PIN.test(actuel) || !PIN.test(nouveau)) { etat.message = { type: "erreur", texte: "Les codes PIN contiennent de 6 à 8 chiffres." }; return rendre(); }
    if (nouveau === actuel) { etat.message = { type: "erreur", texte: "Le nouveau code doit être différent de l'actuel." }; return rendre(); }
    if (nouveau !== confirmation) { etat.message = { type: "erreur", texte: "La confirmation ne correspond pas au nouveau code." }; return rendre(); }
    const bouton = ev.target.querySelector("#envoyer");
    bouton.disabled = true; bouton.textContent = "Enregistrement";
    const r = await appeler({ action: "changer_pin", pin_actuel: actuel, nouveau_pin: nouveau }, true);
    if (r.status === 200) {
      sortir(null);
      etat.message = { type: "ok", texte: "Votre code PIN est modifié. Reconnectez-vous avec le nouveau code." };
      return rendre();
    }
    if (etat.vue !== "pin") return;
    let texte = "Le changement n'a pas pu être enregistré.";
    if (r.status === 401) texte = "Le code PIN actuel est incorrect.";
    else if (r.status === 429) texte = "Trop d'essais. Réessayez dans quelques minutes.";
    else if (r.status === 400 && r.data.code === "pin_identique") texte = "Le nouveau code doit être différent de l'actuel.";
    else if (r.status === 0) texte = r.data.error;
    etat.message = { type: "erreur", texte: texte };
    rendre();
  }

  function vueAucune() {
    return carteAuth("Accès en attente d'activation", "Votre compte est actif, mais aucune organisation ne lui est rattachée pour le moment.",
      h("p", { class: "aide", text: "Contactez l'administration SN Market pour finaliser votre accès." }),
      h("p", { class: "pied" }, h("button", { class: "lien", type: "button", onclick: function () { deconnecter(); } }, "Se déconnecter")));
  }

  /* ---------- Coque ---------- */
  function routeCourante() {
    const m = /^#\/([a-z0-9-]*)/.exec(location.hash || "");
    return (m && m[1]) || "accueil";
  }

  function detailCourant() {
    const m = /^#\/[a-z0-9-]*\/([A-Za-z0-9-]{1,60})$/.exec(location.hash || "");
    return m ? m[1] : "";
  }

  function lienNav(m, actif) {
    return h("a", { href: "#/" + m.id, class: actif ? "actif" : "", "aria-current": actif ? "page" : false }, icone(m.icone), h("span", { text: m.titre }));
  }

  function selecteurOrganisation() {
    if (etat.organisations.length > 1) {
      return h("select", { "aria-label": "Organisation active", onchange: changerOrganisation },
        etat.organisations.map(function (o) {
          return h("option", { value: o.id, selected: etat.active && etat.active.id === o.id, text: o.nom });
        }));
    }
    return h("span", { class: "nom-org", text: etat.active ? etat.active.nom : "" });
  }

  async function changerOrganisation(ev) {
    const demande = ev.target.value;
    const r = await appeler({ action: "choisir_organisation", organisation_id: demande }, true);
    if (r.status === 200 && r.data.organisation) {
      etat.active = r.data.organisation;
      etat.permissions = Array.isArray(r.data.permissions) ? r.data.permissions : [];
      etat.message = null;
      oublierFiltres();
      sauver();
      /* Une fiche ouverte appartient à l'ancienne organisation : retour à la liste. */
      if (detailCourant()) { location.hash = "#/" + routeCourante(); return; }
    } else if (etat.vue === "coque") {
      etat.message = { type: "erreur", texte: r.status === 403 ? "Cette organisation n'est pas accessible ou son espace est désactivé." : "Le changement d'organisation a échoué. Réessayez." };
    }
    rendre();
  }

  function ouvrirFeuille() {
    const precedent = document.activeElement;
    const accessibles = modulesAccessibles();
    const route = routeCourante();
    const fermer = function () {
      document.removeEventListener("keydown", surTouche);
      voile.remove();
      if (precedent && precedent.focus) precedent.focus();
    };
    const surTouche = function (e) { if (e.key === "Escape") fermer(); };
    const liens = accessibles.map(function (m) {
      return h("a", { href: "#/" + m.id, class: route === m.id ? "actif" : "", onclick: fermer }, icone(m.icone), m.titre);
    });
    liens.push(h("a", { href: "#/profil", class: route === "profil" ? "actif" : "", onclick: fermer }, icone("fa-user"), "Mon profil"));
    const voile = h("div", { class: "voile", onclick: function (e) { if (e.target === voile) fermer(); } },
      h("div", { class: "feuille", role: "dialog", "aria-modal": "true", "aria-label": "Tous les modules" },
        h("h2", { text: "Tous les modules" }), liens,
        h("div", { class: "actions" }, h("button", { class: "btn btn-secondaire btn-plein", type: "button", onclick: fermer }, "Fermer"))));
    document.body.appendChild(voile);
    document.addEventListener("keydown", surTouche);
    const premier = voile.querySelector("a");
    if (premier) premier.focus();
  }

  function vueCoque() {
    const route = routeCourante();
    const accessibles = modulesAccessibles();
    const barre = h("header", { class: "barre" },
      h("div", { class: "marque" }, h("img", { src: "logo.webp", alt: "", width: "30", height: "30" }), h("span", { text: "SN Market" })),
      h("div", { class: "espace" }),
      selecteurOrganisation(),
      h("a", { class: "icone-btn", href: "#/profil", "aria-label": "Mon profil", title: "Mon profil" }, icone("fa-user")));
    const lateral = h("nav", { class: "lateral", "aria-label": "Modules" },
      accessibles.map(function (m) { return lienNav(m, route === m.id); }),
      h("a", { href: "#/profil", class: route === "profil" ? "actif" : "" }, icone("fa-user"), h("span", { text: "Mon profil" })));
    const principaux = accessibles.slice(0, 4);
    const basse = h("nav", { class: "nav-basse", "aria-label": "Navigation principale" },
      principaux.map(function (m) { return lienNav(m, route === m.id); }),
      h("button", { type: "button", class: "bouton-plus-mobile", onclick: ouvrirFeuille }, icone("fa-ellipsis"), h("span", { text: "Plus" })));
    return h("div", { class: "coque" }, barre, lateral,
      h("main", { class: "contenu", id: "contenu" }, messageBloc(), contenuRoute(route)), basse);
  }

  function enTete(titre, sousTitre) {
    return h("div", { class: "titre-page" }, h("h1", { text: titre, tabindex: "-1" }), sousTitre ? h("p", { text: sousTitre }) : null);
  }

  function contenuRoute(route) {
    if (route === "profil") return vueProfil();
    const module = MODULES.filter(function (m) { return m.id === route; })[0];
    if (!module) return h("div", {}, enTete("Page introuvable"), h("div", { class: "carte vide" }, icone("fa-compass"), h("p", { text: "Cette page n'existe pas." }), h("div", { class: "actions" }, h("a", { class: "btn", href: "#/accueil" }, "Retour à l'accueil"))));
    if (!aPermission(module.perm)) return h("div", {}, enTete("Accès non autorisé"), h("div", { class: "carte vide" }, icone("fa-lock"), h("p", { text: "Votre rôle ne donne pas accès à cette section." })));
    if (module.id === "accueil") return vueAccueil();
    return ECRANS[module.id](module, detailCourant());
  }

  function vueAccueil() {
    const accessibles = modulesAccessibles().filter(function (m) { return m.id !== "accueil"; });
    const role = etat.active ? (ROLES[etat.active.role] || etat.active.role) : "";
    return h("div", {},
      enTete("Bonjour" + (prenom() ? " " + prenom() : ""), etat.active ? etat.active.nom : ""),
      h("div", { class: "carte", style: "margin-bottom:12px" },
        h("h2", {}, icone("fa-id-badge"), "Votre accès"),
        h("p", {}, "Rôle : ", h("span", { class: "badge", text: role }))),
      blocsAccueil(),
      h("div", { class: "grille" }, accessibles.map(function (m) {
        return h("a", { class: "carte", href: "#/" + m.id, style: "text-decoration:none;color:inherit" },
          h("h2", {}, icone(m.icone), m.titre), h("p", { text: m.texte }));
      })));
  }

  /* ---------- Écrans de lecture (L3) ---------- */
  const STATUTS_COMMANDE = { nouvelle: "Nouvelle", preparation: "En préparation", livraison: "En livraison", livree: "Livrée", annulee: "Annulée" };
  const STATUTS_DETAIL = { acceptee: "Acceptée", prete: "Prête", refusee: "Refusée", echec: "Échec de livraison" };
  const STATUTS_PAIEMENT = {
    en_attente: "En attente", initie: "Déclaré, à vérifier", declare: "Déclaré, non vérifié", collecte_signalee: "Encaissement signalé", confirme: "Confirmé",
    partiel: "Partiel", echec: "Rejeté", annule: "Annulé", partiellement_rembourse: "Remboursé en partie", rembourse: "Remboursé",
  };
  const MODES_PAIEMENT = { wave: "Wave", orange_money: "Orange Money", free_money: "Free Money", carte: "Carte", virement: "Virement", especes: "Espèces", especes_livraison: "Espèces à la livraison", autre: "Autre" };
  const ETATS_STOCK = { rupture: "Rupture", indisponible: "Indisponible", faible: "Stock faible", disponible: "Disponible", non_suivi: "Stock non suivi" };
  const MOUVEMENTS = { entree: "Entrée", sortie: "Sortie", reservation: "Commande", liberation: "Annulation", correction: "Correction" };
  const STATUTS_RELEVE = { emis: "À régler", regle: "Réglé", annule: "Annulé" };
  const STATUTS_OFFRE = { active: "En vente", brouillon: "Brouillon", suspendue: "Suspendue" };
  const STATUTS_BOUTIQUE = { brouillon: "Brouillon", en_attente: "En attente", active: "Active", suspendue: "Suspendue", refusee: "Refusée", archivee: "Archivée" };
  const ACTIONS_JOURNAL = {
    "connexion": "Connexion", "organisation.choisie": "Organisation ouverte", "organisation.cree": "Organisation créée",
    "organisation.configuration": "Module configuré", "organisation.configuration_supprimee": "Configuration de module retirée",
    "boutique.cree": "Boutique créée", "boutique.modifie": "Boutique modifiée", "boutique.rattachee": "Boutique rattachée", "boutique.supprime": "Boutique supprimée",
    "media.logo": "Logo modifié", "media.om_qr": "QR code Orange Money modifié", "media.banniere": "Bannière modifiée", "stock.modifie": "Disponibilité modifiée",
    "produit.cree": "Produit créé", "produit.modifie": "Produit modifié", "produit.archive": "Produit archivé", "produit.supprime": "Produit supprimé",
    "offre.creee": "Offre créée", "offre.modifiee": "Offre modifiée", "variantes.synchronisees": "Variantes mises à jour", "image.envoyee": "Photo envoyée",
    "commande.creee": "Commande reçue", "commande.statut": "Statut de commande modifié", "sous_commande.statut": "Statut de commande modifié",
    "paiement.declare": "Paiement déclaré par le client", "paiement.verifie": "Paiement vérifié", "paiement.rejete": "Paiement rejeté",
    "mission.affectee": "Livreur affecté", "mission.annulee": "Mission de livraison annulée",
    "releve.emis": "Relevé émis", "releve.regle": "Relevé réglé", "releve.annule": "Relevé annulé",
    "avis.approuve": "Avis publié", "avis.refuse": "Avis refusé", "avis.masque": "Avis masqué",
    "compte.cree": "Compte créé", "compte.pin": "Code PIN modifié", "compte.active": "Compte activé", "compte.desactive": "Compte désactivé", "compte.boutique": "Compte rattaché à une boutique",
    "partenaire.cree": "Partenaire créé", "partenaire.role": "Rôle modifié", "partenaire.membre_ajoute": "Membre ajouté",
    "partenaire.membre_active": "Membre activé", "partenaire.membre_desactive": "Membre désactivé", "partenaire.membre_retire": "Membre retiré",
  };

  const libelle = function (table, cle) { return Object.prototype.hasOwnProperty.call(table, cle) ? table[cle] : String(cle || "").replace(/[._]/g, " "); };
  const nb = function (n) { return Number(n || 0).toLocaleString("fr-FR"); };
  const fcfa = function (n) { return n === null || n === undefined ? "-" : nb(n) + " FCFA"; };
  function dateFr(v, avecHeure) {
    const d = new Date(v || "");
    if (Number.isNaN(d.getTime())) return "-";
    const o = { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Africa/Dakar" };
    if (avecHeure) { o.hour = "2-digit"; o.minute = "2-digit"; }
    return d.toLocaleString("fr-FR", o);
  }

  function badge(texte, ton) { return h("span", { class: "badge" + (ton ? " " + ton : ""), text: texte }); }
  function carte(titre, nomIcone) {
    return h("section", { class: "carte" }, h("h2", {}, icone(nomIcone), titre), Array.prototype.slice.call(arguments, 2));
  }
  function vide(texte, nomIcone) { return h("div", { class: "carte vide" }, icone(nomIcone || "fa-inbox"), h("p", { text: texte })); }
  function chiffres(liste) {
    return h("dl", { class: "chiffres" }, liste.map(function (c) {
      return h("div", { class: "carte" + (c.alerte ? " a-traiter" : "") }, h("dt", { text: c.titre }), h("dd", { text: c.valeur }));
    }));
  }
  function definitions(paires) {
    return h("dl", { class: "liste-def" }, paires.map(function (p) {
      return p[1] === null || p[1] === undefined || p[1] === "" ? null : [h("dt", { text: p[0] }), h("dd", {}, p[1])];
    }));
  }
  /* Tableau sur ordinateur, fiches empilées sur téléphone (data-label). */
  function tableau(titre, colonnes, lignes) {
    return h("table", { class: "tableau" },
      h("caption", { class: "sr", text: titre }),
      h("thead", {}, h("tr", {}, colonnes.map(function (c) { return h("th", { scope: "col", class: c.nombre ? "nombre" : "", text: c.titre }); }))),
      h("tbody", {}, lignes.map(function (l) {
        return h("tr", {}, colonnes.map(function (c) { return h("td", { "data-label": c.titre, class: c.nombre ? "nombre" : "" }, h("span", {}, c.cellule(l))); }));
      })));
  }
  function image(src) {
    const sure = typeof src === "string" && (/^https:\/\//.test(src) || /^images\//.test(src));
    return sure ? h("img", { class: "vignette", src: src, alt: "", loading: "lazy", width: "44", height: "44" }) : null;
  }

  async function lireApi(fonction, params) {
    const q = new URLSearchParams();
    if (etat.active) q.set("organisation_id", etat.active.id);
    Object.keys(params || {}).forEach(function (k) { if (params[k]) q.set(k, params[k]); });
    return await requete("/" + fonction + "?" + q.toString(), { method: "GET" }, true);
  }

  /* Remplit une zone ; une réponse dépassée (filtre, page ou organisation changés entre-temps) est ignorée. */
  async function remplir(zone, fonction, params, afficher, discret) {
    const appel = zone.appel = (zone.appel || 0) + 1;
    zone.setAttribute("aria-busy", "true");
    zone.classList.add("en-chargement");
    if (!zone.firstChild) zone.appendChild(h("p", { class: "chargement" }, icone("fa-circle-notch fa-spin"), " Chargement"));
    const r = await lireApi(fonction, params);
    if (!zone.isConnected || zone.appel !== appel) return;
    zone.removeAttribute("aria-busy");
    zone.classList.remove("en-chargement");
    if (r.status === 200) {
      if (!(params && params.boutique_id) && Array.isArray(r.data.boutiques)) etat.boutiques = r.data.boutiques.map(function (b) { return { id: b.id, nom: b.nom || b.nom_public }; });
      const horsPlan = r.data.boutiques_hors_plan || [];
      return zone.replaceChildren(h("div", { class: "pile" },
        horsPlan.length ? h("p", { class: "aide", text: "Non compris, car hors de leur plan : " + horsPlan.join(", ") + "." }) : null, afficher(r.data)));
    }
    if (discret && r.status === 403) return zone.replaceChildren();
    if (r.status === 403 || r.status === 404) return zone.replaceChildren(vide(r.data.error || "Cette information n'est pas accessible.", r.status === 404 ? "fa-compass" : "fa-lock"));
    const texte = r.status === 0 ? r.data.error : r.status === 400 ? "Ces critères ne sont pas valides. Vérifiez les filtres." : "Le service rencontre un problème. Réessayez dans un instant.";
    zone.replaceChildren(h("div", { class: "carte vide", role: "alert" }, icone("fa-triangle-exclamation"), h("p", { text: texte }),
      h("div", { class: "actions centre" }, h("button", { class: "btn btn-secondaire", type: "button", onclick: function () { remplir(zone, fonction, params, afficher, discret); } }, icone("fa-rotate-right"), "Réessayer"))));
  }

  /* Écran = titre + filtres + zone rechargée. Les filtres sont conservés par écran tant que la session est ouverte. */
  function ecran(module, o) {
    const f = etat.filtres[module.id] = etat.filtres[module.id] || {};
    const zone = h("div", { class: "zone" });
    const emplacement = h("div", { class: "champ", hidden: true });
    const recharger = function () { return remplir(zone, o.fonction, Object.assign({ boutique_id: o.sansBoutique ? "" : etat.boutique }, f), function (d) { majBoutiques(); return o.afficher(d, allerPage); }); };
    const allerPage = function (n) { f.page = n; recharger(); zone.scrollIntoView({ block: "start" }); };
    const changer = function (cle, valeur) { f[cle] = valeur; delete f.page; recharger(); };

    function majBoutiques() {
      if (o.sansBoutique || emplacement.firstChild || etat.boutiques.length < 2) return;
      emplacement.hidden = false;
      emplacement.append(h("label", { for: "f-boutique", text: "Boutique" }),
        h("select", { id: "f-boutique", onchange: function (e) { etat.boutique = e.target.value; delete f.page; recharger(); } },
          h("option", { value: "", text: "Toutes les boutiques" }),
          etat.boutiques.map(function (b) { return h("option", { value: b.id, selected: etat.boutique === b.id, text: b.nom }); })));
    }
    const filtres = (o.filtres || []).map(function (x) {
      const id = "f-" + x.cle;
      const controle = x.options
        ? h("select", { id: id, onchange: function (e) { changer(x.cle, e.target.value); } },
          h("option", { value: "", text: x.tous }),
          Object.keys(x.options).map(function (k) { return h("option", { value: k, selected: f[x.cle] === k, text: x.options[k] }); }))
        : h("input", { id: id, type: x.type || "date", maxlength: x.type ? "60" : false, value: f[x.cle] || "", onchange: function (e) { changer(x.cle, e.target.value); } });
      return h("div", { class: "champ" }, h("label", { for: id, text: x.titre }), controle);
    });
    majBoutiques();
    recharger();
    return h("div", {}, enTete(module.titre, module.texte), h("div", { class: "filtres" }, emplacement, filtres), zone);
  }
  const DATES = [{ cle: "du", titre: "Du" }, { cle: "au", titre: "Au" }];

  function ecranDetail(retour, texteRetour, titre, fonction, params, afficher) {
    const zone = h("div", { class: "zone" });
    remplir(zone, fonction, params, afficher);
    return h("div", {}, h("p", {}, h("a", { class: "lien", href: "#/" + retour }, icone("fa-arrow-left"), " " + texteRetour)), enTete(titre), zone);
  }

  function pages(p, aller) {
    if (!p || p.pages < 2) return null;
    return h("nav", { class: "pages", "aria-label": "Pages" },
      h("button", { class: "btn btn-secondaire", type: "button", disabled: p.page <= 1, onclick: function () { aller(p.page - 1); } }, icone("fa-chevron-left"), "Précédent"),
      h("span", { text: "Page " + p.page + " sur " + p.pages }),
      h("button", { class: "btn btn-secondaire", type: "button", disabled: p.page >= p.pages, onclick: function () { aller(p.page + 1); } }, "Suivant", icone("fa-chevron-right")));
  }

  function badgeCommande(c) {
    const tons = { nouvelle: "attention", livree: "ok", annulee: "erreur" };
    return badge(STATUTS_DETAIL[c.statut_detail] || libelle(STATUTS_COMMANDE, c.statut), tons[c.statut]);
  }

  function vueCommandes(module, reference) {
    if (reference) return ecranDetail("commandes", "Toutes les commandes", "Commande " + reference, "partenaire-commandes", { reference: reference }, afficherCommande);
    return ecran(module, {
      fonction: "partenaire-commandes",
      filtres: [{ cle: "statut", titre: "Statut", tous: "Tous les statuts", options: STATUTS_COMMANDE }].concat(DATES),
      afficher: function (d, aller) {
        return [
          chiffres(Object.keys(STATUTS_COMMANDE).map(function (s) { return { titre: STATUTS_COMMANDE[s], valeur: nb(d.compteurs[s]), alerte: s === "nouvelle" && d.compteurs[s] > 0 }; })),
          d.commandes.length ? tableau("Commandes", [
            { titre: "Commande", cellule: function (c) { return h("a", { class: "lien", href: "#/commandes/" + encodeURIComponent(c.reference) }, c.reference); } },
            { titre: "Date", cellule: function (c) { return dateFr(c.date, true); } },
            { titre: "Client", cellule: function (c) { return c.client_nom || "-"; } },
            { titre: "Boutique", cellule: function (c) { return c.boutique || "-"; } },
            { titre: "Articles", nombre: true, cellule: function (c) { return nb(c.nb_articles); } },
            { titre: "Produits", nombre: true, cellule: function (c) { return fcfa(c.montant_produits_xof); } },
            { titre: "Statut", cellule: badgeCommande },
          ], d.commandes) : vide("Aucune commande pour ces critères.", "fa-bag-shopping"),
          pages(d.pagination, aller),
        ];
      },
    });
  }

  function afficherCommande(d) {
    const c = d.commande;
    return [
      carte("Résumé", "fa-bag-shopping", definitions([
        ["Statut", badgeCommande(c)], ["Date", dateFr(c.date, true)], ["Boutique", c.boutique], ["Client", c.client_nom],
        ["Livraison", [c.date_livraison ? dateFr(c.date_livraison) : "", c.heure_livraison || ""].filter(Boolean).join(", ")],
        ["Motif d'annulation", c.motif_annulation],
      ])),
      carte("Articles", "fa-box-open",
        tableau("Articles de la commande", [
          { titre: "Produit", cellule: function (l) { return l.nom; } },
          { titre: "Prix", nombre: true, cellule: function (l) { return fcfa(l.prix_unitaire_xof); } },
          { titre: "Quantité", nombre: true, cellule: function (l) { return nb(l.quantite); } },
          { titre: "Montant", nombre: true, cellule: function (l) { return fcfa(l.montant_xof); } },
        ], c.lignes),
        definitions([["Produits", fcfa(c.montant_produits_xof)], ["Livraison", fcfa(c.frais_livraison_xof)], ["Total", fcfa(c.total_xof)]])),
      c.client ? carte("Coordonnées de livraison", "fa-location-dot", definitions([
        ["Téléphone", c.client.telephone ? h("a", { class: "lien", href: "tel:" + String(c.client.telephone).replace(/[^\d+]/g, "") }, c.client.telephone) : null],
        ["Adresse", [c.client.adresse, c.client.ville].filter(Boolean).join(", ")], ["Instructions", c.client.instructions],
      ])) : null,
      c.paiements.length ? carte("Paiement", "fa-wallet", c.paiements.map(function (p) {
        return definitions([["Mode", libelle(MODES_PAIEMENT, p.mode)], ["Montant", fcfa(p.montant_xof)], ["Référence", p.reference], ["Statut", libelle(STATUTS_PAIEMENT, p.statut)], ["Motif de rejet", p.motif_rejet]]);
      })) : null,
    ];
  }

  function prix(v) { return v.prix_promotionnel_xof ? [fcfa(v.prix_promotionnel_xof), " ", h("s", { class: "aide", text: fcfa(v.prix_xof) })] : fcfa(v.prix_xof); }
  function vueProduits(module) {
    return ecran(module, {
      fonction: "partenaire-catalogue",
      afficher: function (d, aller) {
        return [
          chiffres([
            { titre: "Produits", valeur: nb(d.resume.nb_produits) }, { titre: "En vente", valeur: nb(d.resume.nb_en_vente) },
            { titre: "Indisponibles", valeur: nb(d.resume.nb_indisponibles), alerte: d.resume.nb_indisponibles > 0 }, { titre: "En promotion", valeur: nb(d.resume.nb_en_promotion) },
          ]),
          d.produits.length ? tableau("Produits", [
            { titre: "Produit", cellule: function (p) { return h("span", { class: "produit" }, image(p.image), h("span", { text: p.nom })); } },
            { titre: "Boutique", cellule: function (p) { return p.boutique || "-"; } },
            { titre: "Catégorie", cellule: function (p) { return p.categorie; } },
            { titre: "Prix", nombre: true, cellule: function (p) {
              if (p.offre) return prix(p.offre);
              if (!p.variantes.length) return "-";
              const montants = p.variantes.map(function (v) { return v.prix_promotionnel_xof || v.prix_xof; });
              const min = Math.min.apply(null, montants), max = Math.max.apply(null, montants);
              return min === max ? fcfa(min) : nb(min) + " à " + fcfa(max);
            } },
            { titre: "Variantes", nombre: true, cellule: function (p) { return nb(p.variantes.length); } },
            { titre: "État", cellule: function (p) {
              if (p.en_vente) return p.disponible ? badge("Disponible", "ok") : badge("Indisponible", "erreur");
              return badge(p.offre ? libelle(STATUTS_OFFRE, p.offre.statut) : "Sans offre");
            } },
          ], d.produits) : vide("Aucun produit dans ce catalogue.", "fa-box-open"),
          pages(d.pagination, aller),
        ];
      },
    });
  }

  function vueStock(module) {
    const nom = function (a) { return (a.nom || "-") + (a.options ? " (" + a.options + ")" : ""); };
    return ecran(module, {
      fonction: "partenaire-stock",
      filtres: [{ cle: "etat", titre: "État", tous: "Tous les états", options: ETATS_STOCK }],
      afficher: function (d, aller) {
        const tons = { rupture: "erreur", indisponible: "erreur", faible: "attention", disponible: "ok" };
        const e = d.resume.par_etat;
        return [
          chiffres(Object.keys(ETATS_STOCK).map(function (k) { return { titre: ETATS_STOCK[k], valeur: nb(e[k]), alerte: (k === "rupture" || k === "faible") && e[k] > 0 }; })),
          h("p", { class: "aide", text: "Stock faible : " + nb(d.seuil) + " unités ou moins." }),
          d.articles.length ? tableau("Articles en stock", [
            { titre: "Produit", cellule: nom },
            { titre: "Boutique", cellule: function (a) { return a.boutique || "-"; } },
            { titre: "SKU", cellule: function (a) { return a.sku || "-"; } },
            { titre: "Stock", nombre: true, cellule: function (a) { return a.stock === null ? "Non suivi" : nb(a.stock); } },
            { titre: "État", cellule: function (a) { return badge(libelle(ETATS_STOCK, a.etat), tons[a.etat]); } },
          ], d.articles) : vide("Aucun article pour ces critères.", "fa-boxes-stacked"),
          pages(d.pagination, aller),
          carte("Derniers mouvements", "fa-right-left", d.mouvements.length ? tableau("Derniers mouvements de stock", [
            { titre: "Date", cellule: function (m) { return dateFr(m.date, true); } },
            { titre: "Produit", cellule: nom },
            { titre: "Type", cellule: function (m) { return libelle(MOUVEMENTS, m.type); } },
            { titre: "Variation", nombre: true, cellule: function (m) { return (m.variation > 0 ? "+" : "") + nb(m.variation); } },
            { titre: "Stock après", nombre: true, cellule: function (m) { return nb(m.stock_apres); } },
          ], d.mouvements) : h("p", { text: "Aucun mouvement enregistré." })),
        ];
      },
    });
  }

  function chiffresVentes(v) {
    return chiffres([
      { titre: "Ventes livrées", valeur: fcfa(v.ventes_xof) }, { titre: "Commandes livrées", valeur: nb(v.nb_ventes) },
      { titre: "Commandes reçues", valeur: nb(v.nb_commandes) }, { titre: "Panier moyen", valeur: fcfa(v.panier_moyen_xof) },
    ]);
  }
  const colonnesVentes = function (premiere) {
    return [
      premiere,
      { titre: "Reçues", nombre: true, cellule: function (x) { return nb(x.nb_commandes); } },
      { titre: "Livrées", nombre: true, cellule: function (x) { return nb(x.nb_ventes); } },
      { titre: "Ventes", nombre: true, cellule: function (x) { return fcfa(x.ventes_xof); } },
    ];
  };
  function vueStatistiques(module) {
    return ecran(module, {
      fonction: "partenaire-statistiques",
      filtres: DATES,
      afficher: function (d) {
        const v = d.ventes;
        const jours = v ? v.par_jour.filter(function (j) { return j.nb_commandes > 0; }).reverse() : [];
        return [
          h("p", { class: "aide", text: "Du " + dateFr(d.periode.du) + " au " + dateFr(d.periode.au) + ". Ventes : commandes livrées, hors frais de livraison." }),
          v ? chiffresVentes(v) : h("p", { class: "aide", text: "Votre rôle donne accès aux quantités vendues, sans les montants." }),
          v && v.par_boutique.length > 1 ? carte("Par boutique", "fa-store", tableau("Ventes par boutique", colonnesVentes({ titre: "Boutique", cellule: function (b) { return b.boutique; } }), v.par_boutique)) : null,
          d.produits ? carte("Produits les plus vendus", "fa-ranking-star", d.produits.length ? tableau("Produits les plus vendus", [
            { titre: "Produit", cellule: function (p) { return p.nom; } },
            { titre: "Quantité", nombre: true, cellule: function (p) { return nb(p.quantite); } },
          ].concat(v ? [{ titre: "Ventes", nombre: true, cellule: function (p) { return fcfa(p.ventes_xof); } }] : []), d.produits) : h("p", { text: "Aucune vente livrée sur la période." })) : null,
          v ? carte("Jours avec commandes", "fa-calendar-days", jours.length ? tableau("Ventes par jour", colonnesVentes({ titre: "Jour", cellule: function (j) { return dateFr(j.jour); } }), jours) : h("p", { text: "Aucune commande sur la période." })) : null,
        ];
      },
    });
  }

  function badgeReleve(r) { return badge(r.en_retard ? "En retard" : libelle(STATUTS_RELEVE, r.statut), r.en_retard ? "erreur" : r.statut === "regle" ? "ok" : r.statut === "emis" ? "attention" : ""); }
  function vueFinances(module) {
    return ecran(module, {
      fonction: "partenaire-finances",
      afficher: function (d) {
        const r = d.resume.a_relever;
        return [
          chiffres([
            { titre: "Commissions à relever", valeur: fcfa(r.commission_xof) }, { titre: "Ventes concernées", valeur: fcfa(r.base_xof) }, { titre: "Commandes concernées", valeur: nb(r.nb_commandes) },
          ].concat(d.resume.releves ? [{ titre: "Relevés à régler", valeur: fcfa(d.resume.releves.a_regler.montant_xof), alerte: d.resume.releves.a_regler.nb > 0 }] : [])),
          d.par_boutique.map(function (b) {
            const a = b.abonnement;
            return carte(b.boutique, "fa-store", definitions([
              ["À relever", fcfa(b.a_relever.commission_xof) + " (" + nb(b.a_relever.nb_commandes) + " commande" + (b.a_relever.nb_commandes > 1 ? "s" : "") + ")"],
              ["Plan", b.plan ? b.plan.nom : null], ["Commission", b.plan ? nb(b.plan.commission_pct) + " %" : null],
              ["Abonnement mensuel", b.plan ? fcfa(a ? a.prix_mensuel_xof : b.plan.abonnement_mensuel_xof) : null],
              ["Période en cours", a ? "Depuis le " + dateFr(a.periode_debut) + (a.periode_fin ? ", jusqu'au " + dateFr(a.periode_fin) : "") : null],
            ]));
          }),
          d.par_boutique.length ? null : vide("Aucune boutique rattachée.", "fa-store"),
        ];
      },
    });
  }
  function vueReglements(module, releve) {
    if (releve) {
      return ecranDetail("reglements", "Tous les relevés", "Relevé de commission", "partenaire-finances", { releve: releve }, function (d) {
        const r = d.releve;
        return [
          carte(r.reference, "fa-file-invoice-dollar", definitions([
            ["Statut", badgeReleve(r)], ["Boutique", r.boutique], ["Commandes livrées jusqu'au", dateFr(r.jusqu_au)], ["Ventes concernées", fcfa(r.base_xof)],
            ["Commission", fcfa(r.montant_xof)], ["Échéance", r.echeance ? dateFr(r.echeance) : null],
            ["Réglé le", r.regle_at ? dateFr(r.regle_at) : null], ["Mode de règlement", r.mode_reglement ? libelle(MODES_PAIEMENT, r.mode_reglement) : null], ["Référence de paiement", r.reference_paiement],
          ])),
          d.lignes.length ? tableau("Commandes du relevé", [
            { titre: "Commande", cellule: function (l) { return l.reference || "-"; } },
            { titre: "Date", cellule: function (l) { return dateFr(l.date); } },
            { titre: "Ventes", nombre: true, cellule: function (l) { return fcfa(l.base_xof); } },
            { titre: "Taux", nombre: true, cellule: function (l) { return nb(l.taux) + " %"; } },
            { titre: "Commission", nombre: true, cellule: function (l) { return fcfa(l.commission_xof); } },
          ], d.lignes) : null,
        ];
      });
    }
    return ecran(module, {
      fonction: "partenaire-finances",
      afficher: function (d) {
        if (!d.releves) return vide("Le module Règlements est désactivé pour votre organisation. Contactez la plateforme pour l'activer.", "fa-lock");
        const s = d.resume.releves;
        return [
          chiffres([
            { titre: "À régler", valeur: fcfa(s.a_regler.montant_xof), alerte: s.a_regler.nb > 0 }, { titre: "Dont en retard", valeur: fcfa(s.en_retard.montant_xof), alerte: s.en_retard.nb > 0 }, { titre: "Déjà réglé", valeur: fcfa(s.regles.montant_xof) },
          ]),
          d.releves.length ? tableau("Relevés de commission", [
            { titre: "Relevé", cellule: function (r) { return h("a", { class: "lien", href: "#/reglements/" + encodeURIComponent(r.id) }, r.reference); } },
            { titre: "Boutique", cellule: function (r) { return r.boutique || "-"; } },
            { titre: "Jusqu'au", cellule: function (r) { return dateFr(r.jusqu_au); } },
            { titre: "Échéance", cellule: function (r) { return r.echeance ? dateFr(r.echeance) : "-"; } },
            { titre: "Commission", nombre: true, cellule: function (r) { return fcfa(r.montant_xof); } },
            { titre: "Statut", cellule: badgeReleve },
          ], d.releves) : vide("Aucun relevé pour le moment.", "fa-file-invoice-dollar"),
        ];
      },
    });
  }

  function etoiles(note) {
    return h("span", { class: "etoiles", role: "img", "aria-label": note + " sur 5" }, [1, 2, 3, 4, 5].map(function (i) { return h("i", { class: (i <= note ? "fa-solid" : "fa-regular") + " fa-star", "aria-hidden": "true" }); }));
  }
  function vueAvis(module) {
    return ecran(module, {
      fonction: "partenaire-avis",
      filtres: [{ cle: "note", titre: "Note", tous: "Toutes les notes", options: { 5: "5 sur 5", 4: "4 sur 5", 3: "3 sur 5", 2: "2 sur 5", 1: "1 sur 5" } }],
      afficher: function (d, aller) {
        const r = d.resume;
        return [
          chiffres([{ titre: "Note moyenne", valeur: r.moyenne === null ? "-" : r.moyenne.toLocaleString("fr-FR") + " / 5" }, { titre: "Avis publiés", valeur: nb(r.nb_avis) }]
            .concat([5, 4, 3, 2, 1].map(function (n) { return { titre: n + " sur 5", valeur: nb(r.repartition[n]) }; }))),
          d.avis.length ? d.avis.map(function (a) {
            return h("article", { class: "carte" }, h("div", { class: "entre" }, etoiles(a.note), h("span", { class: "aide", text: (a.boutique ? a.boutique + ", " : "") + dateFr(a.date) })),
              h("p", { class: a.commentaire ? "commentaire" : "aide", text: a.commentaire || "Note sans commentaire." }));
          }) : vide("Aucun avis publié pour ces critères.", "fa-star"),
          pages(d.pagination, aller),
        ];
      },
    });
  }

  function vueJournal(module) {
    return ecran(module, {
      fonction: "partenaire-journal",
      filtres: DATES,
      afficher: function (d, aller) {
        return [
          d.evenements.length ? tableau("Journal d'activité", [
            { titre: "Date", cellule: function (e) { return dateFr(e.date, true); } },
            { titre: "Action", cellule: function (e) { return libelle(ACTIONS_JOURNAL, e.action); } },
            { titre: "Par", cellule: function (e) { return e.auteur || "-"; } },
            { titre: "Boutique", cellule: function (e) { return e.boutique || "-"; } },
          ], d.evenements) : vide("Aucune activité pour ces critères.", "fa-clock-rotate-left"),
          pages(d.pagination, aller),
        ];
      },
    });
  }

  function horaires(b) {
    const noms = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];
    const fermes = Array.isArray(b.jours_fermes) ? b.jours_fermes : [];
    return (b.horaire_debut || "") + " à " + (b.horaire_fin || "") + (fermes.length ? ", fermé : " + fermes.map(function (j) { return noms[j]; }).filter(Boolean).join(", ") : "");
  }
  function vueVitrine(module) {
    return ecran(module, {
      fonction: "partenaire-organisation",
      afficher: function (d) {
        const o = d.organisation;
        return [
          carte(o.nom, "fa-building", definitions([["Téléphone", o.telephone], ["E-mail", o.email], ["Adresse", [o.adresse, o.ville].filter(Boolean).join(", ")]])),
          d.boutiques.length ? d.boutiques.map(function (b) {
            return carte(b.nom_public, "fa-store", definitions([
              ["Statut", badge(libelle(STATUTS_BOUTIQUE, b.statut), b.statut === "active" ? "ok" : "attention")],
              ["Ouverture", b.ouverte === false ? "Fermée" + (b.message_fermeture ? " : " + b.message_fermeture : "") : "Ouverte aux commandes"],
              ["Description", b.description], ["Horaires", b.horaire_debut ? horaires(b) : null],
              ["Téléphone", b.telephone_public], ["WhatsApp", b.whatsapp], ["E-mail", b.email_public],
              ["Adresse", [b.adresse, b.quartier, b.ville].filter(Boolean).join(", ")],
              ["Wave", b.encaissement ? b.encaissement.wave_link : null], ["Orange Money", b.encaissement ? b.encaissement.om_numero : null],
            ]));
          }) : vide("Aucune boutique rattachée.", "fa-store"),
        ];
      },
    });
  }

  function vueClients(module, reference) {
    if (reference) return ecranDetail("clients", "Tous les clients", "Fiche client", "partenaire-clients", { client: reference }, afficherClient);
    return ecran(module, {
      fonction: "partenaire-clients",
      filtres: [{ cle: "q", titre: "Nom ou téléphone", type: "search" }],
      afficher: function (d, aller) {
        return [
          chiffres([{ titre: "Clients", valeur: nb(d.resume.nb_clients) }, { titre: "Avec plusieurs commandes", valeur: nb(d.resume.nb_fideles) }]),
          d.clients.length ? tableau("Clients", [
            { titre: "Client", cellule: function (c) { return h("a", { class: "lien", href: "#/clients/" + encodeURIComponent(c.reference) }, c.nom || "Sans nom"); } },
            { titre: "Téléphone", cellule: function (c) { return c.telephone_masque || "-"; } },
            { titre: "Commandes", nombre: true, cellule: function (c) { return nb(c.nb_commandes); } },
            { titre: "Achats livrés", nombre: true, cellule: function (c) { return fcfa(c.achats_xof); } },
            { titre: "Dernière commande", cellule: function (c) { return dateFr(c.derniere_commande); } },
          ], d.clients) : vide("Aucun client pour ces critères.", "fa-users"),
          pages(d.pagination, aller),
        ];
      },
    });
  }
  function afficherClient(d) {
    const c = d.client;
    return [
      carte(c.nom || "Sans nom", "fa-user", definitions([
        ["Téléphone", c.telephone ? h("a", { class: "lien", href: "tel:" + String(c.telephone).replace(/[^\d+]/g, "") }, c.telephone) : null],
        ["Dernière adresse", [c.adresse, c.ville].filter(Boolean).join(", ")], ["Instructions", c.instructions],
        ["Commandes", nb(c.nb_commandes) + ", dont " + nb(c.nb_livrees) + " livrée" + (c.nb_livrees > 1 ? "s" : "")], ["Achats livrés", fcfa(c.achats_xof)],
      ])),
      tableau("Commandes du client", [
        { titre: "Commande", cellule: function (x) { return aPermission("partenaire.commandes.voir") ? h("a", { class: "lien", href: "#/commandes/" + encodeURIComponent(x.reference) }, x.reference) : x.reference; } },
        { titre: "Date", cellule: function (x) { return dateFr(x.date, true); } },
        { titre: "Boutique", cellule: function (x) { return x.boutique || "-"; } },
        { titre: "Produits", nombre: true, cellule: function (x) { return fcfa(x.montant_xof); } },
        { titre: "Statut", cellule: badgeCommande },
      ], d.commandes),
      d.pagination.pages > 1 ? h("p", { class: "aide", text: "Les " + nb(d.commandes.length) + " commandes les plus récentes sont affichées." }) : null,
    ];
  }

  function vueEquipe(module) {
    return ecran(module, {
      fonction: "partenaire-equipe",
      sansBoutique: true,
      afficher: function (d) {
        return [
          chiffres([{ titre: "Membres", valeur: nb(d.resume.nb_membres) }, { titre: "Accès actifs", valeur: nb(d.resume.nb_actifs) }, { titre: "Propriétaires actifs", valeur: nb(d.resume.nb_proprietaires) }]),
          tableau("Membres de l'équipe", [
            { titre: "Nom", cellule: function (m) { return (m.nom || "-") + (m.vous ? " (vous)" : ""); } },
            { titre: "Identifiant", cellule: function (m) { return m.login || "-"; } },
            { titre: "Rôle", cellule: function (m) { return m.role_libelle; } },
            { titre: "Dernière connexion", cellule: function (m) { return m.derniere_connexion ? dateFr(m.derniere_connexion, true) : "Jamais"; } },
            { titre: "Accès", cellule: function (m) { return [m.actif ? badge("Actif", "ok") : badge("Désactivé", "erreur"), m.pin_a_changer ? [" ", badge("PIN à changer", "attention")] : null]; } },
          ], d.membres),
          h("p", { class: "aide", text: "Pour ajouter un membre ou changer un rôle, contactez l'administration SN Market." }),
        ];
      },
    });
  }

  function vuePromotions(module) {
    return ecran(module, {
      fonction: "partenaire-promotions",
      afficher: function (d, aller) {
        return [
          chiffres([{ titre: "Produits en promotion", valeur: nb(d.resume.nb_produits) }, { titre: "Prix promotionnels", valeur: nb(d.resume.nb_prix_promotionnels) }, { titre: "Remise la plus forte", valeur: nb(d.resume.remise_max_pct) + " %" }]),
          d.promotions.length ? tableau("Prix promotionnels", [
            { titre: "Produit", cellule: function (p) { return h("span", { class: "produit" }, image(p.image), h("span", { text: p.nom + (p.options ? " (" + p.options + ")" : "") })); } },
            { titre: "Boutique", cellule: function (p) { return p.boutique || "-"; } },
            { titre: "Prix normal", nombre: true, cellule: function (p) { return fcfa(p.prix_xof); } },
            { titre: "Prix promotionnel", nombre: true, cellule: function (p) { return fcfa(p.prix_promotionnel_xof); } },
            { titre: "Remise", nombre: true, cellule: function (p) { return nb(p.remise_pct) + " %"; } },
          ], d.promotions) : vide("Aucun prix promotionnel en vigueur.", "fa-tags"),
          pages(d.pagination, aller),
          h("p", { class: "aide", text: "Ces prix s'appliquent sans date de fin. Les promotions programmées ne sont pas encore disponibles." }),
        ];
      },
    });
  }

  function vueAssistance(module) {
    return ecran(module, {
      fonction: "partenaire-assistance",
      sansBoutique: true,
      afficher: function (d) {
        const c = d.contact, whatsapp = String(c.whatsapp || "").replace(/\D/g, "");
        return [
          whatsapp || c.telephone || c.email ? carte("Joindre SN Market", "fa-headset", definitions([
            ["Téléphone", c.telephone ? h("a", { class: "lien", href: "tel:" + c.telephone.replace(/[^\d+]/g, "") }, c.telephone) : null],
            ["E-mail", c.email ? h("a", { class: "lien", href: "mailto:" + c.email }, c.email) : null],
          ]), whatsapp ? h("p", { class: "actions" }, h("a", { class: "btn", href: "https://wa.me/" + whatsapp, target: "_blank", rel: "noopener noreferrer" }, h("i", { class: "fa-brands fa-whatsapp", "aria-hidden": "true" }), "Écrire sur WhatsApp")) : null)
            : vide("Aucun contact n'est renseigné pour le moment.", "fa-headset"),
          h("p", { class: "aide", text: "Précisez votre boutique et la référence de la commande. Ne donnez jamais votre code PIN. Le suivi des demandes en ligne n'est pas encore disponible." }),
        ];
      },
    });
  }

  const TYPES_NOTIFICATION = { commande: "Commandes", avis: "Avis", releve: "Relevés" };
  function vueNotifications(module) {
    const icones = { commande: "fa-bag-shopping", avis: "fa-star", releve: "fa-file-invoice-dollar" };
    const titre = function (n) {
      if (n.type === "commande") return "Commande " + n.reference + " reçue, " + fcfa(n.montant_xof);
      if (n.type === "avis") return "Nouvel avis : " + n.note + " sur 5";
      return "Relevé " + n.reference + " émis, " + fcfa(n.montant_xof);
    };
    const lien = function (n) { return n.type === "avis" ? "#/avis" : (n.type === "commande" ? "#/commandes/" : "#/reglements/") + encodeURIComponent(n.cible); };
    return ecran(module, {
      fonction: "partenaire-notifications",
      filtres: [{ cle: "type", titre: "Type", tous: "Tous les types", options: TYPES_NOTIFICATION }].concat(DATES),
      afficher: function (d, aller) {
        return [
          h("p", { class: "aide", text: "Du " + dateFr(d.periode.du) + " au " + dateFr(d.periode.au) + "." }),
          d.notifications.length ? tableau("Notifications", [
            { titre: "Date", cellule: function (n) { return dateFr(n.date, true); } },
            { titre: "Événement", cellule: function (n) { return h("a", { class: "lien", href: lien(n) }, icone(icones[n.type]), " " + titre(n)); } },
            { titre: "Boutique", cellule: function (n) { return n.boutique || "-"; } },
          ], d.notifications) : vide(d.types.length ? "Aucun événement pour ces critères." : "Votre rôle ne reçoit pas de notification pour le moment.", "fa-bell"),
          pages(d.pagination, aller),
        ];
      },
    });
  }

  /* Accueil : un bloc par droit. Un module désactivé n'affiche rien. */
  function blocsAccueil() {
    const zones = [];
    const bloc = function (perm, fonction, params, afficher) {
      if (!aPermission(perm)) return;
      const zone = h("div", { class: "zone" });
      zones.push(zone);
      remplir(zone, fonction, params, afficher, true);
    };
    bloc("partenaire.commandes.voir", "partenaire-commandes", { limite: "1" }, function (d) {
      const c = d.compteurs;
      return carte("Commandes à suivre", "fa-bag-shopping", definitions([["Nouvelles", nb(c.nouvelle)], ["En préparation", nb(c.preparation)], ["En livraison", nb(c.livraison)]]),
        h("p", { class: "actions" }, h("a", { class: "btn btn-secondaire", href: "#/commandes" }, "Voir les commandes")));
    });
    bloc("partenaire.stock.voir", "partenaire-stock", { limite: "1" }, function (d) {
      const e = d.resume.par_etat;
      return carte("Stock à surveiller", "fa-boxes-stacked", definitions([["Ruptures", nb(e.rupture)], ["Stock faible", nb(e.faible)], ["Indisponibles", nb(e.indisponible)]]),
        h("p", { class: "actions" }, h("a", { class: "btn btn-secondaire", href: "#/stock" }, "Voir le stock")));
    });
    bloc("partenaire.commandes.voir", "partenaire-statistiques", {}, function (d) {
      return carte("30 derniers jours", "fa-chart-line", definitions([["Ventes livrées", fcfa(d.ventes.ventes_xof)], ["Commandes reçues", nb(d.ventes.nb_commandes)], ["Panier moyen", fcfa(d.ventes.panier_moyen_xof)]]),
        h("p", { class: "actions" }, h("a", { class: "btn btn-secondaire", href: "#/statistiques" }, "Voir les statistiques")));
    });
    return zones.length ? h("div", { class: "grille blocs" }, zones) : null;
  }

  const ECRANS = {
    commandes: vueCommandes, produits: vueProduits, stock: vueStock, statistiques: vueStatistiques, finances: vueFinances,
    reglements: vueReglements, vitrine: vueVitrine, avis: vueAvis, journal: vueJournal,
    clients: vueClients, equipe: vueEquipe, promotions: vuePromotions, assistance: vueAssistance, notifications: vueNotifications,
  };

  function vueProfil() {
    const compte = etat.compte || {};
    const quand = compte.derniere_connexion ? new Date(compte.derniere_connexion).toLocaleString("fr-FR") : "Première connexion";
    return h("div", {},
      enTete("Mon profil"),
      h("div", { class: "carte" },
        h("dl", { class: "liste-def" },
          h("dt", { text: "Nom" }), h("dd", { text: compte.nom || "" }),
          h("dt", { text: "Identifiant" }), h("dd", { text: compte.login || "" }),
          h("dt", { text: "Organisation" }), h("dd", { text: etat.active ? etat.active.nom : "Aucune" }),
          h("dt", { text: "Rôle" }), h("dd", { text: etat.active ? (ROLES[etat.active.role] || etat.active.role) : "" }),
          h("dt", { text: "Dernière connexion" }), h("dd", { text: quand })),
        h("div", { class: "actions" },
          h("button", { class: "btn", type: "button", onclick: function () { etat.pinForce = false; etat.message = null; etat.vue = "pin"; rendre(); } }, icone("fa-key"), "Changer mon code PIN"),
          h("button", { class: "btn btn-secondaire", type: "button", onclick: function () { deconnecter(); } }, icone("fa-right-from-bracket"), "Se déconnecter"))));
  }

  async function deconnecter() {
    if (etat.token) { try { await appeler({ action: "deconnexion" }, true); } catch (e) { /* session déjà close */ } }
    sortir("Vous êtes déconnecté.");
  }

  /* ---------- Rendu ---------- */
  function rendre() {
    const racine = document.getElementById("app");
    let noeud;
    if (etat.vue === "connexion") noeud = vueConnexion();
    else if (etat.vue === "pin") noeud = vuePin();
    else if (etat.vue === "coque") noeud = etat.organisations.length === 0 || !etat.active ? vueAucune() : vueCoque();
    else noeud = h("p", { class: "chargement" }, icone("fa-circle-notch fa-spin"), " Chargement");
    racine.replaceChildren(noeud);
    const titre = racine.querySelector("h1");
    if (titre) titre.focus({ preventScroll: true });
    document.title = "Espace partenaire - SN Market";
  }

  async function demarrer() {
    const sauvegarde = stockage.lire();
    if (!sauvegarde || !sauvegarde.token || !sauvegarde.exp || Date.now() > sauvegarde.exp) {
      stockage.effacer(); etat.vue = "connexion"; return rendre();
    }
    etat.token = sauvegarde.token; etat.exp = sauvegarde.exp;
    const corps = { action: "profil" };
    if (sauvegarde.organisation_id) corps.organisation_id = sauvegarde.organisation_id;
    const r = await appeler(corps, true);
    if (r.status === 200) {
      appliquerSession(r.data);
      etat.vue = etat.pinForce ? "pin" : "coque";
      sauver();
      return rendre();
    }
    if (etat.vue === "pin") return;
    if (r.status === 403 && sauvegarde.organisation_id) {
      /* L'organisation mémorisée n'est plus accessible : on repart d'une session propre. */
      return sortir("Votre accès a changé. Reconnectez-vous.");
    }
    if (etat.vue !== "connexion") sortir(r.status === 0 ? r.data.error : null);
  }

  window.addEventListener("hashchange", function () { if (etat.vue === "coque") { etat.message = null; rendre(); } });
  setInterval(function () { if (etat.token && etat.exp && Date.now() > etat.exp) sortir("Votre session a expiré. Reconnectez-vous."); }, 60000);
  demarrer();
})();
