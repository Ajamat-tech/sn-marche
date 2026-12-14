const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 390, height: 800 } })).newPage(); const errs = [];
  p.on("pageerror", e => errs.push(e.message));
  const cat = { frais: { A: 0, B: 500 }, boutique: { ouvert_maintenant: true, message: "" }, boutiques: [{ id: "b1", slug: "maison-casa", nom_public: "Maison Casa", categories: ["legumes"], statut: "active", accepte_commandes: true, ouverte: true, modes_livraison: ["livraison"], frais: { A: 0, B: 500 } }], packs: [], produits: [{ id: "p1", name: "Tomates cache", price: 600, category: "legumes", img: "", kind: "produit", disponible: true, offre_id: "o1", boutique_id: "b1", offres: [{ offre_id: "o1", boutique_id: "b1", prix: 600, est_disponible: true }], offres_toutes: [] }] };
  let libere; const porte = new Promise(r => libere = r);
  await p.route("**/*", async r => { const u = r.request().url();
    if (u.endsWith("/config.js")) return r.fulfill({ contentType: "application/javascript", body: 'window.APP_CONFIG={API_URL:"https://api.test"};' });
    if (u.startsWith("https://api.test/catalogue")) { await porte; return r.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ ...cat, produits: [{ ...cat.produits[0], name: "Tomates réseau" }] }) }); }
    if (u.startsWith("http://localhost:8787")) return r.continue(); return r.abort(); });
  await p.goto("http://localhost:8787/boutique.html?b=maison-casa"); await p.evaluate(c => localStorage.setItem("catalogue_cache", c), JSON.stringify(cat));
  await p.reload();
  await p.waitForTimeout(1500); console.log((await p.evaluate(() => document.body.innerText)).slice(0,400)); await p.waitForFunction(() => document.body.innerText.includes("Tomates cache"), null, { timeout: 3000 });
  console.log("affiché depuis le cache avant le réseau : oui");
  libere(); await p.waitForFunction(() => document.body.innerText.includes("Tomates réseau"), null, { timeout: 5000 });
  console.log("mis à jour par le réseau : oui"); if (errs.length) throw new Error(errs.join("|")); console.log("TEST CATALOGUE CACHE OK"); await b.close();
})().catch(e => { console.error("ECHEC", e.message); process.exit(1); });
