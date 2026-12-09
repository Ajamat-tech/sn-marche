// GET /boutiques : liste publique des boutiques actives.
// L'identifiant public est le slug : aucun UUID n'est exposé sur cette surface.
import { json, preflight } from "../_shared/auth.ts";
import { getDb } from "../_shared/db.ts";

const heure = (d: Date) => d.toISOString().slice(11, 16);

// deno-lint-ignore no-explicit-any
const estOuverte = (b: any, maintenant = new Date()) => {
  if (b.statut !== "active" || !b.accepte_commandes || !b.ouverte) return false;
  const jours = Array.isArray(b.jours_fermes) ? b.jours_fermes : [];
  if (jours.includes(maintenant.getUTCDay())) return false;
  const h = heure(maintenant);
  return h >= String(b.horaire_debut ?? "00:00") && h <= String(b.horaire_fin ?? "23:59");
};

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "GET") return json({ error: "Méthode non autorisée" }, 405);

  const db = getDb();
  const { data, error } = await db.from("boutiques")
    .select("slug,nom_public,description,logo_path,categories,quartier,whatsapp,statut,est_boutique_proprietaire,accepte_commandes,ouverte,message_fermeture,horaire_debut,horaire_fin,jours_fermes,modes_livraison,frais_zone_a,frais_zone_b,ordre")
    .eq("statut", "active").order("ordre", { ascending: true });

  if (error) {
    console.error("Boutiques :", error.message);
    return json({ error: "Erreur serveur" }, 500);
  }

  // deno-lint-ignore no-explicit-any
  return json((data ?? []).map((b: any) => ({
    id: b.slug,
    slug: b.slug,
    nom: b.nom_public,
    nom_public: b.nom_public,
    description: b.description ?? "",
    logo: b.logo_path ?? null,
    logo_path: b.logo_path ?? null,
    categories: Array.isArray(b.categories) ? b.categories : [],
    quartier: b.quartier,
    whatsapp: b.whatsapp,
    statut: b.statut,
    est_boutique_proprietaire: b.est_boutique_proprietaire,
    accepte_commandes: b.accepte_commandes,
    ouverte: b.ouverte,
    ouvert_maintenant: estOuverte(b),
    message_fermeture: b.message_fermeture ?? "",
    horaire_debut: b.horaire_debut,
    horaire_fin: b.horaire_fin,
    debut: b.horaire_debut,
    fin: b.horaire_fin,
    jours_fermes: Array.isArray(b.jours_fermes) ? b.jours_fermes : [],
    modes_livraison: Array.isArray(b.modes_livraison) ? b.modes_livraison : [],
    frais: { A: b.frais_zone_a, B: b.frais_zone_b },
    ordre: b.ordre,
  })));
});
