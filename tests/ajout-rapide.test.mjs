// Ajout rapide : une publication crée produit + offre sans variantes (D5), journal avec l'organisation, et le site ne l'injecte jamais en HTML.
import assert from "node:assert/strict";
import fs from "node:fs";
import { png } from "./harness.mjs";
process.env.MAINJS = process.argv[2];
const { server, mock, auth } = await import("./server.ts");
process.env.SUPABASE_URL = "https://x.supabase.co";
await new Promise((r) => server.listen(9065, r));
const t = mock.tables, B = t.boutiques[0];
B.statut = "active"; B.organisation_id = "org-1";
const compte = { id: crypto.randomUUID(), login: "v", nom: "V", role: "staff", actif: true, boutique_id: B.id }; t.comptes.push(compte);
const V = await auth.signActeur({ sub: compte.id, nom: "V", role: "staff", boutique_id: B.id });
const call = async (n, body) => {
  const r = await fetch("http://localhost:9065/functions/v1/" + n, { method: body ? "POST" : "GET", headers: { "content-type": "application/json", authorization: "Bearer " + V }, body: body ? JSON.stringify(body) : undefined });
  return { s: r.status, b: await r.json() };
};

const photo = await call("vendeur-image", { data: png(400) });
assert.equal(photo.s, 201, JSON.stringify(photo.b));
for (const stock of [null, 4]) {
  const r = await call("vendeur-produit", { action: "creer", name: "Sac " + stock, category: "Vêtements", price: 8000, img: photo.b.url, gestion_stock: stock !== null, stock_disponible: stock, est_disponible: true });
  assert.equal(r.s, 201, JSON.stringify(r.b));
  const offres = t.offres_boutique.filter((o) => o.produit_id === r.b.id);
  assert.equal(offres.length, 1);
  assert.deepEqual([!!offres[0].couleur, !!offres[0].taille, offres[0].gestion_stock, offres[0].stock_disponible], [false, false, stock !== null, stock]);
  const j = t.journal.find((x) => x.action === "produit.cree" && x.ressource_id === r.b.id);
  assert.deepEqual([j.organisation_id, j.boutique_id], ["org-1", B.id]);
}
// Vérification anti-doublon du site : le produit est retrouvé par l'adresse de sa photo, avec la catégorie normalisée.
const miens = (await call("vendeur-catalogue")).b.produits.filter((p) => p.mien && p.img === photo.b.url);
assert.deepEqual([miens.length, miens[0].category], [2, "vetements"]);

const lire = (f) => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8");
assert.doesNotMatch(lire("ajout-rapide.js"), /innerHTML|insertAdjacentHTML|outerHTML/);
for (const f of ["ajout-rapide.js", "ajout-rapide.css"]) { assert.ok(lire("vendeur.html").includes(f), f); assert.ok(lire("sw.js").includes("./" + f), f); }
console.log("ajout-rapide.test OK");
server.close(); process.exit(0);
