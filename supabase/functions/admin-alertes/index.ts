// GET /admin-alertes (jeton admin) : signaux de surveillance calculés côté serveur.
//   - connexions échouées (24 h) par rôle, non suivies d'une connexion réussie
//   - offres en rupture (indisponibles ou stock épuisé) avec leur date de début
import { json, preflight, verifyActeur } from "../_shared/auth.ts";
import { getDb } from "../_shared/db.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "GET") return json({ error: "Méthode non autorisée" }, 405);
  const acteur = await verifyActeur(req, ["admin"], getDb());
  if (!acteur) return json({ error: "Non autorisé" }, 401);

  const db = getDb();
  const depuis = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { data: essais } = await db.from("login_attempts").select("*").gte("created_at", depuis);
  const connexions = { vendeur: 0, admin: 0 };
  // deno-lint-ignore no-explicit-any
  for (const e of (essais ?? []) as any[]) {
    if (String(e.ip).startsWith("vendeur:")) connexions.vendeur++;
    else if (String(e.ip).startsWith("admin:")) connexions.admin++;
  }
  const { data: offres } = await db.from("offres_boutique")
    .select("id,produit_id,boutique_id,est_disponible,gestion_stock,stock_disponible,updated_at,statut")
    .eq("statut", "active");
  // deno-lint-ignore no-explicit-any
  const enRupture = ((offres ?? []) as any[]).filter((o) =>
    o.est_disponible === false || (o.gestion_stock === true && Number(o.stock_disponible ?? 0) <= 0));
  const ids = [...new Set(enRupture.map((o) => o.produit_id))];
  const { data: prods } = ids.length
    ? await db.from("produits").select("id,name").in("id", ids)
    : { data: [] };
  // deno-lint-ignore no-explicit-any
  const noms = new Map(((prods ?? []) as any[]).map((p) => [p.id, p.name]));
  const vues = new Set<string>();
  const ruptures = enRupture
    .filter((o) => { if (vues.has(o.produit_id)) return false; vues.add(o.produit_id); return true; })
    .map((o) => ({ id: o.produit_id, name: noms.get(o.produit_id) ?? o.produit_id, depuis: o.updated_at ?? null, boutique_id: o.boutique_id }));
  return json({ connexions_echouees: connexions, ruptures });
});
