// Règle D5 de bout en bout : stock de l'offre sans variante, stock de chaque variante sinon.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
process.env.MAINJS = process.argv[2];
const { server, mock, auth } = await import("./server.ts");
await new Promise<void>((r) => server.listen(9013, r));
let appels = 0;
async function call(nom: string, methode = "GET", corps?: any, jeton?: string) {
  const r = await fetch("http://localhost:9013/functions/v1/" + nom, {
    method: methode,
    headers: { "content-type": "application/json", "x-forwarded-for": "4.4.4." + (++appels), ...(jeton ? { authorization: "Bearer " + jeton } : {}) },
    body: corps === undefined ? undefined : JSON.stringify(corps),
  });
  return { status: r.status, body: await r.json().catch(() => null) as any };
}
const t = mock.tables;
const B1 = t.boutiques[0].id, B2 = crypto.randomUUID();
t.boutiques.push({ ...t.boutiques[0], id: B2, slug: "voisine", nom_public: "Voisine" });
const CLIENT = crypto.randomUUID();
t.profils.push({ user_id: CLIENT, actif: true, type_compte: "client", nom_complet: "Client Test", telephone: "781234567" });
t.comptes.push({ id: "admin-test", nom: "Admin", login: "admin-test", role: "admin", actif: true, boutique_id: null, equipe_role: "proprietaire" });
const ADMIN = await auth.signActeur({ sub: "admin-test", nom: "Admin", role: "admin", boutique_id: null });

const produit = (id: string) => t.produits.push({ id, name: "Produit " + id, price: 1000, category: "mode", img: "x.png", kind: "produit", actif: true, disponible: true, sort: 900 });
const offre = (produit_id: string, extra: any = {}) => {
  const o = { id: crypto.randomUUID(), boutique_id: B1, produit_id, sku_boutique: produit_id + (extra.couleur ?? ""), prix_xof: 1000, prix_promotionnel_xof: null, gestion_stock: true, stock_disponible: 5, est_disponible: true, statut: "active", couleur: null, taille: null, updated_at: "2026-12-01T00:00:00.000Z", ...extra };
  t.offres_boutique.push(o);
  return o;
};
const variante = (produit_id: string, sku: string, extra: any = {}) => {
  const v = { id: crypto.randomUUID(), boutique_id: B1, produit_id, sku, options: { volume: "500ml" }, price_fcfa: 1000, promo_price_fcfa: null, stock: 4, actif: true, est_disponible: true, updated_at: "2026-12-01T00:00:00.000Z", ...extra };
  t.product_variants.push(v);
  return v;
};
let n = 0;
const commander = (lignes: any[], boutique_id = B1) => call("commande-marketplace", "POST", {
  adresse: "Sicap Liberté 6", ville: "Dakar", heure: "18:30", lat: 14.75, lng: -17.45, cle_idempotence: "cmd:test:stock-" + (++n),
  sous_commandes: [{ boutique_id, mode_livraison: "plateforme", lignes, paiement: { mode: "wave", reference: "WAVE-STOCK-" + n } }],
}, "client:" + CLIENT);

for (const id of ["simple", "couleurs", "editeur", "ancien", "interne"]) produit(id);

// ---------- Commande : produit SANS variantes, tout se passe comme avant ----------
const simple = offre("simple");
let r = await commander([{ offre_id: simple.id, quantite: 2, prix_attendu: 1000 }]);
assert.equal(r.status, 201, JSON.stringify(r.body));
assert.equal(r.body.total, 3000, "2 x 1000 + 1000 de livraison");
assert.equal(simple.stock_disponible, 3, "le stock de l'offre baisse");
const sc = t.sous_commandes.find((s: any) => s.reference === r.body.sous_commandes[0].reference);
const lignes = t.sous_commande_lignes.filter((l: any) => l.sous_commande_id === sc.id);
assert.deepEqual(lignes.map((l: any) => [l.offre_id, l.quantite, l.prix_unitaire_xof]), [[simple.id, 2, 1000]]);
assert.equal((await commander([{ offre_id: simple.id, quantite: 4, prix_attendu: 1000 }])).body.code, "stock_insuffisant");
assert.equal((await commander([{ offre_id: simple.id, quantite: 1, prix_attendu: 900 }])).body.code, "prix_modifies");
// Stock non suivi : la commande passe aussi.
const libre = offre("simple", { boutique_id: B2, gestion_stock: false, stock_disponible: null });
assert.equal((await commander([{ offre_id: libre.id, quantite: 9, prix_attendu: 1000 }], B2)).status, 201);

// ---------- Commande : produit à variantes couleur/taille ----------
const base = offre("couleurs"), noir = offre("couleurs", { couleur: "Noir", stock_disponible: 2 });
const avant = t.sous_commandes.length;
r = await commander([{ offre_id: base.id, quantite: 1, prix_attendu: 1000 }]);
assert.deepEqual([r.status, r.body.code], [409, "variante_requise"]);
r = await commander([{ offre_id: simple.id, quantite: 1, prix_attendu: 1000 }, { offre_id: base.id, quantite: 1, prix_attendu: 1000 }]);
assert.equal(r.body.code, "variante_requise");
assert.deepEqual([t.sous_commandes.length, base.stock_disponible, simple.stock_disponible], [avant, 5, 3], "un refus n'écrit rien");
assert.equal((await commander([{ offre_id: noir.id, quantite: 1, prix_attendu: 1000 }])).status, 201);
assert.deepEqual([noir.stock_disponible, base.stock_disponible], [1, 5], "seul le stock de la variante baisse");
// La même offre dans une autre boutique, sans variante, n'est pas concernée.
const voisine = offre("couleurs", { boutique_id: B2 });
assert.equal((await commander([{ offre_id: voisine.id, quantite: 1, prix_attendu: 1000 }], B2)).status, 201);
// Variantes toutes archivées : le produit redevient simple.
const ancien = offre("ancien"); offre("ancien", { couleur: "Vert", statut: "archivee" }); variante("ancien", "ancien-x", { actif: false });
assert.equal((await commander([{ offre_id: ancien.id, quantite: 1, prix_attendu: 1000 }])).status, 201);

// ---------- Commande : variantes de l'éditeur de produits ----------
const baseEditeur = offre("editeur"), v500 = variante("editeur", "editeur-500");
assert.equal((await commander([{ offre_id: baseEditeur.id, quantite: 1, prix_attendu: 1000 }])).body.code, "variante_requise");
assert.equal((await commander([{ variante_sku: "editeur-500", quantite: 1, prix_attendu: 1000 }])).status, 201);
assert.deepEqual([v500.stock, baseEditeur.stock_disponible], [3, 5]);
// Ligne interne sans option (produit simple) : rien à choisir, l'offre reste commandable.
const interne = offre("interne"); variante("interne", "interne-standard", { options: {} });
assert.equal((await commander([{ offre_id: interne.id, quantite: 1, prix_attendu: 1000 }])).status, 201);

// ---------- Alertes de rupture ----------
const ruptures = async () => (await call("admin-alertes", "GET", undefined, ADMIN)).body.ruptures
  .filter((x: any) => ["simple", "couleurs", "editeur"].includes(x.id)).map((x: any) => x.name).sort();
assert.deepEqual(await ruptures(), []);
base.stock_disponible = 0; baseEditeur.est_disponible = false;
assert.deepEqual(await ruptures(), [], "l'offre de base d'un produit à variantes ne compte pas");
noir.stock_disponible = 0; offre("couleurs", { couleur: "Vert", taille: "42", est_disponible: false }); v500.stock = 0;
assert.deepEqual(await ruptures(), ["Produit couleurs (Noir)", "Produit couleurs (Vert, 42)", "Produit editeur (500ml)"]);
simple.stock_disponible = 0;
assert.ok((await ruptures()).includes("Produit simple"));
simple.stock_disponible = 3; noir.stock_disponible = 1; v500.stock = 3;

// ---------- vendeur.html : mêmes lignes de stock, à partir du vrai catalogue ----------
const html = readFileSync(new URL("../vendeur.html", import.meta.url), "utf8");
const extraire = (nom: string) => html.match(new RegExp(`^function ${nom}\\([\\s\\S]*?^\\}`, "m"))![0];
const { lignesStock, resumeVariantes } = new Function(["variantesEditeur", "lignesStock", "resumeVariantes"].map(extraire).join("\n") + "\nreturn { lignesStock, resumeVariantes };")();
produit("seul-editeur"); variante("seul-editeur", "seul-500", { stock: null });
const catalogue = (await call("catalogue")).body;
const stock = (id: string, boutique = B1) => lignesStock(catalogue, boutique).filter((l: any) => l.id === id).map((l: any) => [l.libelle, l.stock_offre, l.disponible, l.lecture === true]);
assert.deepEqual(stock("simple"), [["", 3, true, false]]);
assert.deepEqual(stock("couleurs"), [["Noir", 1, true, false], ["Vert · 42", 5, false, false]]);
assert.deepEqual(stock("editeur"), [["500ml", 3, true, true]]);
assert.deepEqual(stock("seul-editeur"), [["500ml", null, true, true]], "produit sans offre de base désormais visible");
assert.deepEqual(stock("seul-editeur", B2), []);
assert.deepEqual(stock("couleurs", B2), [["", 4, true, false]]);
assert.equal(resumeVariantes([], [{ options: { a: "1" }, stock: 3 }, { options: { a: "2" }, stock: null }]), "2 variantes · Stock 3");
assert.equal(resumeVariantes([], [{ options: {}, stock: null }]), "Produit simple · Stock non géré");

// ---------- Panier du site : l'offre de base devenue refusée est retirée ----------
const main = readFileSync(new URL("../main.js", import.meta.url), "utf8");
const retirer = main.match(/^function retirerArticlesIndisponibles\([\s\S]*?^\}/m)![0];
const panier = [simple, base, noir, baseEditeur, voisine].map((o: any) => ({ offre_id: o.id, name: o.produit_id }));
const reste = new Function("panier", "catalogueComplet", "estIndisponible", "saveCartToStorage", "updateCartDisplay", "showToast", retirer + "\nretirerArticlesIndisponibles(); return panier;")(
  panier, { produits: catalogue.produits, packs: [] }, () => false, () => {}, () => {}, () => {});
assert.deepEqual(reste.map((i: any) => i.offre_id), [simple.id, noir.id, voisine.id]);

console.log("TEST STOCK VARIANTES OK");
server.close();
