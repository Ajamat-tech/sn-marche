import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { nouvelleBase, charger, jeton, appel } from "./harness.mjs";

const B1 = "00000000-0000-4000-8000-0000000000b1", ORG = "00000000-0000-4000-8000-0000000000a1";
const db = nouvelleBase();
db.t.organisations = [{ id: ORG, nom: "P" }];
db.t.boutiques = [{ id: B1, organisation_id: ORG, slug: "pieds-nus", nom_public: "Pieds Nus", statut: "en_attente", plan_code: "starter", modes_livraison: ["plateforme"], categories: [], est_boutique_proprietaire: false }];
db.t.boutiques_compteurs = [{ boutique_id: B1, nb_produits: 12, nb_vendeurs: 1, nb_commandes: 0, nb_bannieres: 0 }];
const mk = (id, nom, role, equipe_role, extra = {}) => ({ id, login: nom.toLowerCase(), nom, role, equipe_role: equipe_role ?? null, actif: true, pin_salt: "s", pin_hash: "h", created_at: "2026-01-01", ...extra });
db.t.comptes = [
  mk("own", "Owner", "admin"),                 // compte historique sans rôle d'équipe = propriétaire
  mk("acq", "Acq", "admin", "acquisition"),
  mk("fin", "Fin", "admin", "finance"),
  mk("lec", "Lec", "admin", "lecture"),
  mk("resp", "Resp", "admin", "responsable"),
  mk("cat", "Cat", "admin", "catalogue"),
  mk("v1", "Vendeur", "staff"),
  mk("part", "Part", "partner", null, { token_version: 0, pin_a_changer: false }),
  mk("liv", "Livreur", "livreur"),
];
const T = {};
for (const [k, id, nom, role] of [["root", "root", "Root", "admin"], ["own", "own", "Owner", "admin"], ["acq", "acq", "Acq", "admin"], ["fin", "fin", "Fin", "admin"], ["lec", "lec", "Lec", "admin"], ["resp", "resp", "Resp", "admin"], ["cat", "cat", "Cat", "admin"], ["v1", "v1", "Vendeur", "staff"], ["part", "part", "Part", "partner"], ["liv", "liv", "Livreur", "livreur"]])
  T[k] = await jeton({ sub: id, nom, role, ...(role === "partner" ? { token_version: 0 } : {}) });
const H = {};
for (const f of ["admin-boutiques", "admin-comptes", "admin-journal", "admin-parametres", "admin-produits", "admin-commissions", "admin-contenu", "admin-equipe", "admin-acces", "admin-alertes", "boutique-media"]) H[f] = await charger(f);
const call = (f, m, t, c, q = "") => appel(H[f], m, f + q, t, c);
const st = async (p) => (await p).status;

// --- Rôles et permissions côté serveur ---
assert.equal(await st(call("admin-boutiques", "GET", T.v1)), 401);            // vendeur : jamais
assert.equal(await st(call("admin-boutiques", "GET", T.root)), 200);          // root = propriétaire
assert.equal(await st(call("admin-boutiques", "GET", T.lec)), 200);           // lecture : voir
assert.equal(await st(call("admin-boutiques", "POST", T.lec, { id: B1, nom_public: "X" })), 403);
let r = await call("admin-boutiques", "POST", T.lec, { id: B1, nom_public: "X" });
let e = await r.json(); assert.equal(e.code, "permission_refusee"); assert.equal(e.permission, "boutiques.modifier"); assert.equal(e.accordable, true);
assert.equal(await st(call("admin-journal", "GET", T.acq)), 403);
assert.equal(await st(call("admin-journal", "GET", T.resp)), 200);
assert.equal(await st(call("admin-commissions", "GET", T.acq)), 403);
assert.equal(await st(call("admin-commissions", "GET", T.fin)), 200);
assert.equal(await st(call("admin-produits", "POST", T.fin, { name: "Riz", category: "epicerie", price: 500 })), 403);
assert.equal(await st(call("admin-produits", "GET", T.cat)), 200);
assert.equal(await st(call("admin-parametres", "POST", T.acq, { frais_zone_a: 1000 })), 403);
assert.equal(await st(call("admin-contenu", "POST", T.cat, { section: "annonce", valeur: {} })), 403);
assert.equal(await st(call("admin-contenu", "GET", T.cat)), 200);
assert.equal(await st(call("admin-alertes", "GET", T.fin)), 200);

// --- Boutiques : acquisition crée mais ne publie ni ne supprime ni ne change le plan ---
r = await call("admin-boutiques", "POST", T.acq, { nom_public: "Nouvelle", statut: "en_attente", plan_code: "starter" });
assert.equal(r.status, 201, JSON.stringify(await r.clone().json()));
const nid = (await r.json()).id;
assert.equal(await st(call("admin-boutiques", "POST", T.acq, { id: nid, statut: "active" })), 403);
assert.equal(await st(call("admin-boutiques", "POST", T.acq, { id: nid, plan_code: "business" })), 403);
assert.equal(await st(call("admin-boutiques", "POST", T.acq, { action: "supprimer", id: nid, confirmation: "Nouvelle" })), 403);
assert.equal(await st(call("admin-boutiques", "POST", T.resp, { action: "supprimer", id: nid, confirmation: "Nouvelle" })), 403); // jamais pour le responsable
assert.equal(await st(call("admin-boutiques", "POST", T.resp, { id: B1, statut: "active", om_numero: "770001122" })), 200);       // publier : oui
db.t.boutiques[0].statut = "suspendue"; db.t.boutiques_compteurs[0].nb_produits = 0;
assert.equal(await st(call("admin-boutiques", "POST", T.resp, { id: B1, statut: "active", forcer: true })), 403);              // forcer : propriétaire
assert.equal(await st(call("admin-boutiques", "POST", T.own, { id: B1, statut: "active", forcer: true })), 200);

// --- Finance : règle mais ne touche pas aux boutiques ---
assert.equal(await st(call("admin-boutiques", "POST", T.fin, { id: B1, nom_public: "Z" })), 403);

// --- Média boutique : admin-espace, droits par permission ---
assert.equal(await st(call("boutique-media", "GET", T.lec, undefined, "?boutique_id=" + B1)), 200);
assert.equal(await st(call("boutique-media", "POST", T.lec, { action: "logo_retirer", boutique_id: B1 })), 403);
assert.equal(await st(call("boutique-media", "GET", T.v1)), 409);              // vendeur sans boutique : pas de passe-droit

// --- Comptes vendeurs vs équipe ---
assert.equal(await st(call("admin-comptes", "GET", T.fin)), 403);
r = await call("admin-comptes", "GET", T.acq); assert.equal(r.status, 200);
assert.ok((await r.json()).every((c) => c.role !== "admin"), "l'acquisition ne voit pas les comptes de l'équipe");
assert.equal(await st(call("admin-comptes", "POST", T.acq, { action: "creer", login: "boss", nom: "B", role: "admin", pin: "1234", boutique_id: B1 })), 403);
assert.equal(await st(call("admin-comptes", "POST", T.acq, { action: "pin", id: "own", pin: "9999" })), 403);   // ne peut pas réinitialiser le PIN du propriétaire
assert.equal(await st(call("admin-comptes", "POST", T.acq, { action: "pin", id: "v1", pin: "9999" })), 200);
// Un compte partenaire est hors de admin-comptes : invisible et intouchable, même par le propriétaire.
const comptesOwn = await (await call("admin-comptes", "GET", T.own)).json();
assert.ok(!comptesOwn.some((c) => c.id === "part"), "le compte partenaire reste hors de admin-comptes");
for (const action of [{ action: "pin", id: "part", pin: "9999" }, { action: "actif", id: "part", actif: false }, { action: "boutique", id: "part", boutique_id: B1 }])
  assert.equal(await st(call("admin-comptes", "POST", T.own, action)), 403);
assert.equal(await st(call("admin-comptes", "POST", T.own, { action: "creer", login: "part2", nom: "Part 2", role: "partner", pin: "1234", boutique_id: B1 })), 403);

// --- Équipe ---
r = await call("admin-equipe", "GET", T.acq, undefined, "?moi=1");
let moi = await r.json();
assert.equal(moi.role, "acquisition"); assert.ok(moi.permissions.includes("boutiques.creer")); assert.ok(!moi.permissions.includes("journal.voir"));
assert.equal(await st(call("admin-equipe", "GET", T.acq)), 403);
assert.equal(await st(call("admin-equipe", "POST", T.resp, { action: "creer", login: "x1", nom: "X", pin: "1234", role_equipe: "lecture" })), 403);
r = await call("admin-equipe", "POST", T.own, { action: "creer", login: "awa", nom: "Awa", pin: "123456", role_equipe: "relation" });
assert.equal(r.status, 200); const awaId = (await r.json()).id;
assert.equal(await st(call("admin-equipe", "POST", T.own, { action: "creer", login: "awa", nom: "Awa", pin: "123456", role_equipe: "relation" })), 409);
assert.equal(await st(call("admin-equipe", "POST", T.own, { action: "creer", login: "bad", nom: "B", pin: "12", role_equipe: "relation" })), 400);
assert.equal(await st(call("admin-equipe", "POST", T.own, { action: "creer", login: "bad2", nom: "B", pin: "1234", role_equipe: "dieu" })), 400);
assert.equal(await st(call("admin-equipe", "POST", T.own, { action: "role", id: "own", role_equipe: "lecture" })), 400);   // pas son propre rôle
assert.equal(await st(call("admin-equipe", "POST", T.own, { action: "role", id: awaId, role_equipe: "finance" })), 200);
assert.equal(db.t.comptes.find((c) => c.id === awaId).equipe_role, "finance");
assert.equal(await st(call("admin-equipe", "POST", T.own, { action: "actif", id: "own", actif: false })), 400);
assert.equal(await st(call("admin-equipe", "POST", T.own, { action: "actif", id: awaId, actif: false })), 200);
const tokAwa = await jeton({ sub: awaId, nom: "Awa", role: "admin" });
assert.equal(await st(call("admin-boutiques", "GET", tokAwa)), 401);                         // suspendue : accès coupé aussitôt
db.t.comptes.find((c) => c.id === awaId).actif = true;
assert.ok(db.t.journal === undefined || true);

// --- Un membre d'équipe n'entre pas dans l'espace vendeur ---
const { verifyActeur } = await import("../supabase/functions/_shared/auth.ts");
const { roleEquipe, exiger, permissionsDe } = await import("../supabase/functions/_shared/permissions.ts");
const reqDe = (t) => new Request("https://x", { headers: { authorization: "Bearer " + t } });
assert.equal(await verifyActeur(reqDe(T.acq), ["staff", "admin"], db), null);                // refusé dans une fonction vendeur
assert.ok(await verifyActeur(reqDe(T.acq), ["admin"], db));                                  // accepté en espace admin
assert.ok(await verifyActeur(reqDe(T.own), ["staff", "admin"], db));                         // propriétaire : inchangé
// Un jeton partenaire n'entre ni dans l'espace staff ni dans l'espace admin.
assert.equal(await verifyActeur(reqDe(T.part), ["staff", "admin"], db), null);
assert.equal(await verifyActeur(reqDe(T.part), ["admin"], db), null);
const partActeur = await verifyActeur(reqDe(T.part), ["partner"], db);
assert.ok(partActeur);
assert.equal(await roleEquipe(db, partActeur), "partner");                                    // jamais de repli proprietaire
assert.deepEqual(await permissionsDe(db, partActeur), { role: "partner", permissions: [], temporaires: [] });
const refusPart = await exiger(db, partActeur, "tableau.voir");
assert.ok(refusPart); assert.equal(refusPart.status, 403);
const refusPartJson = await refusPart.json();
assert.equal(refusPartJson.code, "permission_refusee"); assert.equal(refusPartJson.role, "partner"); assert.equal(refusPartJson.accordable, false);

// --- Demandes d'accès ---
r = await call("admin-acces", "POST", T.lec, { action: "demander", permission: "boutiques.modifier", motif: "ok" });
assert.equal(r.status, 400);                                                                  // motif trop court
assert.equal(await st(call("admin-acces", "POST", T.lec, { action: "demander", permission: "equipe.gerer", motif: "je veux gérer" })), 400);   // jamais accordable
assert.equal(await st(call("admin-acces", "POST", T.lec, { action: "demander", permission: "inconnue.x", motif: "je veux gérer" })), 400);
assert.equal(await st(call("admin-acces", "POST", T.lec, { action: "demander", permission: "boutiques.voir", motif: "je l'ai déjà" })), 400);
r = await call("admin-acces", "POST", T.lec, { action: "demander", permission: "boutiques.modifier", motif: "Corriger le numéro WhatsApp de Pieds Nus" });
assert.equal(r.status, 200); const dem = (await r.json()).id;
assert.equal(await st(call("admin-acces", "POST", T.lec, { action: "demander", permission: "boutiques.modifier", motif: "Corriger le numéro WhatsApp" })), 409);
// compteur chez les approbateurs
moi = await (await call("admin-equipe", "GET", T.own, undefined, "?moi=1")).json(); assert.equal(moi.a_traiter, 1);
moi = await (await call("admin-equipe", "GET", T.acq, undefined, "?moi=1")).json(); assert.equal(moi.a_traiter, 0);
// décision : pas son propre, pas sans droit
assert.equal(await st(call("admin-acces", "POST", T.lec, { action: "decider", id: dem, decision: "accorder" })), 403);
assert.equal(await st(call("admin-acces", "POST", T.acq, { action: "decider", id: dem, decision: "accorder" })), 403);
// accorder une seule fois
assert.equal(await st(call("admin-boutiques", "POST", T.lec, { id: B1, nom_public: "Pieds Nus 2" })), 403);
r = await call("admin-acces", "POST", T.resp, { action: "decider", id: dem, decision: "accorder", duree: "une_fois" });
assert.equal(r.status, 200);
assert.equal(await st(call("admin-acces", "POST", T.resp, { action: "decider", id: dem, decision: "refuser" })), 409);       // déjà traitée
// GET ne consomme pas ; la première modification passe ; la seconde est refusée
assert.equal(await st(call("admin-boutiques", "GET", T.lec)), 200);
assert.equal(await st(call("admin-boutiques", "POST", T.lec, { id: B1, nom_public: "Pieds Nus 2" })), 200);
assert.equal(await st(call("admin-boutiques", "POST", T.lec, { id: B1, nom_public: "Pieds Nus 3" })), 403);
assert.equal(db.t.demandes_acces.find((d) => d.id === dem).usages_restants, 0);
// 24 h : valable plusieurs fois, puis expire
r = await call("admin-acces", "POST", T.lec, { action: "demander", permission: "catalogue.modifier", motif: "Ajouter des produits" });
const dem2 = (await r.json()).id;
await call("admin-acces", "POST", T.own, { action: "decider", id: dem2, decision: "accorder", duree: "24h" });
assert.equal(await st(call("admin-produits", "POST", T.lec, { name: "Riz", category: "epicerie", price: 500 })), 200);
assert.equal(await st(call("admin-produits", "POST", T.lec, { name: "Riz 2", category: "epicerie", price: 600 })), 200);
db.t.demandes_acces.find((d) => d.id === dem2).expire_le = new Date(Date.now() - 1000).toISOString();
assert.equal(await st(call("admin-produits", "POST", T.lec, { name: "Riz 3", category: "epicerie", price: 700 })), 403);
// refus avec motif visible ; annulation par le demandeur
r = await call("admin-acces", "POST", T.lec, { action: "demander", permission: "finance.regler", motif: "Régler le relevé" });
const dem3 = (await r.json()).id;
assert.equal(await st(call("admin-acces", "POST", T.resp, { action: "decider", id: dem3, decision: "accorder" })), 403);    // le responsable n'a pas finance.regler
assert.equal(await st(call("admin-acces", "POST", T.own, { action: "decider", id: dem3, decision: "refuser", reponse: "Voir avec la finance" })), 200);
let mes = await (await call("admin-acces", "GET", T.lec)).json();
assert.equal(mes.mes_demandes.find((d) => d.id === dem3).statut, "refusee"); assert.equal(mes.mes_demandes.find((d) => d.id === dem3).reponse, "Voir avec la finance");
r = await call("admin-acces", "POST", T.lec, { action: "demander", permission: "parametres.modifier", motif: "Changer les frais" });
const dem4 = (await r.json()).id;
assert.equal(await st(call("admin-acces", "POST", T.acq, { action: "annuler", id: dem4 })), 403);
assert.equal(await st(call("admin-acces", "POST", T.lec, { action: "annuler", id: dem4 })), 200);
// révocation d'une autorisation active
r = await call("admin-acces", "POST", T.lec, { action: "demander", permission: "journal.voir", motif: "Vérifier une action" });
const dem5 = (await r.json()).id;
await call("admin-acces", "POST", T.own, { action: "decider", id: dem5, decision: "accorder", duree: "7j" });
assert.equal(await st(call("admin-journal", "GET", T.lec)), 200);
assert.equal(await st(call("admin-acces", "POST", T.own, { action: "revoquer", id: dem5 })), 200);
assert.equal(await st(call("admin-journal", "GET", T.lec)), 403);
// demande sans réponse depuis plus de 7 jours -> expirée
r = await call("admin-acces", "POST", T.lec, { action: "demander", permission: "finance.emettre", motif: "Émettre les relevés" });
const dem6 = (await r.json()).id; db.t.demandes_acces.find((d) => d.id === dem6).created_at = new Date(Date.now() - 8 * 86400000).toISOString();
await call("admin-acces", "GET", T.lec);
assert.equal(db.t.demandes_acces.find((d) => d.id === dem6).statut, "expiree");
// journal
const actions = db.t.journal.map((j) => j.action);
for (const a of ["acces.demande", "acces.accorde", "acces.refuse", "acces.annule", "acces.revoque", "equipe.cree", "equipe.role", "equipe.suspendu"]) assert.ok(actions.includes(a), a);

// --- Commandes : lues par l'admin via les fonctions « vendeur » ---
for (const f of ["vendeur-commandes", "vendeur-statut"]) H[f] = await charger(f);
assert.notEqual(await st(call("vendeur-commandes", "GET", T.relation ?? T.cat)), 401);       // un membre n'est plus éjecté
assert.equal(await st(call("vendeur-commandes", "GET", T.cat)), 403);                        // catalogue : pas de commandes
assert.notEqual(await st(call("vendeur-commandes", "GET", T.fin)), 403);                     // finance : lecture
assert.equal(await st(call("vendeur-statut", "POST", T.lec, { id: "CMD-ABCD1234", statut: "preparation" })), 403);
assert.equal(await st(call("vendeur-statut", "POST", T.fin, { id: "CMD-ABCD1234", statut: "preparation" })), 403);
assert.notEqual(await st(call("vendeur-statut", "POST", T.resp, { id: "CMD-ABCD1234", statut: "preparation" })), 403);
assert.equal(await st(call("vendeur-commandes", "GET", T.v1)), 200);                         // vendeur inchangé

// --- Un rôle livreur ne franchit ni les fonctions admin ni celles qui appliquent les permissions ---
const FONCTIONS_ADMIN_TESTEES = [
  "admin-acces", "admin-alertes", "admin-avis", "admin-boutiques", "admin-commissions",
  "admin-comptes", "admin-contenu", "admin-equipe", "admin-journal", "admin-livreurs",
  "admin-missions", "admin-organisations", "admin-parametres", "admin-partenaires", "admin-produits", "admin-visuels",
];
for (const f of [...FONCTIONS_ADMIN_TESTEES, "boutique-media"]) {
  H[f] = await charger(f);
  assert.equal(await st(call(f, "GET", T.liv)), 401, `${f} doit refuser un livreur`);
}
assert.equal(await st(call("vendeur-commandes", "GET", T.liv)), 401);
assert.equal(await st(call("vendeur-statut", "POST", T.liv, { id: "CMD-ABCD1234", statut: "preparation" })), 401);

// --- Catalogue et stock : permissions des membres d'équipe ---
for (const f of ["vendeur-catalogue", "vendeur-image", "vendeur-produit", "vendeur-produit-variantes", "vendeur-stock", "vendeur-variantes"]) H[f] = await charger(f);
for (const id of ["own", "fin", "lec", "resp", "cat", "v1"]) db.t.comptes.find((c) => c.id === id).boutique_id = B1;
db.t.comptes.push({ ...mk("rel", "Relation", "admin", "relation"), boutique_id: B1 }, { ...mk("vlec", "Vendeur lecture", "staff", "lecture"), boutique_id: B1 });
T.rel = await jeton({ sub: "rel", nom: "Relation", role: "admin" });
T.vlec = await jeton({ sub: "vlec", nom: "Vendeur lecture", role: "staff" });
db.t.produits = [...(db.t.produits ?? []), { id: "riz-test", name: "Riz test", price: 500, category: "epicerie", actif: true, boutique_proprietaire_id: null }];

assert.equal(await st(call("vendeur-catalogue", "GET", T.lec)), 200);
assert.equal(await st(call("vendeur-catalogue", "GET", T.rel)), 200);
assert.equal(await st(call("vendeur-catalogue", "GET", T.vlec)), 200);
assert.equal(await st(call("vendeur-catalogue", "GET", T.fin)), 403);
assert.equal(await st(call("vendeur-catalogue", "GET", T.liv)), 401);
for (const [f, corps] of [["vendeur-image", {}], ["vendeur-produit", {}], ["vendeur-produit-variantes", {}], ["vendeur-variantes", {}]]) {
  for (const t of [T.lec, T.rel, T.vlec]) assert.equal(await st(call(f, "POST", t, corps)), 403, `${f} doit refuser un rôle sans droit d'écriture`);
  assert.equal(await st(call(f, "POST", T.cat, corps)), 400, `${f} doit laisser passer catalogue.modifier avant de valider le corps`);
  assert.equal(await st(call(f, "POST", T.liv, corps)), 401, `${f} doit refuser un livreur`);
}
for (const t of [T.lec, T.rel, T.vlec]) assert.equal(await st(call("vendeur-catalogue", "POST", t, { produit_id: "riz-test", prix_xof: 500 })), 403);
r = await call("vendeur-catalogue", "POST", T.cat, { produit_id: "riz-test", prix_xof: 500 });
assert.equal(r.status, 201, JSON.stringify(await r.clone().json()));
for (const t of [T.lec, T.rel, T.vlec]) assert.equal(await st(call("vendeur-stock", "POST", t, { id: "riz-test", disponible: false })), 403);
assert.equal(await st(call("vendeur-stock", "POST", T.liv, { id: "riz-test", disponible: false })), 401);
assert.equal(await st(call("vendeur-stock", "POST", T.cat, { id: "riz-test", disponible: false })), 200);
assert.equal(await st(call("vendeur-stock", "POST", T.resp, { id: "riz-test", disponible: true })), 200);
assert.equal(await st(call("vendeur-stock", "POST", T.v1, { id: "riz-test", disponible: false })), 200);

// --- A6 : compatibilité des comptes historiques sans rôle d'équipe ---
// Un admin ou un staff dont equipe_role est nul reste propriétaire de secours :
// lecture autorisée et écriture autorisée (le corps invalide prouve le passage de la permission).
for (const t of [T.own, T.v1]) {
  assert.equal(await st(call("vendeur-catalogue", "GET", t)), 200, "catalogue lisible sans equipe_role");
  for (const f of ["vendeur-image", "vendeur-produit", "vendeur-produit-variantes", "vendeur-variantes", "vendeur-stock"]) {
    assert.equal(await st(call(f, "POST", t, {})), 400, `${f} doit laisser passer un compte sans equipe_role`);
  }
  assert.equal(await st(call("vendeur-catalogue", "POST", t, {})), 400, "vendeur-catalogue doit laisser passer un compte sans equipe_role");
}

// --- Contrôle statique des fonctions qui importent permissions.ts ---
const dossierFonctions = new URL("../supabase/functions/", import.meta.url);
const importateursPermissions = readdirSync(dossierFonctions, { withFileTypes: true })
  .filter((entree) => entree.isDirectory() && entree.name !== "_shared")
  .map((entree) => entree.name)
  .filter((nom) => {
    try {
      return /\.\.\/_shared\/(permissions|partenaire)\.ts/.test(readFileSync(new URL(`${nom}/index.ts`, dossierFonctions), "utf8"));
    } catch {
      return false;
    }
  })
  .sort();
assert.deepEqual(importateursPermissions, [
  ...FONCTIONS_ADMIN_TESTEES,
  "boutique-media", "paiement-verifier",
  "partenaire-assistance",
  "partenaire-auth",
  "partenaire-avis",
  "partenaire-catalogue",
  "partenaire-clients",
  "partenaire-commandes",
  "partenaire-equipe",
  "partenaire-finances",
  "partenaire-journal",
  "partenaire-notifications",
  "partenaire-organisation",
  "partenaire-promotions",
  "partenaire-statistiques",
  "partenaire-stock",
  "push-envoyer",
  "vendeur-catalogue",
  "vendeur-commandes",
  "vendeur-image",
  "vendeur-produit",
  "vendeur-produit-variantes",
  "vendeur-statut",
  "vendeur-stock",
  "vendeur-variantes",
].sort(), "tout nouvel importateur de permissions.ts doit être audité ici");

for (const nom of importateursPermissions) {
  let source = readFileSync(new URL(`${nom}/index.ts`, dossierFonctions), "utf8");
  if (nom.startsWith("partenaire-") && nom !== "partenaire-auth") {
    // Fonctions de lecture partenaire : tout passe par le socle, dont l'accès est audité comme les autres.
    assert.match(source, /^Deno\.serve\(lecturePartenaire\(\{ permission: "partenaire\.[a-z]+\.voir", module: /m, `${nom} doit passer par lecturePartenaire`);
    source = readFileSync(new URL("_shared/partenaire.ts", dossierFonctions), "utf8");
    assert.match(source, /verifyActeur\(req, \["partner"\], db\)/, "socle partenaire : rôle partner uniquement");
  }
  if (nom === "push-envoyer") {
    assert.match(source, /memeSecret\([^\n]*config\.cron_secret/, "push-envoyer : secret cron comparé explicitement");
    continue;
  }
  const appelsVerify = source.split("\n").filter((ligne) => /verifyActeur\(\s*req\s*,\s*\[/.test(ligne));
  assert.ok(appelsVerify.length > 0, `${nom} importe permissions.ts sans verifyActeur`);
  for (const ligne of appelsVerify) {
    const roles = [...ligne.match(/verifyActeur\(\s*req\s*,\s*\[([^\]]*)\]/, ligne)[1].matchAll(/["']([^"']+)["']/g)].map((m) => m[1]);
    assert.ok(!roles.includes("livreur"), `${nom} accepte le rôle livreur`);
    if (roles.includes("staff") && roles.includes("admin")) {
      assert.match(ligne, /\{\s*equipe:\s*true\s*\}/, `${nom} doit exiger { equipe: true } pour staff/admin`);
    }
  }
}
console.log("equipe.test OK");
