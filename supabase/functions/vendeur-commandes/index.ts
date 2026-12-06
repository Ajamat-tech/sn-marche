// GET /vendeur-commandes?limit=300 : liste des commandes (jeton vendeur ou admin).
import { json, preflight, verifyActeur } from "../_shared/auth.ts";
import { getDb } from "../_shared/db.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "GET") return json({ error: "Méthode non autorisée" }, 405);
  const acteur = await verifyActeur(req, ["staff", "admin"], getDb());
  if (!acteur) return json({ error: "Non autorisé" }, 401);

  const limit = Math.min(Math.max(parseInt(new URL(req.url).searchParams.get("limit") ?? "300") || 300, 1), 2000);
  const { data, error } = await getDb().from("commandes").select("*").order("created_at", { ascending: false }).limit(limit);
  if (error) {
    console.error("Lecture commandes :", error.message);
    return json({ error: "Erreur serveur" }, 500);
  }
  // deno-lint-ignore no-explicit-any
  return json((data ?? []).map((c: any) => ({
    id: c.id, date: c.created_at, nom: c.nom, tel: c.tel, adresse: c.adresse, heure: c.heure,
    lat: c.lat, lng: c.lng, panier: c.panier,
    sousTotal: c.sous_total, fraisLivraison: c.frais_livraison, total: c.total, statut: c.statut, motif: c.motif_annulation ?? null,
    paiement: c.paiement_mode ? { mode: c.paiement_mode, ref: c.paiement_ref } : null,
  })));
});
