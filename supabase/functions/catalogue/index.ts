// GET /catalogue : produits, packs et frais de livraison (public, lecture seule).
import { json, preflight } from "../_shared/auth.ts";
import { boutiqueOuverte, getDb, lireParametres, messageFermeture } from "../_shared/db.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "GET") return json({ error: "Méthode non autorisée" }, 405);

  const db = getDb();
  const { data, error } = await db.from("produits").select("*").eq("actif", true).order("sort", { ascending: true });
  if (error) {
    console.error("Catalogue :", error.message);
    return json({ error: "Erreur serveur" }, 500);
  }
  const par = await lireParametres(db);
  const frais = { A: par.frais_zone_a, B: par.frais_zone_b };
  const boutique = {
    ouvert_maintenant: boutiqueOuverte(par), message: boutiqueOuverte(par) ? "" : messageFermeture(par),
    debut: par.horaire_debut, fin: par.horaire_fin, jours_fermes: par.jours_fermes,
  };
  // deno-lint-ignore no-explicit-any
  return json({ frais, boutique, produits: (data ?? []).map((p: any) => ({
    id: p.id, name: p.name, price: p.price, category: p.category, img: p.img,
    kind: p.kind, contenu: p.contenu, disponible: p.disponible,
  })) });
});
