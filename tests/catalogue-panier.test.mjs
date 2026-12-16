import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const S = require("../catalogue-store.js");

const boutique = {
  id: "b1",
  slug: "maison-casa",
  nom_public: "Maison Casa",
  categories: ["alimentation", "mode"],
  quartier: "Dakar",
  modes_livraison: ["plateforme"],
  statut: "active",
};
const offreLegacy = "11111111-1111-4111-8111-111111111111";

S.fusionnerServeur({
  boutiques: [boutique],
  produits: [
    {
      id: "simple-1",
      name: "Riz simple",
      category: "alimentation",
      price: 4000,
      img: "images/riz.webp",
      has_variants: false,
      tags: ["riz"],
      variantes_produit: [{
        id: "v-simple", boutique_id: "b1", sku: "riz-simple-standard", options: {},
        price_fcfa: 4000, promo_price_fcfa: null, stock: null, image_url: null, est_disponible: true,
      }],
    },
    {
      id: "robe-1",
      name: "Robe wax",
      category: "mode",
      price: 11000,
      img: "images/robe.webp",
      has_variants: true,
      shop_collection: "Nouveautés",
      option_axes: [{ id: "taille", libelle: "Taille", valeurs: [{ id: "s", libelle: "S" }, { id: "m", libelle: "M" }] }],
      variantes_produit: [
        {
          id: "v-s", boutique_id: "b1", sku: "robe-1-s", options: { taille: "s" },
          price_fcfa: 12000, promo_price_fcfa: 11000, stock: 3, image_url: "images/robe-s.webp", est_disponible: true,
        },
        {
          id: "v-m", boutique_id: "b1", sku: "robe-1-m", options: { taille: "m" },
          price_fcfa: 13000, promo_price_fcfa: null, stock: null, image_url: null, est_disponible: true,
        },
      ],
    },
    {
      id: "legacy-prod",
      name: "Produit historique",
      category: "mode",
      price: 2000,
      img: "images/legacy.webp",
      variantes: [{
        offre_id: offreLegacy, boutique_id: "b1", prix: 2000, couleur: "Rouge", taille: "M",
        gestion_stock: true, stock_disponible: 4, est_disponible: true,
      }],
    },
  ],
});

const simple = S.produit("simple-1");
const robe = S.produit("robe-1");
const legacy = S.produit("legacy-prod~maison-casa");

assert.equal(simple.boutique_id, "b1");
assert.equal(simple.has_variants, false);
assert.equal(simple.variant_sku, "riz-simple-standard");
assert.equal(simple.variant_id, "v-simple");
assert.equal(simple.stock, null);
assert.equal(S.infosPrix(simple).prix, 4000);

assert.equal(robe.has_variants, true);
assert.equal(robe.boutique_id, "b1");
assert.equal(robe.variants.length, 2);
const infosRobe = S.infosPrix(robe);
assert.equal(infosRobe.prix, 11000);
assert.equal(infosRobe.ancien, 12000);
assert.equal(infosRobe.aPartirDe, true);

assert.ok(legacy);
assert.equal(legacy.id, "legacy-prod~maison-casa");
assert.equal(legacy.boutique_id, "b1");
assert.equal(legacy.variants[0].offre_id, offreLegacy);
assert.equal(S.produit("legacy-prod"), null);

const simpleSauve = S.enregistrerProduit(simple);
assert.equal(S.produit(simpleSauve.id).variant_sku, "riz-simple-standard");
const robeSauvee = S.enregistrerProduit(robe);
assert.equal(S.produit(robeSauvee.id).variants.length, 2);

S.viderPanier();

let ajout = S.ajouterAuPanier(simple, null, 100);
assert.equal(ajout.ok, true);
assert.equal(ajout.ligne.offre_id, null);
assert.equal(ajout.ligne.variant_sku, "riz-simple-standard");
assert.equal(ajout.ligne.boutique_id, "b1");
assert.equal(ajout.ligne.quantity, 100);
assert.equal(ajout.ligne.quantite, 100);
assert.equal(ajout.ligne.price, 4000);
assert.equal(ajout.ligne.prix_unitaire, 4000);

ajout = S.ajouterAuPanier(robe, robe.variants[0], 4);
assert.equal(ajout.ok, true);
assert.equal(ajout.ligne.variant_sku, "robe-1-s");
assert.equal(ajout.ligne.variante_id, "v-s");
assert.equal(ajout.ligne.quantity, 3);
assert.equal(ajout.ligne.price, 11000);
assert.equal(ajout.quantite_ajoutee, 3);

ajout = S.ajouterAuPanier(robe, robe.variants[0], 1);
assert.equal(ajout.ok, false);

ajout = S.ajouterAuPanier(robe, robe.variants[1], 50);
assert.equal(ajout.ok, true);
assert.equal(ajout.ligne.variant_sku, "robe-1-m");
assert.equal(ajout.ligne.quantite, 50);

ajout = S.ajouterAuPanier(legacy, legacy.variants[0], 2);
assert.equal(ajout.ok, true);
assert.equal(ajout.ligne.offre_id, offreLegacy);
assert.equal(ajout.ligne.variant_sku, null);
assert.match(ajout.ligne.label, /Rouge/);

const panier = S.panier();
assert.equal(panier.length, 4);
assert.ok(panier.every((l) => l.quantity === l.quantite && l.price === l.prix_unitaire));
assert.equal(panier.find((l) => l.variant_sku === "riz-simple-standard").boutique_id, "b1");

console.log("TEST CATALOGUE PANIER OK");
