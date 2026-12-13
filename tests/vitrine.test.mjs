import assert from "node:assert/strict";
import { listeControle, manquants, cheminMedia, urlMedia, texteAlt, MAX_BANNIERES } from "../supabase/functions/_shared/vitrine.ts";

const vide = listeControle({}, {});
assert.deepEqual(manquants(vide).map((x) => x.code), ["vendeur", "paiement", "produits"]);
assert.ok(!vide.find((x) => x.code === "logo").bloquant);
const bon = listeControle({ wave_link: "https://pay.wave.com/m/x", logo_path: "u" }, { nb_vendeurs: 1, nb_produits: 10 });
assert.equal(manquants(bon).length, 0);
assert.deepEqual(manquants(listeControle({ om_numero: "770000000" }, { nb_vendeurs: 2, nb_produits: 9 })).map((x) => x.code), ["produits"]);
assert.match(listeControle({}, { nb_produits: 4 })[2].libelle, /4 actuellement/);

const U = "https://x.supabase.co", id = "0b9f3b2e-1111-4222-8333-444455556666";
const u = urlMedia(U, `pieds-nus/banniere-${id}.webp`);
assert.equal(cheminMedia(u, U, "pieds-nus"), `pieds-nus/banniere-${id}.webp`);
assert.equal(cheminMedia(u, U, "autre-boutique"), null);                                // autre boutique
assert.equal(cheminMedia(u.replace("pieds-nus/", "pieds-nus/../"), U, "pieds-nus"), null); // traversée
assert.equal(cheminMedia("https://evil.example/a.webp", U, "pieds-nus"), null);
assert.equal(cheminMedia(`${U}/storage/v1/object/public/produits-images/pieds-nus/banniere-${id}.webp`, U, "pieds-nus"), null);
assert.equal(cheminMedia(urlMedia(U, "pieds-nus/config.js"), U, "pieds-nus"), null);
assert.equal(texteAlt("<b>"), null); assert.equal(texteAlt("Soldes d'été"), "Soldes d'été"); assert.equal(texteAlt(undefined), "");
assert.equal(MAX_BANNIERES, 3);
console.log("vitrine.test.mjs OK");
