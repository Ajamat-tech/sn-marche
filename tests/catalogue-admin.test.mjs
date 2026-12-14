import assert from "node:assert/strict";
import { nouvelleBase, charger, jeton, appel } from "./harness.mjs";

const db = nouvelleBase();
const h = await charger("admin-produits");
const T = await jeton({ sub: "root", nom: "Root", role: "admin" });
const call = (corps) => appel(h, "POST", "admin-produits", T, corps);
const produit = (id) => db.t.produits.find((p) => p.id === id);

let r = await call({ id: "pomme-test", name: "Pomme test", price: 500, category: "legumes", img: "images/pomme de terre.jpg" });
assert.equal(r.status, 200);
assert.equal(produit("pomme-test").img, "images/pomme de terre.jpg");

r = await call({ id: "pomme-test", actif: false });
assert.equal(r.status, 200);
assert.equal(produit("pomme-test").actif, false);
assert.equal(produit("pomme-test").img, "images/pomme de terre.jpg");

r = await call({ id: "pomme-test", actif: true, disponible: false });
assert.equal(r.status, 200);
assert.equal(produit("pomme-test").actif, true);
assert.equal(produit("pomme-test").disponible, false);
assert.ok(produit("pomme-test").rupture_depuis);

r = await call({ name: "Mauvaise image", price: 100, category: "fruits", img: "javascript:alert(1)" });
assert.equal(r.status, 400);
assert.equal((await r.json()).error, "Image invalide");

r = await call({ action: "supprimer", id: "pomme-test", confirmation: "mauvais" });
assert.equal(r.status, 400);
r = await call({ action: "supprimer", id: "pomme-test", confirmation: "Pomme test" });
assert.equal(r.status, 200);
assert.equal(produit("pomme-test"), undefined);

db.t.offres_boutique.push({ id: "offre-test", produit_id: "pomme-test" });
r = await call({ id: "pomme-test", name: "Pomme test", price: 500, category: "legumes", img: "images/pomme de terre.jpg" });
assert.equal(r.status, 200);
r = await call({ action: "supprimer", id: "pomme-test", confirmation: "Pomme test" });
assert.equal(r.status, 200);
assert.equal(db.t.offres_boutique.some((o) => o.produit_id === "pomme-test"), false);

r = await call({ id: "mangue-test", name: "Mangue test", price: 300, category: "fruits", img: "images/mangue.webp" });
assert.equal(r.status, 200);
db.t.sous_commande_lignes.push({ id: "ligne-test", produit_id: "mangue-test" });
r = await call({ action: "supprimer", id: "mangue-test", confirmation: "Mangue test" });
assert.equal(r.status, 409);
assert.ok(produit("mangue-test"));
assert.match((await r.json()).error, /archivez/);

console.log("catalogue-admin.test OK");
