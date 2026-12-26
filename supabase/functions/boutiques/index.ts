// GET /boutiques : liste publique des boutiques actives.
// L'identifiant public est le slug : aucun UUID n'est exposé sur cette surface.
import { json, preflight } from "../_shared/auth.ts";
import { getDb } from "../_shared/db.ts";
import { notesBoutiques } from "../_shared/avis.ts";
import { boutiqueOuverteMaintenant, creneauJour, planningBoutique } from "../_shared/horaires.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "GET") return json({ error: "Méthode non autorisée" }, 405);

  const db = getDb();
  const { data, error } = await db.from("boutiques")
    .select("id,slug,nom_public,description,logo_path,banniere_path,categories,quartier,whatsapp,statut,est_boutique_proprietaire,accepte_commandes,ouverte,message_fermeture,horaire_debut,horaire_fin,jours_fermes,horaires_semaine,modes_livraison,frais_zone_a,frais_zone_b,ordre")
    .eq("statut", "active").order("ordre", { ascending: true });

  if (error) {
    console.error("Boutiques :", error.message);
    return json({ error: "Erreur serveur" }, 500);
  }

  const notes = await notesBoutiques(db);

  // deno-lint-ignore no-explicit-any
  return json((data ?? []).map((b: any) => {
    const planning = planningBoutique(b);
    const jour = creneauJour(planning, new Date().getUTCDay());
    const note = notes.get(String(b.id).toLowerCase());
    return {
      id: b.slug,
      slug: b.slug,
      nom: b.nom_public,
      nom_public: b.nom_public,
      description: b.description ?? "",
      logo: b.logo_path ?? null,
      logo_path: b.logo_path ?? null,
      banniere: b.banniere_path ?? null,
      banniere_path: b.banniere_path ?? null,
      categories: Array.isArray(b.categories) ? b.categories : [],
      quartier: b.quartier,
      whatsapp: b.whatsapp,
      statut: b.statut,
      est_boutique_proprietaire: b.est_boutique_proprietaire,
      accepte_commandes: b.accepte_commandes,
      ouverte: b.ouverte,
      ouvert_maintenant: boutiqueOuverteMaintenant(b),
      message_fermeture: b.message_fermeture ?? "",
      horaires_semaine: planning,
      horaire_debut: jour.debut,
      horaire_fin: jour.fin,
      debut: jour.debut,
      fin: jour.fin,
      jours_fermes: planning.filter((h) => h.ferme).map((h) => h.jour),
      modes_livraison: Array.isArray(b.modes_livraison) ? b.modes_livraison : [],
      frais: { A: b.frais_zone_a, B: b.frais_zone_b },
      note_moyenne: note?.moyenne ?? null,
      nb_avis: note?.nb_avis ?? 0,
      ordre: b.ordre,
    };
  }));
});
