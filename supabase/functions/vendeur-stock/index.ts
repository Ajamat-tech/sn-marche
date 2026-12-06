// POST /vendeur-stock {id, disponible} : marque un produit disponible / en rupture (vendeur ou admin).
import { json, preflight, verifyActeur } from "../_shared/auth.ts";
import { getDb } from "../_shared/db.ts";
import { journaliser } from "../_shared/journal.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);
  const db = getDb();
  const acteur = await verifyActeur(req, ["staff", "admin"], db);
  if (!acteur) return json({ error: "Non autorisé" }, 401);

  let id = "", disponible: unknown;
  try { const b = await req.json(); id = String(b.id ?? ""); disponible = b.disponible; } catch { return json({ error: "JSON invalide" }, 400); }
  if (!/^[a-z0-9-]{2,60}$/.test(id) || typeof disponible !== "boolean") return json({ error: "Données invalides" }, 400);

  const { data: actuel } = await db.from("produits").select("*").eq("id", id);
  if (!actuel || actuel.length === 0) return json({ error: "Produit introuvable" }, 404);
  const depuis = disponible ? null : (actuel[0].rupture_depuis ?? new Date().toISOString());
  const { data, error } = await db.from("produits").update({ disponible, rupture_depuis: depuis, updated_at: new Date().toISOString() }).eq("id", id).select("id");
  if (error) { console.error("Stock :", error.message); return json({ error: "Erreur serveur" }, 500); }
  if (!data || data.length === 0) return json({ error: "Produit introuvable" }, 404);
  await journaliser(db, acteur, "stock.modifie", "produit", id, { disponible: actuel[0].disponible }, { disponible });
  return json({ ok: true });
});
