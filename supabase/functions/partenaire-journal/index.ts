// GET /partenaire-journal?organisation_id=&boutique_id=&action=&du=&au=&page=&limite= : activité de l'organisation.
// Filtre strict sur journal.organisation_id : une ligne sans organisation n'est jamais montrée.
// `avant`/`apres` ne sont pas renvoyés (ils peuvent contenir des données client ou internes).
import { borner, compter, lecturePartenaire, lireBornes, lirePage, lireTout, pagination, parametreInvalide } from "../_shared/partenaire.ts";

/** Les membres et vendeurs sont nommés ; l'équipe SN Market, les livreurs et les clients restent anonymes. */
function auteur(role: unknown, nom: unknown): string {
  if (role === "partner" || role === "staff") return String(nom ?? "");
  return role === "livreur" ? "Livreur" : role === "client" ? "Client" : "SN Market";
}

Deno.serve(lecturePartenaire({ permission: "partenaire.journal.voir", module: "module.journal" }, async (c) => {
  const page = lirePage(c.params);
  const bornes = lireBornes(c.params);
  const action = c.params.get("action") || null;
  if (action && !/^[a-z_]{1,40}(\.[a-z_]{1,40})?$/.test(action)) throw parametreInvalide("action");

  // deno-lint-ignore no-explicit-any
  const filtrer = (requete: any) => {
    let q = borner(requete.eq("organisation_id", c.portee.organisation.id), bornes);
    if (c.params.get("boutique_id")) q = q.in("boutique_id", c.boutiqueIds);
    return action ? q.eq("action", action) : q;
  };
  const total = await compter(filtrer(c.db.from("journal").select("id", { count: "exact", head: true })));
  const lignes = await lireTout(() => filtrer(c.db.from("journal")
    .select("id,created_at,acteur_nom,acteur_role,action,ressource,ressource_id,boutique_id"))
    .order("created_at", { ascending: false }).order("id", { ascending: false }), page.debut + page.limite);

  return {
    filtres: { action, du: bornes.du, au: bornes.au },
    pagination: pagination(page, total),
    evenements: lignes.slice(page.debut).map((l) => ({
      id: l.id, date: l.created_at, auteur: auteur(l.acteur_role, l.acteur_nom), auteur_role: l.acteur_role,
      action: l.action, ressource: l.ressource, ressource_id: l.ressource_id ?? null,
      boutique_id: l.boutique_id ?? null, boutique: c.nomBoutique(l.boutique_id),
    })),
  };
}));
