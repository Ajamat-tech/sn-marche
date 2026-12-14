import assert from "node:assert/strict";
import { nouvelleBase, charger, appel } from "./harness.mjs";
const db = nouvelleBase();
db.t.commandes = [{ id: "CMD-ABCD1", statut: "en_preparation", tel: "770001234", created_at: new Date().toISOString(), heure: "x", total: 1000, panier: [{ name: "a", quantity: 1 }] }];
db.t.login_attempts = [];
const h = await charger("suivi");
const q = (id, tel) => appel(h, "GET", `suivi?id=${id}&tel=${tel}`, null);
for (let i = 0; i < 80; i++) assert.equal((await q("CMD-ABCD1", "1234")).status, 200);   // suivi normal : jamais bloqué
assert.equal(db.t.login_attempts.length, 0);
for (let i = 0; i < 30; i++) assert.equal((await q("CMD-ABCD1", "9999")).status, 404);
assert.equal((await q("CMD-ABCD1", "9999")).status, 429);                                 // les essais ratés restent limités
console.log("TEST SUIVI OK");
