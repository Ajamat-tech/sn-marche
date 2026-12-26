// Test navigateur : Orange Money par boutique dans le panier, et QR code dans l'admin.
//   bash tests/prepare.sh && (python3 -m http.server 8795 &) && cd tests && npx tsx orange-money-ui.e2e.mjs ../main.js
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
process.env.MAINJS = process.argv[2];
const { server, mock, auth } = await import("./server.ts");
process.env.SUPABASE_URL = "https://x.supabase.co";
await new Promise((r) => server.listen(9051, r));
const SITE = "http://localhost:8795/", API = "http://localhost:9051/functions/v1", SHOT = process.env.SHOT;
const t = mock.tables, A = t.boutiques[0];
Object.assign(A, { om_numero: "770000001", om_qr_path: "images/qr-orange-money.png" });
const cloner = (slug, nom_public, numero) => { const b = { ...A, id: crypto.randomUUID(), slug, nom_public, om_numero: numero, om_qr_path: null, est_boutique_proprietaire: false, ordre: t.boutiques.length + 1 }; t.boutiques.push(b); return b; };
const B = cloner("autre", "Autre Boutique", "780000002"), C = cloner("rien", "Boutique Sans OM", null);
const off = t.offres_boutique.find((o) => o.produit_id === "oignons");
for (const b of [B, C]) t.offres_boutique.push({ ...off, id: crypto.randomUUID(), boutique_id: b.id });
const ADMIN = await auth.signActeur({ sub: "root", nom: "Admin", role: "admin" });

const b = await chromium.launch(); const erreurs = [];
const page = async (largeur, session = {}) => {
  const c = await b.newContext({ viewport: { width: largeur, height: 800 }, deviceScaleFactor: 2, serviceWorkers: "block" });
  await c.addInitScript((s) => { for (const [k, v] of Object.entries(s)) sessionStorage.setItem(k, v); }, session);
  const p = await c.newPage(); p.setDefaultTimeout(8000); p.on("pageerror", (e) => erreurs.push(e.message));
  await p.route("**/*", (r) => {
    const u = r.request().url();
    if (u.endsWith("/config.js")) return r.fulfill({ contentType: "application/javascript", body: `window.APP_CONFIG={API_URL:"${API}"};` });
    return u.startsWith(SITE) || u.startsWith(API) ? r.continue() : r.abort();
  });
  return p;
};
const photo = async (p, nom) => {
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, "débordement : " + nom);
  if (SHOT) await p.screenshot({ path: `${SHOT}/${nom}.png` });
};
const visiter = async (slug) => {
  const p = await page(360); await p.goto(`${SITE}boutique.html?b=${slug}`);
  await p.waitForFunction(() => boutiquesMarketplace.length === 3); return p;
};
const remplir = (p, ids) => p.evaluate((ids) => {
  const x = catalogueComplet.produits.find((y) => y.id === "oignons");
  panier = ids.map((id) => { const o = x.offres.find((y) => y.boutique_id === id); return { name: x.name, price: o.prix, quantity: 1, offre_id: o.offre_id, boutique_id: id }; });
  deliveryFee = 1000; updateCartDisplay(); document.getElementById("cart").classList.add("open");
}, ids);
const etat = (p) => p.evaluate(() => [!document.getElementById("orangeMoneyBtn").hidden, !document.getElementById("qrOmBtn").hidden, /Orange Money/.test(document.getElementById("paymentHint").textContent)]);
const liens = (p) => p.evaluate(() => [...document.querySelectorAll("#omBlocs .om-appel")].map((a) => decodeURIComponent(a.href)));
const total = off.prix_xof + 1000;

// Boutique complète : son numéro, son QR code
let p = await visiter("maison-casa");
assert.deepEqual(await etat(p), [true, true, true]);
await remplir(p, [A.id]); await p.click("#qrOmBtn");
assert.deepEqual(await liens(p), [`tel:*144*2*1*770000001*${total}#`]);
assert.match(await p.getAttribute("#omBlocs .qr-image", "src"), /images\/qr-orange-money\.png$/);
await photo(p, "om-1-une-boutique");

// Autre boutique : son numéro, jamais le QR code de Maison Casa
p = await visiter("autre"); await remplir(p, [B.id]);
assert.deepEqual(await etat(p), [true, false, true]);
await p.evaluate(() => ouvrirModaleOrangeMoney());
assert.deepEqual(await liens(p), [`tel:*144*2*1*780000002*${total}#`]);
assert.equal(await p.locator("#omBlocs img").count(), 0);

// Boutique sans Orange Money : boutons et texte masqués
p = await visiter("rien");
assert.deepEqual(await etat(p), [false, false, false]);
await remplir(p, [C.id]); assert.deepEqual(await etat(p), [false, false, false]);
await p.locator("#waveBtn").scrollIntoViewIfNeeded(); await photo(p, "om-2-boutique-sans-om");
// Le panier commande, pas la boutique visitée
await remplir(p, [B.id]); assert.deepEqual(await etat(p), [true, false, true]);

// Trois boutiques : un paiement chacune, livraison sur la première, avertissement pour celle qui n'a rien
await remplir(p, [B.id, A.id, C.id]); await p.click("#orangeMoneyBtn");
assert.deepEqual(await liens(p), [`tel:*144*2*1*780000002*${total}#`, `tel:*144*2*1*770000001*${off.prix_xof}#`]);
assert.equal(await p.locator("#omBlocs .om-bloc").nth(0).locator("img").count(), 0, "pas de QR code emprunté");
assert.match(await p.locator("#omBlocs .om-bloc").nth(2).textContent(), /ne la payez pas ici/);
await photo(p, "om-3-trois-boutiques");

// Numéros enregistrés avec ou sans indicatif ; valeurs douteuses ignorées
assert.deepEqual(await p.evaluate(() => ["221770000001", "00221770000001", "77 000 00 01", "338000000", "12345678", null].map(numeroOrangeMoney)), ["770000001", "770000001", "770000001", null, null, null]);
assert.deepEqual(await p.evaluate(() => ["javascript:alert(1)", "data:image/png;base64,x", "https://x/y.png"].map(qrOrangeMoney)), [null, null, "https://x/y.png"]);

// Admin : envoi du QR code de la boutique, relu tel quel par le client
const a = await page(1000, { admintoken: ADMIN, adminnom: "Admin" }); await a.goto(SITE + "admin.html");
if (await a.isVisible("#login")) await a.evaluate((j) => { token = j; ouvrir(); }, ADMIN);
await a.waitForFunction(() => boutiques.length === 3);
await a.evaluate((id) => { onglet("shops"); }, B.id).catch(() => {});
await a.evaluate((id) => chargerMedias(id), B.id);
await a.waitForFunction(() => document.getElementById("bQrImg").classList.contains("hidden"));
const [envoi] = await Promise.all([a.waitForRequest((r) => r.url().endsWith("/boutique-media") && r.method() === "POST"), a.setInputFiles("#bQrFile", "../images/qr-orange-money.png")]);
assert.deepEqual([envoi.postDataJSON().action, envoi.postDataJSON().boutique_id], ["om_qr", B.id]);
await a.waitForFunction(() => !document.getElementById("bQrImg").classList.contains("hidden"));
assert.match(B.om_qr_path, /\/autre\/omqr-/); assert.equal(A.om_qr_path, "images/qr-orange-money.png");

assert.deepEqual(erreurs, []);
console.log("orange-money-ui.e2e OK");
await b.close(); process.exit(0);
