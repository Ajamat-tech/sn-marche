// GET /admin-alertes (jeton admin) : signaux de surveillance calculés côté serveur.
//   - connexions échouées (24 h) par rôle, non suivies d'une connexion réussie
//   - offres en rupture (indisponibles ou stock épuisé) avec leur date de début ;
//     un produit vendu par variantes est suivi variante par variante, sinon sur son offre
import { exiger } from "../_shared/permissions.ts";
import { json, preflight, verifyActeur } from "../_shared/auth.ts";
import { getDb } from "../_shared/db.ts";
import { cleVente, offreDeBase, produitsAVariantes } from "../_shared/variantes.ts";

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
  const [{ data: offres }, { data: variantes }] = await Promise.all([
    db.from("offres_boutique")
      .select("id,produit_id,boutique_id,est_disponible,gestion_stock,stock_disponible,updated_at,statut,couleur,taille")
      .eq("statut", "active"),
    db.from("product_variants").select("id,produit_id,boutique_id,options,est_disponible,stock,updated_at").eq("actif", true),
  ]);
  const aVariantes = produitsAVariantes(offres ?? [], variantes ?? []);
  // deno-lint-ignore no-explicit-any
  const enRupture: any[] = [
    // deno-lint-ignore no-explicit-any
    ...((offres ?? []) as any[]).filter((o) => !offreDeBase(o) || !aVariantes.has(cleVente(o)))
      .map((o) => ({ ...o, stock: o.gestion_stock === true ? Number(o.stock_disponible ?? 0) : null, details: [o.couleur, o.taille] })),
    // deno-lint-ignore no-explicit-any
    ...((variantes ?? []) as any[]).map((v) => ({ ...v, stock: v.stock ?? null, details: Object.values(v.options ?? {}) })),
  ].filter((x) => x.est_disponible === false || (x.stock !== null && Number(x.stock) <= 0))
    .map((x) => ({ ...x, variante: x.details.filter(Boolean).join(", ") }));
  const ids = [...new Set(enRupture.map((o) => o.produit_id))];
  const { data: prods } = ids.length
    ? await db.from("produits").select("id,name").in("id", ids)
    : { data: [] };
  // deno-lint-ignore no-explicit-any
  const noms = new Map(((prods ?? []) as any[]).map((p) => [p.id, p.name]));
  const vues = new Set<string>();
  const ruptures = enRupture
    .filter((o) => { const k = `${o.produit_id}|${o.variante}`; if (vues.has(k)) return false; vues.add(k); return true; })
    .map((o) => ({ id: o.produit_id, name: `${noms.get(o.produit_id) ?? o.produit_id}${o.variante ? ` (${o.variante})` : ""}`, depuis: o.updated_at ?? null, boutique_id: o.boutique_id }));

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
