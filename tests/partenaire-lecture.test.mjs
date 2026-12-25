// Espace partenaire L3 (lecture seule) : accès, cloisonnement par organisation et boutique, permissions, agrégats.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { charger, ENV, jeton } from "./harness.mjs";
import { ORG_A, ORG_B, A1, A2, B1, ROLES, compteDe, BI, VIDE, NOUVEAU, INACTIF, RETIRE, SUSPENDU, STAFF, ADMIN, LIVREUR, db, JOUR, T, RA, RB, jrn, sc, ligne } from "./partenaire-donnees.mjs";
import { ROLES_PARTENAIRE } from "./functions/_shared/permissions.ts";

assert.deepEqual(Object.keys(ROLES_PARTENAIRE), ROLES);
const FONCTIONS = {
  "partenaire-organisation": ["partenaire.organisation.voir", "module.tableau"],
  "partenaire-commandes": ["partenaire.commandes.voir", "module.commandes"],
  "partenaire-catalogue": ["partenaire.catalogue.voir", "module.catalogue"],
  "partenaire-stock": ["partenaire.stock.voir", "module.stock"],
  "partenaire-statistiques": ["partenaire.tableau.voir", "module.statistiques"],
  "partenaire-finances": ["partenaire.finance.voir", "module.finance"],
  "partenaire-avis": ["partenaire.avis.voir", "module.avis"],
  "partenaire-journal": ["partenaire.journal.voir", "module.journal"],
  "partenaire-clients": ["partenaire.clients.voir", "module.clients"],
  "partenaire-equipe": ["partenaire.equipe.voir", "module.equipe"],
  "partenaire-promotions": ["partenaire.promotions.voir", "module.promotions"],
  "partenaire-assistance": ["partenaire.assistance.voir", "module.assistance"],
  "partenaire-notifications": ["partenaire.notifications.voir", "module.notifications"],
};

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

// ---------- Contrôles communs à toutes les fonctions ----------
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

// ---------- Clients ----------
d = await lireA("partenaire-clients");
assert.deepEqual(d.resume, { nb_clients: 3, nb_fideles: 2 });
assert.deepEqual(d.clients.map((x) => [x.nom, x.telephone_masque, x.nb_commandes, x.nb_livrees, x.achats_xof, x.reference]), [
  ["Awa", "77*****00", 2, 1, 2000, "CMD-H2"], ["Fatou", "77*****33", 4, 2, 9000, "SMC-S4"], ["Ibou", "77*****66", 1, 1, 3000, "SMC-S2"],
]);
assert.doesNotMatch(JSON.stringify(d), /771112233|774445566|778889900|Rue/, "liste : ni téléphone complet ni adresse");
for (const [q, noms] of [["FATOU", ["Fatou"]], ["+221 77 444", ["Ibou"]], ["7788", ["Awa"]], ["zzz", []], ["+", []], ["a,b", []]]) {
  assert.deepEqual((await lireA("partenaire-clients", { q })).clients.map((x) => x.nom), q.startsWith("+221") ? [] : noms, q);
}
assert.deepEqual((await lireA("partenaire-clients", { q: "+221 774445566" })).clients.map((x) => x.nom), ["Ibou"]);
assert.deepEqual((await lireA("partenaire-clients", { page: 2, limite: 2 })).clients.map((x) => x.nom), ["Ibou"]);
d = await lireA("partenaire-clients", { client: "SMC-S1" });
assert.deepEqual([d.client.nom, d.client.telephone, d.client.adresse, d.client.nb_commandes], ["Fatou", "771112233", "Rue 10", 4]);
assert.deepEqual(d.commandes.map((x) => x.reference), ["SMC-S4", "SMC-S3", "SMC-S1", "SMC-S5"], "la commande du même client chez Beta reste invisible");
for (const client of ["SMC-SB", "CMD-B", "SMC-INCONNUE"]) await attendre(get("partenaire-clients", { organisation_id: ORG_A, client }, PROPRIO), 404, "client_introuvable");
await attendre(get("partenaire-clients", { organisation_id: ORG_A, boutique_id: A2, client: "SMC-S1" }, PROPRIO), 404);
for (const p of [{ client: "a,b" }, { q: "x".repeat(61) }]) await attendre(get("partenaire-clients", { organisation_id: ORG_A, ...p }, PROPRIO), 400, "parametre_invalide");
{
  // Le même numéro écrit autrement désigne le même client ; un numéro absent ne regroupe rien.
  const commandes = db.t.commandes;
  db.t.commandes = [...commandes, { ...commandes[0], id: "CMD-H3", tel: "+221 77 888 99 00" }, { ...commandes[0], id: "CMD-H4", tel: "" }, { ...commandes[0], id: "CMD-H5", tel: "" }];
  assert.equal((await lireA("partenaire-clients")).resume.nb_clients, 5);
  assert.equal((await lireA("partenaire-clients", { client: "CMD-H3" })).client.nb_commandes, 3);
  db.t.commandes = commandes;
}

// ---------- Équipe ----------
d = await lireA("partenaire-equipe");
assert.deepEqual(d.resume, { nb_membres: 12, nb_actifs: 10, nb_proprietaires: 2 });
assert.deepEqual(d.membres.filter((m) => m.vous).map((m) => [m.role, m.role_libelle, m.actif]), [["proprietaire", "Propriétaire", true]]);
assert.equal(d.membres.filter((m) => m.pin_a_changer).length, 1);
assert.ok(d.membres.slice(-2).every((m) => !m.actif), "accès désactivés en fin de liste");
assert.doesNotMatch(JSON.stringify(d), /pin_salt|pin_hash|token_version|compte_id/);
d = await lireA("partenaire-equipe", {}, await jetonDe(compteDe.lecture));
assert.ok(d.membres.every((m) => !("pin_a_changer" in m)));

// ---------- Promotions ----------
d = await lireA("partenaire-promotions");
assert.deepEqual([d.campagnes_disponibles, d.resume], [false, { nb_prix_promotionnels: 1, nb_produits: 1, remise_max_pct: 10 }]);
assert.deepEqual(d.promotions.map((p) => [p.nom, p.boutique, p.prix_xof, p.prix_promotionnel_xof, p.remise_pct]), [["Riz", "Deux", 1000, 900, 10]]);
db.t.product_variants[0].promo_price_fcfa = 1500;
assert.deepEqual((await lireA("partenaire-promotions", { boutique_id: A1 })).promotions.map((p) => [p.options, p.remise_pct]), [["M", 25]]);
db.t.product_variants[0].promo_price_fcfa = null;

// ---------- Assistance ----------
d = await lireA("partenaire-assistance");
assert.equal(d.suivi_disponible, false);
assert.match(d.contact.whatsapp, /^\d+$/);
assert.equal(d.contact.email, null);

// ---------- Notifications ----------
const jour = { du: JOUR, au: JOUR };
d = await lireA("partenaire-notifications", jour);
assert.deepEqual(d.types, ["commande", "avis", "releve"]);
assert.equal(d.pagination.total, 12);
assert.deepEqual(d.notifications.slice(0, 2).map((n) => [n.type, n.cible]), [["commande", "CMD-H2"], ["commande", "CMD-H1"]]);
d = await lireA("partenaire-notifications", { ...jour, type: "releve" });
assert.deepEqual(d.notifications.map((n) => n.reference), ["REL-53", "REL-51", "REL-54"], "relevé annulé exclu");
for (const [role, types] of [["acquisition", []], ["catalogue", ["avis"]], ["finance", ["commande", "releve"]], ["logistique", ["commande"]]]) {
  d = await lireA("partenaire-notifications", jour, await jetonDe(compteDe[role]));
  assert.deepEqual(d.types, types, role);
  assert.ok(d.notifications.every((n) => types.includes(n.type)));
}
db.t.organisation_configuration = [{ organisation_id: ORG_A, cle: "module.reglements", valeur: { actif: false } }];
assert.deepEqual((await lireA("partenaire-notifications", jour)).types, ["commande", "avis"]);
db.t.organisation_configuration = [];
await attendre(get("partenaire-notifications", { organisation_id: ORG_A, type: "toString" }, PROPRIO), 400, "parametre_invalide");
assert.equal((await lireA("partenaire-notifications")).periode.au, new Date().toISOString().slice(0, 10));

// ---------- Stock par variante (décision D5) ----------
{
  // Un produit à variantes ignore le stock de son offre de base ; sans variante active, l'offre compte.
  const offres = db.t.offres_boutique;
  const base = { ...offres[0], id: "oS", produit_id: "seul", sku_boutique: "base", stock_disponible: 0 };
  db.t.offres_boutique = [...offres, base];
  const stock = async () => (await lireA("partenaire-stock", { boutique_id: A1 })).articles.filter((a) => a.nom === "Sans offre").map((a) => a.sku);
  const fiche = async () => (await lireA("partenaire-catalogue", { boutique_id: A1 })).produits.find((p) => p.nom === "Sans offre");
  assert.deepEqual(await stock(), ["seul-m"]);
  assert.deepEqual([(await fiche()).disponible, (await fiche()).offre.stock], [true, null]);
  db.t.product_variants[0].stock = 0; base.stock_disponible = 9;
  assert.equal((await fiche()).disponible, false);
  db.t.product_variants[0].actif = false;
  assert.deepEqual(await stock(), ["base"]);
  assert.deepEqual([(await fiche()).disponible, (await fiche()).offre.stock], [true, 9]);
  db.t.product_variants[0].actif = true; db.t.product_variants[0].stock = 20;
  db.t.offres_boutique = [...offres, base, { ...base, id: "oT", sku_boutique: "taille-s", taille: "S" }];
  db.t.product_variants[0].actif = false;
  assert.deepEqual(await stock(), ["taille-s"], "variantes portées par les offres");
  db.t.product_variants[0].actif = true;
  db.t.offres_boutique = offres;
}

// ---------- Blocage selon le plan (décision D11) ----------
{
  const starter = { catalogue: true, commandes: true, gestion_stock: true, marketing_avance: false, statistiques_avancees: false };
  const premium = { catalogue: true, commandes: true, gestion_stock: true, marketing_avance: true, statistiques_avancees: true, rapports_avances: true };
  const { plans_boutiques: plans, organisations } = db.t;
  const [a1, a2] = db.t.boutiques;
  db.t.plans_boutiques = [{ ...plans[0], fonctionnalites: starter }, { ...plans[0], code: "premium", fonctionnalites: premium }];
  const BLOQUES = ["partenaire-statistiques", "partenaire-promotions"];
  const statuts = async (params = {}) => {
    const s = {};
    for (const f of Object.keys(FONCTIONS)) s[f] = (await get(f, { organisation_id: ORG_A, ...params }, PROPRIO)).status;
    return Object.keys(s).filter((f) => s[f] !== 200);
  };
  const modulesFermes = async () => Object.entries((await lireA("partenaire-organisation")).modules).filter(([, v]) => !v).map(([m]) => m);

  // Réglage absent ou différent de "actif" : rien n'est bloqué et la grille n'est pas lue.
  for (const valeur of [undefined, "", "0", "false", "inactif", "true"]) {
    ENV.PARTENAIRE_BLOCAGE_PLAN = valeur;
    db.selects = [];
    assert.deepEqual(await statuts(), [], String(valeur));
    assert.deepEqual(await modulesFermes(), []);
    assert.ok(!db.selects.some(([t, c]) => t === "plans_boutiques" && c.includes("fonctionnalites")));
  }

  ENV.PARTENAIRE_BLOCAGE_PLAN = "actif";
  // Starter : Statistiques et Promotions seulement ; les modules absents de la grille restent ouverts.
  assert.deepEqual(await statuts(), BLOQUES);
  assert.deepEqual((await modulesFermes()).sort(), ["module.promotions", "module.statistiques"]);
  for (const f of BLOQUES) {
    const r = await attendre(get(f, { organisation_id: ORG_A }, PROPRIO), 403, "plan_insuffisant");
    assert.equal(r.d.module, FONCTIONS[f][1]);
  }
  // La permission est contrôlée avant le plan ; un module désactivé garde son propre message.
  await attendre(get("partenaire-promotions", { organisation_id: ORG_A }, await jetonDe(compteDe.finance)), 403, "permission_refusee");
  db.t.organisation_configuration = [{ organisation_id: ORG_A, cle: "module.promotions", valeur: { actif: false } }];
  await attendre(get("partenaire-promotions", { organisation_id: ORG_A }, PROPRIO), 403, "module_desactive");
  db.t.organisation_configuration = [];
  // Organisation sans boutique : aucun plan, donc aucun blocage.
  await attendre(get("partenaire-statistiques", {}, await jetonDe(VIDE)), 200);

  // Interne : jamais bloquée, même en Starter.
  db.t.organisations = organisations.map((o) => o.id === ORG_A ? { ...o, type: "interne" } : o);
  assert.deepEqual(await statuts(), []);
  assert.deepEqual(await modulesFermes(), []);
  db.t.organisations = organisations;

  // Premium : tout est ouvert.
  a1.plan_code = a2.plan_code = "premium";
  assert.deepEqual(await statuts(), []);
  assert.deepEqual(await modulesFermes(), []);

  // Plans mélangés : seules les boutiques dont le plan inclut le module sont comptées, et c'est signalé.
  a2.plan_code = "starter";
  assert.deepEqual(await modulesFermes(), []);
  const p = { du: "2026-01-01", au: JOUR };
  const mixte = await lireA("partenaire-statistiques", p), seule = await lireA("partenaire-statistiques", { ...p, boutique_id: A1 });
  assert.deepEqual(mixte.boutiques_hors_plan, ["Deux"]);
  assert.ok(seule.ventes.nb_ventes > 0);
  assert.deepEqual(mixte.ventes, seule.ventes);
  assert.ok(!("boutiques_hors_plan" in seule));
  assert.deepEqual(await statuts({ boutique_id: A2 }), BLOQUES);

  // Fonctionnalité absente de la grille d'un plan : ouverte.
  db.t.plans_boutiques = [{ ...plans[0], fonctionnalites: {} }, { ...plans[0], code: "premium", fonctionnalites: null }];
  assert.deepEqual(await statuts(), []);

  // Grille illisible : erreur, jamais une ouverture ou un blocage au hasard.
  const from = db.from;
  db.from = (t) => { const q = from(t); if (t === "plans_boutiques") q.run = () => ({ data: null, error: { message: "panne simulée" } }); return q; };
  assert.equal((await get("partenaire-promotions", { organisation_id: ORG_A }, PROPRIO)).status, 500);
  db.from = from;

  delete ENV.PARTENAIRE_BLOCAGE_PLAN;
  a1.plan_code = a2.plan_code = "starter";
  db.t.plans_boutiques = plans;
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
