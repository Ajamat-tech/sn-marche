import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../main.js", import.meta.url), "utf8");

function extraireFonction(nom) {
  const debut = source.indexOf(`function ${nom}(`);
  if (debut < 0) throw new Error(`Fonction ${nom} introuvable`);
  let profondeur = 0;
  for (let i = source.indexOf("{", debut); i < source.length; i++) {
    if (source[i] === "{") profondeur++;
    else if (source[i] === "}" && --profondeur === 0) return source.slice(debut, i + 1);
  }
  throw new Error(`Fonction ${nom} incomplète`);
}

const autorisation = extraireFonction("packLibreAutorise");
const miseAJour = extraireFonction("mettreAJourPackLibre");

function autorise(bq, slugDemande = "") {
  return new Function(
    "boutiqueSelectionnee",
    "boutiqueSlugDemandee",
    `${autorisation}; return packLibreAutorise();`
  )(() => bq, slugDemande);
}

function etatZone(bq, slugDemande = "", zonePresente = true) {
  let fermetures = 0;
  const zone = { hidden: false, style: { display: "" } };
  const document = { getElementById: (id) => (zonePresente && id === "customPackWrap" ? zone : null) };
  new Function(
    "boutiqueSelectionnee",
    "boutiqueSlugDemandee",
    "document",
    "fermerPackLibre",
    `${autorisation}; ${miseAJour}; mettreAJourPackLibre();`
  )(() => bq, slugDemande, document, () => { fermetures++; });
  return { hidden: zone.hidden, display: zone.style.display, fermetures };
}

assert.equal(autorise({ slug: "maison-casa", nom_public: "Maison Casa" }), true);
assert.equal(autorise({ slug: " MAISON-CASA ", nom_public: "Autre" }), true);
assert.equal(autorise({ slug: "boutique-x", nom_public: "Maison Casa" }), true);
assert.equal(autorise({ id: "maison-casa" }), true);
assert.equal(autorise({ slug: "tech-plus-demo", nom_public: "Tech Plus Démo" }), false);
assert.equal(autorise({ slug: "maison-casa-bis", nom_public: "Maison Casa Bis" }), false);

assert.equal(autorise(null, "maison-casa"), true);
assert.equal(autorise(null, "tech-plus-demo"), false);
assert.equal(autorise(null, ""), false);
assert.equal(autorise({ slug: "tech-plus-demo" }, "maison-casa"), false);

assert.deepEqual(etatZone({ slug: "maison-casa" }), { hidden: false, display: "", fermetures: 0 });
assert.deepEqual(etatZone({ slug: "tech-plus-demo" }), { hidden: true, display: "none", fermetures: 1 });
assert.deepEqual(etatZone({ slug: "tech-plus-demo" }, "", false), { hidden: false, display: "", fermetures: 0 });

console.log("pack-libre.test OK");
