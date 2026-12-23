// Espace partenaire L3 (lecture seule) : accès, cloisonnement par organisation et boutique, permissions, agrégats.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { nouvelleBase, charger, jeton } from "./harness.mjs";
import { ROLES_PARTENAIRE } from "./functions/_shared/permissions.ts";

const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ORG_A = uuid(1), ORG_B = uuid(2), ORG_VIDE = uuid(3), ORG_SUSPENDUE = uuid(4);
const A1 = uuid(11), A2 = uuid(12), B1 = uuid(21);
const ROLES = ["proprietaire", "responsable", "acquisition", "catalogue", "relation", "logistique", "finance", "lecture"];
assert.deepEqual(Object.keys(ROLES_PARTENAIRE), ROLES);
const compteDe = Object.fromEntries(ROLES.map((r, i) => [r, uuid(100 + i)]));
const BI = uuid(120), PB = uuid(121), VIDE = uuid(122), NOUVEAU = uuid(123), INACTIF = uuid(124), RETIRE = uuid(125), SUSPENDU = uuid(126), STAFF = uuid(127), ADMIN = uuid(128), LIVREUR = uuid(129);

const FONCTIONS = {
  "partenaire-organisation": ["partenaire.organisation.voir", "module.tableau"],
  "partenaire-commandes": ["partenaire.commandes.voir", "module.commandes"],
  "partenaire-catalogue": ["partenaire.catalogue.voir", "module.catalogue"],
  "partenaire-stock": ["partenaire.stock.voir", "module.stock"],
  "partenaire-statistiques": ["partenaire.tableau.voir", "module.statistiques"],
  "partenaire-finances": ["partenaire.finance.voir", "module.finance"],
  "partenaire-avis": ["partenaire.avis.voir", "module.avis"],
  "partenaire-journal": ["partenaire.journal.voir", "module.journal"],
};

const db = nouvelleBase();
db.projeter = true;
const compte = (id, extra = {}) => ({
  id, login: "c" + id.slice(-4), nom: "Compte " + id.slice(-3), role: "partner", equipe_role: null, actif: true,
  pin_salt: "s", pin_hash: "h", boutique_id: null, pin_a_changer: false, token_version: 0, ...extra,
});
const membre = (id, organisation_id, compte_id, role, extra = {}) => ({ id, organisation_id, compte_id, role, actif: true, created_at: "2026-01-01T00:00:00.000Z", ...extra });
db.t.comptes = [
  ...ROLES.map((r) => compte(compteDe[r])),
  compte(BI), compte(PB), compte(VIDE), compte(NOUVEAU, { pin_a_changer: true }), compte(INACTIF, { actif: false }), compte(RETIRE), compte(SUSPENDU),
  compte(STAFF, { role: "staff", boutique_id: A1 }), compte(ADMIN, { role: "admin" }), compte(LIVREUR, { role: "livreur" }),
];
db.t.organisations = [
  { id: ORG_A, nom: "Alpha", type: "partenaire", statut: "actif", telephone: "770000001", email: "a@exemple.sn", adresse: null, ville: "Dakar", pays: "SN", metadata: { interne: "NE_PAS_EXPOSER" }, created_at: "2026-01-01T00:00:00.000Z" },
  { id: ORG_B, nom: "Beta", type: "partenaire", statut: "actif" },
  { id: ORG_VIDE, nom: "Vide", type: "partenaire", statut: "actif" },
  { id: ORG_SUSPENDUE, nom: "Suspendue", type: "partenaire", statut: "suspendu" },
];
db.t.membres_organisation = [
  ...ROLES.map((r, i) => membre("m" + i, ORG_A, compteDe[r], r)),
  membre("bi1", ORG_A, BI, "lecture"), membre("bi2", ORG_B, BI, "proprietaire"),
  membre("pb", ORG_B, PB, "proprietaire"), membre("vi", ORG_VIDE, VIDE, "proprietaire"),
  membre("no", ORG_A, NOUVEAU, "proprietaire"), membre("in", ORG_A, INACTIF, "proprietaire"),
  membre("re", ORG_A, RETIRE, "proprietaire", { actif: false }), membre("su", ORG_SUSPENDUE, SUSPENDU, "proprietaire"),
];
const boutique = (id, organisation_id, nom_public, extra = {}) => ({ id, organisation_id, slug: nom_public.toLowerCase(), nom_public, statut: "active", plan_code: "starter", wave_link: "https://pay.exemple/" + nom_public, om_numero: "77", ...extra });
db.t.boutiques = [boutique(A1, ORG_A, "Un"), boutique(A2, ORG_A, "Deux", { statut: "suspendue" }), boutique(B1, ORG_B, "Rivale")];
db.t.organisation_configuration = [];

const JOUR = "2026-12-10", T = (h) => `${JOUR}T${h}:00:00.000Z`;
db.t.commandes_principales = [
  { id: "cp1", reference: "MC-1", client_user_id: "SECRET_USER", client_nom: "Fatou", client_telephone: "771112233", adresse_livraison: "Rue 10", ville_livraison: "Dakar", instructions_livraison: null, date_livraison: null, heure_livraison: null, total_commande_xof: 999999 },
  { id: "cp2", reference: "MC-2", client_nom: "Ibou", client_telephone: "774445566", adresse_livraison: "Rue 20" },
];
const sc = (id, boutique_id, statut, montant, created_at, cp = "cp1") => ({
  id, reference: "SMC-" + id, commande_principale_id: cp, boutique_id, statut, paiement_statut: "en_attente", mode_livraison: "plateforme",
  montant_produits_xof: montant, frais_livraison_xof: 1000, total_a_payer_xof: montant + 1000, created_at,
});
db.t.sous_commandes = [
  sc("S1", A1, "livree", 5000, T("08")), sc("S2", A2, "livree", 3000, T("09"), "cp2"), sc("S3", A1, "prete", 7000, T("10")),
  sc("S4", A1, "refusee", 100, T("11")), sc("S5", A1, "livree", 4000, "2026-10-01T08:00:00.000Z"),
  sc("SB", B1, "livree", 88888, T("08")),
];
db.t.commandes = [
  { id: "CMD-H1", boutique_id: A1, nom: "Awa", tel: "778889900", adresse: "Rue 30", heure: "10:00", panier: [{ name: "Riz", price: 1000, quantity: 2 }], sous_total: 2000, frais_livraison: 1000, total: 3000, statut: "livree", ip: "SECRET_IP", created_at: T("12") },
  { id: "CMD-H2", boutique_id: A1, nom: "Awa", tel: "778889900", adresse: "Rue 30", heure: "10:00", panier: [], sous_total: 0, frais_livraison: 0, total: 0, statut: "annulee", motif_annulation: "Doublon", created_at: T("13") },
  { id: "CMD-B", boutique_id: B1, nom: "Autre", tel: "0", adresse: "x", heure: "x", panier: [], sous_total: 77777, frais_livraison: 0, total: 77777, statut: "livree", created_at: T("12") },
];
const ligne = (id, s, produit_id, nom, quantite, prix) => ({ id, sous_commande_id: s, produit_id, nom_produit_snapshot: nom, sku_snapshot: produit_id, prix_unitaire_xof: prix, quantite, montant_client_xof: prix * quantite });
db.t.sous_commande_lignes = [
  ligne("l1", "S1", "riz", "Riz (5 kg)", 5, 1000), ligne("l2", "S2", "the", "Thé", 3, 1000), ligne("l3", "S3", "the", "Thé", 7, 1000), ligne("l4", "SB", "rival", "Rival", 99, 100),
];
db.t.paiements = [{ id: "p1", sous_commande_id: "S1", nature: "produits", mode_paiement: "wave", reference_prestataire: "REF1", montant_xof: 5000, statut: "confirme" }];
db.t.missions_logistiques = [{ id: "ml", sous_commande_id: "S1", code_livraison: "SECRET_CODE" }];

db.t.produits = [
  { id: "riz", name: "Riz", category: "epicerie", img: "r.png", actif: true, boutique_proprietaire_id: null },
  { id: "the", name: "Thé", category: "boisson", img: "t.png", actif: true, boutique_proprietaire_id: A2 },
  { id: "seul", name: "Sans offre", category: "epicerie", img: "s.png", actif: true, boutique_proprietaire_id: A1 },
  { id: "vieux", name: "Archivé", category: "epicerie", img: "v.png", actif: false, boutique_proprietaire_id: A1 },
  { id: "rival", name: "Rival", category: "epicerie", img: "x.png", actif: true, boutique_proprietaire_id: B1 },
];
const offre = (id, boutique_id, produit_id, extra = {}) => ({ id, boutique_id, produit_id, sku_boutique: "sku-" + id, prix_xof: 1000, prix_promotionnel_xof: null, gestion_stock: true, stock_disponible: 50, est_disponible: true, statut: "active", mis_en_avant: false, couleur: null, taille: null, updated_at: T("08"), ...extra });
db.t.offres_boutique = [
  offre("o1", A1, "riz", { stock_disponible: 0 }), offre("o2", A2, "riz", { stock_disponible: 4, prix_promotionnel_xof: 900 }), offre("o3", A2, "the", { gestion_stock: false, stock_disponible: null }),
  offre("o4", A1, "the", { statut: "archivee", stock_disponible: 0 }), offre("o5", A1, "vieux"), offre("oB", B1, "rival", { stock_disponible: 0 }),
];
db.t.product_variants = [
  { id: "v1", boutique_id: A1, produit_id: "seul", sku: "seul-m", options: { taille: "M" }, price_fcfa: 2000, promo_price_fcfa: null, stock: 20, actif: true, est_disponible: true, updated_at: T("08") },
  { id: "v2", boutique_id: A1, produit_id: "seul", sku: "seul-l", options: { taille: "L" }, price_fcfa: 2000, promo_price_fcfa: null, stock: null, actif: false, est_disponible: false, updated_at: T("08") },
];
const mouvement = (id, src, created_at) => ({ id, ...src, type_mouvement: "sortie", variation: -1, stock_avant: 2, stock_apres: 1, motif: "Commande client", acteur_user_id: "SECRET_USER", created_at });
db.t.stocks_mouvements = [mouvement("mv1", { offre_id: "o1" }, T("08")), mouvement("mv2", { variante_id: "v1" }, T("10")), mouvement("mv3", { offre_id: "o4" }, T("09")), mouvement("mvB", { offre_id: "oB" }, T("11"))];

db.t.commissions_eligibles = [
  { commission_id: "c1", boutique_id: A1, base_eligible_xof: 5000, montant_commission_xof: 500 },
  { commission_id: "c2", boutique_id: A2, base_eligible_xof: 3000, montant_commission_xof: 300 },
  { commission_id: "cB", boutique_id: B1, base_eligible_xof: 88888, montant_commission_xof: 8888 },
];
const RA = uuid(51), RB = uuid(52);
const releve = (id, boutique_id, statut, montant_xof, echeance, created_at) => ({ id, reference: "REL-" + id.slice(-2), boutique_id, jusqu_au: JOUR, nb_commandes: 1, base_xof: montant_xof * 10, montant_xof, statut, echeance, note: "SECRET_NOTE", cree_par: "SECRET_ADMIN", created_at });
db.t.releves_commission = [
  releve(RA, A1, "emis", 400, "2026-01-01", T("08")), releve(uuid(53), A2, "emis", 200, "2999-01-01", T("09")),
  releve(uuid(54), A1, "regle", 100, "2026-01-01", T("07")), releve(uuid(55), A1, "annule", 9, "2026-01-01", T("06")), releve(RB, B1, "emis", 8888, "2026-01-01", T("08")),
];
db.t.commissions = [{ id: "k1", sous_commande_id: "S5", boutique_id: A1, base_eligible_xof: 4000, taux_snapshot: "10.00", montant_commission_xof: 400, releve_id: RA }];
db.t.plans_boutiques = [{ code: "starter", nom: "Starter", commission_pct: "10.00", abonnement_mensuel_xof: 0 }];
db.t.abonnements_boutiques = [{ id: "ab1", boutique_id: A1, plan_code: "starter", statut: "actif", prix_mensuel_snapshot_xof: 0, commission_pct_snapshot: "10.00", periode_debut: "2026-01-01", mode_renouvellement: "manuel" }];

const avis = (id, b, note, extra = {}) => ({ id, sous_commande_id: "S1", auteur_type: "client", auteur_user_id: "SECRET_USER", cible_type: "boutique", cible_boutique_id: b, note, commentaire: "Avis " + id, visibilite: "public", statut: "publie", created_at: T("08"), ...extra });
db.t.evaluations = [avis("e1", A1, 5), avis("e2", A1, 4, { created_at: T("10"), commentaire: " " }), avis("e3", A2, 1, { created_at: T("09") }), avis("e4", A1, 1, { statut: "en_attente" }), avis("e5", A1, 1, { statut: "masque" }), avis("e6", A1, 1, { visibilite: "prive" }), avis("eB", B1, 1)];

const jrn = (id, organisation_id, boutique_id, action, acteur_role, acteur_nom, created_at) => ({ id, organisation_id, boutique_id, action, ressource: "x", ressource_id: null, acteur_id: "SECRET_USER", acteur_nom, acteur_role, avant: { tel: "SECRET_AVANT" }, apres: { tel: "SECRET_APRES" }, created_at });
db.t.journal = [
  jrn(1, ORG_A, null, "connexion", "partner", "Awa", T("08")), jrn(2, ORG_A, A1, "stock.modifie", "staff", "Vendeur Un", T("09")),
  jrn(3, ORG_A, A2, "boutique.modifie", "admin", "SECRET_ADMIN", T("10")), jrn(4, ORG_B, B1, "connexion", "partner", "Rival", T("11")), jrn(5, null, A1, "stock.modifie", "staff", "Sans organisation", T("12")),
];

const H = {};
for (const f of Object.keys(FONCTIONS)) H[f] = await charger(f);
const jetonDe = (sub, extra = {}) => jeton({ sub, nom: "x", role: "partner", boutique_id: null, token_version: 0, ...extra });
const get = async (f, params, token, methode = "GET") => {
  const r = await H[f](new Request(`https://x.supabase.co/functions/v1/${f}?${new URLSearchParams(params)}`, { method: methode, headers: token ? { authorization: "Bearer " + token } : {} }));
  const brut = await r.text();
  return { status: r.status, brut, cache: r.headers.get("cache-control"), d: brut ? JSON.parse(brut) : null };
};
const attendre = async (promesse, status, code) => {
  const r = await promesse;
  assert.equal(r.status, status, r.brut);
  if (code) assert.equal(r.d.code, code);
  return r;
};
const PROPRIO = await jetonDe(compteDe.proprietaire);
const lireA = async (f, params = {}, token = PROPRIO) => (await attendre(get(f, { organisation_id: ORG_A, ...params }, token), 200)).d;
const avant = JSON.stringify(db.t);

// ---------- Contrôles communs aux huit fonctions ----------
for (const [f, [permission, module]] of Object.entries(FONCTIONS)) {
  assert.equal((await get(f, {}, null, "OPTIONS")).status, 204);
  for (const m of ["POST", "PUT", "PATCH", "DELETE"]) assert.equal((await get(f, {}, PROPRIO, m)).status, 405, `${f} ${m}`);

  await attendre(get(f, {}, null), 401);
  await attendre(get(f, {}, PROPRIO.slice(0, -3) + "AAA"), 401);
  await attendre(get(f, {}, await jetonDe(compteDe.proprietaire, { token_version: 1 })), 401);
  await attendre(get(f, {}, await jeton({ sub: compteDe.proprietaire, nom: "x", role: "partner" })), 401);
  await attendre(get(f, {}, await jetonDe(INACTIF)), 401);
  await attendre(get(f, {}, await jeton({ sub: STAFF, nom: "x", role: "staff" })), 401);
  await attendre(get(f, {}, await jeton({ sub: ADMIN, nom: "x", role: "admin" })), 401);
  await attendre(get(f, {}, await jeton({ sub: LIVREUR, nom: "x", role: "livreur" })), 401);
  await attendre(get(f, {}, await jeton({ sub: "root", nom: "x", role: "admin" })), 401);
  await attendre(get(f, {}, await jetonDe(NOUVEAU)), 403, "pin_a_changer");

  await attendre(get(f, { organisation_id: "x" }, PROPRIO), 400, "organisation_invalide");
  await attendre(get(f, { boutique_id: "x" }, PROPRIO), 400, "boutique_invalide");
  await attendre(get(f, { organisation_id: ORG_B }, PROPRIO), 403, "organisation_hors_portee");
  await attendre(get(f, { organisation_id: ORG_A, boutique_id: B1 }, PROPRIO), 403, "boutique_hors_portee");
  await attendre(get(f, { organisation_id: ORG_A, boutique_id: B1 }, await jetonDe(BI)), 403, "boutique_hors_portee");
  await attendre(get(f, {}, await jetonDe(RETIRE)), 403, "organisation_hors_portee");
  await attendre(get(f, {}, await jetonDe(SUSPENDU)), 403, "organisation_hors_portee");

  for (const role of ROLES) {
    const autorise = ROLES_PARTENAIRE[role].permissions.includes(permission);
    const r = await get(f, { organisation_id: ORG_A }, await jetonDe(compteDe[role]));
    assert.equal(r.status, autorise ? 200 : 403, `${f} ${role}`);
    if (!autorise) assert.deepEqual([r.d.code, r.d.permission], ["permission_refusee", permission]);
  }

  // Cloisonnement et absence de données internes.
  const r = await attendre(get(f, { organisation_id: ORG_A }, PROPRIO), 200);
  assert.equal(r.cache, "no-store");
  assert.doesNotMatch(r.brut, /SECRET|NE_PAS_EXPOSER|Rival|88888|77777|8888/, f);
  assert.ok(!r.brut.includes(B1) && !r.brut.includes(ORG_B), f);
  const seule = await attendre(get(f, { organisation_id: ORG_A, boutique_id: A2 }, PROPRIO), 200);
  assert.deepEqual(seule.d.boutiques.map((b) => b.id), [A2]);
  assert.ok(!seule.brut.includes(A1), f);
  assert.equal((await attendre(get(f, {}, await jetonDe(VIDE)), 200)).d.boutiques.length, 0);

  // Module : clé absente ou actif=true = actif ; seul actif=false désactive.
  const config = (cle, valeur, organisation_id = ORG_A) => { db.t.organisation_configuration = [{ organisation_id, cle, valeur }]; };
  for (const valeur of [{ actif: true }, {}, null]) { config(module, valeur); await attendre(get(f, { organisation_id: ORG_A }, PROPRIO), 200); }
  config(module, { actif: false }, ORG_B); await attendre(get(f, { organisation_id: ORG_A }, PROPRIO), 200);
  for (const m of new Set([module, "module.tableau"])) {
    config(m, { actif: false });
    assert.equal((await attendre(get(f, { organisation_id: ORG_A }, PROPRIO), 403, "module_desactive")).d.module, m);
  }
  // Sans organisation demandée : la première dont l'espace est actif, comme partenaire-auth.
  config("module.tableau", { actif: false });
  assert.equal((await attendre(get(f, {}, await jetonDe(BI)), 200)).d.organisation.id, ORG_B);
  db.t.organisation_configuration = [];

  // Une panne de lecture donne une erreur, jamais un total partiel.
  const from = db.from;
  const tables = new Set();
  db.from = (t) => { tables.add(t); return from(t); };
  await get(f, { organisation_id: ORG_A }, PROPRIO);
  for (const panne of tables) {
    if (panne === "comptes") continue; // compte illisible : 401, testé par partenaire-auth
    db.from = (t) => { const q = from(t); if (t === panne) q.run = () => ({ data: null, count: null, error: { message: "panne simulée" } }); return q; };
    const e = await get(f, { organisation_id: ORG_A }, PROPRIO);
    assert.equal(e.status, 500, `${f} ${panne}`);
    assert.deepEqual(e.d, { error: "Erreur serveur" });
  }
  db.from = from;
}

// ---------- Organisation ----------
let d = await lireA("partenaire-organisation");
assert.equal(d.organisation.nom, "Alpha");
assert.equal(d.organisation.role, "proprietaire");
assert.deepEqual(d.resume, { nb_boutiques: 2, nb_boutiques_actives: 1, nb_membres: 11 });
assert.equal(Object.keys(d.modules).length, 15);
assert.ok(Object.values(d.modules).every((v) => v === true));
assert.deepEqual(d.boutiques.map((b) => b.nom_public), ["Deux", "Un"]);
assert.equal(d.boutiques[1].encaissement.om_numero, "77");
db.t.organisation_configuration = [{ organisation_id: ORG_A, cle: "module.stock", valeur: { actif: false } }];
d = await lireA("partenaire-organisation", {}, await jetonDe(compteDe.acquisition));
assert.equal(d.modules["module.stock"], false);
assert.equal(d.modules["module.avis"], true);
assert.equal(d.resume.nb_membres, null);
assert.ok(!JSON.stringify(d).includes("om_numero") && !JSON.stringify(d).includes("pay.exemple"));
db.t.organisation_configuration = [];

// ---------- Commandes ----------
d = await lireA("partenaire-commandes");
assert.deepEqual(d.commandes.map((c) => c.reference), ["CMD-H2", "CMD-H1", "SMC-S4", "SMC-S3", "SMC-S2", "SMC-S1", "SMC-S5"]);
assert.deepEqual(d.compteurs, { nouvelle: 0, preparation: 1, livraison: 0, livree: 4, annulee: 2 });
assert.deepEqual(d.pagination, { page: 1, limite: 50, total: 7, pages: 1 });
assert.deepEqual([d.commandes[3].statut, d.commandes[3].statut_detail, d.commandes[3].nb_articles], ["preparation", "prete", 7]);
assert.ok(!JSON.stringify(d).includes("771112233"), "pas de téléphone dans la liste");
const pages = [];
for (const page of [1, 2, 3, 4]) pages.push(...(await lireA("partenaire-commandes", { page, limite: 2 })).commandes.map((c) => c.reference));
assert.deepEqual(pages, ["CMD-H2", "CMD-H1", "SMC-S4", "SMC-S3", "SMC-S2", "SMC-S1", "SMC-S5"]);
d = await lireA("partenaire-commandes", { statut: "livree", du: JOUR, au: JOUR, boutique_id: A1 });
assert.deepEqual(d.commandes.map((c) => c.reference), ["CMD-H1", "SMC-S1"]);
assert.equal(d.pagination.total, 2);
for (const p of [{ statut: "prete" }, { statut: "toString" }, { du: "2026-02-30" }, { du: "2026-12-11", au: JOUR }, { page: "0" }, { limite: "101" }, { page: "a" }]) {
  await attendre(get("partenaire-commandes", { organisation_id: ORG_A, ...p }, PROPRIO), 400, "parametre_invalide");
}
d = (await lireA("partenaire-commandes", { reference: "SMC-S1" })).commande;
assert.deepEqual([d.client.telephone, d.lignes.length, d.lignes[0].montant_xof, d.paiements[0].reference, d.total_xof], ["771112233", 1, 5000, "REF1", 6000]);
d = (await lireA("partenaire-commandes", { reference: "CMD-H1" })).commande;
assert.deepEqual([d.client.telephone, d.lignes[0].montant_xof, d.source], ["778889900", 2000, "historique"]);
for (const role of ["finance", "lecture"]) {
  const r = await lireA("partenaire-commandes", { reference: "SMC-S1" }, await jetonDe(compteDe[role]));
  assert.equal(r.commande.client, null);
  assert.ok(!JSON.stringify(r).includes("771112233"));
}
for (const reference of ["SMC-SB", "CMD-B", "SMC-INCONNUE"]) await attendre(get("partenaire-commandes", { organisation_id: ORG_A, reference }, PROPRIO), 404, "commande_introuvable");
await attendre(get("partenaire-commandes", { organisation_id: ORG_A, boutique_id: A2, reference: "SMC-S1" }, PROPRIO), 404);
await attendre(get("partenaire-commandes", { reference: "SMC-S1" }, await jetonDe(VIDE)), 404);
await attendre(get("partenaire-commandes", { reference: "a,b" }, PROPRIO), 400, "parametre_invalide");

// ---------- Catalogue ----------
d = await lireA("partenaire-catalogue");
assert.deepEqual(d.produits.map((p) => [p.nom, p.boutique]), [["Riz", "Un"], ["Riz", "Deux"], ["Sans offre", "Un"], ["Thé", "Deux"]]);
assert.deepEqual(d.resume, { nb_produits: 4, nb_en_vente: 4, nb_indisponibles: 1, nb_en_promotion: 1, nb_variantes: 1, par_categorie: [{ categorie: "epicerie", nb: 3 }, { categorie: "boisson", nb: 1 }] });
assert.deepEqual([d.produits[2].propre, d.produits[2].offre, d.produits[2].variantes[0].sku], [true, null, "seul-m"]);
assert.equal((await lireA("partenaire-catalogue", { page: 2, limite: 3 })).produits.length, 1);

// ---------- Stock ----------
d = await lireA("partenaire-stock");
assert.deepEqual(d.resume, { nb_articles: 4, par_etat: { rupture: 1, indisponible: 0, faible: 1, disponible: 1, non_suivi: 1 } });
assert.deepEqual(d.articles.map((a) => a.etat), ["rupture", "faible", "disponible", "non_suivi"]);
assert.deepEqual(d.mouvements.map((m) => [m.id, m.nom, m.options]), [["mv2", "Sans offre", "M"], ["mv3", "Thé", null], ["mv1", "Riz", null]]);
assert.equal((await lireA("partenaire-stock", { seuil: 3 })).resume.par_etat.faible, 0);
assert.deepEqual((await lireA("partenaire-stock", { etat: "rupture" })).articles.map((a) => a.sku), ["sku-o1"]);
await attendre(get("partenaire-stock", { organisation_id: ORG_A, etat: "x" }, PROPRIO), 400, "parametre_invalide");

// ---------- Statistiques ----------
d = await lireA("partenaire-statistiques", { du: "2026-12-09", au: JOUR });
assert.deepEqual([d.ventes.nb_commandes, d.ventes.nb_ventes, d.ventes.ventes_xof, d.ventes.panier_moyen_xof], [6, 3, 10000, 3333]);
assert.deepEqual(d.ventes.par_statut, { nouvelle: 0, preparation: 1, livraison: 0, livree: 3, annulee: 2 });
assert.deepEqual(d.ventes.par_jour, [{ jour: "2026-12-09", nb_commandes: 0, nb_ventes: 0, ventes_xof: 0 }, { jour: JOUR, nb_commandes: 6, nb_ventes: 3, ventes_xof: 10000 }]);
assert.deepEqual(d.ventes.par_boutique.map((b) => [b.boutique, b.ventes_xof]), [["Deux", 3000], ["Un", 7000]]);
assert.deepEqual(d.produits, [{ nom: "Riz", quantite: 7, ventes_xof: 7000 }, { nom: "Thé", quantite: 3, ventes_xof: 3000 }]);
for (const role of ["acquisition", "catalogue"]) {
  const s = await lireA("partenaire-statistiques", { du: JOUR, au: JOUR }, await jetonDe(compteDe[role]));
  assert.equal(s.ventes, null);
  assert.deepEqual(s.produits.map((p) => p.ventes_xof), [null, null]);
}
d = await lireA("partenaire-statistiques");
assert.equal(d.ventes.par_jour.length, 30);
assert.equal(d.periode.au, new Date().toISOString().slice(0, 10));
for (const p of [{ du: "2024-01-01", au: JOUR }, { du: "2999-01-01" }, { du: "hier" }]) await attendre(get("partenaire-statistiques", { organisation_id: ORG_A, ...p }, PROPRIO), 400, "parametre_invalide");

// ---------- Finances ----------
d = await lireA("partenaire-finances");
assert.deepEqual(d.resume, {
  a_relever: { nb_commandes: 2, base_xof: 8000, commission_xof: 800 },
  releves: { a_regler: { nb: 2, montant_xof: 600 }, en_retard: { nb: 1, montant_xof: 400 }, regles: { nb: 1, montant_xof: 100 } },
});
assert.equal(d.releves.length, 4);
assert.equal(d.par_boutique[1].plan.commission_pct, 10);
assert.equal(d.par_boutique[1].abonnement.statut, "actif");
assert.equal(d.par_boutique[0].abonnement, null);
d = await lireA("partenaire-finances", { releve: RA });
assert.deepEqual(d.lignes, [{ reference: "SMC-S5", date: "2026-10-01T08:00:00.000Z", base_xof: 4000, taux: 10, commission_xof: 400 }]);
await attendre(get("partenaire-finances", { organisation_id: ORG_A, releve: RB }, PROPRIO), 404, "releve_introuvable");
await attendre(get("partenaire-finances", { organisation_id: ORG_A, boutique_id: A2, releve: RA }, PROPRIO), 404);
await attendre(get("partenaire-finances", { organisation_id: ORG_A, releve: "x" }, PROPRIO), 400, "parametre_invalide");
db.t.organisation_configuration = [{ organisation_id: ORG_A, cle: "module.reglements", valeur: { actif: false } }];
d = await lireA("partenaire-finances");
assert.deepEqual([d.releves, d.resume.releves, d.resume.a_relever.commission_xof], [null, null, 800]);
await attendre(get("partenaire-finances", { organisation_id: ORG_A, releve: RA }, PROPRIO), 403, "module_desactive");
db.t.organisation_configuration = [];

// ---------- Avis ----------
d = await lireA("partenaire-avis");
assert.deepEqual([d.resume.nb_avis, d.resume.moyenne, d.resume.repartition], [3, 3.33, { 5: 1, 4: 1, 3: 0, 2: 0, 1: 1 }]);
assert.deepEqual(d.avis.map((a) => [a.id, a.commentaire]), [["e2", null], ["e3", "Avis e3"], ["e1", "Avis e1"]]);
d = await lireA("partenaire-avis", { note: 5 });
assert.deepEqual([d.avis.length, d.pagination.total, d.resume.nb_avis], [1, 1, 3]);
await attendre(get("partenaire-avis", { organisation_id: ORG_A, note: 6 }, PROPRIO), 400, "parametre_invalide");

// ---------- Journal ----------
d = await lireA("partenaire-journal");
assert.deepEqual(d.evenements.map((e) => [e.id, e.auteur]), [[3, "SN Market"], [2, "Vendeur Un"], [1, "Awa"]]);
assert.ok(d.evenements.every((e) => !("avant" in e) && !("apres" in e) && !("acteur_id" in e)));
assert.deepEqual((await lireA("partenaire-journal", { boutique_id: A1 })).evenements.map((e) => e.id), [2]);
assert.deepEqual((await lireA("partenaire-journal", { action: "stock.modifie" })).evenements.map((e) => e.id), [2]);
d = await lireA("partenaire-journal", { page: 2, limite: 2 });
assert.deepEqual([d.evenements.map((e) => e.id), d.pagination.total], [[1], 3]);
assert.deepEqual((await lireA("partenaire-journal", { page: 9 })).evenements, []);
await attendre(get("partenaire-journal", { organisation_id: ORG_A, action: "a,b" }, PROPRIO), 400, "parametre_invalide");

{
  const journal = db.t.journal;
  db.t.journal = [jrn(1, ORG_A, A1, "commande.creee", "client", "SECRET_CLIENT", T("08")), jrn(2, ORG_A, A1, "mission.livree", "livreur", "SECRET_LIVREUR", T("09"))];
  assert.deepEqual((await lireA("partenaire-journal")).evenements.map((e) => e.auteur), ["Livreur", "Client"]);
  db.t.journal = journal;
}

// ---------- Lecture seule et colonnes ----------
assert.equal(JSON.stringify(db.t), avant, "aucune écriture en base");
assert.equal(db.rpcs.length, 0);
{
  const { readdirSync } = await import("node:fs");
  const sources = [...Object.keys(FONCTIONS).map((f) => `../supabase/functions/${f}/index.ts`), "../supabase/functions/_shared/partenaire.ts"]
    .map((f) => readFileSync(new URL(f, import.meta.url), "utf8")).join("\n");
  assert.doesNotMatch(sources, /\.(insert|update|upsert|delete|rpc)\(|journaliser/);
  // Chaque colonne lue existe dans le schéma (la base simulée ne le vérifie pas).
  const schema = readFileSync(new URL("../supabase/schema.sql", import.meta.url), "utf8")
    + readdirSync(new URL("../supabase/migrations", import.meta.url)).map((f) => readFileSync(new URL("../supabase/migrations/" + f, import.meta.url), "utf8")).join("\n");
  const colonnes = (table) => {
    const cols = new Set();
    for (const m of schema.matchAll(new RegExp(`create table (?:if not exists )?public\\."?${table}"? \\(([\\s\\S]*?)\\n\\);`, "g"))) for (const c of m[1].matchAll(/^\s+"?([a-z_]+)"? /gm)) cols.add(c[1]);
    for (const m of schema.matchAll(new RegExp(`alter table public\\."?${table}"?\\s+add column (?:if not exists )?"?([a-z_]+)`, "g"))) cols.add(m[1]);
    if (table === "membres_organisation") cols.add("compte_id"); // colonne renommée par le lot 1
    if (table === "commissions_eligibles") ["commission_id", "boutique_id", "base_eligible_xof", "montant_commission_xof"].forEach((c) => cols.add(c)); // vue
    return cols;
  };
  for (const [table, liste] of db.selects) {
    if (liste === "*" || !liste) continue;
    const connues = colonnes(table);
    for (const c of liste.split(",")) assert.ok(connues.has(c.trim()), `colonne inconnue : ${table}.${c.trim()}`);
  }
}

// ---------- Au-delà de 1000 lignes : agrégats complets ----------
for (let i = 0; i < 2100; i++) {
  db.t.sous_commandes.push(sc("Z" + String(i).padStart(5, "0"), A2, "livree", 10, "2026-11-05T08:00:00.000Z"));
  db.t.sous_commande_lignes.push(ligne("z" + String(i).padStart(5, "0"), "Z" + String(i).padStart(5, "0"), "the", "Thé", 1, 10));
}
d = await lireA("partenaire-statistiques", { du: "2026-11-01", au: "2026-11-30" });
assert.deepEqual([d.ventes.nb_ventes, d.ventes.ventes_xof, d.produits[0].quantite], [2100, 21000, 2100]);
d = await lireA("partenaire-commandes", { du: "2026-11-01", au: "2026-11-30", page: 21, limite: 100 });
assert.deepEqual([d.commandes.length, d.pagination.total, d.pagination.pages], [100, 2100, 21]);

console.log("partenaire-lecture.test OK");
