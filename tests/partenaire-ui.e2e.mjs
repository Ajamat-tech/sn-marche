// Écrans de l'espace partenaire dans un navigateur, branchés sur les vraies fonctions et la base simulée.
// Hors CI (nécessite playwright) : bash tests/prepare.sh && cd tests && npx tsx partenaire-ui.e2e.mjs
// CAPTURES=<dossier> enregistre des captures ; FA=<dossier de @fortawesome/fontawesome-free@6.5.1> sert les icônes en local.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { charger, jeton } from "./harness.mjs";
import { db, compteDe, BI, ORG_A, ORG_B, A1, A2, offre } from "./partenaire-donnees.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
const SITE = "http://site.test/", API = "http://api.test/functions/v1/";
const TYPES = { html: "text/html", js: "application/javascript", css: "text/css", json: "application/json", webp: "image/webp", png: "image/png", woff2: "font/woff2" };
const H = {};
for (const f of ["auth", "organisation", "commandes", "catalogue", "stock", "statistiques", "finances", "avis", "journal", "clients", "equipe", "promotions", "assistance", "notifications"]) H["partenaire-" + f] = await charger("partenaire-" + f);

db.t.evaluations[0].commentaire = "<img src=x onerror=\"window.pirate=1\"> Très bien";
for (let i = 0; i < 60; i++) {
  const id = "p" + String(i).padStart(2, "0");
  db.t.produits.push({ id, name: "Produit " + id, category: "epicerie", img: "images/x.png", actif: true, boutique_proprietaire_id: null });
  db.t.offres_boutique.push(offre("of" + id, A1, id));
}
// Des commandes récentes pour l'accueil et les statistiques par défaut.
const maintenant = new Date().toISOString();
db.t.sous_commandes.push({ ...db.t.sous_commandes[0], id: "SR", reference: "SMC-SR", created_at: maintenant }, { ...db.t.sous_commandes[0], id: "SN", reference: "SMC-SN", statut: "nouvelle", created_at: maintenant });

let lenteur = null; // { motif, ms } : retarde certaines réponses
let panne = false;
const appels = [];
const b = await chromium.launch();
async function ouvrir(sub, taille = { width: 390, height: 844 }) {
  const ctx = await b.newContext({ viewport: taille, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  p.erreurs = [];
  p.on("pageerror", (e) => p.erreurs.push(e.message));
  await p.route("**/*", async (r) => {
    const q = r.request(), u = q.url();
    if (u === SITE + "config.js") return r.fulfill({ contentType: TYPES.js, body: `window.APP_CONFIG={API_URL:${JSON.stringify(API.slice(0, -1))}};` });
    if (u.startsWith(API)) {
      if (q.method() === "OPTIONS") return r.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type" } });
      appels.push(q.method() + " " + u.slice(API.length));
      const rep = await H[new URL(u).pathname.split("/").pop()](new Request(u, { method: q.method(), headers: q.headers(), body: q.postData() ?? undefined }));
      const corps = await rep.text();
      if (lenteur && u.includes(lenteur.motif)) await new Promise((f) => setTimeout(f, lenteur.ms));
      if (panne && q.method() === "GET") return r.fulfill({ status: 500, headers: { "access-control-allow-origin": "*" }, contentType: TYPES.json, body: '{"error":"Erreur serveur"}' });
      return r.fulfill({ status: rep.status, headers: Object.fromEntries(rep.headers), body: corps });
    }
    if (process.env.FA && u.includes("font-awesome")) {
      const chemin = process.env.FA + "/" + u.split("6.5.1/")[1].split("?")[0];
      return r.fulfill({ contentType: TYPES[chemin.split(".").pop()], headers: { "access-control-allow-origin": "*" }, body: readFileSync(chemin) });
    }
    const chemin = new URL("../" + u.slice(SITE.length).split(/[?#]/)[0], import.meta.url);
    if (u.startsWith(SITE) && existsSync(chemin)) return r.fulfill({ contentType: TYPES[chemin.pathname.split(".").pop()], body: readFileSync(chemin) });
    return r.abort();
  });
  const token = await jeton({ sub, nom: "x", role: "partner", boutique_id: null, token_version: 0 });
  await p.addInitScript((s) => { if (!sessionStorage.getItem("init")) { sessionStorage.setItem("init", "1"); sessionStorage.setItem("sn_partenaire_session", s); } }, JSON.stringify({ token, exp: Date.now() + 3600e3, organisation_id: null }));
  await p.goto(SITE + "partenaire.html#/accueil");
  await p.waitForSelector(".coque");
  return p;
}
const calme = async (p) => { await p.waitForTimeout(50); /* hashchange est asynchrone */ await p.waitForFunction(() => document.querySelector("h1") && !document.querySelector("[aria-busy]")); };
const aller = async (p, route) => { await p.evaluate((r) => { location.hash = "#/" + r; }, route); await calme(p); return p.innerText("#contenu"); };
const capture = async (p, nom) => { if (process.env.CAPTURES) await p.screenshot({ path: `${process.env.CAPTURES}/${nom}.png`, fullPage: true }); };
const contient = (t, ...mots) => { const plat = t.replace(/[\u202f\u00a0]/g, " "); for (const m of mots) assert.ok(plat.includes(m), `« ${m} » absent de :\n${plat}`); };

// ---------- Propriétaire, téléphone et ordinateur ----------
const ATTENDUS = {
  accueil: ["Commandes à suivre", "Nouvelles", "Stock à surveiller", "30 derniers jours"],
  commandes: ["SMC-S3", "Prête", "CMD-H1", "Refusée", "Fatou"],
  produits: ["Produit p00", "Page 1 sur 2"],
  stock: ["Rupture", "Stock faible", "Derniers mouvements"],
  statistiques: ["Panier moyen", "Par boutique", "Jours avec commandes"],
  finances: ["800 FCFA", "Starter", "10 %"],
  reglements: ["600 FCFA", "En retard", "Réglé"],
  avis: ["3,33 / 5", "<img src=x", "Note sans commentaire"],
  journal: ["Disponibilité modifiée", "Vendeur Un", "SN Market"],
  clients: ["Fatou", "77*****33", "Ibou", "Awa"],
  equipe: ["(vous)", "Relation client", "Désactivé", "PIN à changer"],
  promotions: ["Riz", "900 FCFA", "10 %", "sans date de fin"],
  assistance: ["Écrire sur WhatsApp", "pas encore disponible"],
  notifications: ["Commande SMC-SR reçue", "Du "],
  vitrine: ["Orange Money", "Suspendue", "a@exemple.sn"],
};
for (const [nom, taille] of [["mobile", { width: 390, height: 844 }], ["bureau", { width: 1280, height: 900 }]]) {
  const p = await ouvrir(compteDe.proprietaire, taille);
  for (const [route, mots] of Object.entries(ATTENDUS)) {
    const t = await aller(p, route);
    contient(t, ...mots);
    assert.doesNotMatch(t, /SECRET|undefined|NaN|\[object|Rival/, route);
    const large = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(large <= 0, `${nom} ${route} déborde de ${large}px`);
    await capture(p, `${nom}-${route}`);
  }
  assert.equal(await p.evaluate(() => window.pirate), undefined, "HTML d'un avis jamais exécuté");
  assert.deepEqual(p.erreurs, []);
  if (nom === "bureau") await p.context().close(); else globalThis.mobile = p;
}
const p = globalThis.mobile;

// Fiches de détail.
await aller(p, "commandes");
await p.click("text=SMC-S1"); await calme(p);
contient(await p.innerText("#contenu"), "771112233", "REF1", "6 000 FCFA", "Confirmé");
await capture(p, "mobile-commande");
await p.click("text=Toutes les commandes"); await calme(p);
await aller(p, "reglements");
await p.click("text=REL-51"); await calme(p);
contient(await p.innerText("#contenu"), "SMC-S5", "400 FCFA");
contient(await aller(p, "commandes/SMC-SB"), "Commande introuvable");
await aller(p, "clients");
await p.fill("#f-q", "fatou"); await p.press("#f-q", "Enter"); await calme(p);
assert.equal(await p.locator(".tableau tbody tr").count(), 1);
await p.click("text=Fatou"); await calme(p);
contient(await p.innerText("#contenu"), "771112233", "SMC-S1", "Rue 10");
await capture(p, "mobile-client");
contient(await aller(p, "clients/SMC-SB"), "Client introuvable");

// Filtres, pagination et boutique ; le choix de boutique ne modifie pas l'accueil.
await aller(p, "commandes");
await p.selectOption("#f-statut", "livree"); await calme(p);
assert.equal(await p.locator(".tableau tbody tr").count(), 5);
await p.selectOption("#f-boutique", A2); await calme(p);
assert.equal(await p.locator(".tableau tbody tr").count(), 1);
await aller(p, "produits");
assert.equal(await p.inputValue("#f-boutique"), A2, "boutique conservée d'un écran à l'autre");
await p.selectOption("#f-boutique", ""); await calme(p);
await p.click("text=Suivant"); await calme(p);
contient(await p.innerText("#contenu"), "Page 2 sur 2", "900 FCFA");
await aller(p, "commandes"); await p.selectOption("#f-boutique", A2); await calme(p);
appels.length = 0; await aller(p, "accueil");
assert.ok(appels.length === 3 && appels.every((a) => !a.includes("boutique_id")), appels.join());

// Réponse lente dépassée par une plus récente : la dernière demande gagne.
await aller(p, "avis"); await p.selectOption("#f-boutique", ""); await calme(p);
lenteur = { motif: "note=1", ms: 600 };
await p.selectOption("#f-note", "1"); await p.selectOption("#f-note", "5");
await p.waitForTimeout(900); lenteur = null;
contient(await p.innerText("#contenu"), "Très bien");
assert.ok(!(await p.innerText("#contenu")).includes("Avis e3"));

// Panne puis nouvel essai ; module désactivé.
panne = true; contient(await aller(p, "stock"), "Réessayer"); panne = false;
await p.click("text=Réessayer"); await calme(p);
contient(await p.innerText("#contenu"), "Derniers mouvements");
db.t.organisation_configuration = [{ organisation_id: ORG_A, cle: "module.stock", valeur: { actif: false } }];
await aller(p, "avis"); contient(await aller(p, "stock"), "Le module Stock est désactivé");
assert.ok(!(await aller(p, "accueil")).includes("Stock à surveiller"));
db.t.organisation_configuration = [];

// Jeton révoqué : retour à la connexion, sans donnée à l'écran.
db.t.comptes.find((c) => c.id === compteDe.proprietaire).token_version = 1;
await p.evaluate(() => { location.hash = "#/commandes"; });
await p.waitForSelector("#login");
assert.ok(!(await p.innerText("body")).includes("SMC-"));
db.t.comptes.find((c) => c.id === compteDe.proprietaire).token_version = 0;
assert.deepEqual(p.erreurs, []);

// ---------- Autres rôles ----------
const cat = await ouvrir(compteDe.catalogue);
const stats = await aller(cat, "statistiques");
contient(await aller(cat, "clients"), "Votre rôle ne donne pas accès");
contient(stats, "sans les montants"); assert.ok(!stats.includes("FCFA"));
contient(await aller(cat, "commandes"), "Votre rôle ne donne pas accès");
appels.length = 0; await aller(cat, "accueil");
assert.deepEqual(appels.map((a) => a.split("?")[0]), ["GET partenaire-stock"]);
const lec = await ouvrir(compteDe.lecture);
const fiche = await aller(lec, "commandes/SMC-S1");
contient(fiche, "Fatou"); assert.ok(!fiche.includes("771112233") && !fiche.includes("Coordonnées"));

// ---------- Changement d'organisation : aucune donnée de l'ancienne ne reste ----------
const bi = await ouvrir(BI);
await aller(bi, "commandes/SMC-S1");
await bi.selectOption(".barre select", ORG_B);
await bi.waitForFunction(() => location.hash === "#/commandes"); await calme(bi);
const apres = await bi.innerText("#contenu");
contient(apres, "SMC-SB"); assert.ok(!apres.includes("SMC-S1"));
for (const x of [cat, lec, bi]) assert.deepEqual(x.erreurs, []);

await b.close();
console.log("partenaire-ui.e2e OK");
