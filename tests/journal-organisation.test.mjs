// Journal : chaque action liée à une boutique porte l'organisation de cette boutique.
import assert from "node:assert/strict";
import { nouvelleBase, charger, jeton, appel } from "./harness.mjs";
import { journaliser } from "./functions/_shared/journal.ts";

const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ORG_A = uuid(1), ORG_B = uuid(2), A1 = uuid(11), B1 = uuid(21), MISSION = uuid(31), ADMIN = uuid(41), VENDEUR = uuid(42);
const db = nouvelleBase();
db.t.boutiques = [{ id: A1, organisation_id: ORG_A, slug: "un", nom_public: "Un" }, { id: B1, organisation_id: ORG_B, slug: "rivale", nom_public: "Rivale" }];
db.t.journal = [];
const dernier = () => db.t.journal.at(-1);
const ecrire = async (acteur, ...suite) => { await journaliser(db, { sub: "x", nom: "x", ...acteur }, "a.b", "r", null, null, null, ...suite); return [dernier().boutique_id, dernier().organisation_id]; };

assert.deepEqual(await ecrire({ role: "admin" }, A1), [A1, ORG_A]);
assert.deepEqual(await ecrire({ role: "admin" }, A1, ORG_B), [A1, ORG_B], "l'organisation explicite prime");
assert.deepEqual(await ecrire({ role: "staff", boutique_id: A1 }), [A1, ORG_A]);
assert.deepEqual(await ecrire({ role: "staff", boutique_id: A1 }, B1), [B1, ORG_B]);
assert.deepEqual(await ecrire({ role: "admin", boutique_id: A1 }), [A1, null], "action interne d'un admin : pas d'organisation");
assert.deepEqual(await ecrire({ role: "admin" }), [null, null]);
assert.deepEqual(await ecrire({ role: "admin" }, uuid(99)), [uuid(99), null]);

// Une panne de lecture ne bloque ni l'action ni la trace.
const from = db.from;
db.from = (t) => { const q = from(t); if (t === "boutiques") q.run = () => ({ data: null, error: { message: "panne simulée" } }); return q; };
assert.deepEqual(await ecrire({ role: "admin" }, A1), [A1, null]);
db.from = from;

// Cas particuliers : boutique déjà supprimée, produit propre à une boutique, mission annulée.
const compte = (id, role, boutique_id = null) => ({ id, login: role, nom: role, role, equipe_role: null, actif: true, boutique_id });
db.t.comptes = [compte(ADMIN, "admin"), compte(VENDEUR, "staff", A1)];
const T = await jeton({ sub: ADMIN, nom: "admin", role: "admin" });
const poster = async (f, corps, token = T) => { const r = await appel(await charger(f), "POST", f, token, corps); assert.ok(r.status < 300, `${f} ${r.status} ${await r.clone().text()}`); return dernier(); };

db.t.missions_logistiques = [{ id: MISSION, sous_commande_id: "s1", statut: "proposee" }];
db.t.sous_commandes = [{ id: "s1", boutique_id: A1 }];
let j = await poster("admin-missions", { action: "annuler", id: MISSION });
assert.deepEqual([j.action, j.boutique_id, j.organisation_id], ["mission.annulee", A1, ORG_A]);

const produit = (id, b) => ({ id, name: id, price: 100, category: "epicerie", img: "images/placeholder.png", kind: "produit", actif: true, disponible: true, boutique_proprietaire_id: b });
db.t.produits = [produit("prive", A1), produit("commun", null)];
j = await poster("admin-produits", { id: "prive", price: 200 });
assert.deepEqual([j.action, j.organisation_id], ["produit.modifie", ORG_A]);
j = await poster("admin-produits", { id: "commun", price: 200 });
assert.equal(j.organisation_id, null, "produit de la plateforme");
j = await poster("admin-produits", { action: "supprimer", id: "prive", confirmation: "prive" });
assert.deepEqual([j.action, j.organisation_id], ["produit.supprime", ORG_A]);

const rpc = db.rpc;
db.rpc = async (...a) => { db.t.boutiques = db.t.boutiques.filter((b) => b.id !== B1); return rpc(...a); };
j = await poster("admin-boutiques", { action: "supprimer", id: B1, confirmation: "Rivale" });
assert.deepEqual([j.action, j.boutique_id, j.organisation_id], ["boutique.supprime", B1, ORG_B]);

db.t.offres_boutique = [{ id: uuid(51), boutique_id: A1, produit_id: "commun", statut: "active", est_disponible: true }];
j = await poster("vendeur-stock", { id: "commun", disponible: false }, await jeton({ sub: VENDEUR, nom: "v", role: "staff", boutique_id: A1 }));
assert.deepEqual([j.action, j.organisation_id], ["stock.modifie", ORG_A]);

console.log("journal-organisation.test OK");
