// Journal d'activité (append-only côté base : modification et suppression interdites par déclencheur).
import type { Acteur } from "./auth.ts";

// deno-lint-ignore no-explicit-any
export async function journaliser(db: any, a: Acteur, action: string, ressource: string, ressourceId: string | null, avant?: unknown, apres?: unknown, boutiqueId?: string | null, organisationId?: string | null): Promise<void> {
  const { error } = await db.from("journal").insert({
    acteur_id: a.sub, acteur_nom: a.nom, acteur_role: a.role,
    action, ressource, ressource_id: ressourceId, avant: avant ?? null, apres: apres ?? null,
    boutique_id: boutiqueId ?? a.boutique_id ?? null, organisation_id: organisationId ?? null,
  });
  if (error) console.error("Journal :", error.message); // ne bloque jamais l'action métier
}
