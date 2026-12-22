// POST /vendeur-stock {id, disponible, offre_id?} : disponibilité d'une offre de la boutique (vendeur ou admin).
import { json, preflight, verifyActeur } from "../_shared/auth.ts";
import { boutiqueParDefaut, getDb } from "../_shared/db.ts";
import { journaliser } from "../_shared/journal.ts";
import { exiger } from "../_shared/permissions.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);
  const db = getDb();
  const acteur = await verifyActeur(req, ["staff", "admin"], db, { equipe: true });
  if (!acteur) return json({ error: "Non autorisé" }, 401);
  const refus = await exiger(db, acteur, "stock.gerer", true);
  if (refus) return refus;

  let id = "", offreId = "", disponible: unknown;
  try {
    const b = await req.json();
    id = String(b.id ?? "");
    offreId = String(b.offre_id ?? "");
    disponible = b.disponible;
  } catch { return json({ error: "JSON invalide" }, 400); }
  if (!/^[a-z0-9-]{2,60}$/.test(id) || typeof disponible !== "boolean") return json({ error: "Données invalides" }, 400);
  if (offreId && !UUID.test(offreId)) return json({ error: "Offre invalide" }, 400);

  const boutiqueId = acteur.boutique_id ?? await boutiqueParDefaut(db);
  if (!boutiqueId) return json({ error: "Aucune boutique associée" }, 409);

  let requete = db.from("offres_boutique")
    .select("id,boutique_id,produit_id,est_disponible")
    .eq("produit_id", id).eq("statut", "active");
  requete = offreId ? requete.eq("id", offreId) : requete.eq("boutique_id", boutiqueId).is("couleur", null).is("taille", null);
  const { data: offres, error: eOffre } = await requete.limit(1);
  if (eOffre) { console.error("Stock :", eOffre.message); return json({ error: "Erreur serveur" }, 500); }
  const offre = offres?.[0];
  if (!offre) return json({ error: "Offre introuvable pour cette boutique" }, 404);
  if (acteur.role !== "admin" && offre.boutique_id !== boutiqueId) return json({ error: "Non autorisé" }, 403);

  // Ne pas rafraîchir la date si l'état ne change pas : l'alerte conserve le début de la rupture.
  const patch = offre.est_disponible === disponible
    ? { est_disponible: disponible }
    : { est_disponible: disponible, updated_at: new Date().toISOString() };
  const { data, error } = await db.from("offres_boutique")
    .update(patch)
    .eq("id", offre.id).select("id");
  if (error) { console.error("Stock :", error.message); return json({ error: "Erreur serveur" }, 500); }
  if (!data || data.length === 0) return json({ error: "Offre introuvable" }, 404);

  await journaliser(db, acteur, "stock.modifie", "offre_boutique", offre.id,
    { disponible: offre.est_disponible, produit_id: id },
    { disponible, boutique_id: offre.boutique_id }, offre.boutique_id);
  return json({ ok: true, offre_id: offre.id, disponible });
});
