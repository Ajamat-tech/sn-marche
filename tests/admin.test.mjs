import assert from "node:assert/strict";
import { nouvelleBase, charger, jeton, appel } from "./harness.mjs";

const B1 = "00000000-0000-4000-8000-0000000000b1", B2 = "00000000-0000-4000-8000-0000000000b2", ORG = "00000000-0000-4000-8000-0000000000a1";
const db = nouvelleBase();
db.t.organisations = [{ id: ORG, nom: "Pieds Nus", activite: "mode" }];
db.t.boutiques = [
  { id: B1, organisation_id: ORG, slug: "pieds-nus", nom_public: "Pieds Nus", statut: "en_attente", plan_code: "starter", modes_livraison: ["plateforme"], categories: [], est_boutique_proprietaire: false, wave_link: null, om_numero: null, logo_path: null },
  { id: B2, organisation_id: ORG, slug: "maison-casa", nom_public: "Maison Casa", statut: "active", plan_code: "starter", modes_livraison: ["plateforme"], categories: [], est_boutique_proprietaire: true },
];
db.t.boutiques_compteurs = [{ boutique_id: B1, nb_produits: 3, nb_vendeurs: 0, nb_commandes: 0, nb_bannieres: 0 }, { boutique_id: B2, nb_produits: 40, nb_vendeurs: 0, nb_commandes: 12, nb_bannieres: 0 }];
const adm = await jeton({ sub: "root", nom: "Ajamat", role: "admin" });
const vend = await jeton({ sub: "c1", nom: "V", role: "staff", boutique_id: B1 });
db.t.comptes = [{ id: "c1", nom: "V", role: "staff", actif: true, boutique_id: B1 }];
const h = await charger("admin-boutiques");
const post = (t, c) => appel(h, "POST", "admin-boutiques", t, c);

// Droits
assert.equal((await post(null, {})).status, 401);
assert.equal((await post(vend, {})).status, 401);

// GET : compteurs + liste de contrôle + supprimable
let r = await appel(h, "GET", "admin-boutiques", adm);
assert.equal(r.status, 200);
const liste = await r.json();
const pn = liste.find((x) => x.slug === "pieds-nus"), mc = liste.find((x) => x.slug === "maison-casa");
assert.equal(pn.nb_produits, 3); assert.equal(pn.supprimable, true);
assert.deepEqual(pn.controle.filter((c) => c.bloquant && !c.ok).map((c) => c.code), ["vendeur", "paiement", "produits"]);
assert.equal(mc.supprimable, false);                                    // principale + commandes

// Publication refusée tant que la liste de contrôle n'est pas complète
r = await post(adm, { id: B1, statut: "active" });
assert.equal(r.status, 400);
const err = await r.json();
assert.deepEqual(err.manquants, ["vendeur", "paiement", "produits"]);
assert.equal(db.t.boutiques[0].statut, "en_attente");
// ... acceptée quand tout est vert
db.t.boutiques_compteurs[0] = { boutique_id: B1, nb_produits: 12, nb_vendeurs: 1, nb_commandes: 0, nb_bannieres: 0 };
r = await post(adm, { id: B1, statut: "active" });
assert.equal(r.status, 400);                                            // paiement toujours manquant
assert.deepEqual((await r.json()).manquants, ["paiement"]);
r = await post(adm, { id: B1, statut: "active", om_numero: "770001122" });
assert.equal(r.status, 200, JSON.stringify(await r.clone().json().catch(() => ({}))));
assert.equal(db.t.boutiques[0].statut, "active");
// ... et la boutique déjà active n'est pas bloquée quand on modifie autre chose
db.t.boutiques_compteurs[0].nb_produits = 0;
assert.equal((await post(adm, { id: B1, nom_public: "Pieds Nus Dakar" })).status, 200);
// ... "forcer" est une décision explicite de l'administrateur
db.t.boutiques[0].statut = "suspendue";
assert.equal((await post(adm, { id: B1, statut: "active" })).status, 400);
assert.equal((await post(adm, { id: B1, statut: "active", forcer: true })).status, 200);

// Suppression
db.files.add("boutiques-medias/pieds-nus/logo-a.png"); db.files.add("boutiques-medias/pieds-nus/banniere-b.webp"); db.files.add("boutiques-medias/autre/logo-c.png");
assert.equal((await post(adm, { action: "supprimer", id: B1 })).status, 400);                         // pas de confirmation
assert.equal((await post(adm, { action: "supprimer", id: B1, confirmation: "Autre nom" })).status, 400);
assert.equal(db.rpcs.length, 0);
db.rpcErreur = "a_historique";
r = await post(adm, { action: "supprimer", id: B1, confirmation: "pieds nus dakar" });
assert.equal(r.status, 409); assert.match((await r.json()).error, /archivez-la/);
db.rpcErreur = "boutique_principale";
assert.equal((await post(adm, { action: "supprimer", id: B2, confirmation: "Maison Casa" })).status, 409);
assert.equal(db.files.size, 3);                                                                          // rien n'est effacé en cas de refus
db.rpcErreur = null;
r = await post(adm, { action: "supprimer", id: B1, confirmation: "  PIEDS NUS DAKAR " });
assert.equal(r.status, 200);
assert.deepEqual(db.rpcs.at(-1), ["supprimer_boutique_vide", { p_id: B1 }]);
assert.deepEqual([...db.files], ["boutiques-medias/autre/logo-c.png"]);                                  // fichiers de CETTE boutique seulement
assert.ok(db.t.journal.some((j) => j.action === "boutique.supprime"));
assert.equal((await post(adm, { action: "supprimer", id: "pas-un-uuid", confirmation: "x" })).status, 400);
console.log("admin.test.mjs OK");
