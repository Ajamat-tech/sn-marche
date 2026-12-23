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
    { id: "promotions", titre: "Promotions", icone: "fa-tags", perm: "partenaire.promotions.voir", texte: "Promotions en cours et à venir." },
    { id: "vitrine", titre: "Vitrine", icone: "fa-store", perm: "partenaire.boutiques.modifier", texte: "Ce que voient vos clients : identité, horaires, contacts." },
    { id: "avis", titre: "Avis", icone: "fa-star", perm: "partenaire.avis.voir", texte: "Avis de vos clients et réponses." },
    { id: "equipe", titre: "Équipe", icone: "fa-user-group", perm: "partenaire.equipe.voir", texte: "Membres de l'organisation et leurs rôles." },
    { id: "assistance", titre: "Assistance", icone: "fa-headset", perm: "partenaire.assistance.voir", texte: "Vos demandes à l'équipe SN Market." },
    { id: "notifications", titre: "Notifications", icone: "fa-bell", perm: "partenaire.notifications.voir", texte: "Alertes et messages de votre organisation." },
    { id: "journal", titre: "Journal", icone: "fa-clock-rotate-left", perm: "partenaire.journal.voir", texte: "Historique des actions de l'organisation." },
  ];

  const etat = {
    token: null, exp: 0, compte: null, organisations: [], active: null, permissions: [],
    vue: "chargement", message: null, pinForce: false,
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
  async function appeler(corps, avecJeton) {
    if (!API_URL) return { status: 0, data: { error: "Le service n'est pas configuré." } };
    if (avecJeton && etat.exp && Date.now() > etat.exp) {
      sortir("Votre session a expiré. Reconnectez-vous.");
      return { status: 401, data: {} };
    }
    const entetes = { "Content-Type": "application/json" };
    if (avecJeton && etat.token) entetes.Authorization = "Bearer " + etat.token;
    let reponse;
    try {
      reponse = await fetch(API_URL + "/partenaire-auth", { method: "POST", headers: entetes, body: JSON.stringify(corps) });
    } catch (e) {
      return { status: 0, data: { error: "Connexion impossible. Vérifiez votre réseau et réessayez." } };
    }
    let data = {};
    try { data = await reponse.json(); } catch (e) { data = {}; }
    if (avecJeton && reponse.status === 401) {
      sortir("Votre session a expiré. Reconnectez-vous.");
    } else if (avecJeton && reponse.status === 403 && data && data.code === "pin_a_changer") {
      etat.pinForce = true; etat.vue = "pin"; rendre();
    }
    return { status: reponse.status, data: data || {} };
  }

  function sortir(message) {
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
      sauver();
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
    return vueModule(module);
  }

  function vueAccueil() {
    const accessibles = modulesAccessibles().filter(function (m) { return m.id !== "accueil"; });
    const role = etat.active ? (ROLES[etat.active.role] || etat.active.role) : "";
    return h("div", {},
      enTete("Bonjour" + (prenom() ? " " + prenom() : ""), etat.active ? etat.active.nom : ""),
      h("div", { class: "carte", style: "margin-bottom:12px" },
        h("h2", {}, icone("fa-id-badge"), "Votre accès"),
        h("p", {}, "Rôle : ", h("span", { class: "badge", text: role }))),
      h("div", { class: "grille" }, accessibles.map(function (m) {
        return h("a", { class: "carte", href: "#/" + m.id, style: "text-decoration:none;color:inherit" },
          h("h2", {}, icone(m.icone), m.titre), h("p", { text: m.texte }));
      })));
  }

  function vueModule(module) {
    return h("div", {},
      enTete(module.titre, module.texte),
      h("div", { class: "carte vide" }, icone("fa-plug-circle-bolt"),
        h("p", { text: "Cette section est en cours de raccordement aux données de votre organisation." }),
        h("p", { class: "aide", text: "Elle s'affichera ici dès sa mise en service." })));
  }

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
