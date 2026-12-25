// GET /partenaire-organisation?organisation_id=&boutique_id= : profil de l'organisation, boutiques et modules.
import { MODULES_PARTENAIRES, MODULE_TABLEAU, valeurDesactiveModule } from "../_shared/configuration.ts";
import { compter, lecturePartenaire, lire, lireTout } from "../_shared/partenaire.ts";
import { boutiquesHorsPlan } from "../_shared/plans.ts";
import { permissionsPartenaire } from "../_shared/permissions.ts";

Deno.serve(lecturePartenaire({ permission: "partenaire.organisation.voir", module: MODULE_TABLEAU }, async (c) => {
  const { db, portee } = c;
  const id = portee.organisation.id;
  const voirBoutiques = c.peut("partenaire.boutiques.voir") && c.boutiqueIds.length > 0;
  const encaissement = c.peut("partenaire.organisation.encaissement");

  const [[organisation], boutiques, config, nbMembres] = await Promise.all([
    lire(db.from("organisations").select("id,nom,type,statut,telephone,email,adresse,ville,pays,created_at").eq("id", id)),
    voirBoutiques
      ? lireTout(() => db.from("boutiques")
        .select("id,slug,nom_public,description,logo_path,banniere_path,telephone_public,email_public,whatsapp,adresse,quartier,ville,pays,statut,ouverte,accepte_commandes,message_fermeture,horaires_semaine,horaire_debut,horaire_fin,jours_fermes,modes_livraison,categories,plan_code,wave_link,om_numero")
        .eq("organisation_id", id).in("id", c.boutiqueIds).order("id"))
      : [],
    lire(db.from("organisation_configuration").select("cle,valeur").eq("organisation_id", id)),
    c.peut("partenaire.equipe.voir")
      ? compter(db.from("membres_organisation").select("id", { count: "exact", head: true }).eq("organisation_id", id).eq("actif", true))
      : null,
  ]);
  if (!organisation) throw new Error("organisation introuvable");

  // Clé absente = module actif.
  const desactives = new Set(config.filter((x) => valeurDesactiveModule(x.valeur)).map((x) => x.cle));
  const ouverts = await Promise.all(MODULES_PARTENAIRES.map(async (m) => {
    if (desactives.has(m)) return false;
    const horsPlan = await boutiquesHorsPlan(db, portee.organisation, c.boutiques, m);
    return horsPlan.size === 0 || horsPlan.size < c.boutiques.length;
  }));
  return {
    organisation: { ...organisation, role: portee.role, membre_depuis: portee.depuis },
    permissions: permissionsPartenaire(portee.role),
    modules: Object.fromEntries(MODULES_PARTENAIRES.map((m, i) => [m, ouverts[i]])),
    resume: {
      nb_boutiques: c.boutiques.length,
      nb_boutiques_actives: c.boutiques.filter((b) => b.statut === "active").length,
      nb_membres: nbMembres,
    },
    boutiques: boutiques
      // Coordonnées d'encaissement : réservées à qui peut les gérer.
      .map(({ wave_link, om_numero, ...b }) => ({ ...b, ...(encaissement ? { encaissement: { wave_link, om_numero } } : {}) }))
      .sort((a, b) => a.nom_public.localeCompare(b.nom_public, "fr")),
  };
}));
