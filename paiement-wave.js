/* Paiement Wave déclaré : éléments communs à la boutique, au suivi, à l'espace vendeur et à l'admin.
   Le client paie dans son application Wave puis donne la référence ; le vendeur vérifie et décide.
   Tout le texte passe par textContent. */
(function () {
  "use strict";
  const MOTIFS = ["Référence introuvable dans Wave", "Montant reçu incorrect", "Paiement non reçu"];
  const STATUTS = {
    declare: { texte: "Paiement déclaré", icone: "fa-hourglass-half", classe: "attente" },
    confirme: { texte: "Paiement confirmé", icone: "fa-circle-check", classe: "ok" },
    refuse: { texte: "Paiement refusé", icone: "fa-circle-xmark", classe: "refus" },
    a_payer: { texte: "Paiement à faire", icone: "fa-mobile-screen-button", classe: "attente" },
    annule: { texte: "Paiement annulé", icone: "fa-ban", classe: "neutre" },
  };

  function el(tag, classe, texte) {
    const e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texte !== undefined && texte !== null) e.textContent = String(texte);
    return e;
  }
  function icone(nom) { const i = el("i", "fa-solid " + nom); i.setAttribute("aria-hidden", "true"); return i; }
  function bouton(classe, nomIcone, texte, action) {
    const b = el("button", classe); b.type = "button";
    b.append(icone(nomIcone), " " + texte);
    b.addEventListener("click", action);
    return b;
  }
  const fcfa = n => Number(n || 0).toLocaleString("fr-FR") + " FCFA";

  /** Même règle que le serveur : 8 à 30 caractères, avec au moins une lettre. */
  function normaliser(v) {
    const ref = String(v || "").replace(/\s+/g, "").toUpperCase();
    return /^[A-Z0-9_-]{8,30}$/.test(ref) && /[A-Z]/.test(ref) ? ref : null;
  }
  /** Seule une adresse de paiement Wave peut être ouverte. */
  function lienSur(v) {
    try { const u = new URL(String(v || "")); return u.protocol === "https:" && u.hostname === "pay.wave.com" ? u.href : null; }
    catch { return null; }
  }

  /** Aide visuelle : où lire la référence dans l'application Wave (reçu dessiné, valeurs fictives). */
  function aide() {
    const d = el("details", "pw-aide");
    const s = el("summary"); s.append(icone("fa-circle-question"), " Où trouver la référence ?"); d.append(s);
    const ol = el("ol");
    ["Ouvrez Wave : le paiement est en haut de la liste.", "Touchez ce paiement pour voir le reçu.", "Copiez la ligne « ID de transaction »."]
      .forEach(t => ol.append(el("li", "", t)));
    const recu = el("div", "pw-recu");
    recu.setAttribute("role", "img"); recu.setAttribute("aria-label", "Exemple de reçu Wave : la référence est sur la ligne ID de transaction");
    const tete = el("div", "pw-recu-tete"); tete.append(icone("fa-receipt"), " Exemple de reçu"); recu.append(tete);
    [["Montant", "5 000 FCFA"], ["Statut", "Effectué"], ["ID de transaction", "T_EXEMPLE123", true]].forEach(([k, v, cible]) => {
      const l = el("div", cible ? "pw-cible" : ""); l.append(el("span", "", k), el("b", "", v));
      if (cible) l.append(icone("fa-arrow-left"));
      recu.append(l);
    });
    d.append(ol, recu, el("p", "pw-note", "La référence figure aussi dans le SMS de Wave, si vous en recevez un."));
    return d;
  }

  /** Bloc « payer cette boutique » : montant exact, ouverture de Wave et saisie de la référence. */
  function blocPayer(o) {
    const id = "pwRef" + (o.suffixe ?? "");
    const bloc = el("div", "pw-bloc");
    if (o.boutique) bloc.append(el("div", "pw-boutique", o.boutique));
    const m = el("p", "pw-montant", "Montant exact à payer : "); const b = el("strong", "", fcfa(o.montant));
    m.append(b); bloc.append(m);
    const lien = lienSur(o.lien);
    const champ = el("input"); champ.type = "text"; champ.maxLength = 40; champ.autocomplete = "off"; champ.id = id;
    champ.setAttribute("autocapitalize", "characters"); champ.spellcheck = false; champ.placeholder = "Ex. T_EXEMPLE123"; champ.value = o.valeur || "";
    const actions = el("div", "pw-actions");
    actions.append(bouton("pw-btn", "fa-copy", "Copier le montant", async e => {
      const libelle = e.currentTarget.lastChild;
      try { await navigator.clipboard.writeText(String(o.montant)); libelle.textContent = " Montant copié"; }
      catch { libelle.textContent = " Saisissez " + o.montant; }
    }));
    if (lien) actions.append(bouton("pw-btn pw-principal", "fa-arrow-up-right-from-square", "Ouvrir Wave", () => window.open(lien, "_blank", "noopener")));
    const label = el("label", "", "Référence de la transaction"); label.htmlFor = champ.id;
    const erreur = el("p", "pw-erreur"); erreur.setAttribute("role", "alert");
    champ.addEventListener("input", () => { erreur.textContent = ""; });
    bloc.append(actions, label, champ, erreur);
    return { bloc, champ, erreur };
  }

  /** Carte d'état du paiement pour la page de suivi. `declarer(sous_commande, reference)` retourne une promesse. */
  function blocSuivi(p, plusieurs, declarer) {
    const s = STATUTS[p.statut] || STATUTS.annule;
    const c = el("section", "pw-suivi " + s.classe);
    const t = el("div", "pw-titre"); t.append(icone(s.icone), " " + s.texte); c.append(t);
    if (plusieurs && !p.declarable) c.append(el("div", "pw-boutique", p.boutique));
    if (p.statut === "declare") c.append(el("p", "", `${fcfa(p.montant)} à ${p.boutique}, référence se terminant par ${p.reference_fin}. La boutique vérifie dans son application Wave.`));
    if (p.statut === "confirme") c.append(el("p", "", `La boutique a bien reçu ${fcfa(p.montant)}.`));
    if (p.statut === "refuse") {
      const m = el("p"); m.append(el("b", "", "Motif : "), p.motif || "non précisé"); c.append(m);
      c.append(el("p", "", `La référence se terminant par ${p.reference_fin || "?"} n'a pas été acceptée. Si vous avez déjà payé, ne payez pas une seconde fois : vérifiez la référence et corrigez-la ici.`));
    }
    if (p.declarable) {
      const f = blocPayer({ boutique: p.boutique, montant: p.montant, lien: p.lien_wave, suffixe: p.sous_commande });
      const envoyer = bouton("pw-btn pw-principal pw-large", "fa-check", p.statut === "refuse" ? "Envoyer la référence corrigée" : "J'ai payé, déclarer", async () => {
        const ref = normaliser(f.champ.value);
        if (!ref) { f.erreur.textContent = "Référence invalide : 8 à 30 lettres et chiffres, comme dans le reçu Wave."; f.champ.focus(); return; }
        envoyer.disabled = true;
        try { await declarer(p.sous_commande, ref); }
        catch (e) { f.erreur.textContent = e.message || "Envoi impossible"; envoyer.disabled = false; }
      });
      c.append(f.bloc, aide(), envoyer);
    }
    return c;
  }

  const aVerifier = c => Boolean(c && c.statut !== "annulee" && c.paiement && c.paiement.id && c.paiement.mode !== "especes_livraison"
    && ["initie", "en_attente"].includes(c.paiement.statut));

  /** Carte du paiement pour le vendeur et l'admin. `o` : { decider(paiement, statut, motif), peutDecider, admin } */
  function blocVerification(c, o) {
    const p = c.paiement, attente = aVerifier(c);
    if (!p) {
      const r = el("div", "pw-vendeur neutre"); r.append(icone("fa-circle-info"), " Aucun paiement déclaré"); return r;
    }
    const cle = attente || !p.id ? "declare" : p.statut === "confirme" ? "confirme" : p.statut === "echec" ? "refuse" : "annule";
    const s = STATUTS[cle];
    const r = el("div", "pw-vendeur " + s.classe);
    const t = el("div", "pw-titre"); t.append(icone(s.icone), ` ${s.texte}${attente ? " : à vérifier" : ""}`); r.append(t);
    const l = el("dl");
    const ligne = (k, v, classe) => { l.append(el("dt", "", k), el("dd", classe || "", v)); };
    ligne("Montant attendu", fcfa(c.total), "pw-gros");
    ligne("Référence " + (p.mode === "wave" ? "Wave" : p.mode || ""), p.ref || "non donnée", "pw-ref");
    if (cle === "refuse" && p.motif_rejet) ligne("Motif du refus", p.motif_rejet);
    r.append(l);
    if (attente) r.append(el("p", "pw-note", "Ouvrez votre application Wave : la référence et le montant doivent être identiques."));
    if (cle === "refuse") r.append(el("p", "pw-note", "Le client voit ce motif et peut envoyer une autre référence."));
    if (!o.peutDecider || !p.id) return r;
    const zone = el("div", "pw-actions");
    const lancer = async (statut, motif) => {
      zone.querySelectorAll("button").forEach(b => { b.disabled = true; });
      try { await o.decider(p, statut, motif || ""); } finally { zone.querySelectorAll("button").forEach(b => { b.disabled = false; }); }
    };
    if (attente) {
      zone.append(bouton("pw-btn pw-ok", "fa-circle-check", "Paiement reçu", () => lancer("confirme")));
      zone.append(bouton("pw-btn pw-non", "fa-circle-xmark", "Refuser", async () => { const motif = await demanderMotif(c); if (motif) lancer("echec", motif); }));
    } else if (cle === "refuse" && o.admin) {
      zone.append(bouton("pw-btn", "fa-rotate-left", "Confirmer malgré le refus", () => lancer("confirme")));
    }
    if (zone.childElementCount) r.append(zone);
    return r;
  }

  /** Motif obligatoire : un motif courant se choisit d'un geste, un autre s'écrit. Résout null si on renonce. */
  function demanderMotif(c) {
    return new Promise(resolve => {
      const avant = document.activeElement;
      const fond = el("div", "pw-fond"); const boite = el("div", "pw-boite");
      boite.setAttribute("role", "dialog"); boite.setAttribute("aria-modal", "true"); boite.setAttribute("aria-labelledby", "pwMotifTitre");
      const h = el("h2", "", "Refuser ce paiement ?"); h.id = "pwMotifTitre";
      const fermer = v => { document.removeEventListener("keydown", clavier, true); fond.remove(); if (avant && avant.focus) avant.focus(); resolve(v); };
      const clavier = e => { if (e.key === "Escape") { e.stopPropagation(); fermer(null); } };
      boite.append(h, el("p", "pw-note", `${c.id} : ${fcfa(c.total)}, référence ${c.paiement.ref || "non donnée"}. Choisissez le motif : le client le verra.`));
      MOTIFS.forEach(m => boite.append(bouton("pw-btn pw-non pw-large", "fa-circle-xmark", m, () => fermer(m))));
      const label = el("label", "", "Autre motif"); label.htmlFor = "pwMotif";
      const champ = el("input"); champ.id = "pwMotif"; champ.maxLength = 200;
      const erreur = el("p", "pw-erreur"); erreur.setAttribute("role", "alert");
      const actions = el("div", "pw-actions");
      actions.append(bouton("pw-btn", "fa-arrow-left", "Retour", () => fermer(null)),
        bouton("pw-btn pw-non", "fa-circle-xmark", "Refuser", () => { const v = champ.value.trim(); if (v) fermer(v); else { erreur.textContent = "Le motif est obligatoire."; champ.focus(); } }));
      boite.append(label, champ, erreur, actions); fond.append(boite); document.body.append(fond);
      document.addEventListener("keydown", clavier, true);
      boite.querySelector("button").focus();
    });
  }

  /** Place la carte du paiement dans chaque commande affichée (repères data-paiement). */
  function completer(racine, commandes, o) {
    racine.querySelectorAll("[data-paiement]").forEach(r => {
      const c = commandes.find(x => x.id === r.dataset.paiement);
      if (c) r.replaceChildren(blocVerification(c, o));
    });
  }

  window.SNMPaiementWave = { normaliser, lienSur, aide, blocPayer, blocSuivi, aVerifier, completer, demanderMotif };
})();
