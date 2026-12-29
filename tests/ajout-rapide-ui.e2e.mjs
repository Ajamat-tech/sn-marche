// Test navigateur (360 px) de l'ajout rapide : publication, série, connexion coupée, réponse perdue, D5 et journal.
// Lancer depuis tests/ : python3 -m http.server 8798 -d .. & npx tsx ajout-rapide-ui.e2e.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright");
process.env.MAINJS = "../main.js";
const { server, mock, auth } = await import("./server.ts");
const { storageFiles } = await import("./mock.ts");
process.env.SUPABASE_URL = "https://projet.test";
await new Promise((r) => server.listen(9064, r));
const B = mock.tables.boutiques[0];
B.statut = "active"; B.categories = ["mode"]; B.organisation_id = "org-1";
mock.tables.comptes ??= [];
mock.tables.comptes.push({ id: "v1", nom: "Vendeuse", role: "staff", role_equipe: "proprietaire", actif: true, boutique_id: B.id });
const jeton = await auth.signActeur({ sub: "v1", nom: "Vendeuse", role: "staff", boutique_id: B.id });
const API = "http://localhost:9064/functions/v1", SITE = "http://localhost:8798/";

const b = await chromium.launch();
const c = await b.newContext({ viewport: { width: 360, height: 740 }, serviceWorkers: "block" });
await c.addInitScript(([t, id]) => { sessionStorage.setItem("token", t); sessionStorage.setItem("nom", "Vendeuse"); sessionStorage.setItem("role", "staff"); sessionStorage.setItem("boutiqueId", id); }, [jeton, B.id]);
const p = await c.newPage(); p.setDefaultTimeout(8000);
const erreurs = []; p.on("pageerror", (e) => erreurs.push(e.message));
const appels = []; let coupure = "";
await p.route("**/*", async (r) => {
  const u = r.request().url();
  if (u.endsWith("/config.js")) return r.fulfill({ contentType: "application/javascript", body: `window.APP_CONFIG={API_URL:"${API}"};` });
  if (u.startsWith(API)) {
    const chemin = u.slice(API.length + 1).split("?")[0]; appels.push(chemin);
    if (coupure === chemin) return r.abort("connectionreset");
    if (coupure === "reponse:" + chemin) { await r.fetch(); return r.abort("connectionreset"); }   // enregistré, réponse perdue
    return r.continue();
  }
  return u.startsWith(SITE) ? r.continue() : r.abort();
});
await p.goto(SITE + "vendeur.html");
await p.waitForSelector("#app:not(.hidden)");
await p.evaluate(() => changerVue("catalogue"));
await p.waitForSelector("#arOuvrir");
await p.waitForFunction(() => produitsCatalogue.length > 0);
const produits = () => mock.tables.produits.filter((x) => x.boutique_proprietaire_id === B.id);
const depart = produits().length;

const image = async (l, h) => Buffer.from((await p.evaluate(([l, h]) => { const c = document.createElement("canvas"); c.width = l; c.height = h; const x = c.getContext("2d");
  for (let i = 0; i < 400; i++) { x.fillStyle = `hsl(${i * 37 % 360} 70% 50%)`; x.fillRect((i * 97) % l, (i * 53) % h, 90, 90); } return c.toDataURL("image/png"); }, [l, h])).split(",")[1], "base64");
const choisir = async () => p.setInputFiles("#arGalerie", { name: "photo.png", mimeType: "image/png", buffer: await image(1600, 900) });
const saisir = async (nom, prix) => { await p.fill("#arNom", nom); await p.fill("#arPrix", prix); };

await p.click("#arOuvrir");
assert.equal(await p.inputValue("#arCat"), "vetements", "catégorie pré-remplie selon la boutique");
assert.equal(await p.getAttribute("#arAppareil", "capture"), "environment");
await choisir(); await saisir("Robe wax", "12000");
await p.waitForFunction(() => document.getElementById("arEtatPhoto").textContent === "Photo envoyée");
const [l, h] = await p.evaluate(() => { const i = document.getElementById("arApercu"); return [i.naturalWidth, i.naturalHeight]; });
assert.deepEqual([l, h], [900, 900], "recadrage carré");
assert.ok([...storageFiles.get("produits-images").values()][0].octets.length < 250 * 1024, "photo compressée");
assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= 360), true);
assert.ok((await p.locator("#arPublier").boundingBox()).y < 740, "Publier visible sans défiler");
if (process.env.CAPTURE) await p.screenshot({ path: process.env.CAPTURE + "-saisie.png" });
await p.click("#arPublier");
await p.waitForSelector("#arSucces:not(.hidden)");
assert.equal(produits().length, depart + 1);
const robe = produits().at(-1), offre = mock.tables.offres_boutique.find((o) => o.produit_id === robe.id);
assert.equal(offre.gestion_stock, false); assert.equal(offre.stock_disponible, null);
assert.ok(!offre.couleur && !offre.taille, "D5 : offre sans variantes");
const ligne = mock.tables.journal.find((j) => j.action === "produit.cree" && j.ressource_id === robe.id);
assert.equal(ligne.organisation_id, "org-1", "journal avec l'organisation");
// Série : formulaire vide, catégorie gardée.
assert.equal(await p.inputValue("#arNom"), ""); assert.equal(await p.inputValue("#arPrix"), "");
assert.equal(await p.inputValue("#arCat"), "vetements");
assert.equal(await p.isHidden("#arApercu"), true);
if (process.env.CAPTURE) await p.screenshot({ path: process.env.CAPTURE + "-serie.png" });

// Envoi de la photo en échec : la saisie reste, puis tout part au second essai.
coupure = "vendeur-image";
await choisir(); await saisir("Sac cuir", "8000"); await p.fill("#arStock", "3");
await p.click("#arPublier");
await p.waitForFunction(() => document.getElementById("arMessage").textContent.includes("Connexion"));
assert.equal(await p.inputValue("#arNom"), "Sac cuir"); assert.equal(await p.isVisible("#arApercu"), true);
assert.equal(produits().length, depart + 1);
// Même après rechargement de la page.
await p.reload(); await p.waitForSelector("#app:not(.hidden)"); await p.evaluate(() => changerVue("catalogue"));
await p.click("#arOuvrir");
assert.equal(await p.inputValue("#arNom"), "Sac cuir"); assert.equal(await p.inputValue("#arStock"), "3"); assert.equal(await p.isVisible("#arApercu"), true);
coupure = "";
await p.click("#arPublier"); await p.waitForSelector("#arSucces:not(.hidden)");
const sac = produits().at(-1), offreSac = mock.tables.offres_boutique.find((o) => o.produit_id === sac.id);
assert.equal(offreSac.gestion_stock, true); assert.equal(offreSac.stock_disponible, 3);

// Réponse perdue après la création : le second essai ne crée pas de doublon.
await choisir(); await saisir("Sandales", "5000");
await p.waitForFunction(() => document.getElementById("arEtatPhoto").textContent === "Photo envoyée");
coupure = "reponse:vendeur-produit";
await p.click("#arPublier");
await p.waitForFunction(() => document.getElementById("arMessage").textContent.includes("Connexion"));
assert.equal(produits().length, depart + 3);
coupure = "";
await p.click("#arPublier"); await p.waitForSelector("#arSucces:not(.hidden)");
assert.equal(produits().length, depart + 3, "aucun doublon");

// La fiche s'ouvre pour compléter les détails.
await p.click("#arFiche");
await p.waitForSelector("#prodModal:not(.hidden)");
assert.equal(await p.inputValue("#prodName"), "Sandales");
assert.equal(await p.isVisible("#arModal"), false);

// Permission refusée par le serveur (membre d'équipe en lecture seule) : message, saisie gardée.
await p.click("#prodCancel");
mock.tables.comptes.push({ id: "e1", nom: "Lecteur", role: "admin", equipe_role: "lecture", actif: true, boutique_id: B.id });
const lecteur = await auth.signActeur({ sub: "e1", nom: "Lecteur", role: "admin", boutique_id: B.id });
await p.evaluate((t) => { token = t; }, lecteur);
await p.click("#arOuvrir"); await choisir(); await saisir("Ceinture", "2000");
await p.click("#arPublier");
await p.waitForFunction(() => document.getElementById("arMessage").textContent.includes("Permission requise"));
assert.equal(await p.inputValue("#arNom"), "Ceinture");
assert.equal(produits().length, depart + 3);
// Boutique non active : le serveur refuse aussi le vendeur.
await p.evaluate((t) => { token = t; }, jeton); B.statut = "suspendue";
await p.click("#arPublier");
await p.waitForFunction(() => document.getElementById("arMessage").textContent.includes("Boutique non active"));
assert.equal(produits().length, depart + 3);
assert.deepEqual(erreurs, []);
console.log("ajout-rapide-ui.e2e OK");
await b.close(); process.exit(0);
