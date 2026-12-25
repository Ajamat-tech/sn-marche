// Modules de l'espace partenaire selon le plan de la boutique (décision D11).
// Désactivé par défaut : rien n'est bloqué tant que le secret PARTENAIRE_BLOCAGE_PLAN ne vaut pas "actif".
// La grille reste celle de plans_boutiques.fonctionnalites : seule une valeur false bloque ;
// un module absent de la grille est ouvert à tous.
import type { ModulePartenaire } from "./configuration.ts";
import type { BoutiquePartenaire, OrganisationPartenaire } from "./scope.ts";

/** Fonctionnalité de la grille qui commande chaque module. */
export const FONCTIONNALITE_MODULE: Partial<Record<ModulePartenaire, string>> = {
  "module.statistiques": "statistiques_avancees",
  "module.promotions": "marketing_avance",
};

export const blocagePlanActif = (): boolean => Deno.env.get("PARTENAIRE_BLOCAGE_PLAN") === "actif";

/** Boutiques dont le plan n'inclut pas le module. Toujours vide si le réglage est inactif ou l'organisation interne. */
export async function boutiquesHorsPlan(
  // deno-lint-ignore no-explicit-any
  db: any,
  organisation: OrganisationPartenaire,
  boutiques: BoutiquePartenaire[],
  module: ModulePartenaire,
): Promise<Set<string>> {
  const fonctionnalite = FONCTIONNALITE_MODULE[module];
  if (!fonctionnalite || !blocagePlanActif() || organisation.type === "interne" || boutiques.length === 0) return new Set();
  const [plans, lignes] = await Promise.all([
    db.from("plans_boutiques").select("code,fonctionnalites"),
    db.from("boutiques").select("id,plan_code").eq("organisation_id", organisation.id),
  ]);
  if (plans.error || lignes.error) throw new Error(plans.error?.message ?? lignes.error?.message);
  // deno-lint-ignore no-explicit-any
  const bloquants = new Set((plans.data ?? []).filter((p: any) => p.fonctionnalites?.[fonctionnalite] === false).map((p: any) => p.code));
  const ids = new Set(boutiques.map((b) => b.id));
  // deno-lint-ignore no-explicit-any
  return new Set((lignes.data ?? []).filter((b: any) => ids.has(b.id) && bloquants.has(b.plan_code)).map((b: any) => b.id as string));
}
