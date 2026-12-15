// GET /admin-alertes (jeton admin) : signaux de surveillance calculés côté serveur.
//   - connexions échouées (24 h) par rôle, non suivies d'une connexion réussie
//   - offres en rupture (indisponibles ou stock épuisé) avec leur date de début
import { exiger } from "../_shared/permissions.ts";
import { json, preflight, verifyActeur } from "../_shared/auth.ts";
import { getDb } from "../_shared/db.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "GET") return json({ error: "Méthode non autorisée" }, 405);
  const acteur = await verifyActeur(req, ["admin"], getDb());
  if (!acteur) return json({ error: "Non autorisé" }, 401);
  { const r = await exiger(getDb(), acteur, "tableau.voir"); if (r) return r; }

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
    .select("id,produit_id,boutique_id,est_disponible,gestion_stock,stock_disponible,updated_at,statut,couleur,taille")
    .eq("statut", "active");
  // deno-lint-ignore no-explicit-any
  const enRupture = ((offres ?? []) as any[]).filter((o) => !o.couleur && !o.taille).filter((o) =>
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

  const [{ data: scs }, { data: legacy }] = await Promise.all([
    db.from("sous_commandes")
      .select("id,reference,boutique_id,statut,created_at")
      .in("statut", ["nouvelle", "acceptee"])
      .order("created_at", { ascending: true }).limit(100),
    db.from("commandes")
      .select("id,boutique_id,statut,created_at")
      .eq("statut", "nouvelle")
      .order("created_at", { ascending: true }).limit(100),
  ]);
  const maintenant = Date.now();
  const age = (date: unknown) => {
    const t = new Date(String(date ?? "")).getTime();
    return Number.isFinite(t) ? Math.max(0, Math.round((maintenant - t) / 60000)) : 0;
  };
  // deno-lint-ignore no-explicit-any
  const nouvelles = [
    ...((scs ?? []) as any[]).map((sc) => ({
      source: "marketplace", reference: sc.reference, boutique_id: sc.boutique_id,
      statut: sc.statut, depuis: sc.created_at, age_minutes: age(sc.created_at),
    })),
    ...((legacy ?? []) as any[]).map((c) => ({
      source: "legacy", reference: c.id, boutique_id: c.boutique_id ?? null,
      statut: c.statut, depuis: c.created_at, age_minutes: age(c.created_at),
    })),
  ].sort((a, b) => String(a.depuis).localeCompare(String(b.depuis))).slice(0, 100);

  return json({ connexions_echouees: connexions, ruptures, nouvelles_commandes: nouvelles });
});
