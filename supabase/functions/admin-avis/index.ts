import { json, preflight, verifyActeur } from "../_shared/auth.ts";
import { getDb } from "../_shared/db.ts";
import { journaliser } from "../_shared/journal.ts";
import { exiger } from "../_shared/permissions.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const db = getDb();
  const acteur = await verifyActeur(req, ["admin"], db);
  if (!acteur) return json({ error: "Non autorisé" }, 401);

  const refus = await exiger(db, acteur, "avis.modérer", req.method === "POST");
  if (refus) return refus;

  if (req.method === "GET") {
    const { data, error } = await db.from("evaluations")
      .select("id,sous_commande_id,cible_boutique_id,note,commentaire,statut,motif_masquage,created_at")
      .eq("auteur_type", "client")
      .eq("cible_type", "boutique");
    if (error) {
      console.error("Admin avis :", error.message);
      return json({ error: "Erreur serveur" }, 500);
    }
    // deno-lint-ignore no-explicit-any
    const evaluations = (data ?? []) as any[];
    const boutiquesIds = [...new Set(evaluations.map((e) => e.cible_boutique_id).filter(Boolean))];
    const commandesIds = [...new Set(evaluations.map((e) => e.sous_commande_id).filter(Boolean))];
    const [boutiques, commandes] = await Promise.all([
      boutiquesIds.length ? db.from("boutiques").select("id,nom_public").in("id", boutiquesIds) : { data: [], error: null },
      commandesIds.length ? db.from("sous_commandes").select("id,reference").in("id", commandesIds) : { data: [], error: null },
    ]);
    const noms = new Map((boutiques.data ?? []).map((b: any) => [b.id, b.nom_public]));
    const references = new Map((commandes.data ?? []).map((c: any) => [c.id, c.reference]));
    const stats: Record<string, number> = { en_attente: 0, publie: 0, refuse: 0, masque: 0 };
    for (const e of evaluations) if (e.statut in stats) stats[e.statut] += 1;
    const avis = evaluations.map((e: any) => ({
      id: e.id,
      sous_commande_id: e.sous_commande_id,
      reference: references.get(e.sous_commande_id) ?? "",
      boutique_id: e.cible_boutique_id,
      boutique: noms.get(e.cible_boutique_id) ?? "Boutique",
      note: Number(e.note),
      commentaire: typeof e.commentaire === "string" && e.commentaire.trim() ? e.commentaire.trim() : null,
      statut: e.statut,
      motif: typeof e.motif_masquage === "string" ? e.motif_masquage : null,
      date: e.created_at ?? null,
    })).sort((a: any, b: any) => String(b.date ?? "").localeCompare(String(a.date ?? "")));
    return json({ avis, stats });
  }

  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);
  let body;
  try { body = await req.json(); } catch { return json({ error: "JSON invalide" }, 400); }
  const id = typeof body?.id === "string" ? body.id.trim() : "";
  const action = typeof body?.action === "string" ? body.action : "";
  if (!UUID.test(id)) return json({ error: "Identifiant invalide" }, 400);
  if (!["approuver", "refuser", "masquer"].includes(action)) return json({ error: "Action inconnue" }, 400);
  let motif: string | null = null;
  if (body?.motif !== undefined && body?.motif !== null) {
    if (typeof body.motif !== "string") return json({ error: "Motif invalide" }, 400);
    motif = body.motif.replace(/\r\n?/g, "\n").trim();
    if (motif.length > 300) return json({ error: "Le motif ne doit pas dépasser 300 caractères" }, 400);
    if (motif.includes("\u0000")) return json({ error: "Motif invalide" }, 400);
    if (!motif) motif = null;
  }

  const { data: courant, error: erreurLecture } = await db.from("evaluations")
    .select("id,cible_boutique_id,statut,motif_masquage")
    .eq("id", id)
    .eq("auteur_type", "client")
    .eq("cible_type", "boutique")
    .maybeSingle();
  if (erreurLecture) {
    console.error("Admin avis :", erreurLecture.message);
    return json({ error: "Erreur serveur" }, 500);
  }
  if (!courant) return json({ error: "Avis introuvable" }, 404);

  const avant = courant.statut;
  let statut = "";
  if (action === "approuver") {
    if (avant === "publie") return json({ error: "Cet avis est déjà publié" }, 409);
    statut = "publie";
  } else if (action === "refuser") {
    if (avant !== "en_attente") return json({ error: "Seul un avis en attente peut être refusé" }, 409);
    statut = "refuse";
  } else {
    if (avant !== "publie") return json({ error: "Seul un avis publié peut être masqué" }, 409);
    statut = "masque";
  }

  const moderation = action === "approuver"
    ? { statut, motif_masquage: null, masque_par_compte_id: null }
    : { statut, motif_masquage: motif, masque_par_compte_id: UUID.test(acteur.sub) ? acteur.sub : null };
  const { data: modifie, error } = await db.from("evaluations")
    .update(moderation)
    .eq("id", id)
    .eq("statut", avant)
    .select("id");
  if (error) {
    console.error("Admin avis :", error.message);
    return json({ error: "Enregistrement impossible" }, 500);
  }
  if (!modifie?.length) return json({ error: "Cet avis a été modifié entre-temps" }, 409);

  const actions: Record<string, string> = { approuver: "avis.approuve", refuser: "avis.refuse", masquer: "avis.masque" };
  await journaliser(
    db, acteur, actions[action], "evaluation", id,
    { statut: avant, motif_masquage: courant.motif_masquage ?? null },
    { statut, motif_masquage: moderation.motif_masquage },
    courant.cible_boutique_id,
  );
  return json({ ok: true, id, statut });
});
