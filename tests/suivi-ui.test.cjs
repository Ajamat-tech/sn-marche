const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 800 } });
  const p = await ctx.newPage(); const errs = []; p.on("pageerror", e => errs.push(e.message));
  let statut = "nouvelle", mode = "ok", appels = 0, nocache = true;
  await p.route("**/*", async r => {
    const u = r.request().url();
    if (u.endsWith("/config.js")) return r.fulfill({ contentType: "application/javascript", body: 'window.APP_CONFIG={API_URL:"https://api.test"};' });
    if (u.startsWith("https://api.test/suivi")) { appels++; if (!/cache|_=/.test(u)) nocache = false;
      if (mode === "429") return r.fulfill({ status: 429, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: '{"error":"Trop"}' });
      return r.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ id: "CMD-ABCD1", statut, date: new Date().toISOString(), heure: "dès que possible", total: 1000, articles: [{ name: "a", quantity: 1 }] }) }); }
    if (u.startsWith("http://localhost:8786")) return r.continue();
    return r.abort();
  });
  await p.clock.install();
  await p.goto("http://localhost:8786/suivi.html?id=CMD-ABCD1");
  await p.evaluate(() => localStorage.setItem("derniere_commande", JSON.stringify({ id: "CMD-ABCD1", tel4: "1234" })));
  await p.goto("http://localhost:8786/suivi.html?id=CMD-ABCD1");
  await p.waitForSelector("#steps li.now");
  const now = () => p.$eval("#steps li.now b", e => e.textContent);
  console.log("départ:", await now());
  statut = "preparation"; await p.clock.runFor(16000); await p.waitForTimeout(200);
  if ((await now()) !== "En préparation") throw new Error("pas de mise à jour auto (15 s)");
  // 60 interrogations d'affilée : jamais de blocage côté page
  for (let i = 0; i < 5; i++) { mode = "429"; await p.clock.runFor(16000); }
  mode = "ok"; statut = "livraison";
  await p.clock.runFor(130000); await p.waitForTimeout(200);
  if ((await now()) !== "En route") throw new Error("reprise après erreurs impossible");
  // retour sur l'onglet : actualisation immédiate
  statut = "livree"; const avant = appels;
  await p.evaluate(() => window.dispatchEvent(new Event("focus"))); await p.waitForTimeout(300);
  if (appels === avant) throw new Error("focus sans actualisation");
  console.log("fin:", await p.$eval("#steps li.now b", e => e.textContent).catch(() => "toutes faites"), "| auto-texte:", JSON.stringify(await p.$eval("#rAuto", e => e.textContent)));
  const n = appels; await p.clock.runFor(60000); if (appels !== n) throw new Error("polling non arrêté après livraison");
  if (!nocache) throw new Error("requête sans anti-cache");
  if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error("débordement");
  if (errs.length) throw new Error(errs.join("|"));
  console.log("TEST SUIVI UI OK, appels:", appels); await b.close();
})().catch(e => { console.error("ECHEC", e.message); process.exit(1); });
