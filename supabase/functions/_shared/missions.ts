// Règles métier des missions logistiques, sans dépendance Deno (testables avec Node).

export const MISSION_ACTIFS = ["proposee", "acceptee", "retrait_effectue", "en_route"] as const;
export const MISSION_TERMINEES = ["livree", "echec", "annulee"] as const;
export const CODE_LIVRAISON_LONGUEUR = 6;

/** Code numérique à 6 chiffres remis au client pour confirmer la remise du colis. */
export function genererCodeLivraison(): string {
  const octets = new Uint32Array(1);
  crypto.getRandomValues(octets);
  return String(octets[0] % 1000000).padStart(CODE_LIVRAISON_LONGUEUR, "0");
}

export function codeLivraisonValide(code: unknown): code is string {
  return typeof code === "string" && /^\d{6}$/.test(code);
}

export type ActionMission = "accepter" | "recuperer" | "en_route" | "livrer" | "echec";

export const TRANSITIONS: Record<ActionMission, { depuis: string[]; vers: string }> = {
  accepter: { depuis: ["proposee"], vers: "acceptee" },
  recuperer: { depuis: ["acceptee"], vers: "retrait_effectue" },
  en_route: { depuis: ["retrait_effectue"], vers: "en_route" },
  livrer: { depuis: ["retrait_effectue", "en_route"], vers: "livree" },
  echec: { depuis: ["proposee", "acceptee", "retrait_effectue", "en_route"], vers: "echec" },
};

export const LIBELLES_MISSION: Record<string, string> = {
  a_affecter: "À affecter",
  proposee: "À accepter",
  acceptee: "Acceptée",
  retrait_effectue: "Colis récupéré",
  en_route: "En route",
  livree: "Livrée",
  echec: "Échec",
  annulee: "Annulée",
};

export const LIBELLES_PAIEMENT: Record<string, string> = {
  wave: "Wave",
  orange_money: "Orange Money",
  free_money: "Free Money",
  carte: "Carte bancaire",
  virement: "Virement",
  especes_livraison: "Espèces à la livraison",
  autre: "Autre",
};

export const estMissionActive = (statut: string): boolean => (MISSION_ACTIFS as readonly string[]).includes(statut);
export const estMissionTerminee = (statut: string): boolean => (MISSION_TERMINEES as readonly string[]).includes(statut);

/** Statut cible si l'action est permise depuis le statut courant, sinon null. */
export function transitionMission(statut: string, action: string): string | null {
  const t = TRANSITIONS[action as ActionMission];
  return t && t.depuis.includes(statut) ? t.vers : null;
}

/** Un paiement non liquide doit être confirmé avant de clôturer la course. */
export function paiementNonConfirme(
  paiement: { mode_paiement?: string | null; statut?: string | null } | null | undefined,
): boolean {
  if (!paiement) return false;
  return paiement.mode_paiement !== "especes_livraison" && paiement.statut !== "confirme";
}

export const libelleMission = (statut: string): string => LIBELLES_MISSION[statut] ?? statut;
export const libellePaiement = (mode: string | null | undefined): string =>
  mode ? (LIBELLES_PAIEMENT[mode] ?? mode) : "Non renseigné";
