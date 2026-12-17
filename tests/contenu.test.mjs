import assert from "node:assert/strict";
import { validerSection, fusionner, DEFAUTS, lienSur } from "../supabase/functions/_shared/contenu.ts";
const v = (c, x) => validerSection(c, x);

// Les valeurs par defaut passent toutes la validation (sinon l'admin ne pourrait pas les enregistrer).
for (const c of ["annonce", "accueil", "categories", "contact", "visuels"]) assert.ok(v(c, DEFAUTS[c]).ok, c);
assert.ok(v("legal", DEFAUTS.legal).ok);

// Annonce
assert.ok(!v("annonce", { actif: true, texte: "", lien: "", libelle_lien: "" }).ok);
assert.ok(!v("annonce", { actif: true, texte: "Promo <b>", lien: "", libelle_lien: "" }).ok);
assert.ok(!v("annonce", { actif: true, texte: "Promo", lien: "javascript:alert(1)", libelle_lien: "Voir" }).ok);
assert.ok(!v("annonce", { actif: true, texte: "Promo", lien: "//evil.com", libelle_lien: "Voir" }).ok);
assert.ok(!v("annonce", { actif: true, texte: "Promo", lien: "http://x.com", libelle_lien: "Voir" }).ok);
assert.ok(!v("annonce", { actif: true, texte: "Promo", lien: "https://x.com", libelle_lien: "" }).ok);
assert.ok(v("annonce", { actif: true, texte: "Ventes flash ce week-end", lien: "index.html#boutiques", libelle_lien: "Voir" }).ok);
assert.ok(lienSur("https://wa.me/221762063629") && !lienSur("data:text/html,x"));

// Categories
const cat = (o) => ({ code: "x", libelle: "X", icone: "fa-star", actif: true, ...o });
assert.ok(v("categories", [cat({})]).ok);
assert.ok(!v("categories", [cat({}), cat({})]).ok);                  // doublon
assert.ok(!v("categories", [cat({ code: "Mode!" })]).ok);
assert.ok(!v("categories", [cat({ icone: "star" })]).ok);
assert.ok(!v("categories", [cat({ actif: false })]).ok);             // aucune affichee
assert.ok(!v("categories", []).ok);
const catImg = "https://x.supabase.co/storage/v1/object/public/boutiques-medias/_plateforme/categorie-1.webp";
assert.ok(v("categories", [cat({ image: catImg })]).ok);
assert.equal(v("categories", [cat({ image: catImg })]).valeur[0].image, catImg);
assert.equal(v("categories", [cat({ image: "" })]).valeur[0].image, "");
assert.equal(v("categories", [cat({ code: "mode" })]).valeur[0].image, "images/accueil/cat-mode.webp");
assert.ok(!v("categories", [cat({ image: "javascript:alert(1)" })]).ok);
assert.ok(!v("categories", [cat({ image: "data:image/png;base64,AAAA" })]).ok);

// Ancienne liste (5 categories) : completee avec les 10 univers et photo conservee.
const legacyCats = [
  { code: "mode", libelle: "Mode", icone: "fa-shirt", actif: true },
  { code: "tech", libelle: "Téléphones et tech", icone: "fa-mobile-screen-button", actif: true },
  { code: "electromenager", libelle: "Électroménager", icone: "fa-blender", actif: true },
  { code: "beaute", libelle: "Beauté", icone: "fa-spray-can-sparkles", actif: true },
  { code: "alimentation", libelle: "Alimentation", icone: "fa-basket-shopping", actif: true },
  { code: "maison-bureau", libelle: "Maison & Bureau", icone: "fa-couch", actif: true, image: catImg },
];
const fl = fusionner([{ cle: "categories", valeur: legacyCats }]);
assert.equal(fl.categories.length, 10);
assert.equal(fl.categories.filter(c => c.code === "maison").length, 1);
assert.equal(fl.categories.find(c => c.code === "maison").image, catImg);
assert.equal(fl.categories.find(c => c.code === "mode").libelle, "Mode & Accessoires");

// Contact
assert.equal(v("contact", { whatsapp_partenaires: "+221 76 206 36 29", telephone: "", email: "" }).valeur.whatsapp_partenaires, "221762063629");
assert.ok(!v("contact", { whatsapp_partenaires: "abc", telephone: "", email: "" }).ok);
assert.ok(!v("contact", { whatsapp_partenaires: "221762063629", telephone: "", email: "pasunmail" }).ok);

// Accueil
const acc = structuredClone(DEFAUTS.accueil);
acc.garanties.pop(); assert.ok(!v("accueil", acc).ok);
const acc2 = structuredClone(DEFAUTS.accueil); acc2.messages = []; assert.ok(!v("accueil", acc2).ok);
const acc3 = structuredClone(DEFAUTS.accueil); acc3.garanties[0].icone = "fa-solid fa-x onclick=1"; assert.ok(!v("accueil", acc3).ok);

// Visuels
const vis = (o) => ({ logo: "", logo_sombre: "", bannieres: [], portraits: [], affiches: [], ...o });
assert.ok(v("visuels", vis({ logo: "images/brand/logo.svg", bannieres: [{ url: "https://x.supabase.co/storage/v1/object/public/boutiques-medias/_plateforme/banniere-1.webp", alt: "Bannière" }] })).ok);
assert.ok(!v("visuels", vis({ logo: "javascript:alert(1)" })).ok);
assert.ok(!v("visuels", vis({ bannieres: [{ url: "https://x.test/a.webp", alt: "<b>x" }] })).ok);
assert.ok(!v("visuels", vis({ affiches: [{ url: "https://x.test/a.webp", alt: "A", action: "javascript:alert(1)" }] })).ok);
assert.ok(v("visuels", vis({ affiches: [{ url: "https://x.test/a.webp", alt: "A", action: "cat:mode" }] })).ok);
assert.ok(!v("visuels", vis({ bannieres: Array.from({ length: 9 }, (_, i) => ({ url: `https://x.test/${i}.webp`, alt: "B" })) })).ok);

// Fusion : lignes invalides ignorees, defauts conserves
const f = fusionner([{ cle: "legal", valeur: { forme_juridique: "SARL", ninea: "123", rccm: "" } }, { cle: "contact", valeur: { whatsapp_partenaires: "x" } }, { cle: "inconnue", valeur: 1 }]);
assert.equal(f.legal.forme_juridique, "SARL");
assert.equal(f.contact.whatsapp_partenaires, "221762063629");
assert.equal(f.categories.length, 10);
assert.deepEqual(f.visuels.bannieres, []);
assert.ok(!v("legal", { forme_juridique: "<script>", ninea: "", rccm: "" }).ok);
console.log("contenu.test.mjs OK");

assert.equal(DEFAUTS.legal.editeur, "");
assert.equal(v("legal", { editeur: "Ajamat Holding", forme_juridique: "", ninea: "", rccm: "" }).valeur.editeur, "Ajamat Holding");
assert.equal(v("legal", { forme_juridique: "", ninea: "", rccm: "" }).valeur.editeur, "");   // ancien format accepté
assert.ok(!v("legal", { editeur: "<b>x</b>", forme_juridique: "", ninea: "", rccm: "" }).ok);
console.log("contenu editeur OK");
