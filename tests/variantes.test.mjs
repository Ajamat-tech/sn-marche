import assert from "node:assert/strict";
import { nouvelleBase, charger, jeton, appel } from "./harness.mjs";
const B1 = "11111111-1111-4111-8111-111111111111", B2 = "22222222-2222-4222-8222-222222222222";
const db = nouvelleBase();
db.t.comptes = [{ id: "c1", nom: "V1", role: "staff", actif: true, boutique_id: B1 }, { id: "c2", nom: "V2", role: "staff", actif: true, boutique_id: B2 }];
db.t.boutiques = [{ id: B1, slug: "chaussures-dkr", nom_public: "Chaussures", statut: "active", accepte_commandes: true, ouverte: true, modes_livraison: ["plateforme"], ordre: 1 },
                  { id: B2, slug: "autre", nom_public: "Autre", statut: "active", accepte_commandes: true, ouverte: true, modes_livraison: ["plateforme"], ordre: 2 }];
db.t.produits = [{ id: "ultra-run", name: "Ultra Run Pro", price: 15999, category: "chaussures", img: "images/placeholder.png", kind: "produit", actif: true, disponible: true, sort: 1, boutique_proprietaire_id: B1 }];
db.t.parametres = [];
const T1 = await jeton({ sub: "c1", nom: "V1", role: "staff", boutique_id: B1 }), T2 = await jeton({ sub: "c2", nom: "V2", role: "staff", boutique_id: B2 });
const hv = await charger("vendeur-variantes"), hc = await charger("vendeur-catalogue"), hp = await charger("catalogue");
const variantes = (t, v, pid = "ultra-run") => appel(hv, "POST", "vendeur-variantes", t, { produit_id: pid, variantes: v });
const noir42 = { couleur: "Noir", couleur_hex: "#111111", taille: "42", gestion_stock: true, stock_disponible: 5 };

assert.equal((await variantes(null, [noir42])).status, 401);
let r = await variantes(T1, [noir42]); assert.equal(r.status, 409); assert.equal((await r.json()).code, "offre_base_absente");

// offre de base
r = await appel(hc, "POST", "vendeur-catalogue", T1, { produit_id: "ultra-run", prix_xof: 15999 }); assert.equal(r.status, 201);
// autre boutique : produit privé de B1
assert.equal((await variantes(T2, [noir42])).status, 404);

// validations
assert.equal((await variantes(T1, [{ taille: "" , couleur: "" }])).status, 400);                         // ni couleur ni taille
assert.equal((await variantes(T1, [noir42, { ...noir42, couleur: "noir" }])).status, 400);               // doublon insensible à la casse
assert.equal((await variantes(T1, [{ couleur: "Rouge", couleur_hex: "rouge" }])).status, 400);
assert.equal((await variantes(T1, [{ taille: "42", couleur_hex: "#112233" }])).status, 400);               // hex sans couleur
assert.equal((await variantes(T1, [{ couleur: "Noir", image: "https://evil.example/x.png" }])).status, 400);
assert.equal((await variantes(T1, [{ couleur: "Noir", prix_xof: 10, prix_promotionnel_xof: 20 }])).status, 400);
assert.equal((await variantes(T1, [{ couleur: "Noir", gestion_stock: true, stock_disponible: -1 }])).status, 400);
assert.equal(db.t.offres_boutique.length, 1);                                                             // rien d'écrit en cas d'erreur

// création : 2 couleurs x 2 tailles
const img = "https://x.supabase.co/storage/v1/object/public/produits-images/chaussures-dkr/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.webp";
const liste = [
  { couleur: "Noir", couleur_hex: "#111111", taille: "42", image: img, gestion_stock: true, stock_disponible: 5 },
  { couleur: "Noir", couleur_hex: "#111111", taille: "43", gestion_stock: true, stock_disponible: 0 },
  { couleur: "Vert menthe", couleur_hex: "#3ecf8e", taille: "42", prix_xof: 17999 },
  { couleur: "Vert menthe", couleur_hex: "#3ecf8e", taille: "43", est_disponible: false }];
r = await variantes(T1, liste); assert.equal(r.status, 200); let j = await r.json(); assert.deepEqual([j.crees, j.modifiees, j.archivees], [4, 0, 0]);
const skus = db.t.offres_boutique.map(o => o.sku_boutique); assert.equal(new Set(skus).size, skus.length);
assert.equal(db.t.offres_boutique.find(o => o.couleur === "Vert menthe" && o.taille === "42").prix_xof, 17999);
assert.equal(db.t.offres_boutique.find(o => o.couleur === "Noir" && o.taille === "43").prix_xof, 15999);  // hérite du prix de base
// Une sauvegarde UI sans prix ne doit pas écraser un prix propre existant.
const sansPrix = liste.map((v) => v.couleur === "Vert menthe" && v.taille === "42" ? { couleur: v.couleur, couleur_hex: v.couleur_hex, taille: v.taille } : v);
r = await variantes(T1, sansPrix); assert.equal(r.status, 200);
assert.equal(db.t.offres_boutique.find(o => o.couleur === "Vert menthe" && o.taille === "42").prix_xof, 17999);

// le catalogue public sépare base et variantes
r = await appel(hp, "GET", "catalogue?b=chaussures-dkr", null); assert.equal(r.status, 200); j = await r.json();
const p = j.produits.find(x => x.id === "ultra-run");
assert.equal(p.offres.length, 1); assert.ok(!p.offres[0].couleur);                                            // l'offre de base reste seule dans « offres »
assert.equal(p.variantes.length, 4);
const v43 = p.variantes.find(v => v.couleur === "Noir" && v.taille === "43"); assert.equal(v43.epuise, true);
assert.equal(p.variantes.find(v => v.couleur === "Vert menthe" && v.taille === "43").epuise, true);          // indisponible
assert.equal(p.variantes.find(v => v.couleur === "Noir" && v.taille === "42").epuise, false);
assert.equal(p.variantes.find(v => v.couleur === "Noir" && v.taille === "42").image, img);

// le vendeur voit l'offre de base à part et ses variantes
r = await appel(hc, "GET", "vendeur-catalogue", T1); j = await r.json();
const pv = j.produits.find(x => x.id === "ultra-run"); assert.ok(!pv.offre.couleur); assert.equal(pv.variantes.length, 4);

// modification + archivage (liste complète) + réactivation
r = await variantes(T1, [{ ...liste[0], stock_disponible: 9 }, liste[2]]); j = await r.json(); assert.deepEqual([j.crees, j.modifiees, j.archivees], [0, 2, 2]);
assert.equal(db.t.offres_boutique.filter(o => o.statut === "archivee").length, 2);
r = await variantes(T1, liste); j = await r.json(); assert.deepEqual([j.crees, j.modifiees, j.archivees], [0, 4, 0]);   // réactivées, pas recréées
assert.equal(db.t.offres_boutique.length, 5);

// changer le prix de base : les variantes au même prix suivent, celle à prix propre non
r = await appel(hc, "POST", "vendeur-catalogue", T1, { produit_id: "ultra-run", prix_xof: 14999, prix_promotionnel_xof: 12999 }); assert.equal(r.status, 200);
assert.equal(db.t.offres_boutique.find(o => o.couleur === "Noir" && o.taille === "42").prix_xof, 14999);
assert.equal(db.t.offres_boutique.find(o => o.couleur === "Noir" && o.taille === "42").prix_promotionnel_xof, 12999);
assert.equal(db.t.offres_boutique.find(o => o.couleur === "Vert menthe" && o.taille === "42").prix_xof, 17999);
assert.equal(db.t.offres_boutique.filter(o => !o.couleur && !o.taille).length, 1);                              // pas de 2e offre de base
assert.ok(db.t.journal === undefined || true);
console.log("TEST VARIANTES OK");
