import { json, preflight } from "../_shared/auth.ts";
import { getDb } from "../_shared/db.ts";

const MAX_COMMENTAIRES = 20;

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "GET") return json({ error: "Méthode non autorisée" }, 405);

  const db = getDb();
  const url = new URL(req.url, "http://localhost");
  if (url.searchParams.has("boutique")) {
    return json({ error: "Paramètre « boutique » non autorisé ; utilisez « b=slug »", code: "parametre_invalide" }, 400);
  }
  const slug = (url.searchParams.get("b") ?? "").trim().toLowerCase();
  if (!/^[a-z0-9-]{2,60}$/.test(slug)) {
    return json({ error: "Slug de boutique invalide", code: "slug_invalide" }, 400);
  }

  const { data: boutique, error: erreurBoutique } = await db.from("boutiques")
    .select("id,slug")
    .eq("slug", slug)
    .eq("statut", "active")
    .maybeSingle();
  if (erreurBoutique) {
    console.error("Avis boutique :", erreurBoutique.message);
    return json({ error: "Erreur serveur" }, 500);
  }
  if (!boutique) return json({ error: "Boutique introuvable", code: "boutique_introuvable" }, 404);

  const { data, error } = await db.from("evaluations")
    .select("note,commentaire,created_at")
    .eq("auteur_type", "client")
    .eq("cible_type", "boutique")
    .eq("cible_boutique_id", boutique.id)
    .eq("statut", "publie")
    .eq("visibilite", "public");
  if (error) {
    console.error("Avis boutique :", error.message);
    return json({ error: "Erreur serveur" }, 500);
  }

  // deno-lint-ignore no-explicit-any
  const avis = ((data ?? []) as any[]).flatMap((e) => {
    const note = Number(e.note);
    const commentaire = typeof e.commentaire === "string" ? e.commentaire.trim() : "";
    if (!Number.isInteger(note) || note < 1 || note > 5 || !commentaire) return [];
    return [{
      note,
      commentaire: commentaire.slice(0, 500),
      date: typeof e.created_at === "string" ? e.created_at : null,
    }];
  }).sort((a, b) => {
    const ta = a.date ? Date.parse(a.date) : 0;
    const tb = b.date ? Date.parse(b.date) : 0;
    return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
  }).slice(0, MAX_COMMENTAIRES);

  return json({ avis }, 200, "public, max-age=15, stale-while-revalidate=30");
});
