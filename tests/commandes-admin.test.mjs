import assert from "node:assert/strict";
import { nouvelleBase, charger, jeton, appel } from "./harness.mjs";

const B1 = "00000000-0000-4000-8000-0000000000b1";
const B2 = "00000000-0000-4000-8000-0000000000b2";
const CP = "00000000-0000-4000-8000-0000000000c1";
const SC = "00000000-0000-4000-8000-0000000000c2";
const db = nouvelleBase();
db.t.boutiques = [
  { id: B1, slug: "maison-casa", nom_public: "Maison Casa" },
  { id: B2, slug: "elite", nom_public: "Élite Business groupe" },
];
db.t.comptes = [{ id: "staff-1", nom: "Staff", role: "staff", actif: true, boutique_id: B1 }];
db.t.commandes = [
  { id: "CMD-MC0001", boutique_id: B1, created_at: "2026-12-14T08:00:00.000Z", nom: "Awa", tel: "771111111", adresse: "Dakar", heure: "10:00", panier: [{ name: "Riz", price: 5000, quantity: 1 }], sous_total: 5000, frais_livraison: 1000, total: 6000, statut: "livree" },
  { id: "CMD-EL0001", boutique_id: B2, created_at: "2026-12-14T09:00:00.000Z", nom: "Moussa", tel: "772222222", adresse: "Pikine", heure: "11:00", panier: [{ name: "Huile", price: 8000, quantity: 1 }], sous_total: 8000, frais_livraison: 1000, total: 9000, statut: "livree" },
];
db.t.commandes_principales = [{ id: CP, reference: "MC-ADMIN0001", client_nom: "Fatou", client_telephone: "773333333", adresse_livraison: "Sicap", ville_livraison: "Dakar", instructions_livraison: null, latitude: null, longitude: null, date_livraison: "2026-12-14", heure_livraison: "12:00", created_at: "2026-12-14T07:00:00.000Z" }];
db.t.sous_commandes = [{ id: SC, reference: "SMC-ADMIN0001", commande_principale_id: CP, boutique_id: B2, statut: "livree", total_a_payer_xof: 7000, frais_livraison_xof: 1000, created_at: "2026-12-14T07:00:00.000Z", mode_livraison: "plateforme", paiement_statut: "confirme" }];
db.t.sous_commande_lignes = [{ id: "ligne-1", sous_commande_id: SC, nom_produit_snapshot: "Oignons", prix_unitaire_xof: 3000, quantite: 2 }];
db.t.paiements = [];

const A = await jeton({ sub: "root", nom: "Admin", role: "admin" });
const S = await jeton({ sub: "staff-1", nom: "Staff", role: "staff", boutique_id: B1 });
const h = await charger("vendeur-commandes");
const get = (url, t) => appel(h, "GET", url, t);

assert.equal((await get("vendeur-commandes?toutes=1")).status, 401);

let r = await get("vendeur-commandes?limit=50&toutes=1", A);
assert.equal(r.status, 200);
let liste = await r.json();
assert.equal(liste.length, 3);
assert.ok(liste.some((c) => c.id === "CMD-MC0001" && c.boutique === "Maison Casa"));
assert.ok(liste.some((c) => c.id === "CMD-EL0001" && c.boutique === "Élite Business groupe"));
assert.ok(liste.some((c) => c.id === "SMC-ADMIN0001" && c.boutique === "Élite Business groupe" && c.panier[0].name === "Oignons"));

r = await get("vendeur-commandes?limit=50", A);
liste = await r.json();
assert.equal(liste.length, 1);
assert.equal(liste[0].id, "CMD-MC0001");

r = await get("vendeur-commandes?limit=50&toutes=1", S);
liste = await r.json();
assert.equal(liste.length, 1);
assert.equal(liste[0].id, "CMD-MC0001");

console.log("commandes-admin.test OK");
