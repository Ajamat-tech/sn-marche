// Rôles d'équipe et permissions. La vérification se fait TOUJOURS côté serveur ;
// le masquage des onglets dans l'interface n'est qu'un confort.
//  - root (PIN principal), PIN partagé hérité et comptes admin sans rôle d'équipe = « proprietaire » (compatibilité).
//  - Un rôle sans la permission peut l'obtenir par une demande d'accès approuvée (table demandes_acces).
import { json, type Acteur, ACTEUR_HERITE, ACTEUR_ROOT } from "./auth.ts";

export const PERMISSIONS: Record<string, string> = {
  "tableau.voir": "Voir le tableau de bord et les alertes",
  "boutiques.voir": "Voir les boutiques",
  "boutiques.creer": "Créer une boutique",
  "boutiques.modifier": "Modifier une boutique (infos, logo, bannières)",
  "boutiques.publier": "Publier une boutique (liste de contrôle complète)",
  "boutiques.archiver": "Suspendre, archiver ou restaurer une boutique",
  "boutiques.forcer": "Forcer la publication d'une boutique incomplète",
  "boutiques.supprimer": "Supprimer une boutique",
  "comptes.vendeurs": "Gérer les comptes vendeurs",
  "commandes.voir": "Voir les commandes",
  "commandes.gerer": "Traiter les commandes (accepter, livrer, annuler)",
  "avis.modérer": "Modérer les avis clients (publier, refuser, masquer)",
  "catalogue.voir": "Voir le catalogue",
  "catalogue.modifier": "Modifier le catalogue",
  "stock.gerer": "Gérer la disponibilité et le stock des offres",
  "finance.voir": "Voir les commissions et relevés",
  "finance.emettre": "Émettre ou annuler un relevé de commission",
  "finance.regler": "Marquer un règlement comme payé",
  "commissions.taux": "Changer le plan ou le taux de commission d'une boutique",
  "contenu.voir": "Voir le contenu du site",
  "contenu.modifier": "Modifier le contenu du site",
  "parametres.voir": "Voir les réglages",
  "parametres.modifier": "Modifier les réglages (frais, ouverture)",
  "journal.voir": "Consulter le journal d'activité",
  "livreurs.voir": "Voir les dossiers livreurs",
  "livreurs.gerer": "Créer et compléter un dossier livreur, vérifier les pièces",
  "livreurs.valider": "Valider, refuser ou suspendre un livreur",
  "livreurs.documents": "Consulter les pièces d'identité des livreurs",
  "equipe.gerer": "Gérer l'équipe et les rôles",
};

/** Jamais accordées par une demande : il faut changer le rôle de la personne (décision du propriétaire). */
const RESERVEES_PROPRIETAIRE = ["equipe.gerer", "commissions.taux", "boutiques.supprimer", "boutiques.forcer"];
export const NON_ACCORDABLES = [...RESERVEES_PROPRIETAIRE, "livreurs.valider", "livreurs.documents"];

const TOUTES = Object.keys(PERMISSIONS);
const VOIR = TOUTES.filter((p) => p.endsWith(".voir"));

export const ROLES: Record<string, { libelle: string; permissions: string[] }> = {
  proprietaire: { libelle: "Propriétaire", permissions: TOUTES },
  responsable: {
    libelle: "Responsable marketplace",
    permissions: TOUTES.filter((p) => !RESERVEES_PROPRIETAIRE.includes(p) && !["finance.regler", "finance.emettre"].includes(p)),
  },
  acquisition: {
    libelle: "Acquisition partenaires",
    permissions: ["tableau.voir", "boutiques.voir", "boutiques.creer", "boutiques.modifier", "comptes.vendeurs", "catalogue.voir", "contenu.voir"],
  },
  catalogue: {
    libelle: "Catalogue et qualité",
    permissions: ["tableau.voir", "boutiques.voir", "catalogue.voir", "catalogue.modifier", "stock.gerer", "contenu.voir", "avis.modérer"],
  },
  relation: {
    libelle: "Commandes et relation client",
    permissions: ["tableau.voir", "boutiques.voir", "catalogue.voir", "contenu.voir", "commandes.voir", "commandes.gerer", "avis.modérer"],
  },
  logistique: {
    libelle: "Logistique",
    permissions: ["tableau.voir", "boutiques.voir", "catalogue.voir", "commandes.voir", "commandes.gerer", "livreurs.voir", "livreurs.gerer", "livreurs.documents"],
  },
  finance: {
    libelle: "Finance",
    permissions: ["tableau.voir", "boutiques.voir", "commandes.voir", "finance.voir", "finance.emettre", "finance.regler"],
  },
  lecture: {
    libelle: "Lecture seule",
    permissions: VOIR.filter((p) => p !== "journal.voir"),
  },
};

export const roleValide = (r: unknown): r is string => typeof r === "string" && r in ROLES;

/** Rôle d'équipe d'un acteur (propriétaire par défaut pour les comptes historiques, jamais pour un partenaire). */
// deno-lint-ignore no-explicit-any
export async function roleEquipe(db: any, a: Acteur): Promise<string> {
  if (a.role === "partner") return "partner";
  if (a.sub === ACTEUR_ROOT || a.sub === ACTEUR_HERITE) return "proprietaire";
  const { data } = await db.from("comptes").select("id,equipe_role").eq("id", a.sub);
  const r = data?.[0]?.equipe_role;
  return roleValide(r) ? r : "proprietaire";
}

/** Permissions accordées temporairement (non expirées, avec usages restants). */
// deno-lint-ignore no-explicit-any
async function droitsTemporaires(db: any, a: Acteur): Promise<any[]> {
  const { data } = await db.from("demandes_acces").select("*").eq("compte_id", a.sub).eq("statut", "accordee");
  const now = Date.now();
  // deno-lint-ignore no-explicit-any
  return (data ?? []).filter((d: any) => (d.expire_le ? new Date(d.expire_le).getTime() > now : true) && (d.usages_restants === null || d.usages_restants > 0));
}

// deno-lint-ignore no-explicit-any
export async function permissionsDe(db: any, a: Acteur): Promise<{ role: string; permissions: string[]; temporaires: { permission: string; expire_le: string | null; usages_restants: number | null }[] }> {
  const role = await roleEquipe(db, a);
  if (role === "partner") return { role, permissions: [], temporaires: [] };
  const temp = (await droitsTemporaires(db, a)).filter((d) => !NON_ACCORDABLES.includes(d.permission));
  return {
    role,
    permissions: [...new Set([...ROLES[role].permissions, ...temp.map((d) => d.permission)])],
    temporaires: temp.map((d) => ({ permission: d.permission, expire_le: d.expire_le ?? null, usages_restants: d.usages_restants ?? null })),
  };
}

/**
 * Vérifie une permission. `consommer` : une autorisation « une seule fois » est consommée (actions qui modifient).
 * Retourne null si autorisé, sinon une réponse 403 prête à renvoyer.
 */
// deno-lint-ignore no-explicit-any
export async function exiger(db: any, a: Acteur, permission: string, consommer = false): Promise<Response | null> {
  if (!(permission in PERMISSIONS)) throw new Error(`Permission inconnue : ${permission}`);
  if (a.role === "partner") return refus(permission, "partner");
  const role = await roleEquipe(db, a);
  if (!(role in ROLES)) return refus(permission, role);
  if (ROLES[role].permissions.includes(permission)) return null;
  if (!NON_ACCORDABLES.includes(permission)) {
    const d = (await droitsTemporaires(db, a)).find((x) => x.permission === permission);
    if (d) {
      if (consommer && d.usages_restants !== null) {
        const { data } = await db.from("demandes_acces").update({ usages_restants: d.usages_restants - 1 }).eq("id", d.id).eq("usages_restants", d.usages_restants).select("id");
        if (!data?.length) return refus(permission, role); // consommée entre-temps
      }
      return null;
    }
  }
  return refus(permission, role);
}

export function refus(permission: string, role: string): Response {
  return json({
    error: `Permission requise : ${PERMISSIONS[permission]}`,
    code: "permission_refusee", permission, role,
    accordable: role !== "partner" && !NON_ACCORDABLES.includes(permission),
  }, 403);
}

/** Qui peut décider d'une demande : propriétaire pour tout ; autres seulement s'ils ont eux-mêmes la permission (rôle, pas temporaire) et le droit `equipe.gerer` n'est pas requis. */
export function peutApprouver(roleApprobateur: string, permission: string): boolean {
  if (NON_ACCORDABLES.includes(permission)) return false;
  if (roleApprobateur === "proprietaire") return true;
  return roleApprobateur === "responsable" && ROLES.responsable.permissions.includes(permission);
}
