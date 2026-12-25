export const MODULES_PARTENAIRES: readonly ModulePartenaire[] = [
  "module.tableau",
  "module.commandes",
  "module.catalogue",
  "module.stock",
  "module.clients",
  "module.finance",
  "module.reglements",
  "module.statistiques",
  "module.promotions",
  "module.vitrine",
  "module.avis",
  "module.equipe",
  "module.assistance",
  "module.notifications",
  "module.journal",
] as const;

export type ModulePartenaire =
  | "module.tableau"
  | "module.commandes"
  | "module.catalogue"
  | "module.stock"
  | "module.clients"
  | "module.finance"
  | "module.reglements"
  | "module.statistiques"
  | "module.promotions"
  | "module.vitrine"
  | "module.avis"
  | "module.equipe"
  | "module.assistance"
  | "module.notifications"
  | "module.journal";

export const MODULE_TABLEAU: ModulePartenaire = "module.tableau";

const LIBELLES: Record<ModulePartenaire, string> = {
  "module.tableau": "L'espace partenaire",
  "module.commandes": "Le module Commandes",
  "module.catalogue": "Le module Catalogue",
  "module.stock": "Le module Stock",
  "module.clients": "Le module Clients",
  "module.finance": "Le module Finance",
  "module.reglements": "Le module Règlements",
  "module.statistiques": "Le module Statistiques",
  "module.promotions": "Le module Promotions",
  "module.vitrine": "Le module Vitrine",
  "module.avis": "Le module Avis",
  "module.equipe": "Le module Équipe",
  "module.assistance": "Le module Assistance",
  "module.notifications": "Le module Notifications",
  "module.journal": "Le module Journal",
};

const MODULES: ReadonlySet<string> = new Set(MODULES_PARTENAIRES);

export function moduleConnu(cle: unknown): cle is ModulePartenaire {
  return typeof cle === "string" && MODULES.has(cle);
}

export function messageModuleDesactive(cle: ModulePartenaire): string {
  return `${LIBELLES[cle]} est désactivé pour votre organisation. Contactez la plateforme pour l'activer.`;
}

export function messageModuleHorsPlan(cle: ModulePartenaire): string {
  return `${LIBELLES[cle]} n'est pas inclus dans votre plan. Contactez SN Market pour changer de plan.`;
}

export function valeurDesactiveModule(valeur: unknown): boolean {
  return Boolean(
    valeur
    && typeof valeur === "object"
    && !Array.isArray(valeur)
    && (valeur as Record<string, unknown>).actif === false,
  );
}

// deno-lint-ignore no-explicit-any
export async function modulesDesactives(db: any, organisationIds: string[], cle: ModulePartenaire = MODULE_TABLEAU): Promise<Set<string> | null> {
  if (!moduleConnu(cle)) throw new Error(`Module inconnu : ${String(cle)}`);
  const ids = [...new Set(organisationIds)];
  if (ids.length === 0) return new Set();
  const { data, error } = await db.from("organisation_configuration")
    .select("organisation_id, cle, valeur")
    .in("organisation_id", ids)
    .eq("cle", cle);
  if (error) return null;
  // deno-lint-ignore no-explicit-any
  return new Set(((data ?? []) as any[])
    .filter((c) => c && typeof c.organisation_id === "string" && ids.includes(c.organisation_id) && c.cle === cle && valeurDesactiveModule(c.valeur))
    .map((c) => c.organisation_id as string));
}

// deno-lint-ignore no-explicit-any
export async function moduleActif(db: any, organisationId: string, cle: ModulePartenaire = MODULE_TABLEAU): Promise<boolean | null> {
  const desactives = await modulesDesactives(db, [organisationId], cle);
  if (!desactives) return null;
  return !desactives.has(organisationId);
}

// deno-lint-ignore no-explicit-any
export async function filtrerModulesActifs<T extends { id: string }>(db: any, organisations: T[], cle: ModulePartenaire = MODULE_TABLEAU): Promise<T[] | null> {
  const desactives = await modulesDesactives(db, organisations.map((o) => o.id), cle);
  if (!desactives) return null;
  return organisations.filter((o) => !desactives.has(o.id));
}
