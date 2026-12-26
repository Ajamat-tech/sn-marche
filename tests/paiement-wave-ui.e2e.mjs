// Test navigateur du paiement Wave déclaré : boutique, suivi, vendeur et admin, avec les vraies fonctions simulées.
//   bash tests/prepare.sh && (python3 -m http.server 8795 &) && cd tests && npx tsx paiement-wave-ui.e2e.mjs ../main.js
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
process.env.MAINJS = process.argv[2];
const { server, mock, auth } = await import("./server.ts");
await new Promise((r) => server.listen(9049, r));
const SITE = "http://localhost:8795/", API = "http://localhost:9049/functions/v1", SHOT = process.env.SHOT;
const t = mock.tables, A = t.boutiques[0];
const B = { ...A, id: crypto.randomUUID(), slug: "autre", nom_public: "Autre Boutique", wave_link: "https://pay.wave.com/m/autre", ordre: 2, est_boutique_proprietaire: false };
t.boutiques.push(B);
const off = t.offres_boutique.find((o) => o.produit_id === "oignons");
t.offres_boutique.push({ ...off, id: crypto.randomUUID(), boutique_id: B.id });
const CLIENT = crypto.randomUUID();
t.profils.push({ user_id: CLIENT, actif: true, type_compte: "client", nom_complet: "Awa <b>Diop</b>", telephone: "781234567" });
const VENDEUR = { id: crypto.randomUUID(), login: "va", nom: "Vendeur", role: "staff", actif: true, boutique_id: A.id }; t.comptes.push(VENDEUR);
const V = await auth.signActeur({ sub: VENDEUR.id, nom: "Vendeur", role: "staff", boutique_id: A.id });
const ADMIN = await auth.signActeur({ sub: "root", nom: "Admin", role: "admin" });

const b = await chromium.launch(); const erreurs = [];
const page = async (largeur, session = {}, locale = {}) => {
  const c = await b.newContext({ viewport: { width: largeur, height: 800 }, deviceScaleFactor: 2, serviceWorkers: "block" });
  await c.addInitScript(([s, l]) => {
    for (const [k, v] of Object.entries(s)) sessionStorage.setItem(k, v);
    for (const [k, v] of Object.entries(l)) localStorage.setItem(k, v);
    window.ouverts = []; window.open = (u) => { window.ouverts.push(u); return { location: {}, close() {}, opener: null }; };
  }, [session, locale]);
  const p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on("pageerror", (e) => erreurs.push(e.message));
  await p.route("**/*", (r) => {
    const u = r.request().url();
    if (u.endsWith("/config.js")) return r.fulfill({ contentType: "application/javascript", body: `window.APP_CONFIG={API_URL:"${API}",WHATSAPP_NUMBER:"221700000000"};` });
    return u.startsWith(SITE) || u.startsWith(API) ? r.continue() : r.abort();
  });
  return p;
};
const net = async (p, nom) => {
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, `débordement : ${nom}`);
  if (SHOT) await p.screenshot({ path: `${SHOT}/${nom}.png` });
};

// ----- Client : panier de deux boutiques, un paiement chacune, sur son propre lien
const cl = await page(360, {}, { sn_boutique_slug: "maison-casa" });
await cl.goto(SITE + "boutique.html?b=maison-casa");
await cl.waitForFunction(() => boutiquesMarketplace.length === 2);
await cl.evaluate(([ida, idb, jeton]) => {
  const lignes = [ida, idb].map((id) => {
    const p = catalogueComplet.produits.find((x) => x.id === "oignons"), o = p.offres.find((x) => x.boutique_id === id);
    return { name: p.name, price: o.prix, quantity: id === ida ? 2 : 1, offre_id: o.offre_id, boutique_id: id, boutique_nom: boutiqueParId(id).nom_public };
  });
  panier = lignes; saveCartToStorage(); updateCartDisplay(); deliveryFee = 1000;
  sessionClient = { access_token: jeton, refresh_token: "r", expire_le: Date.now() + 9e6, expires_at: Date.now() + 9e6, client: { nom: "Awa", tel: "781234567" } };
  obtenirJetonClient = async () => jeton; clientConnecte = () => true;
  handleWavePayment();
}, [A.id, B.id, "client:" + CLIENT]);
assert.equal(await cl.locator("#waveBlocs .pw-bloc").count(), 2);
const montants = (await cl.locator("#waveBlocs strong").allTextContents()).map((x) => Number(x.replace(/\D/g, "")));
assert.deepEqual(montants, [off.prix_xof * 2 + 1000, off.prix_xof], "livraison portée par la première boutique");
await cl.locator("#waveBlocs button:has-text('Ouvrir Wave')").nth(0).click(); await cl.locator("#waveBlocs button:has-text('Ouvrir Wave')").nth(1).click();
assert.deepEqual(await cl.evaluate(() => ouverts), [A.wave_link, B.wave_link], "chaque boutique est payée sur son lien");
await cl.click("#waveConfirm");
assert.match(await cl.locator(".pw-erreur").first().textContent(), /Saisissez la référence/);
await cl.fill("#pwRef0", "12345678"); await cl.click("#waveConfirm");
assert.match(await cl.locator(".pw-erreur").first().textContent(), /invalide/);
await cl.fill("#pwRef0", "t_aaa11111"); await cl.fill("#pwRef1", "T_AAA11111"); await cl.click("#waveConfirm");
assert.match(await cl.locator(".pw-erreur").nth(1).textContent(), /déjà saisie/);
await cl.fill("#pwRef1", ""); await net(cl, "1-client-wave");
await cl.click("#waveAide summary"); await cl.locator(".pw-recu").scrollIntoViewIfNeeded(); assert.ok(await cl.isVisible(".pw-cible")); await net(cl, "2-client-aide");
await cl.click("#waveConfirm");
assert.equal(await cl.isVisible("#waveModal"), false);
await cl.evaluate(async () => {
  const f = (id, v) => { document.getElementById(id).value = v; };
  f("clientName", "Awa"); f("clientPhone", "781234567"); f("clientAddress", "Sicap Liberté 6"); f("deliveryDate", dateAujourdhuiLocale()); f("deliveryTime", "18:30");
  updateDeliveryFee("Zone A"); document.getElementById("orderForm").requestSubmit();
});
await cl.waitForFunction(() => document.getElementById("orderDoneModal").classList.contains("active"));
const mc = await cl.textContent("#orderDoneId");
assert.match(mc, /^MC-/);
const [SA, SB] = [A, B].map((x) => t.sous_commandes.find((s) => s.boutique_id === x.id));
assert.deepEqual(t.paiements.map((p) => [p.sous_commande_id, p.reference_prestataire, p.statut]), [[SA.id, "T_AAA11111", "initie"]]);
assert.equal(SA.total_a_payer_xof, montants[0], "montant payé = montant attendu par la boutique");

// Boutique sans lien Wave : pas de paiement vers une autre boutique
const sans = await page(360, {}, {}); B.wave_link = null;
await sans.goto(SITE + "boutique.html?b=autre"); await sans.waitForFunction(() => boutiquesMarketplace.length === 2);
await sans.evaluate((id) => { const p = catalogueComplet.produits.find((x) => x.id === "oignons"), o = p.offres.find((x) => x.boutique_id === id); panier = [{ name: p.name, price: o.prix, quantity: 1, offre_id: o.offre_id, boutique_id: id }]; handleWavePayment(); }, B.id);
assert.equal(await sans.isVisible("#waveModal"), false);
assert.match(await sans.textContent("#confirmationToast"), /n'accepte pas encore Wave/);
B.wave_link = "https://pay.wave.com/m/autre";

// ----- Vendeur : bandeau, montant, référence, refus en un geste
const v = await page(360, { token: V, role: "staff", boutiqueId: A.id });
await v.goto(SITE + "vendeur.html");
if (await v.isVisible("#login")) await v.evaluate(([j]) => { token = j; store.set("role", "staff"); openApp(); }, [V]);
await v.waitForSelector("#payBandeau:not([hidden])");
assert.match(await v.textContent("#payBandeau"), /1 paiement Wave à vérifier/);
await v.click("#payBandeau");
const carte = v.locator(".pw-vendeur").first();
assert.match(await carte.textContent(), /Paiement déclaré : à vérifier/);
assert.equal(await carte.locator(".pw-ref").textContent(), "T_AAA11111");
assert.equal(Number((await carte.locator(".pw-gros").textContent()).replace(/\D/g, "")), SA.total_a_payer_xof);
await carte.scrollIntoViewIfNeeded(); await net(v, "3-vendeur-declare");
await v.click("button:has-text('Refuser')"); await net(v, "4-vendeur-refus");
await v.locator(".pw-boite .pw-actions button:has-text('Refuser')").click();
assert.match(await v.locator(".pw-boite .pw-erreur").textContent(), /obligatoire/);
await v.keyboard.press("Escape"); assert.equal(await v.locator(".pw-boite").count(), 0); assert.equal(t.paiements[0].statut, "initie", "Échap n'enregistre rien");
await v.click("button:has-text('Refuser')"); await v.click(".pw-boite button:has-text('Montant reçu incorrect')");
await v.waitForSelector("#orders .empty");
assert.deepEqual([t.paiements[0].statut, t.paiements[0].motif_rejet], ["echec", "Montant reçu incorrect"]);
await v.click("#tabs button[data-f=nouvelle]");
assert.match(await v.textContent("#orders"), /attend une nouvelle référence/);

// ----- Suivi : motif, correction, saisie conservée pendant l'actualisation
const s = await page(360);
await s.goto(SITE + "suivi.html?id=" + mc); await s.fill("#tel", "4567"); await s.click("#form button[type=submit]");
await s.waitForSelector(".pw-suivi.refus");
assert.match(await s.textContent(".pw-suivi.refus"), /Motif : Montant reçu incorrect/);
assert.equal(await s.locator(".pw-suivi").count(), 2);
await s.locator(".pw-suivi.refus").scrollIntoViewIfNeeded(); await net(s, "5-suivi-refus");
const champ = s.locator(".pw-suivi.refus input");
await champ.fill("t_bbb2"); await s.evaluate(() => actualiser()); await s.waitForTimeout(400);
assert.equal(await champ.inputValue(), "t_bbb2", "l'actualisation garde la saisie");
await s.click(".pw-suivi.refus button:has-text('corrigée')");
assert.match(await s.locator(".pw-suivi.refus .pw-erreur").textContent(), /invalide/);
await champ.fill("t_aaa11111"); await s.click(".pw-suivi.refus button:has-text('corrigée')");
await s.waitForFunction(() => /a été refusée/.test(document.querySelector(".pw-suivi.refus .pw-erreur").textContent));
await champ.fill("t_bbb22222"); await s.click(".pw-suivi.refus button:has-text('corrigée')");
await s.waitForFunction(() => !document.querySelector(".pw-suivi.refus") && /se terminant par 2222/.test(document.getElementById("rPaiements").textContent));
assert.equal(t.paiements[0].statut, "initie");
// Seconde boutique, payée après la commande
await s.locator(".pw-suivi input").fill("T_CCC33333"); await s.click("button:has-text(\"J'ai payé\")");
await s.waitForFunction(() => !document.querySelector(".pw-suivi input"));
await s.locator("#rPaiements").scrollIntoViewIfNeeded(); await net(s, "6-suivi-declare");

// ----- Admin : alerte, filtre, confirmation
const a = await page(1000, { admintoken: ADMIN, adminnom: "Admin" });
await a.goto(SITE + "admin.html");
if (await a.isVisible("#login")) await a.evaluate((j) => { token = j; ouvrir(); }, ADMIN);
await a.waitForFunction(() => /2 paiement\(s\) Wave déclaré/.test(document.getElementById("alerts").textContent));
await a.click("#alerts li:has-text('Wave déclaré')");
assert.equal(await a.locator("#cmdList .pw-vendeur.attente").count(), 2);
await net(a, "7-admin-declare");
await a.locator("#cmdList article", { hasText: "T_BBB22222" }).locator("button:has-text('Paiement reçu')").click();
await a.waitForFunction(() => document.querySelectorAll("#cmdList .pw-vendeur.attente").length === 1);
assert.equal(t.paiements[0].statut, "confirme");
assert.equal(t.paiements.filter((p) => p.statut === "confirme").length, 1, "une confirmation, faite à la main");
await s.evaluate(() => actualiser()); await s.waitForSelector(".pw-suivi.ok");

assert.deepEqual(erreurs, []);
console.log("paiement-wave-ui.e2e OK");
await b.close(); process.exit(0);
