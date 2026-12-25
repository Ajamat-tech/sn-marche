// Onglet Partenaires de l'administration dans un navigateur, branché sur les vraies fonctions et la base simulée.
// Hors CI (nécessite playwright) : bash tests/prepare.sh && cd tests && npx tsx admin-partenaires-ui.e2e.mjs
// CAPTURES=<dossier> enregistre des captures ; FA=<dossier de @fortawesome/fontawesome-free@6.5.1> sert les icônes en local.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { charger, jeton, nouvelleBase } from "./harness.mjs";
import { ROLES_PARTENAIRE } from "./functions/_shared/permissions.ts";

const { chromium } = createRequire(import.meta.url)("playwright");
const SITE = "http://site.test/", API = "http://api.test/functions/v1/";
const TYPES = { html: "text/html", js: "application/javascript", css: "text/css", json: "application/json", webp: "image/webp", png: "image/png", woff2: "font/woff2" };
const id = (n) => "10000000-0000-4000-8000-" + String(n).padStart(12, "0");
const ORG1 = id(1), ORG2 = id(2), ADMIN = id(10), LECT = id(11), PROP = id(20), CAT = id(21), VEND = id(22);
const PIRATE = '<img src=x onerror="window.pirate=1">';

const db = nouvelleBase();
const compte = (cid, login, nom, role, plus = {}) => ({ id: cid, login, nom, role, actif: true, pin_a_changer: false, token_version: 0, equipe_role: null, derniere_connexion: null, ...plus });
db.t.organisations = [
  { id: ORG1, nom: "Organisation Un " + PIRATE, type: "partenaire", statut: "actif", ville: "Dakar", metadata: { activite: "Épicerie" } },
  { id: ORG2, nom: "Organisation Vide", type: "partenaire", statut: "en_attente", metadata: {} },
];
db.t.boutiques = [
  { id: id(30), slug: "un", nom_public: "Boutique " + PIRATE, statut: "active", organisation_id: ORG1 },
  { id: id(31), slug: "deux", nom_public: "Boutique Deux", statut: "suspendue", organisation_id: ORG1 },
];
db.t.comptes = [
  compte(ADMIN, "admin", "Admin", "admin"), compte(LECT, "lect", "Lecture", "admin", { equipe_role: "lecture" }),
  compte(PROP, "prop", "Awa " + PIRATE, "partner"), compte(CAT, "cat", "Binta", "partner"), compte(VEND, "vend", "Vendeur", "staff"),
];
const membre = (mid, c, role) => ({ id: mid, organisation_id: ORG1, compte_id: c, role, actif: true });
db.t.membres_organisation = [membre(id(40), PROP, "proprietaire"), membre(id(41), CAT, "catalogue"), membre(id(42), VEND, "lecture")];
db.t.organisation_configuration = []; db.t.journal = [];

const H = {};
for (const f of ["admin-organisations", "admin-partenaires", "admin-equipe"]) H[f] = await charger(f);
const envois = [];
let expire = false;
const b = await chromium.launch();
async function ouvrir(sub, taille) {
  const ctx = await b.newContext({ viewport: taille, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  p.erreurs = []; p.console = [];
  p.on("pageerror", (e) => p.erreurs.push(e.message));
  p.on("console", (m) => p.console.push(m.text()));
  p.on("dialog", (d) => { p.dialogue = d.message(); return p.refuser ? d.dismiss() : d.accept(); });
  await p.route("**/*", async (r) => {
    const q = r.request(), u = q.url();
    if (u === SITE + "config.js") return r.fulfill({ contentType: TYPES.js, body: `window.APP_CONFIG={API_URL:${JSON.stringify(API.slice(0, -1))}};` });
    if (u.startsWith(API)) {
      const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type" };
      if (q.method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
      const f = H[new URL(u).pathname.split("/").pop()];
      if (expire) return r.fulfill({ status: 401, headers: cors, contentType: TYPES.json, body: "{}" });
      if (!f) return r.fulfill({ status: 500, headers: cors, contentType: TYPES.json, body: '{"error":"hors test"}' });
      if (q.method() === "POST") envois.push(JSON.parse(q.postData()));
      const rep = await f(new Request(u, { method: q.method(), headers: q.headers(), body: q.postData() ?? undefined }));
      return r.fulfill({ status: rep.status, headers: Object.fromEntries(rep.headers), body: await rep.text() });
    }
    if (process.env.FA && u.includes("font-awesome")) {
      const chemin = process.env.FA + "/" + u.split("6.5.1/")[1].split("?")[0];
      return r.fulfill({ contentType: TYPES[chemin.split(".").pop()], headers: { "access-control-allow-origin": "*" }, body: readFileSync(chemin) });
    }
    const chemin = new URL("../" + u.slice(SITE.length).split(/[?#]/)[0], import.meta.url);
    if (u.startsWith(SITE) && existsSync(chemin)) return r.fulfill({ contentType: TYPES[chemin.pathname.split(".").pop()], body: readFileSync(chemin) });
    return r.abort();
  });
  const token = await jeton({ sub, nom: "x", role: "admin" });
  await p.addInitScript((t) => sessionStorage.setItem("admintoken", t), token);
  await p.goto(SITE + "admin.html");
  await p.waitForFunction(() => document.getElementById("who").textContent.includes("("));
  return p;
}
const capture = (p, nom) => process.env.CAPTURES && p.screenshot({ path: `${process.env.CAPTURES}/${nom}.png`, fullPage: nom.includes("liste") });
const prete = (p) => p.waitForFunction(() => !parOccupe && document.querySelector("#parListe [data-org]") && !document.querySelector("#parListe button:disabled"));
const ligne = (n) => `[data-membre="${n}"]`;
const M = (mid) => db.t.membres_organisation.find((m) => m.id === mid);
const C = (cid) => db.t.comptes.find((c) => c.id === cid);
// Le PIN ne doit être ni dans la console, ni dans un stockage, ni dans la page une fois la fenêtre fermée.
async function pinAffiche(p) {
  await p.waitForSelector("#parPinModal.active");
  const pin = await p.textContent("#parPinValeur");
  assert.match(pin, /^\d{6}$/);
  await prete(p);
  assert.equal(await p.textContent("#parPinValeur"), pin, "le PIN reste affiché pendant la relecture de la liste");
  await p.keyboard.press("Escape");
  assert.ok(await p.isVisible("#parPinModal"), "Échap ne fait pas perdre le PIN");
  return pin;
}
async function pinOublie(p, pin) {
  assert.ok(!(await p.isVisible("#parPinModal")));
  assert.ok(!(await p.content()).includes(pin), "PIN encore dans la page");
  const stock = await p.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]));
  assert.ok(!stock.includes(pin), "PIN stocké");
  assert.ok(!p.console.join("\n").includes(pin), "PIN en console");
}

const p = await ouvrir(ADMIN, { width: 390, height: 844 });
await p.click('#tabs [data-t="par"]'); await prete(p);

// Liste
assert.equal(await p.locator("#parListe [data-org]").count(), 2);
const un = await p.textContent(`[data-org="${ORG1}"]`);
for (const t of ["Boutique Deux", "Suspendue", "(prop)", "Binta", PIRATE, "ne se gère pas ici"]) assert.ok(un.includes(t), t);
assert.match(await p.textContent(`[data-org="${ORG2}"]`), /Aucune boutique\.[\s\S]*Aucun membre\./);
assert.equal(await p.locator(ligne(id(42)) + " button").count(), 0, "compte non partenaire : aucune action");
assert.equal(await p.evaluate(() => window.pirate), undefined);
assert.deepEqual(await p.evaluate(() => ROLES_PARTENAIRE), Object.fromEntries(Object.entries(ROLES_PARTENAIRE).map(([k, v]) => [k, v.libelle])));
assert.equal(await p.locator("#parRole option").count(), 8);
assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "débordement horizontal");
await capture(p, "mobile-liste");

// Création
await p.click("#parCreer"); assert.equal(envois.length, 0, "formulaire vide : rien n'est envoyé");
await p.selectOption("#parOrg", ORG2); await p.fill("#parNom", "Moussa"); await p.fill("#parLogin", "Moussa.D"); await p.selectOption("#parRole", "finance");
await p.click("#parCreer");
let pin = await pinAffiche(p);
await capture(p, "mobile-pin");
await p.click("#parPinFermer"); await pinOublie(p, pin);
const cree = db.t.comptes.find((c) => c.login === "moussa.d"), mCree = db.t.membres_organisation.find((m) => m.compte_id === cree.id);
assert.deepEqual([cree.role, cree.pin_a_changer, mCree.organisation_id, mCree.role], ["partner", true, ORG2, "finance"]);
assert.ok(!("pin" in envois.at(-1)));
assert.ok((await p.textContent(ligne(mCree.id))).includes("PIN à changer"));
assert.ok(!JSON.stringify(db.t.journal).includes(pin));

// Identifiant déjà pris : saisie conservée, aucun PIN
await p.selectOption("#parOrg", ORG2); await p.fill("#parNom", "Autre"); await p.fill("#parLogin", "cat"); await p.click("#parCreer");
await p.waitForFunction(() => document.getElementById("toast").textContent.includes("existe déjà")); await prete(p);
assert.equal(await p.inputValue("#parLogin"), "cat"); assert.ok(!(await p.isVisible("#parPinModal")));

// PIN : refus de la confirmation, puis accord
let n = envois.length;
p.refuser = true; await p.click(ligne(id(41)) + ' [data-pa="pin"]'); assert.equal(envois.length, n);
p.refuser = false; await p.click(ligne(id(41)) + ' [data-pa="pin"]');
pin = await pinAffiche(p); assert.equal(C(CAT).token_version, 1);
await p.click("#parPinFermer"); await pinOublie(p, pin);

// Rôle
await p.selectOption(ligne(id(41)) + " select", "responsable"); await p.waitForFunction(() => document.getElementById("toast").textContent === "Rôle modifié"); await prete(p);
assert.equal(M(id(41)).role, "responsable");
await p.selectOption(ligne(id(40)) + " select", "lecture"); await p.waitForFunction(() => document.getElementById("toast").textContent.includes("dernier propriétaire")); await prete(p);
assert.equal(M(id(40)).role, "proprietaire"); assert.equal(await p.inputValue(ligne(id(40)) + " select"), "proprietaire", "le rôle réel est réaffiché");

// Activation
const bascule = ligne(id(41)) + ' [data-pa="actif"]';
await p.click(bascule); await p.waitForSelector(ligne(id(41)) + " .st.ko"); assert.equal(M(id(41)).actif, false); assert.equal(C(CAT).actif, true);
await prete(p); await p.click(bascule); await p.waitForSelector(ligne(id(41)) + " .st.ok"); assert.equal(M(id(41)).actif, true);
await prete(p); await p.click(ligne(id(40)) + ' [data-pa="actif"]'); await p.waitForFunction(() => document.getElementById("toast").textContent.includes("désactiver le dernier")); assert.equal(M(id(40)).actif, true);
C(CAT).actif = false; await prete(p); await p.click("#parRefresh"); await p.waitForSelector(ligne(id(41)) + " .st.ko");
assert.ok((await p.textContent(ligne(id(41)))).includes("Compte désactivé"));
await p.click(bascule); await p.waitForSelector(ligne(id(41)) + " .st.ok"); assert.equal(C(CAT).actif, true);

// Session expirée pendant l'affichage d'un PIN : la fenêtre se vide
await prete(p); await p.click(ligne(id(41)) + ' [data-pa="pin"]'); pin = await pinAffiche(p);
expire = true; await p.evaluate(() => chargerPartenaires()); expire = false;
await p.waitForSelector("#login:not(.hidden)"); await pinOublie(p, pin);
assert.deepEqual(p.erreurs, []);

// Ordinateur, puis rôle sans la permission : onglet masqué
const d = await ouvrir(ADMIN, { width: 1200, height: 900 });
await d.click('#tabs [data-t="par"]'); await prete(d);
assert.ok(await d.evaluate(() => [...document.querySelectorAll("#tabs button")].every((x) => x.scrollWidth <= x.clientWidth)), "libellé d'onglet coupé");
await capture(d, "ordinateur-liste"); assert.deepEqual(d.erreurs, []);
const l = await ouvrir(LECT, { width: 390, height: 844 });
assert.ok(!(await l.isVisible('#tabs [data-t="par"]')));
await b.close();
console.log("TOUT PASSE");
process.exit(0);
