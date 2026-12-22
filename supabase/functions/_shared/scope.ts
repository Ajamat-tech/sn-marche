import { json, type Acteur } from "./auth.ts";
import { messageModuleDesactive, moduleActif, moduleConnu } from "./configuration.ts";

export const ROLES_ORGANISATION = [
  "proprietaire",
  "responsable",
  "acquisition",
  "catalogue",
  "relation",
  "logistique",
  "finance",
  "lecture",
] as const;

export type RoleOrganisation = (typeof ROLES_ORGANISATION)[number];

export const roleOrganisationValide = (r: unknown): r is RoleOrganisation =>
  typeof r === "string" && (ROLES_ORGANISATION as readonly string[]).includes(r);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type OrganisationPartenaire = {
  id: string;
  nom: string;
  type: string | null;
  statut: string;
};

export type AppartenancePartenaire = OrganisationPartenaire & {
  role: RoleOrganisation;
  membre_id: string | null;
  depuis: string | null;
};

export type BoutiquePartenaire = {
  id: string;
  organisation_id: string;
  slug: string;
  nom_public: string;
  statut: string;
};

export type PorteePartenaire = {
  compteId: string;
  membreId: string | null;
  organisation: OrganisationPartenaire;
  role: RoleOrganisation;
  depuis: string | null;
  boutiques: BoutiquePartenaire[];
  boutiqueActive: BoutiquePartenaire | null;
};

export type DemandePortee = {
  organisation_id?: unknown;
  boutique_id?: unknown;
  module?: unknown;
};

export type ResultatPortee =
  | { portee: PorteePartenaire; erreur?: never }
  | { portee?: never; erreur: Response };

const lireUuid = (v: unknown): string | undefined | null => {
  if (v === undefined || v === null || v === "") return undefined;
  return typeof v === "string" && UUID.test(v) ? v.toLowerCase() : null;
};

// deno-lint-ignore no-explicit-any
export async function appartenancesOrganisation(db: any, compteId: string, demande?: string): Promise<{ organisations: AppartenancePartenaire[]; active: AppartenancePartenaire | null } | null> {
  const { data: membres, error } = await db.from("membres_organisation")
    .select("id, organisation_id, role, actif, created_at")
    .eq("compte_id", compteId)
    .eq("actif", true);
  if (error) return null;

  // deno-lint-ignore no-explicit-any
  const valides = ((membres ?? []) as any[]).filter((m) => m && typeof m.organisation_id === "string" && roleOrganisationValide(m.role));
  const ids = [...new Set(valides.map((m) => m.organisation_id as string))];

  let organisationsSource: Record<string, unknown>[] = [];
  if (ids.length > 0) {
    const { data, error: erreurOrganisations } = await db.from("organisations")
      .select("id, nom, type, statut")
      .in("id", ids);
    if (erreurOrganisations) return null;
    organisationsSource = (data ?? []) as Record<string, unknown>[];
  }

  const parId = new Map<string, OrganisationPartenaire>();
  for (const org of organisationsSource) {
    if (!org || typeof org.id !== "string" || org.statut !== "actif") continue;
    parId.set(org.id, {
      id: org.id,
      nom: String(org.nom ?? ""),
      type: typeof org.type === "string" ? org.type : null,
      statut: org.statut,
    });
  }

  const organisations: AppartenancePartenaire[] = [];
  for (const membre of valides) {
    const org = parId.get(membre.organisation_id);
    if (!org || !roleOrganisationValide(membre.role)) continue;
    organisations.push({
      ...org,
      role: membre.role,
      membre_id: typeof membre.id === "string" ? membre.id : null,
      depuis: typeof membre.created_at === "string" ? membre.created_at : null,
    });
  }
  organisations.sort((a, b) => a.nom.localeCompare(b.nom, "fr") || a.id.localeCompare(b.id));

  const active = demande ? organisations.find((o) => o.id === demande) ?? null : organisations[0] ?? null;
  return { organisations, active };
}

// deno-lint-ignore no-explicit-any
export async function boutiquesAutorisees(db: any, organisationId: string): Promise<BoutiquePartenaire[] | null> {
  const { data, error } = await db.from("boutiques")
    .select("id, organisation_id, slug, nom_public, statut")
    .eq("organisation_id", organisationId);
  if (error) return null;

  // deno-lint-ignore no-explicit-any
  return ((data ?? []) as any[])
    .filter((b) => b && typeof b.id === "string" && b.organisation_id === organisationId)
    .map((b) => ({
      id: b.id as string,
      organisation_id: String(b.organisation_id ?? ""),
      slug: String(b.slug ?? ""),
      nom_public: String(b.nom_public ?? ""),
      statut: String(b.statut ?? ""),
    }))
    .sort((a, b) => a.nom_public.localeCompare(b.nom_public, "fr") || a.id.localeCompare(b.id));
}

// deno-lint-ignore no-explicit-any
export async function resoudrePortee(db: any, acteur: Acteur, demande: DemandePortee = {}): Promise<ResultatPortee> {
  if (acteur.role !== "partner") {
    return { erreur: json({ error: "Non autorisé", code: "non_autorise" }, 403) };
  }

  const valeurs: DemandePortee = demande && typeof demande === "object" ? demande : {};
  const organisationDemandee = lireUuid(valeurs.organisation_id);
  if (organisationDemandee === null) {
    return { erreur: json({ error: "Organisation invalide", code: "organisation_invalide" }, 400) };
  }
  const boutiqueDemandee = lireUuid(valeurs.boutique_id);
  if (boutiqueDemandee === null) {
    return { erreur: json({ error: "Boutique invalide", code: "boutique_invalide" }, 400) };
  }

  const app = await appartenancesOrganisation(db, acteur.sub, organisationDemandee);
  if (!app) return { erreur: json({ error: "Erreur serveur" }, 500) };
  if (!app.active) {
    return { erreur: json({ error: "Organisation non autorisée", code: "organisation_hors_portee" }, 403) };
  }

  const appartenance = app.active;
  if (valeurs.module !== undefined) {
    if (!moduleConnu(valeurs.module)) throw new Error(`Module inconnu : ${String(valeurs.module)}`);
    const actif = await moduleActif(db, appartenance.id, valeurs.module);
    if (actif === null) return { erreur: json({ error: "Erreur serveur" }, 500) };
    if (!actif) {
      return {
        erreur: json({
          error: messageModuleDesactive(valeurs.module),
          code: "module_desactive",
          module: valeurs.module,
        }, 403),
      };
    }
  }
  const boutiques = await boutiquesAutorisees(db, appartenance.id);
  if (!boutiques) return { erreur: json({ error: "Erreur serveur" }, 500) };

  let boutiqueActive: BoutiquePartenaire | null = null;
  if (boutiqueDemandee) {
    boutiqueActive = boutiques.find((b) => b.id === boutiqueDemandee && b.organisation_id === appartenance.id) ?? null;
    if (!boutiqueActive) {
      return { erreur: json({ error: "Boutique non autorisée", code: "boutique_hors_portee" }, 403) };
    }
  } else {
    boutiqueActive = boutiques.find((b) => b.statut === "active") ?? null;
  }

  const { role, membre_id, depuis, ...organisation } = appartenance;
  return {
    portee: {
      compteId: acteur.sub,
      membreId: membre_id,
      organisation,
      role,
      depuis,
      boutiques,
      boutiqueActive,
    },
  };
}
