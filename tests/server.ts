import { pbkdf2Sync } from "node:crypto";
import http from "node:http";
import fs from "node:fs";
import vm from "node:vm";
const handlers: Record<string, (r: Request) => Promise<Response>> = {};
let current = "";
(globalThis as any).Deno = { env: { get: (k: string) => process.env[k] }, serve: (h: any) => { handlers[current] = h; } };
const hp = (pin: string, salt: string) => pbkdf2Sync(pin, salt, 100000, 32, "sha256").toString("hex");
Object.assign(process.env, { VENDEUR_PIN_SALT: "v-salt", VENDEUR_PIN_HASH: hp("4321", "v-salt"), ADMIN_PIN_SALT: "a-salt", ADMIN_PIN_HASH: hp("654321", "a-salt"), ALLOW_ANY_ORIGIN: "1", TOKEN_SECRET: "secret-de-test", SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "y" });
const names = ["catalogue","boutiques","commande","commande-marketplace","client-compte","client-commandes","client-avis","client-paiement","avis-boutique","paiement-verifier","vendeur-login","vendeur-commandes","vendeur-statut","vendeur-stock","vendeur-catalogue","vendeur-produit","vendeur-produit-variantes","vendeur-image","admin-login","admin-produits","admin-parametres","admin-comptes","admin-journal","admin-boutiques","admin-commissions","admin-livreurs","boutique-image","boutique-media","boutique-bannieres","admin-equipe","admin-acces","suivi","admin-alertes","contenu-site","admin-contenu","admin-visuels","livreur-login","livreur-missions","admin-missions","admin-avis","push-abonnement","push-envoyer"];
for (const n of names) { current = n; await import(`./functions/${n}/index.ts`); }
export const mock = await import("./mock.ts");
export const auth = await import("./functions/_shared/auth.ts");
// catalogue initial = celui de main.js
const src = fs.readFileSync(process.env.MAINJS!, "utf8");
const grab = (n: string) => vm.runInNewContext(src.match(new RegExp("const " + n + " = (\\[[\\s\\S]*?\\n\\]);"))![1]);
const slug = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/œ/g, "oe").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const seed = () => { let i = 0; return [
  ...grab("PACKS_DEFAUT").map((p: any) => ({ id: "pack-" + slug(p.name.replace(/^Pack /, "")), name: p.name, price: p.price, category: "packs", img: "images/" + p.image, kind: "pack", contenu: p.products, sort: i++ })),
  ...grab("PRODUITS_DEFAUT").map((p: any) => ({ id: slug(p.name), name: p.name, price: p.price, category: p.category, img: p.img, kind: "produit", contenu: null, sort: i++ })) ]; };
mock.reset(seed());
if (process.env.DEMO_MULTI === "1") {
  const principale = mock.tables.boutiques[0];
  const techId = crypto.randomUUID();
  mock.tables.boutiques.push({
    ...principale,
    id: techId,
    slug: "tech-plus-demo",
    nom_public: "Tech Plus Démo",
    logo_path: null,
    categories: ["tech", "electromenager"],
    est_boutique_proprietaire: false,
    quartier: "Plateau",
    modes_livraison: ["plateforme"],
    frais_zone_a: 7777,
    frais_zone_b: 8888,
    ordre: 2,
    plan_code: "business",
  });
  mock.tables.offres_boutique.push({
    id: crypto.randomUUID(),
    boutique_id: techId,
    produit_id: "oignons",
    prix_xof: 450,
    prix_promotionnel_xof: null,
    gestion_stock: true,
    stock_disponible: 10,
    est_disponible: true,
    statut: "active",
  });
}
export const server = http.createServer(async (req, res) => {
  const name = (req.url ?? "").replace(/^\/functions\/v1\//, "").split("?")[0];
  if (req.url!.startsWith("/__age")) {   // vieillit une commande ou une rupture (tests d'alertes)
    const q = new URL("http://x" + req.url).searchParams;
    if (q.get("id")) { const c = mock.tables.commandes.find((x: any) => x.id === q.get("id")); if (c) c.created_at = new Date(Date.now() - Number(q.get("minutes")) * 60000).toISOString(); }
    if (q.get("produit")) { const p = mock.tables.produits.find((x: any) => x.id === q.get("produit")); if (p) p.rupture_depuis = new Date(Date.now() - Number(q.get("jours")) * 86400000).toISOString(); }
    res.end("ok"); return;
  }
  if (req.url === "/__reset") { mock.reset(seed()); res.end("ok"); return; }
  const h = handlers[name]; if (!h) { res.statusCode = 404; res.end(); return; }
  const chunks: Buffer[] = []; for await (const c of req) chunks.push(c as Buffer);
  const r = await h(new Request("http://x" + req.url, { method: req.method, headers: req.headers as any, body: ["GET","HEAD","OPTIONS"].includes(req.method!) ? undefined : Buffer.concat(chunks) }));
  res.statusCode = r.status; r.headers.forEach((v, k) => res.setHeader(k, v)); res.end(Buffer.from(await r.arrayBuffer()));
});
if (process.env.SERVE) server.listen(9000, () => console.log("API de test sur :9000"));
