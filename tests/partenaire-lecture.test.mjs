// Espace partenaire L3 (lecture seule) : accès, cloisonnement par organisation et boutique, permissions, agrégats.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { charger, jeton } from "./harness.mjs";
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
