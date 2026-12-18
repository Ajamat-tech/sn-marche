import assert from "node:assert/strict";
import { nouvelleBase, charger, appel } from "./harness.mjs";
const db = nouvelleBase();
db.t.commandes = [{ id: "CMD-ABCD1", statut: "en_preparation", tel: "770001234", created_at: new Date().toISOString(), heure: "x", total: 1000, panier: [{ name: "a", quantity: 1 }] }];
db.t.login_attempts = [];
const CP = "00000000-0000-4000-8000-0000000000c0";
const SC = "00000000-0000-4000-8000-0000000000c1";
db.t.commandes_principales = [{
  id: CP, reference: "MC-CODE1234", client_telephone: "+221 77 123 45 67",
  created_at: new Date().toISOString(), total_commande_xof: 6000, heure_livraison: "10:00", date_livraison: "2026-12-18",
}];
db.t.sous_commandes = [{
  id: SC, reference: "SMC-CODE1234", commande_principale_id: CP, statut: "en_livraison",
  created_at: new Date().toISOString(), total_a_payer_xof: 6000,
}];
const mission = {
  id: "00000000-0000-4000-8000-0000000000d1", sous_commande_id: SC, statut: "en_route",
  code_livraison: "482913", created_at: new Date().toISOString(),
};
db.t.missions_logistiques = [mission];
const h = await charger("suivi");
const q = (id, tel) => appel(h, "GET", `suivi?id=${id}&tel=${tel}`, null);
let r = await q("SMC-CODE1234", "4567");
assert.equal(r.status, 200);
let d = await r.json();
assert.equal(d.code_livraison, "482913");
assert.deepEqual(d.codes_livraison, [{ reference: "SMC-CODE1234", code_livraison: "482913" }]);
r = await q("MC-CODE1234", "4567");
assert.equal(r.status, 200);
assert.deepEqual((await r.json()).codes_livraison, [{ reference: "SMC-CODE1234", code_livraison: "482913" }]);
mission.statut = "livree";
r = await q("SMC-CODE1234", "4567");
assert.equal(r.status, 200);
d = await r.json();
assert.equal(d.code_livraison, null);
assert.deepEqual(d.codes_livraison, []);
for (let i = 0; i < 80; i++) assert.equal((await q("CMD-ABCD1", "1234")).status, 200);   // suivi normal : jamais bloqué
assert.equal(db.t.login_attempts.length, 0);
for (let i = 0; i < 30; i++) assert.equal((await q("CMD-ABCD1", "9999")).status, 404);
assert.equal((await q("CMD-ABCD1", "9999")).status, 429);                                 // les essais ratés restent limités
console.log("TEST SUIVI OK");
