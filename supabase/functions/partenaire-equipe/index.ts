// GET /partenaire-equipe?organisation_id= : membres de l'organisation, rôles et état d'accès.
// Tout membre voit toutes les boutiques de l'organisation : boutique_id est contrôlé mais ne filtre pas les membres.
import { lecturePartenaire, lireParIds, lireTout } from "../_shared/partenaire.ts";
import { ROLES_PARTENAIRE } from "../_shared/permissions.ts";
import { roleOrganisationValide } from "../_shared/scope.ts";

Deno.serve(lecturePartenaire({ permission: "partenaire.equipe.voir", module: "module.equipe" }, async (c) => {
  const { db } = c;
  const gerer = c.peut("partenaire.equipe.gerer");
  const lignes = await lireTout(() => db.from("membres_organisation").select("id,compte_id,role,actif,created_at")
    .eq("organisation_id", c.portee.organisation.id).order("id"));
  const comptes = new Map((await lireParIds(lignes.map((m) => m.compte_id), (ids) => db.from("comptes")
    .select("id,login,nom,actif,pin_a_changer,derniere_connexion").in("id", ids).order("id"))).map((x) => [x.id, x]));

  const membres = lignes.map((m) => {
    const compte = comptes.get(m.compte_id);
    return {
      id: m.id, nom: compte?.nom ?? null, login: compte?.login ?? null,
      role: m.role, role_libelle: roleOrganisationValide(m.role) ? ROLES_PARTENAIRE[m.role].libelle : m.role,
      actif: m.actif === true && compte?.actif === true, vous: m.compte_id === c.acteur.sub,
      depuis: m.created_at ?? null, derniere_connexion: compte?.derniere_connexion ?? null,
      // État du code PIN : seulement pour qui gère l'équipe.
      ...(gerer ? { pin_a_changer: compte?.pin_a_changer === true } : {}),
    };
  }).sort((a, b) => Number(b.actif) - Number(a.actif) || String(a.nom ?? "").localeCompare(String(b.nom ?? ""), "fr") || String(a.id).localeCompare(String(b.id)));
  const actifs = membres.filter((m) => m.actif);
  return {
    resume: { nb_membres: membres.length, nb_actifs: actifs.length, nb_proprietaires: actifs.filter((m) => m.role === "proprietaire").length },
    membres,
  };
}));
