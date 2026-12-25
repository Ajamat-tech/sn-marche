// Socle des fonctions de lecture de l'espace partenaire (L3).
// Même contrôle d'accès que partenaire-auth : jeton HMAC, token_version, PIN à changer, modules, portée organisation/boutiques.
// Ces fonctions n'écrivent jamais en base : GET uniquement.
import { json, preflight, verifyActeur, type Acteur } from "./auth.ts";
import { filtrerModulesActifs, messageModuleDesactive, messageModuleHorsPlan, MODULE_TABLEAU, moduleActif, type ModulePartenaire } from "./configuration.ts";
import { getDb } from "./db.ts";
import { boutiquesHorsPlan } from "./plans.ts";
import { aPermissionPartenaire, exigerPartenaire } from "./permissions.ts";
import { appartenancesOrganisation, type BoutiquePartenaire, type PorteePartenaire } from "./scope.ts";

/** Nombre maximal de lignes renvoyées par PostgREST en une requête. */
const LOT_LIGNES = 1000;
/** Taille des listes d'identifiants passées dans l'URL. */
const LOT_IDS = 100;
const JOUR_MS = 86_400_000;

export type ContexteLecture = {
  // deno-lint-ignore no-explicit-any
  db: any;
  acteur: Acteur;
  portee: PorteePartenaire;
  /** Boutiques concernées par la demande : celle de `boutique_id`, sinon toutes celles de l'organisation. */
  boutiques: BoutiquePartenaire[];
  boutiqueIds: string[];
  nomBoutique: (id: unknown) => string | null;
  params: URLSearchParams;
  peut: (permission: string) => boolean;
};

/** Interrompt la lecture avec une réponse déjà prête (400, 403, 404). */
export class Refus extends Error {
  constructor(readonly reponse: Response) { super("refus"); }
}

export const parametreInvalide = (nom: string) =>
  new Refus(json({ error: `Paramètre invalide : ${nom}`, code: "parametre_invalide", parametre: nom }, 400));

export const refusModule = (module: ModulePartenaire) =>
  new Refus(json({ error: messageModuleDesactive(module), code: "module_desactive", module }, 403));

export const refusPlan = (module: ModulePartenaire) =>
  new Refus(json({ error: messageModuleHorsPlan(module), code: "plan_insuffisant", module }, 403));

/** Module actif ? Une clé absente signifie actif ; une erreur de lecture interrompt la requête. */
// deno-lint-ignore no-explicit-any
export async function moduleOuvert(db: any, organisationId: string, module: ModulePartenaire): Promise<boolean> {
  const actif = await moduleActif(db, organisationId, module);
  if (actif === null) throw new Error("configuration illisible");
  return actif;
}

// Sans organisation demandée : première organisation dont l'espace est actif, comme partenaire-auth.
// deno-lint-ignore no-explicit-any
async function organisationParDefaut(db: any, compteId: string): Promise<string | undefined> {
  const app = await appartenancesOrganisation(db, compteId);
  const actives = app && await filtrerModulesActifs(db, app.organisations, MODULE_TABLEAU);
  if (!actives) throw new Error("appartenances illisibles");
  return actives[0]?.id;
}

export function lecturePartenaire(
  exigence: { permission: string; module: ModulePartenaire },
  traiter: (c: ContexteLecture) => Promise<unknown>,
): (req: Request) => Promise<Response> {
  return async (req) => {
    const pre = preflight(req);
    if (pre) return pre;
    if (req.method !== "GET") return json({ error: "Méthode non autorisée" }, 405);
    try {
      const db = getDb();
      const acteur = await verifyActeur(req, ["partner"], db);
      if (!acteur) return json({ error: "Non autorisé" }, 401);
      if (acteur.pin_a_changer === true) return json({ error: "Changement de PIN requis", code: "pin_a_changer" }, 403);

      const params = new URL(req.url).searchParams;
      const boutiqueDemandee = params.get("boutique_id") || undefined;
      const resolution = await exigerPartenaire(db, acteur, exigence.permission, {
        organisation_id: params.get("organisation_id") || await organisationParDefaut(db, acteur.sub),
        boutique_id: boutiqueDemandee,
        module: MODULE_TABLEAU,
      });
      if (resolution.erreur) return resolution.erreur;
      const { portee } = resolution;
      if (exigence.module !== MODULE_TABLEAU && !(await moduleOuvert(db, portee.organisation.id, exigence.module))) {
        throw refusModule(exigence.module);
      }

      const demandees = boutiqueDemandee ? [portee.boutiqueActive!] : portee.boutiques;
      // Le plan est propre à chaque boutique : celles dont le plan exclut le module sortent du calcul.
      const horsPlan = await boutiquesHorsPlan(db, portee.organisation, demandees, exigence.module);
      if (horsPlan.size > 0 && horsPlan.size === demandees.length) throw refusPlan(exigence.module);
      const boutiques = demandees.filter((b) => !horsPlan.has(b.id));
      const noms = new Map(boutiques.map((b) => [b.id, b.nom_public]));
      const corps = await traiter({
        db, acteur, portee, boutiques, params,
        boutiqueIds: boutiques.map((b) => b.id),
        nomBoutique: (id) => noms.get(String(id ?? "")) ?? null,
        peut: (permission) => aPermissionPartenaire(portee.role, permission),
      });
      return json({
        organisation: { id: portee.organisation.id, nom: portee.organisation.nom },
        boutiques: demandees.map((b) => ({ id: b.id, nom: b.nom_public, statut: b.statut })),
        ...(horsPlan.size > 0 ? { boutiques_hors_plan: demandees.filter((b) => horsPlan.has(b.id)).map((b) => b.nom_public) } : {}),
        ...(corps as Record<string, unknown>),
      });
    } catch (erreur) {
      if (erreur instanceof Refus) return erreur.reponse;
      console.error("Lecture partenaire :", erreur instanceof Error ? erreur.message : "erreur inconnue");
      return json({ error: "Erreur serveur" }, 500);
    }
  };
}

// ---------- Lecture en base ----------

/** Données d'une réponse Supabase ; une erreur interrompt la requête (jamais de total partiel). */
// deno-lint-ignore no-explicit-any
export async function lire(requete: any): Promise<any[]> {
  const { data, error } = await requete;
  if (error) throw new Error(error.message);
  return data ?? [];
}

/**
 * Lit toutes les lignes (ou les `max` premières), par lots : PostgREST plafonne chaque réponse.
 * `fabrique` doit renvoyer une requête neuve, triée sur une clé unique.
 */
// deno-lint-ignore no-explicit-any
export async function lireTout(fabrique: () => any, max = Infinity): Promise<any[]> {
  // deno-lint-ignore no-explicit-any
  const sortie: any[] = [];
  while (sortie.length < max) {
    const taille = Math.min(LOT_LIGNES, max - sortie.length);
    const lot = await lire(fabrique().range(sortie.length, sortie.length + taille - 1));
    sortie.push(...lot);
    if (lot.length < taille) break;
  }
  return sortie;
}

/** Même lecture pour une longue liste d'identifiants, découpée pour garder des URL courtes. */
// deno-lint-ignore no-explicit-any
export async function lireParIds(ids: string[], fabrique: (lot: string[]) => any, max = Infinity): Promise<any[]> {
  const uniques = [...new Set(ids)];
  // deno-lint-ignore no-explicit-any
  const sortie: any[] = [];
  for (let i = 0; i < uniques.length; i += LOT_IDS) {
    const lot = uniques.slice(i, i + LOT_IDS);
    sortie.push(...await lireTout(() => fabrique(lot), max));
  }
  return sortie;
}

// deno-lint-ignore no-explicit-any
export async function compter(requete: any): Promise<number> {
  const { count, error } = await requete;
  if (error || typeof count !== "number") throw new Error(error?.message ?? "comptage impossible");
  return count;
}

/** Produits par identifiant (uniquement ceux déjà liés aux boutiques de la portée). */
// deno-lint-ignore no-explicit-any
export async function lireProduits(db: any, ids: string[]): Promise<Map<string, any>> {
  const produits = await lireParIds(ids, (lot) =>
    db.from("produits").select("id,name,category,img,actif").in("id", lot).order("id"));
  return new Map(produits.map((p) => [p.id, p]));
}

// ---------- Paramètres ----------

export function lireEntier(params: URLSearchParams, nom: string, defaut: number, min: number, max: number): number {
  const brut = params.get(nom);
  if (brut === null || brut === "") return defaut;
  const n = /^\d{1,6}$/.test(brut) ? Number(brut) : NaN;
  if (!(n >= min && n <= max)) throw parametreInvalide(nom);
  return n;
}

export type Page = { page: number; limite: number; debut: number };

export function lirePage(params: URLSearchParams): Page {
  const page = lireEntier(params, "page", 1, 1, 500);
  const limite = lireEntier(params, "limite", 50, 1, 100);
  return { page, limite, debut: (page - 1) * limite };
}

export const pagination = (p: Page, total: number) =>
  ({ page: p.page, limite: p.limite, total, pages: Math.ceil(total / p.limite) });

export const decouper = <T>(lignes: T[], p: Page): T[] => lignes.slice(p.debut, p.debut + p.limite);

function lireJour(params: URLSearchParams, nom: string): string | null {
  const v = params.get(nom);
  if (v === null || v === "") return null;
  const t = /^\d{4}-\d{2}-\d{2}$/.test(v) ? Date.parse(v + "T00:00:00.000Z") : NaN;
  // La relecture refuse les dates impossibles comme le 30 février.
  if (Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== v) throw parametreInvalide(nom);
  return v;
}

export type Bornes = { du: string | null; au: string | null; debut: string | null; fin: string | null };

/** Période `du`/`au` incluse (fuseau du Sénégal = UTC). `fin` est exclusive. */
export function lireBornes(params: URLSearchParams): Bornes {
  const du = lireJour(params, "du"), au = lireJour(params, "au");
  if (du && au && du > au) throw parametreInvalide("du");
  return {
    du, au,
    debut: du ? du + "T00:00:00.000Z" : null,
    fin: au ? new Date(Date.parse(au + "T00:00:00.000Z") + JOUR_MS).toISOString() : null,
  };
}

/** Période toujours bornée pour les statistiques : 30 jours par défaut, un an au plus. */
export function lirePeriode(params: URLSearchParams): { du: string; au: string; debut: string; fin: string; jours: string[] } {
  const b = lireBornes(params);
  const jour = (t: number) => new Date(t).toISOString().slice(0, 10);
  const au = b.au ?? jour(Date.now());
  const finJour = Date.parse(au + "T00:00:00.000Z");
  const du = b.du ?? jour(finJour - 29 * JOUR_MS);
  const debutJour = Date.parse(du + "T00:00:00.000Z");
  const nb = Math.round((finJour - debutJour) / JOUR_MS) + 1;
  if (nb < 1 || nb > 366) throw parametreInvalide("du");
  return {
    du, au,
    debut: new Date(debutJour).toISOString(),
    fin: new Date(finJour + JOUR_MS).toISOString(),
    jours: Array.from({ length: nb }, (_, i) => jour(debutJour + i * JOUR_MS)),
  };
}

// deno-lint-ignore no-explicit-any
export function borner(requete: any, b: { debut: string | null; fin: string | null }): any {
  let q = requete;
  if (b.debut) q = q.gte("created_at", b.debut);
  if (b.fin) q = q.lt("created_at", b.fin);
  return q;
}

export const nombre = (v: unknown): number => { const n = Number(v ?? 0); return Number.isFinite(n) ? n : 0; };
export const texte = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
/** Tri du plus récent au plus ancien, quel que soit le format ISO renvoyé. */
export const plusRecent = (a: unknown, b: unknown): number => (Date.parse(String(b ?? "")) || 0) - (Date.parse(String(a ?? "")) || 0);
