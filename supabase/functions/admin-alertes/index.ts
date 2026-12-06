// GET /admin-alertes (jeton admin) : signaux de surveillance calculés côté serveur.
//   - connexions échouées (24 h) par rôle, non suivies d'une connexion réussie
//   - produits en rupture avec leur date de début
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
  const { data: prods } = await db.from("produits").select("*").eq("actif", true).eq("disponible", false);
  // deno-lint-ignore no-explicit-any
  const ruptures = ((prods ?? []) as any[]).map((p) => ({ id: p.id, name: p.name, depuis: p.rupture_depuis ?? null }));
  return json({ connexions_echouees: connexions, ruptures });
});
