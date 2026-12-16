import assert from "node:assert/strict";
process.env.MAINJS = process.argv[2];
const { server, mock, auth } = await import("./server.ts");
await new Promise<void>((r) => server.listen(9003, r));
const BASE = "http://localhost:9003/functions/v1/";
let calls = 0;
async function call(name: string, method = "GET", body?: any, token?: string) {
  const r = await fetch(BASE + name, {
    method,
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: "Bearer " + token } : {}),
      "x-forwarded-for": "3.3.3." + (++calls),
    },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
  return { status: r.status, body: await r.json().catch(() => null) as any };
}
const B1 = mock.tables.boutiques[0].id;
const B2 = crypto.randomUUID();
mock.tables.boutiques.push({
  ...mock.tables.boutiques[0],
  id: B2,
  slug: "boutique-test",
  nom_public: "Boutique Test",
  organisation_id: mock.tables.organisations[0].id,
});
mock.tables.comptes.push(
  { id: "staff-test", nom: "Staff Test", login: "staff-test", role: "staff", actif: true, boutique_id: B1, equipe_role: null },
  { id: "admin-test", nom: "Admin Test", login: "admin-test", role: "admin", actif: true, boutique_id: null, equipe_role: "proprietaire" },
);
const T_STAFF = await auth.signActeur({ sub: "staff-test", nom: "Staff Test", role: "staff", boutique_id: B1 });
const T_ADMIN = await auth.signActeur({ sub: "admin-test", nom: "Admin Test", role: "admin", boutique_id: null });
const CLIENT = crypto.randomUUID();
mock.tables.profils.push({ user_id: CLIENT, actif: true, type_compte: "client", nom_complet: "Client Test", telephone: "781234567" });
const T_CLIENT = "client:" + CLIENT;

const png = Buffer.alloc(600);
png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const imageBase64 = png.toString("base64");

// Upload : le staff reste dans sa boutique, même avec un boutique_id fourni.
let r = await call("vendeur-image", "POST", { data: imageBase64, boutique_id: B2 }, T_STAFF);
assert.equal(r.status, 201, JSON.stringify(r.body));
assert.match(r.body.url, /\/produits-images\/maison-casa\//);
const imageB1 = r.body.url;

// L'admin peut cibler la boutique choisie (sinon la photo finirait dans le mauvais dossier).
r = await call("vendeur-image", "POST", { data: imageBase64, boutique_id: B2 }, T_ADMIN);
assert.equal(r.status, 201, JSON.stringify(r.body));
assert.match(r.body.url, /\/produits-images\/boutique-test\//);
const imageB2 = r.body.url;

r = await call("vendeur-image", "POST", { data: "pas-base64" }, T_STAFF);
assert.equal(r.status, 400);
r = await call("vendeur-image", "POST", { data: imageBase64 });
assert.equal(r.status, 401);

// Création vendeur staff : variantes, description bornée à 500, image de la bonne boutique.
const descriptionLongue = "x".repeat(600);
r = await call("vendeur-produit-variantes", "POST", {
  name: "Robe Test", category: "mode", description: descriptionLongue, brand: "Maison Test",
  rayon: "Robes", shop_collection: "Nouveautés", tags: ["wax", "wax", "été"],
  image_url: imageB1, has_variants: true,
  option_axes: [{ id: "taille", libelle: "Taille", valeurs: [{ id: "s", libelle: "S" }, { id: "m", libelle: "M" }] }],
  variants: [
    { options: { taille: "s" }, price_fcfa: 12000, stock: 5 },
    { options: { taille: "m" }, price_fcfa: 13000, stock: null },
  ],
}, T_STAFF);
assert.equal(r.status, 201, JSON.stringify(r.body));
const robe = r.body.produit;
assert.ok(robe.id && /^[a-z0-9-]+$/.test(robe.id));
assert.equal(robe.boutique_id, B1);
assert.equal(robe.description.length, 500);
assert.equal(robe.has_variants, true);
assert.equal(robe.variants.length, 2);
assert.notEqual(robe.variants[0].sku, robe.variants[1].sku);
const skuS = robe.variants.find((v: any) => v.options.taille === "s").sku;
const skuM = robe.variants.find((v: any) => v.options.taille === "m").sku;
assert.ok(skuS && skuM);
assert.equal(mock.tables.produits.find((p: any) => p.id === robe.id).boutique_proprietaire_id, B1);
assert.equal(mock.tables.product_variants.filter((v: any) => v.produit_id === robe.id && v.boutique_id === B1).length, 2);
assert.ok(mock.tables.journal.some((j: any) => j.action === "produit.cree" && j.ressource_id === robe.id));

// Validation : doublon, stock négatif, catégorie inconnue, image d'une autre boutique.
r = await call("vendeur-produit-variantes", "POST", {
  name: "Robe Test 2", category: "mode", has_variants: true,
  option_axes: [{ id: "taille", libelle: "Taille", valeurs: [{ id: "s", libelle: "S" }, { id: "m", libelle: "M" }] }],
  variants: [
    { options: { taille: "s" }, price_fcfa: 12000, stock: 1 },
    { options: { taille: "s" }, price_fcfa: 12000, stock: 1 },
  ],
}, T_STAFF);
assert.equal(r.status, 400);
r = await call("vendeur-produit-variantes", "POST", {
  name: "Robe Test 3", category: "mode", has_variants: true,
  option_axes: [{ id: "taille", libelle: "Taille", valeurs: [{ id: "s", libelle: "S" }] }],
  variants: [{ options: { taille: "s" }, price_fcfa: 12000, stock: -1 }],
}, T_STAFF);
assert.equal(r.status, 400);
r = await call("vendeur-produit-variantes", "POST", { name: "Robe Test 4", category: "inconnue", price_fcfa: 1000 }, T_STAFF);
assert.equal(r.status, 400);
r = await call("vendeur-produit-variantes", "POST", {
  name: "Robe Test 5", category: "mode", image_url: imageB2, has_variants: false, price_fcfa: 1000,
}, T_STAFF);
assert.equal(r.status, 400);

// Modification : variante retirée = désactivée ; réajoutée = réactivée avec le même SKU.
let update = {
  id: robe.id, name: robe.name, category: robe.category, brand: robe.brand,
  description: robe.description, rayon: robe.rayon, shop_collection: robe.shop_collection,
  tags: robe.tags, image_url: imageB1, has_variants: true, option_axes: robe.option_axes,
  variants: [{ id: robe.variants[0].id, options: { taille: "s" }, price_fcfa: 12000, stock: 3 }],
};
r = await call("vendeur-produit-variantes", "POST", update, T_STAFF);
assert.equal(r.status, 200, JSON.stringify(r.body));
assert.equal(r.body.produit.variants.length, 1);
const varsApresRetrait = mock.tables.product_variants.filter((v: any) => v.produit_id === robe.id);
assert.equal(varsApresRetrait.length, 2);
const vM = varsApresRetrait.find((v: any) => v.sku === skuM);
assert.equal(vM.actif, false);
assert.equal(vM.est_disponible, false);

r = await call("vendeur-produit-variantes", "POST", {
  ...update,
  variants: [
    { id: robe.variants[0].id, options: { taille: "s" }, price_fcfa: 12000, stock: 3 },
    { id: robe.variants[1].id, options: { taille: "m" }, price_fcfa: 13000, stock: null },
  ],
}, T_STAFF);
assert.equal(r.status, 200, JSON.stringify(r.body));
assert.equal(r.body.produit.variants.length, 2);
assert.equal(mock.tables.product_variants.filter((v: any) => v.produit_id === robe.id).length, 2);
assert.equal(mock.tables.product_variants.find((v: any) => v.sku === skuM).actif, true);

// Création d'un produit simple : pas de variante visible, mais un SKU interne pour le panier.
r = await call("vendeur-produit-variantes", "POST", {
  name: "Simple Test", category: "alimentation", image_url: "images/placeholder.png",
  has_variants: false, price_fcfa: 5000, stock: null,
}, T_STAFF);
assert.equal(r.status, 201, JSON.stringify(r.body));
const simple = r.body.produit;
assert.equal(simple.has_variants, false);
assert.ok(simple.variant_sku);
assert.ok(simple.variant_id);
assert.equal(simple.stock, null);

// Le catalogue public expose les deux formats et leurs variantes.
r = await call("catalogue");
assert.equal(r.status, 200, JSON.stringify(r.body));
const pRobe = r.body.produits.find((p: any) => p.id === robe.id);
const pSimple = r.body.produits.find((p: any) => p.id === simple.id);
assert.ok(pRobe && pSimple, JSON.stringify(Object.keys(r.body)));
assert.equal(pRobe.has_variants, true);
assert.equal(pRobe.variantes_produit.length, 2);
assert.ok(pRobe.variantes_produit.every((v: any) => v.sku && v.boutique_id === B1));
assert.equal(pSimple.has_variants, false);
assert.equal(pSimple.variantes_produit.length, 1);
assert.equal(pSimple.variantes_produit[0].sku, simple.variant_sku);
assert.equal(pSimple.variantes_produit[0].stock, null);

// Commande par SKU : stock géré décrémenté, stock NULL ignoré, ligne historisée.
r = await call("commande-marketplace", "POST", {
  adresse: "Sicap Liberté 6", ville: "Dakar", heure: "18:30", lat: 14.75, lng: -17.45,
  cle_idempotence: "cmd:test:persistance-0001",
  sous_commandes: [{
    boutique_id: B1, mode_livraison: "plateforme",
    lignes: [
      { variante_sku: skuS, quantite: 2, prix_attendu: 12000 },
      { variante_sku: simple.variant_sku, quantite: 1, prix_attendu: 5000 },
    ],
    paiement: { mode: "wave", reference: "WAVE-PERSIST-0001" },
  }],
}, T_CLIENT);
assert.equal(r.status, 201, JSON.stringify(r.body));
assert.equal(r.body.total, 30000);
const scRef = r.body.sous_commandes[0].reference;
const sc = mock.tables.sous_commandes.find((s: any) => s.reference === scRef);
assert.ok(sc);
const lignes = mock.tables.sous_commande_lignes.filter((l: any) => l.sous_commande_id === sc.id);
assert.equal(lignes.length, 2);
assert.ok(lignes.every((l: any) => l.offre_id == null && l.variante_id && l.variante_sku));
assert.equal(mock.tables.product_variants.find((v: any) => v.sku === skuS).stock, 1);
assert.equal(mock.tables.product_variants.find((v: any) => v.sku === simple.variant_sku).stock, null);
assert.equal(mock.tables.stocks_mouvements.filter((m: any) => m.variante_id && m.type_mouvement === "reservation").length, 1);

// Prix falsifié ou stock insuffisant refusés avant écriture.
r = await call("commande-marketplace", "POST", {
  adresse: "Sicap Liberté 6", ville: "Dakar", heure: "18:30", lat: 14.75, lng: -17.45,
  cle_idempotence: "cmd:test:persistance-0002",
  sous_commandes: [{ boutique_id: B1, mode_livraison: "plateforme", lignes: [{ variante_sku: skuS, quantite: 1, prix_attendu: 11999 }] }],
}, T_CLIENT);
assert.equal(r.status, 409, JSON.stringify(r.body));
assert.equal(r.body.code, "prix_modifies");
r = await call("commande-marketplace", "POST", {
  adresse: "Sicap Liberté 6", ville: "Dakar", heure: "18:30", lat: 14.75, lng: -17.45,
  cle_idempotence: "cmd:test:persistance-0003",
  sous_commandes: [{ boutique_id: B1, mode_livraison: "plateforme", lignes: [{ variante_sku: skuS, quantite: 2, prix_attendu: 12000 }] }],
}, T_CLIENT);
assert.equal(r.status, 409, JSON.stringify(r.body));
assert.equal(r.body.code, "stock_insuffisant");
assert.equal(mock.tables.product_variants.find((v: any) => v.sku === skuS).stock, 1);

//Annulation par le vendeur : stock rendu et mouvement de libération créé.
r = await call("vendeur-statut", "POST", { id: scRef, statut: "annulee", motif: "Test annulation" }, T_STAFF);
assert.equal(r.status, 200, JSON.stringify(r.body));
assert.equal(mock.tables.product_variants.find((v: any) => v.sku === skuS).stock, 3);
assert.equal(mock.tables.product_variants.find((v: any) => v.sku === simple.variant_sku).stock, null);
const mouvements = mock.tables.stocks_mouvements.filter((m: any) => m.reference_id === sc.id);
assert.equal(mouvements.filter((m: any) => m.type_mouvement === "reservation").length, 1);
assert.equal(mouvements.filter((m: any) => m.type_mouvement === "liberation").length, 1);
assert.equal(mock.tables.sous_commandes.find((s: any) => s.id === sc.id).statut, "annulee");

// Isolation : le staff ne peut ni modifier ni supprimer le produit d'une autre boutique.
r = await call("vendeur-produit-variantes", "POST", {
  name: "Produit Admin", category: "maison", image_url: imageB2, has_variants: false,
  price_fcfa: 2500, stock: 2, boutique_id: B2,
}, T_ADMIN);
assert.equal(r.status, 201, JSON.stringify(r.body));
const prodAdmin = r.body.produit;
assert.equal(prodAdmin.boutique_id, B2);
r = await call("vendeur-produit-variantes", "POST", {
  id: prodAdmin.id, name: "Produit Admin", category: "maison", has_variants: false,
  price_fcfa: 2600, stock: 2, boutique_id: B2,
}, T_STAFF);
assert.equal(r.status, 404);
r = await call("vendeur-produit-variantes", "POST", { action: "supprimer", id: prodAdmin.id, boutique_id: B2 }, T_STAFF);
assert.equal(r.status, 404);
r = await call("vendeur-produit-variantes", "POST", { action: "supprimer", id: prodAdmin.id, boutique_id: B2 }, T_ADMIN);
assert.equal(r.status, 200, JSON.stringify(r.body));

// Suppression vendeur : produit et variantes désactivés, disparition du catalogue public.
r = await call("vendeur-produit-variantes", "POST", { action: "supprimer", id: robe.id }, T_STAFF);
assert.equal(r.status, 200, JSON.stringify(r.body));
assert.equal(mock.tables.produits.find((p: any) => p.id === robe.id).actif, false);
assert.ok(mock.tables.product_variants.filter((v: any) => v.produit_id === robe.id).every((v: any) => v.actif === false && v.est_disponible === false));
r = await call("catalogue");
assert.ok(!r.body.produits.some((p: any) => p.id === robe.id));

console.log("TEST PERSISTANCE VARIANTES OK");
server.close();
