// Journal d'activité (append-only côté base : modification et suppression interdites par déclencheur).
import type { Acteur } from "./auth.ts";

/** Organisation d'une boutique : c'est elle qui rend la ligne visible dans le journal de l'espace partenaire. */
// deno-lint-ignore no-explicit-any
export async function organisationDeBoutique(db: any, boutiqueId: string | null | undefined): Promise<string | null> {
  if (!boutiqueId) return null;
  const { data, error } = await db.from("boutiques").select("id,organisation_id").eq("id", boutiqueId);
  if (error) console.error("Journal, organisation :", error.message);
  return data?.[0]?.organisation_id ?? null;
}

/**
 * Sans `organisationId`, l'organisation est celle de `boutiqueId`, ou de la boutique du vendeur qui agit.
 * La boutique d'un compte admin n'est jamais utilisée : une action interne resterait sinon visible du partenaire.
 */
// deno-lint-ignore no-explicit-any
export async function journaliser(db: any, a: Acteur, action: string, ressource: string, ressourceId: string | null, avant?: unknown, apres?: unknown, boutiqueId?: string | null, organisationId?: string | null): Promise<void> {
  const organisation = organisationId
    ?? await organisationDeBoutique(db, boutiqueId ?? (a.role === "staff" ? a.boutique_id : null));
  const { error } = await db.from("journal").insert({
    acteur_id: a.sub, acteur_nom: a.nom, acteur_role: a.role,
    action, ressource, ressource_id: ressourceId, avant: avant ?? null, apres: apres ?? null,
    boutique_id: boutiqueId ?? a.boutique_id ?? null, organisation_id: organisation,
  });
  if (error) console.error("Journal :", error.message); // ne bloque jamais l'action métier
}
