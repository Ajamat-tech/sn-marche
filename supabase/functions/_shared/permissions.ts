// Rôles d'équipe et permissions. La vérification se fait TOUJOURS côté serveur ;
// le masquage des onglets dans l'interface n'est qu'un confort.
//  - root (PIN principal), PIN partagé hérité et comptes admin sans rôle d'équipe = « proprietaire » (compatibilité).
//  - Un rôle sans la permission peut l'obtenir par une demande d'accès approuvée (table demandes_acces).
import { json, type Acteur, ACTEUR_HERITE, ACTEUR_ROOT } from "./auth.ts";
import {
  type DemandePortee,
  type ResultatPortee,
  type RoleOrganisation,
  resoudrePortee,
  roleOrganisationValide,
} from "./scope.ts";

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

export const PERMISSIONS_PARTENAIRE: Record<string, string> = {
  "partenaire.tableau.voir": "Voir le tableau de bord partenaire",
  "partenaire.organisation.voir": "Voir le profil de l'organisation",
  "partenaire.organisation.modifier": "Modifier l'identité, les horaires et le logo de l'organisation",
  "partenaire.organisation.encaissement": "Modifier les coordonnées d'encaissement de l'organisation",
  "partenaire.boutiques.voir": "Voir les boutiques autorisées",
  "partenaire.boutiques.modifier": "Modifier les informations, visuels, horaires et règles de livraison d'une boutique",
  "partenaire.boutiques.exploiter": "Ouvrir/fermer une boutique et accepter ou refuser les commandes",
  "partenaire.catalogue.voir": "Voir le catalogue de la boutique",
  "partenaire.catalogue.modifier": "Modifier le catalogue de la boutique",
  "partenaire.stock.voir": "Voir le stock et les mouvements",
  "partenaire.stock.gerer": "Ajuster le stock et enregistrer un mouvement",
  "partenaire.commandes.voir": "Voir les commandes de la boutique",
  "partenaire.commandes.gerer": "Traiter les commandes (accepter, préparer, remettre au livreur, annuler)",
  "partenaire.livraison.voir": "Voir les missions de livraison de la boutique",
  "partenaire.livraison.gerer": "Gérer les missions de livraison de la boutique",
  "partenaire.finance.voir": "Voir les commissions, relevés et abonnement de la boutique",
  "partenaire.avis.voir": "Voir les avis concernant la boutique",
  "partenaire.avis.repondre": "Répondre publiquement à un avis",
  "partenaire.avis.signaler": "Signaler un avis à la plateforme",
  "partenaire.equipe.voir": "Voir les membres de l'organisation",
  "partenaire.equipe.gerer": "Gérer les membres, rôles, activation et PIN",
  "partenaire.journal.voir": "Voir le journal d'activité de l'organisation",
  "partenaire.clients.voir": "Voir les clients liés aux commandes de l'organisation",
  "partenaire.clients.modifier": "Corriger les coordonnées d'un client et ajouter une note interne",
  "partenaire.promotions.voir": "Voir les promotions",
  "partenaire.promotions.gerer": "Créer, modifier, activer ou arrêter une promotion",
  "partenaire.assistance.voir": "Voir les demandes d'assistance de l'organisation",
  "partenaire.assistance.creer": "Ouvrir une demande d'assistance et y répondre",
  "partenaire.notifications.voir": "Voir les notifications de l'organisation",
  "partenaire.notifications.gerer": "Gérer ses préférences de notification et marquer comme lu",
  "partenaire.finance.declarer_paiement": "Déclarer un paiement de commission à vérifier",
};

const PARTENAIRE_TOUTES = Object.keys(PERMISSIONS_PARTENAIRE);
const PARTENAIRE_PROPRIETAIRE = ["partenaire.organisation.encaissement", "partenaire.equipe.gerer"];

export const ROLES_PARTENAIRE: Record<RoleOrganisation, { libelle: string; permissions: string[] }> = {
  proprietaire: { libelle: "Propriétaire", permissions: PARTENAIRE_TOUTES },
  responsable: {
    libelle: "Responsable",
    permissions: PARTENAIRE_TOUTES.filter((p) => !PARTENAIRE_PROPRIETAIRE.includes(p)),
  },
  acquisition: {
    libelle: "Acquisition",
    permissions: [
      "partenaire.tableau.voir",
      "partenaire.organisation.voir",
      "partenaire.boutiques.voir",
      "partenaire.boutiques.modifier",
      "partenaire.catalogue.voir",
      "partenaire.promotions.voir",
      "partenaire.promotions.gerer",
      "partenaire.assistance.voir",
      "partenaire.assistance.creer",
      "partenaire.notifications.voir",
      "partenaire.notifications.gerer",
    ],
  },
  catalogue: {
    libelle: "Catalogue",
    permissions: [
      "partenaire.tableau.voir",
      "partenaire.organisation.voir",
      "partenaire.boutiques.voir",
      "partenaire.catalogue.voir",
      "partenaire.catalogue.modifier",
      "partenaire.stock.voir",
      "partenaire.stock.gerer",
      "partenaire.avis.voir",
      "partenaire.avis.signaler",
      "partenaire.promotions.voir",
      "partenaire.promotions.gerer",
      "partenaire.assistance.voir",
      "partenaire.assistance.creer",
      "partenaire.notifications.voir",
      "partenaire.notifications.gerer",
    ],
  },
  relation: {
    libelle: "Relation client",
    permissions: [
      "partenaire.tableau.voir",
      "partenaire.organisation.voir",
      "partenaire.boutiques.voir",
      "partenaire.boutiques.exploiter",
      "partenaire.catalogue.voir",
      "partenaire.stock.voir",
      "partenaire.commandes.voir",
      "partenaire.commandes.gerer",
      "partenaire.livraison.voir",
      "partenaire.avis.voir",
      "partenaire.avis.repondre",
      "partenaire.avis.signaler",
      "partenaire.clients.voir",
      "partenaire.clients.modifier",
      "partenaire.promotions.voir",
      "partenaire.assistance.voir",
      "partenaire.assistance.creer",
      "partenaire.notifications.voir",
      "partenaire.notifications.gerer",
    ],
  },
  logistique: {
    libelle: "Logistique",
    permissions: [
      "partenaire.tableau.voir",
      "partenaire.organisation.voir",
      "partenaire.boutiques.voir",
      "partenaire.boutiques.exploiter",
      "partenaire.catalogue.voir",
      "partenaire.stock.voir",
      "partenaire.commandes.voir",
      "partenaire.commandes.gerer",
      "partenaire.livraison.voir",
      "partenaire.livraison.gerer",
      "partenaire.clients.voir",
      "partenaire.assistance.voir",
      "partenaire.assistance.creer",
      "partenaire.notifications.voir",
      "partenaire.notifications.gerer",
    ],
  },
  finance: {
    libelle: "Finance",
    permissions: [
      "partenaire.tableau.voir",
      "partenaire.organisation.voir",
      "partenaire.boutiques.voir",
      "partenaire.commandes.voir",
      "partenaire.finance.voir",
      "partenaire.finance.declarer_paiement",
      "partenaire.assistance.voir",
      "partenaire.assistance.creer",
      "partenaire.notifications.voir",
      "partenaire.notifications.gerer",
    ],
  },
  lecture: {
    libelle: "Lecture seule",
    permissions: [
      "partenaire.tableau.voir",
      "partenaire.organisation.voir",
      "partenaire.boutiques.voir",
      "partenaire.catalogue.voir",
      "partenaire.stock.voir",
      "partenaire.commandes.voir",
      "partenaire.livraison.voir",
      "partenaire.avis.voir",
      "partenaire.avis.signaler",
      "partenaire.equipe.voir",
      "partenaire.promotions.voir",
      "partenaire.assistance.voir",
      "partenaire.notifications.voir",
      "partenaire.notifications.gerer",
    ],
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

export function permissionsPartenaire(role: RoleOrganisation): string[] {
  return [...ROLES_PARTENAIRE[role].permissions];
}

export function aPermissionPartenaire(role: unknown, permission: unknown): boolean {
  return roleOrganisationValide(role)
    && typeof permission === "string"
    && Object.hasOwn(ROLES_PARTENAIRE, role)
    && ROLES_PARTENAIRE[role].permissions.includes(permission);
}

export function refusPartenaire(permission: unknown, role: string): Response {
  const connue = typeof permission === "string" && Object.hasOwn(PERMISSIONS_PARTENAIRE, permission);
  return json({
    error: connue ? `Permission requise : ${PERMISSIONS_PARTENAIRE[permission]}` : "Permission requise",
    code: "permission_refusee",
    ...(connue ? { permission } : {}),
    role,
    accordable: false,
  }, 403);
}

// deno-lint-ignore no-explicit-any
export async function exigerPartenaire(
  db: any,
  a: Acteur,
  permission: string,
  demande: DemandePortee = {},
): Promise<ResultatPortee> {
  if (a.role !== "partner") return { erreur: refusPartenaire(permission, a.role) };
  if (typeof permission !== "string" || !Object.hasOwn(PERMISSIONS_PARTENAIRE, permission)) {
    return { erreur: refusPartenaire(permission, "partner") };
  }
  const resolution = await resoudrePortee(db, a, demande);
  if (resolution.erreur) return resolution;
  if (!aPermissionPartenaire(resolution.portee.role, permission)) {
    return { erreur: refusPartenaire(permission, resolution.portee.role) };
  }
  return resolution;
}

/** Qui peut décider d'une demande : propriétaire pour tout ; autres seulement s'ils ont eux-mêmes la permission (rôle, pas temporaire) et le droit `equipe.gerer` n'est pas requis. */
export function peutApprouver(roleApprobateur: string, permission: string): boolean {
  if (NON_ACCORDABLES.includes(permission)) return false;
  if (roleApprobateur === "proprietaire") return true;
  return roleApprobateur === "responsable" && ROLES.responsable.permissions.includes(permission);
}
